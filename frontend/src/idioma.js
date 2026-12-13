// Idiomas de la interfaz.
//
// El español es el idioma "original": en el código los textos se escriben en español
// dentro de t('...'). Los demás idiomas viven en config/idiomas/<código>.json, donde
// cada texto en español apunta a su traducción. Si falta una traducción, se ve en español.
//
// Para poner números u otros datos dentro de un texto: t('Faltan {n} min', { n: 5 }).

import { useEffect, useState } from 'react'
import en from '../../config/idiomas/en.json'
import zh from '../../config/idiomas/zh.json'
import hi from '../../config/idiomas/hi.json'
import fr from '../../config/idiomas/fr.json'

// codigo: lo que se guarda; nombre: cómo se llama el idioma en ese mismo idioma;
// local: formato de fechas y números (Intl).
export const IDIOMAS = [
  { codigo: 'es', nombre: 'Español', local: 'es-MX' },
  { codigo: 'en', nombre: 'English', local: 'en-US' },
  { codigo: 'zh', nombre: '中文（普通话）', local: 'zh-CN' },
  { codigo: 'hi', nombre: 'हिन्दी', local: 'hi-IN' },
  { codigo: 'fr', nombre: 'Français', local: 'fr-FR' },
]

const DICCIONARIOS = { es: {}, en, zh, hi, fr }
const CLAVE = 'idioma'

// La primera vez se usa el idioma del sistema, si es uno de los nuestros.
function idiomaInicial() {
  const guardado = localStorage.getItem(CLAVE)
  if (guardado && DICCIONARIOS[guardado]) return guardado
  const sistema = (navigator.languages || [navigator.language || 'es']).map((l) => l.slice(0, 2).toLowerCase())
  return sistema.find((l) => DICCIONARIOS[l]) || 'es'
}

let actual = idiomaInicial()
document.documentElement.lang = actual

export const idioma = () => actual
export const local = () => IDIOMAS.find((i) => i.codigo === actual).local

export function cambiarIdioma(codigo) {
  if (!DICCIONARIOS[codigo] || codigo === actual) return
  actual = codigo
  localStorage.setItem(CLAVE, codigo)
  document.documentElement.lang = codigo
  window.dispatchEvent(new Event('idioma'))
}

const rellenar = (texto, datos) =>
  datos ? texto.replace(/\{(\w+)\}/g, (todo, k) => (datos[k] ?? datos[k] === 0 ? String(datos[k]) : todo)) : texto

// Traduce un texto escrito en español.
export function t(texto, datos) {
  if (texto == null) return texto
  return rellenar(DICCIONARIOS[actual][texto] || texto, datos)
}

// Mensajes que llegan del servidor de Python (errores, avisos, motivos de la tienda).
// Python los manda en español, a veces con números adentro ("Te faltan 12 monedas"),
// así que se buscan también los textos con huecos {…} del diccionario.
const moldes = {}
function moldesDe(codigo) {
  if (!moldes[codigo]) {
    moldes[codigo] = Object.keys(DICCIONARIOS[codigo])
      .filter((k) => k.includes('{'))
      .map((k) => {
        const nombres = []
        const patron = k
          .split(/(\{\w+\})/)
          .map((trozo) => {
            const m = trozo.match(/^\{(\w+)\}$/)
            if (!m) return trozo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
            nombres.push(m[1])
            return '(.*?)'
          })
          .join('')
        return { regex: new RegExp(`^${patron}$`, 's'), nombres, clave: k }
      })
  }
  return moldes[codigo]
}

export function tServidor(texto) {
  if (typeof texto !== 'string' || actual === 'es') return texto
  const dic = DICCIONARIOS[actual]
  if (dic[texto]) return dic[texto]
  for (const { regex, nombres, clave } of moldesDe(actual)) {
    const m = texto.match(regex)
    if (m) return rellenar(dic[clave], Object.fromEntries(nombres.map((n, i) => [n, tServidor(m[i + 1])])))
  }
  return texto
}

// Fechas y números con el formato del idioma elegido.
export const fecha = (valor, opciones) => new Date(valor).toLocaleDateString(local(), opciones)
export const fechaHora = (valor, opciones) => new Date(valor).toLocaleString(local(), opciones)

// Hace que un componente se vuelva a dibujar al cambiar de idioma.
export function useIdioma() {
  const [codigo, setCodigo] = useState(actual)
  useEffect(() => {
    const cambio = () => setCodigo(actual)
    window.addEventListener('idioma', cambio)
    return () => window.removeEventListener('idioma', cambio)
  }, [])
  return codigo
}
