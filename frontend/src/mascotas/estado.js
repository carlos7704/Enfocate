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

export function useMascota() {
  const [m, setM] = useState(actual)
  useEffect(() => {
    oyentes.add(setM)
    recargarMascota() // al abrir una pantalla, siempre lo más nuevo
    return () => oyentes.delete(setM)
  }, [])
  return m
}
