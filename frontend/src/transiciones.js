import { flushSync } from 'react-dom'

// Cambia de pantalla con un fundido suave (View Transitions del navegador).
// El navegador toma una foto de la pantalla vieja y la mezcla con la nueva, así
// nunca queda un cuadro vacío entre las dos (eso se veía como parpadeo).
// Si el navegador no lo soporta o pediste menos movimiento, cambia directo.
let enCurso = null

export function conTransicion(cambio) {
  const quieto = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (!document.startViewTransition || quieto || document.hidden) {
    cambio()
    return
  }
  // Si llega otro cambio a media transición, se salta la animación de la anterior.
  enCurso?.skipTransition?.()
  enCurso = document.startViewTransition(() => flushSync(cambio))
  const actual = enCurso
  // Una transición saltada rechaza sus promesas: no es un error.
  actual.ready.catch(() => {})
  actual.finished.catch(() => {}).finally(() => {
    if (enCurso === actual) enCurso = null
  })
}
