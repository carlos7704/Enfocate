import { useEffect, useState } from 'react'
import { permite } from '../apariencia.js'

// Mascota que reacciona: sus ojos siguen al cursor, parpadea de vez en cuando,
// mira el botón importante que tienes debajo del mouse y, si se lo pides
// (dormir), se duerme cuando dejas el mouse quieto un rato.
// Un solo oyente del mouse para todas las mascotas de la pantalla.

const IMPORTANTE = 'button.grande, button.primario, button.azul, .boton-empezar, .opcion-iniciar'
const SUENO_MS = 12000

let raton = null
let ultimoMovimiento = performance.now()
let botonMirado = null
let escuchando = false

function escuchar() {
  if (escuchando) return
  escuchando = true
  document.addEventListener('pointermove', (e) => {
    raton = { x: e.clientX, y: e.clientY }
    ultimoMovimiento = performance.now()
  })
  document.addEventListener('pointerover', (e) => {
    const b = e.target.closest?.(IMPORTANTE)
    botonMirado = b && !b.disabled ? b : null
  })
  document.addEventListener('keydown', () => (ultimoMovimiento = performance.now()))
}

const quieto = () => !permite('mascota_viva')

export function useMirada(ref, { activa = true, dormir = false } = {}) {
  const [cara, setCara] = useState({ dx: 0, dy: 0, cerrado: false, dormido: false })
  useEffect(() => {
    if (!activa) return
    escuchar()
    const sinMovimiento = quieto()
    let parpadeo = 0
    let proximo = performance.now() + 2000 + Math.random() * 3000
    const vigia = setInterval(() => {
      const el = ref.current
      if (!el || document.hidden) return
      const ahora = performance.now()
      const dormido = dormir && ahora - ultimoMovimiento > SUENO_MS
      let dx = 0
      let dy = 0
      if (!sinMovimiento) {
        const r = el.getBoundingClientRect()
        const cx = r.left + r.width / 2
        const cy = r.top + r.height * 0.45
        let objetivo = raton
        if (botonMirado?.isConnected) {
          const b = botonMirado.getBoundingClientRect()
          objetivo = { x: b.left + b.width / 2, y: b.top + b.height / 2 }
        }
        if (objetivo) {
          const ax = objetivo.x - cx
          const ay = objetivo.y - cy
          if (Math.abs(ax) > Math.max(24, r.width * 0.3)) dx = Math.sign(ax)
          if (Math.abs(ay) > Math.max(40, r.height * 0.5)) dy = Math.sign(ay)
        }
        if (ahora > proximo) {
          parpadeo = ahora
          // A veces un doble parpadeo, como de verdad.
          proximo = ahora + (Math.random() < 0.2 ? 260 : 2500 + Math.random() * 3500)
        }
      }
      const cerrado = dormido || ahora - parpadeo < 140
      setCara((c) =>
        c.dx === dx && c.dy === dy && c.cerrado === cerrado && c.dormido === dormido ? c : { dx, dy, cerrado, dormido },
      )
    }, 70)
    return () => clearInterval(vigia)
  }, [activa, dormir, ref])
  return cara
}
