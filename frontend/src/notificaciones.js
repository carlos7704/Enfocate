// Avisos grandes para los momentos importantes (logros, subir de nivel, misiones,
// jefe, metas y racha). Salen en una esquina, uno tras otro, y se guardan los
// últimos para verlos en Ajustes → Avisos. Las preferencias viven en este equipo.
import { sfx } from './sonido.js'

export const TIPOS_AVISO = [
  ['logro', '🏅', 'Logros desbloqueados'],
  ['nivel', '⭐', 'Subir de nivel'],
  ['mision', '✅', 'Misiones diarias cumplidas'],
  ['jefe', '👾', 'Jefe semanal derrotado'],
  ['meta', '🎯', 'Metas de listas cumplidas'],
  ['racha', '🔥', 'Rachas y récords'],
]

export const PREF_DEFECTO = {
  logro: true,
  nivel: true,
  mision: true,
  jefe: true,
  meta: true,
  racha: true,
  segundos: 6,
  sonido: true,
  lugar: 'arriba', // arriba o abajo (siempre a la derecha)
}

function leer(clave, defecto) {
  try {
    const v = JSON.parse(localStorage.getItem(clave) || 'null')
    return v ?? defecto
  } catch {
    return defecto
  }
}

let prefs = { ...PREF_DEFECTO, ...leer('avisos', {}) }
let historial = leer('avisos_historial', [])
const oyentes = new Set()
let cola = []

export const preferenciasAvisos = () => ({ ...prefs })
export function fijarPreferenciasAvisos(cambios) {
  prefs = { ...prefs, ...cambios }
  localStorage.setItem('avisos', JSON.stringify(prefs))
  avisarCambio()
}
export const historialAvisos = () => [...historial]
export function borrarHistorialAvisos() {
  historial = []
  localStorage.removeItem('avisos_historial')
  avisarCambio()
}

function avisarCambio() {
  for (const fn of oyentes) fn(cola)
}
export function alCambiarAvisos(fn) {
  oyentes.add(fn)
  return () => oyentes.delete(fn)
}

let siguienteId = 1
// aviso = { tipo, icono, titulo, texto, monedas, medalla }
// demora: milisegundos antes de mostrarlo (para que no salgan todos de golpe).
export function notificar(aviso, { demora = 0, prueba = false } = {}) {
  if (!prueba && prefs[aviso.tipo] === false) return
  setTimeout(() => {
    const n = { ...aviso, id: siguienteId++, cuando: Date.now() }
    cola = [...cola, n].slice(-4)
    if (!prueba) {
      historial = [{ tipo: n.tipo, icono: n.icono, titulo: n.titulo, texto: n.texto, monedas: n.monedas, cuando: n.cuando }, ...historial].slice(0, 30)
      try {
        localStorage.setItem('avisos_historial', JSON.stringify(historial))
      } catch {
        /* sin espacio: no pasa nada */
      }
    }
    if (prefs.sonido) sfx(n.tipo === 'nivel' || n.tipo === 'jefe' ? 'nivel' : n.tipo === 'racha' ? 'racha' : 'logro')
    avisarCambio()
    setTimeout(() => quitarAviso(n.id), Math.max(2, prefs.segundos) * 1000)
  }, demora)
}

export function quitarAviso(id) {
  if (!cola.some((n) => n.id === id)) return
  cola = cola.map((n) => (n.id === id ? { ...n, saliendo: true } : n))
  avisarCambio()
  setTimeout(() => {
    cola = cola.filter((n) => n.id !== id)
    avisarCambio()
  }, 320)
}

const HITOS_RACHA = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 365]

// Arma los avisos de una sesión que acaba de cerrarse (con los datos del resumen).
// La función t traduce; se pasa desde quien llama para no depender de idioma.js aquí.
export function avisosDeSesion(r, t) {
  const lista = []
  if (r.nivel_despues > r.nivel_antes) {
    lista.push({ tipo: 'nivel', icono: '⭐', titulo: t('¡Subiste a nivel {n}!', { n: r.nivel_despues }), texto: t('Revisa la tienda: puede haber cosas nuevas.') })
  }
  for (const l of r.logros_nuevos || []) {
    lista.push({
      tipo: 'logro',
      icono: l.icono,
      medalla: l.medalla,
      titulo: t('¡Logro desbloqueado!'),
      texto: t(l.nombre) + (l.niveles > 1 && l.nombre_nivel ? ` · ${t(l.nombre_nivel)}` : ''),
      monedas: l.monedas,
    })
  }
  for (const m of r.misiones_cumplidas || []) {
    lista.push({ tipo: 'mision', icono: m.icono, titulo: t('Misión diaria cumplida'), texto: t(m.nombre), monedas: m.monedas })
  }
  const jefe = (r.desglose || []).find((d) => d.motivo === 'jefe_semanal')
  if (jefe) lista.push({ tipo: 'jefe', icono: '👾', titulo: t('¡Derrotaste al jefe semanal!'), texto: t('Ganaste su premio de esta semana.'), monedas: jefe.monedas })
  for (const a of r.avance_listas || []) {
    if (a.meta?.lograda && !a.meta_antes?.lograda) {
      lista.push({ tipo: 'meta', icono: '🎯', titulo: t('¡Meta cumplida!'), texto: a.lista })
    }
  }
  if (r.racha > (r.racha_antes || 0) && HITOS_RACHA.includes(r.racha)) {
    lista.push({ tipo: 'racha', icono: '🔥', titulo: t('¡{n} días seguidos!', { n: r.racha }), texto: t('Tu racha sigue creciendo.') })
  }
  if (r.comparacion?.es_record) {
    lista.push({ tipo: 'racha', icono: '🏆', titulo: t('¡Nuevo récord!'), texto: t('Tu sesión más enfocada hasta hoy.') })
  }
  return lista
}
