import { nivel } from './apariencia.js'

// Botones con resorte:
// - Los botones importantes (grandes, verdes, azules, rojos, «Empezar») se
//   inclinan un poco hacia el mouse: el lado donde está el cursor se levanta.
//   Así el botón crece bajo el cursor y nunca se le "escapa" en el borde
//   (eso hacía parpadear el hover). La salida se mide con el tamaño que tenía
//   al entrar, no con el inclinado.
// - Todos los botones, al hacer clic, se aplastan un poquito y rebotan al
//   soltarlos (rebote apenas perceptible, como las reglas de animación).
// La inclinación usa el ajuste «Movimiento de cartas»; con movimiento reducido
// no hay nada de esto.

const INCLINACION = 7 // grados máximos al 100 %
const IMPORTANTE = 'button.grande, button.primario, button.azul, button.peligro, .boton-empezar, .opcion-iniciar'
const quieto = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export function activarResorte() {
  if (quieto()) return
  const finoMouse = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches

  // ---------- inclinación ----------
  let boton = null
  let caja = null
  let meta = { x: 0, y: 0 }
  let ahora = { x: 0, y: 0 }
  let marco = 0
  const soltando = new Map() // botones que regresan a plano

  function pinta(b, v) {
    b.style.setProperty('--bx', `${v.y.toFixed(2)}deg`)
    b.style.setProperty('--by', `${v.x.toFixed(2)}deg`)
  }

  function paso() {
    marco = 0
    let sigue = false
    if (boton) {
      ahora.x += (meta.x - ahora.x) * 0.2
      ahora.y += (meta.y - ahora.y) * 0.2
      pinta(boton, ahora)
      sigue = Math.abs(meta.x - ahora.x) + Math.abs(meta.y - ahora.y) > 0.02
    }
    for (const [b, v] of soltando) {
      v.x *= 0.8
      v.y *= 0.8
      if (Math.abs(v.x) + Math.abs(v.y) < 0.03) {
        soltando.delete(b)
        b.classList.remove('resorte')
        b.style.removeProperty('--bx')
        b.style.removeProperty('--by')
      } else {
        pinta(b, v)
        sigue = true
      }
    }
    if (sigue) marco = requestAnimationFrame(paso)
  }
  const anima = () => {
    if (!marco) marco = requestAnimationFrame(paso)
  }

  function suelta() {
    if (!boton) return
    soltando.set(boton, { ...ahora })
    boton = null
    caja = null
    anima()
  }

  if (finoMouse)
    document.addEventListener('pointermove', (e) => {
      if (boton) {
        const dentro =
          !boton.disabled && boton.isConnected &&
          e.clientX >= caja.left - 2 && e.clientX <= caja.right + 2 && e.clientY >= caja.top - 2 && e.clientY <= caja.bottom + 2
        if (!dentro) suelta()
      }
      if (!boton) {
        const b = nivel('cartas') > 0 ? e.target.closest?.(IMPORTANTE) : null
        if (!b || b.disabled || b.closest('.carta')) return
        const previo = soltando.get(b)
        soltando.delete(b)
        boton = b
        ahora = previo || { x: 0, y: 0 }
        b.classList.add('resorte')
        // Se mide al entrar, todavía sin inclinar.
        const r = b.getBoundingClientRect()
        caja = { left: r.left, right: r.right, top: r.top, bottom: r.bottom }
      }
      const x = Math.min(1, Math.max(0, (e.clientX - caja.left) / (caja.right - caja.left)))
      const y = Math.min(1, Math.max(0, (e.clientY - caja.top) / (caja.bottom - caja.top)))
      const k = INCLINACION * nivel('cartas')
      // El lado del cursor se levanta hacia ti.
      meta = { x: (0.5 - x) * k, y: (y - 0.5) * k }
      anima()
    })
  document.addEventListener('scroll', suelta, true)

  // ---------- aplastar y rebotar ----------
  const animaciones = new WeakMap()
  function aplasta(b, keyframes, opciones) {
    animaciones.get(b)?.cancel()
    const a = b.animate(keyframes, { fill: 'forwards', ...opciones })
    animaciones.set(b, a)
    a.onfinish = () => {
      if (keyframes.at(-1).scale === '1 1') {
        a.cancel()
        animaciones.delete(b)
      }
    }
  }
  let presionado = null
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest?.('button')
    if (!b || b.disabled || b.closest('.carta') || e.button !== 0) return
    presionado = b
    aplasta(b, [{ scale: '1 1' }, { scale: '1.05 .9' }], { duration: 90, easing: 'cubic-bezier(.22, 1, .36, 1)' })
  })
  const rebota = () => {
    const b = presionado
    presionado = null
    if (!b) return
    aplasta(
      b,
      [{ scale: '1.05 .9' }, { scale: '.98 1.04', offset: 0.45 }, { scale: '1 1' }],
      { duration: 420, easing: 'cubic-bezier(.22, 1, .36, 1)' },
    )
  }
  document.addEventListener('pointerup', rebota)
  document.addEventListener('pointercancel', rebota)
}
