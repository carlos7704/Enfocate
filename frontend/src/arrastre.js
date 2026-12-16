import { useEffect, useRef, useState } from 'react'
import { sfx } from './sonido.js'

// Arrastrar con física: la carta que agarras sigue al mouse con un poco de retraso (inercia),
// se inclina según la velocidad con la que la mueves y, al soltarla, cae en su lugar con un
// resorte. Si la sueltas donde no va, regresa a su sitio rebotando apenas.
//
// Los lugares donde se puede soltar llevan data-soltar="<tipo>" y data-valor="<valor>":
//   fila    → otra fila (se marca arriba o abajo según la mitad del renglón)
//   destino → un botón de la barra (otra lista, Hoy)
//   columna → una columna del tablero
// Solo se anima transform (nunca opacity), y con movimiento reducido no hay inclinación.

const UMBRAL = 6 // px que hay que mover antes de que cuente como arrastre (así el clic sigue funcionando)
const SEGUIR = 0.32 // qué tanto se acerca al mouse por fotograma (menos = más inercia)
const INCLINAR = 0.9 // grados por px/fotograma de velocidad
const MAX_GIRO = 8 // en cartas chicas; las filas anchas se inclinan menos (como algo largo y pesado)

const reducido = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function lugarEn(x, y) {
  const el = document.elementFromPoint(x, y)?.closest('[data-soltar]')
  if (!el) return null
  const tipo = el.dataset.soltar
  const r = el.getBoundingClientRect()
  return {
    tipo,
    valor: el.dataset.valor,
    lado: tipo === 'fila' || tipo === 'carta' ? (y < r.top + r.height / 2 ? 'antes' : 'despues') : null,
    el,
  }
}

function mismoLugar(a, b) {
  return a?.tipo === b?.tipo && a?.valor === b?.valor && a?.lado === b?.lado
}

