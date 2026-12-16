import { useEffect, useState } from 'react'
import { enviar, obtener } from '../api.js'

// Python guarda qué mascotas y cosméticos son tuyos y qué traes puesto
// (ajuste "mascota" de la DB). Aquí solo se lee y se avisa a las pantallas.
const oyentes = new Set()
let actual = null
let pidiendo = null

export function recargarMascota() {
  pidiendo ??= obtener('/api/mascota')
    .then((m) => {
      actual = m
      oyentes.forEach((f) => f(m))
    })
    .catch(() => {})
    .finally(() => {
      pidiendo = null
    })
  return pidiendo
}

export async function vestirMascota(cambios) {
  const r = await enviar('/api/mascota/vestir', cambios)
  await recargarMascota()
  return r
}

export async function comprarMascota(tipo, id) {
  const r = await enviar('/api/mascota/comprar', { tipo, id })
  await recargarMascota()
  return r
}

// Frases propias: cada espacio se compra aparte y cada uno cuesta más.
export async function comprarEspacioFrase() {
  const r = await enviar('/api/mascota/frases/espacio', {})
  await recargarMascota()
  return r
}

export async function guardarFrases(frases, soloMias) {
  const r = await enviar('/api/mascota/frases', { frases, solo_mias: soloMias })
  await recargarMascota()
  return r
}

export function useMascota() {
  const [m, setM] = useState(actual)
  useEffect(() => {
    oyentes.add(setM)
    recargarMascota() // al abrir una pantalla, siempre lo más nuevo
    return () => oyentes.delete(setM)
  }, [])
  return m
}
