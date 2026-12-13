import { sfx } from './sonido.js'
import { nivel } from './apariencia.js'

// Cartas que se inclinan hacia el mouse y tienen un brillo que lo sigue.
// Funciona con cualquier elemento que tenga la clase "carta": no hay que tocar
// cada pantalla. Solo con mouse (en pantallas táctiles no se inclinan).

const INCLINACION = 9 // grados máximos (al 100 % del ajuste "Movimiento de cartas")

export function activarCartas() {
  const finoMouse = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches
  const quieto = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (!finoMouse || quieto) return

  let actual = null
  let marco = 0
  let ultimo = null

  function soltar(carta) {
    carta.classList.remove('inclinada')
    carta.style.removeProperty('--rx')
    carta.style.removeProperty('--ry')
  }

  function aplicar() {
    marco = 0
    if (!actual || !ultimo) return
    const r = actual.getBoundingClientRect()
    const x = Math.min(1, Math.max(0, (ultimo.clientX - r.left) / r.width))
    const y = Math.min(1, Math.max(0, (ultimo.clientY - r.top) / r.height))
    actual.style.setProperty('--rx', `${((0.5 - y) * INCLINACION * nivel('cartas')).toFixed(2)}deg`)
    actual.style.setProperty('--ry', `${((x - 0.5) * INCLINACION * nivel('cartas')).toFixed(2)}deg`)
    actual.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`)
    actual.style.setProperty('--my', `${(y * 100).toFixed(1)}%`)
  }

  document.addEventListener('pointermove', (e) => {
    const carta = nivel('cartas') > 0 ? e.target.closest?.('.carta') : null
    if (carta !== actual) {
      if (actual) soltar(actual)
      actual = carta
      if (carta) {
        carta.classList.add('inclinada')
        sfx('carta')
      }
    }
    ultimo = e
    if (actual && !marco) marco = requestAnimationFrame(aplicar)
  })
  document.addEventListener('pointerleave', () => {
    if (actual) soltar(actual)
    actual = null
  })
}