export function useArrastreFisico({ alSoltar, puedeSoltar = () => true }) {
  const [id, setId] = useState(null)
  const [sobre, setSobre] = useState(null)
  const ref = useRef({})
  ref.current.alSoltar = alSoltar
  ref.current.puedeSoltar = puedeSoltar

  // Si la vista se desmonta a medio arrastre, se limpia el fantasma.
  useEffect(() => () => ref.current.limpiar?.(), [])

  function agarrar(e, item) {
    if (e.button !== 0 || e.target.closest('button, input, textarea, select, a, .casilla')) return
    const nodo = e.currentTarget
    const inicio = { x: e.clientX, y: e.clientY }
    let fantasma = null
    let raf = 0
    let lugar = null
    const fis = { x: 0, y: 0, tx: 0, ty: 0, giro: 0, dx: 0, dy: 0 }
    const base = { x: 0, y: 0 }
    let tope = MAX_GIRO
    const quieto = reducido()

    const pintar = () => {
      const antes = fis.x
      fis.x += (fis.tx - fis.x) * (quieto ? 1 : SEGUIR)
      fis.y += (fis.ty - fis.y) * (quieto ? 1 : SEGUIR)
      const vel = fis.x - antes // px por fotograma: hacia dónde y qué tan rápido la llevas
      const giro = quieto ? 0 : Math.max(-tope, Math.min(tope, vel * INCLINAR))
      fis.giro += (giro - fis.giro) * 0.2
      fantasma.style.transform = `translate3d(${fis.x - base.x}px, ${fis.y - base.y}px, 0) rotate(${fis.giro}deg) scale(1.04)`
      raf = requestAnimationFrame(pintar)
    }

    const empezar = () => {
      const r = nodo.getBoundingClientRect()
      fis.dx = inicio.x - r.left
      fis.dy = inicio.y - r.top
      tope = Math.max(2, Math.min(MAX_GIRO, 2400 / r.width))
      fis.x = fis.tx = r.left
      fis.y = fis.ty = r.top
      fantasma = nodo.cloneNode(true)
      fantasma.classList.add('arrastre-fantasma')
      fantasma.classList.remove('arrastrando', 'elegida')
      // Gira alrededor del punto donde la agarraste, como algo que cuelga de tus dedos.
      Object.assign(fantasma.style, { width: `${r.width}px`, height: "auto", transform: 'none', transformOrigin: `${fis.dx}px ${fis.dy}px` })
      // Va junto a la original para que conserve sus estilos; si algún contenedor está movido
      // (animaciones de entrada), se mide dónde queda su 0,0 y se corrige.
      nodo.parentElement.appendChild(fantasma)
      const cero = fantasma.getBoundingClientRect()
      base.x = cero.left
      base.y = cero.top
      document.body.classList.add('arrastrando-algo')
      setId(item.id)
      sfx('carta')
      raf = requestAnimationFrame(pintar)
    }

    const mover = (ev) => {
      if (!fantasma) {
        if (Math.hypot(ev.clientX - inicio.x, ev.clientY - inicio.y) < UMBRAL) return
        empezar()
      }
      fis.tx = ev.clientX - fis.dx
      fis.ty = ev.clientY - fis.dy
      let nuevo = lugarEn(ev.clientX, ev.clientY)
      const sobreSiMisma = (nuevo?.tipo === 'fila' || nuevo?.tipo === 'carta') && String(nuevo.valor) === String(item.id)
      if (nuevo && (sobreSiMisma || !ref.current.puedeSoltar(item, nuevo))) nuevo = null
      if (!mismoLugar(nuevo, lugar)) {
        lugar = nuevo
        setSobre(nuevo && { tipo: nuevo.tipo, valor: nuevo.valor, lado: nuevo.lado })
      }
    }

    // Al soltar: la carta vuela con resorte a donde va (o de regreso) y luego desaparece.
    const caer = (destino, alTerminar) => {
      cancelAnimationFrame(raf)
      const desde = { x: fis.x, y: fis.y, giro: fis.giro }
      const dur = quieto ? 0 : 320
      const t0 = performance.now()
      const resorte = (p) => 1 + 2.2 * Math.pow(p - 1, 3) + 1.2 * Math.pow(p - 1, 2) // back-out suave
      const paso = (ahora) => {
        const p = dur ? Math.min(1, (ahora - t0) / dur) : 1
        const k = resorte(p)
        const x = desde.x + (destino.x - desde.x) * k
        const y = desde.y + (destino.y - desde.y) * k
        const giro = desde.giro * (1 - p)
        const escala = 1.04 + ((destino.escala ?? 1) - 1.04) * k
        fantasma.style.transform = `translate3d(${x - base.x}px, ${y - base.y}px, 0) rotate(${giro}deg) scale(${escala})`
        if (p < 1) raf = requestAnimationFrame(paso)
        else alTerminar()
      }
      raf = requestAnimationFrame(paso)
    }

    const limpiar = () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      window.removeEventListener('pointercancel', cancelar)
      window.removeEventListener('keydown', tecla)
      fantasma?.remove()
      fantasma = null
      document.body.classList.remove('arrastrando-algo')
      setId(null)
      setSobre(null)
      ref.current.limpiar = null
    }

    // Después de arrastrar no cuenta como clic (no abre el panel).
    const sinClic = () => {
      const tragar = (ev) => {
        ev.stopPropagation()
        ev.preventDefault()
      }
      window.addEventListener('click', tragar, { capture: true, once: true })
      setTimeout(() => window.removeEventListener('click', tragar, { capture: true }), 50)
    }

    const regresar = () => {
      const r = nodo.getBoundingClientRect()
      caer({ x: r.left, y: r.top }, limpiar)
    }

    const soltar = () => {
      if (!fantasma) return limpiar()
      sinClic()
      window.removeEventListener('pointermove', mover)
      if (!lugar) return regresar()
      const r = lugar.el.getBoundingClientRect()
      const final = { tipo: lugar.tipo, valor: lugar.valor, lado: lugar.lado }
      // A un botón (otra lista, Hoy) se encoge hacia él; a una fila o columna se acomoda ahí.
      const destino =
        lugar.tipo === 'destino'
          ? { x: r.left + r.width / 2 - fis.dx * 0.4, y: r.top + r.height / 2 - fis.dy * 0.4, escala: 0.4 }
          : lugar.tipo === 'columna'
            ? { x: r.left + 8, y: Math.min(fis.y, r.bottom - 60) }
            : { x: r.left, y: final.lado === 'antes' ? r.top - 4 : r.bottom - fantasma.offsetHeight + 4 }
      caer(destino, () => {
        limpiar()
        ref.current.alSoltar(item, final)
      })
    }

    const cancelar = () => (fantasma ? regresar() : limpiar())
    const tecla = (ev) => ev.key === 'Escape' && cancelar()

    ref.current.limpiar = limpiar
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
    window.addEventListener('pointercancel', cancelar)
    window.addEventListener('keydown', tecla)
  }

  return { id, sobre, agarrar }
}
