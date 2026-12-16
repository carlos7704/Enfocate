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
//
// Mientras arrastras, las demás filas o cartas se hacen a un lado para abrir el hueco donde
// caería (y el hueco viaja con el mouse, también a otra columna del tablero).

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

// FLIP: cada elemento empieza donde se veía ("antes", por data-valor) y se desliza a su lugar.
const DESLIZAR = 'transform .34s cubic-bezier(.22, 1, .36, 1)'
function deslizar(elementos, antes) {
  const mover = []
  for (const el of elementos) {
    if (el.classList.contains('arrastre-fantasma')) continue
    const a = antes.get(el.dataset.valor)
    if (!a) continue
    const r = el.getBoundingClientRect()
    const dx = a.x - r.left
    const dy = a.y - r.top
    if (Math.abs(dx) + Math.abs(dy) < 1) continue
    el.style.transition = 'none'
    el.style.transform = `translate(${dx}px, ${dy}px)`
    mover.push(el)
  }
  if (!mover.length) return
  void document.body.offsetWidth
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      for (const el of mover) {
        el.style.transition = DESLIZAR
        el.style.transform = ''
      }
      setTimeout(() => mover.forEach((el) => (el.style.transition = '')), 400)
    }),
  )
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
    // Para el hueco: grupos de hermanos (filas de la lista, cartas de cada columna) medidos al empezar.
    let grupos = []
    let origen = null
    let alto = 0
    let hueco = null // { grupo, ins, top, left }

    const medirGrupos = () => {
      const tipo = nodo.dataset.soltar
      const porPadre = new Map()
      for (const el of document.querySelectorAll(`[data-soltar="${tipo}"]`)) {
        if (el.classList.contains('arrastre-fantasma')) continue
        if (!porPadre.has(el.parentElement)) porPadre.set(el.parentElement, [])
        porPadre.get(el.parentElement).push({ el, r: el.getBoundingClientRect() })
      }
      // Columnas vacías del tablero: también pueden abrir hueco.
      for (const col of document.querySelectorAll('[data-soltar="columna"]')) {
        const ul = col.querySelector('ul')
        if (tipo === 'carta' && ul && !porPadre.has(ul)) porPadre.set(ul, [])
      }
      grupos = [...porPadre.entries()].map(([padre, items]) => ({ padre, items }))
      for (const g of grupos) for (const it of g.items) it.el.style.animation = 'none'
      origen = grupos.find((g) => g.padre === nodo.parentElement)
      const yo = origen.items.findIndex((x) => x.el === nodo)
      const sig = origen.items[yo + 1] || origen.items[yo - 1]
      const r = origen.items[yo].r
      const espacio = sig ? (sig.r.top > r.top ? sig.r.top - r.bottom : r.top - sig.r.bottom) : 8
      alto = r.height + Math.max(0, Math.min(24, espacio))
      origen.yo = yo
    }

    // ¿En qué grupo está el mouse y en qué posición caería? (con las medidas del principio,
    // así lo que se mueve no cambia la respuesta y no tiembla).
    const calcularHueco = (x, y) => {
      for (const g of grupos) {
        const rp = g.padre.getBoundingClientRect()
        const columna = g.padre.closest('[data-soltar="columna"]')?.getBoundingClientRect()
        const area = columna || rp
        if (x < area.left || x > area.right || y < area.top - 24 || y > Math.max(area.bottom, rp.bottom) + 24) continue
        const otros = g.items.filter((it) => it.el !== nodo)
        const tope = (it) => it.r.top - (g === origen && g.items.indexOf(it) > origen.yo ? alto : 0)
        let ins = 0
        for (const it of otros) if (y > tope(it) + it.r.height / 2) ins += 1
        const top = ins < otros.length ? tope(otros[ins]) : otros.length ? tope(otros.at(-1)) + alto : g === origen ? origen.items[origen.yo].r.top : rp.top
        const left = g.items[0] ? g.items[0].r.left : rp.left
        return { grupo: g, ins, otros, top, left }
      }
      return null
    }

    const moverHermanos = (h) => {
      for (const g of grupos) {
        const otros = g.items.filter((it) => it.el !== nodo)
        otros.forEach((it, i) => {
          let dy = 0
          if (h && g === origen && g.items.indexOf(it) > origen.yo) dy -= alto
          if (h && g === h.grupo && i >= h.ins) dy += alto
          it.dy = dy
          it.el.style.transform = dy ? `translateY(${dy}px)` : ''
        })
      }
      // La columna que recibe crece lo de una carta para que nada se salga de ella.
      for (const g of grupos) g.padre.style.paddingBottom = h && g === h.grupo && g !== origen ? `${alto}px` : ''
      const yo = origen.items[origen.yo]
      // El hueco punteado (la fila original) viaja a donde caería.
      yo.dx = h ? h.left - yo.r.left : 0
      yo.dy = h ? h.top - yo.r.top : 0
      yo.el.style.transform = h ? `translate(${yo.dx}px, ${yo.dy}px)` : ''
    }
    const quitarHermanos = () => {
      for (const g of grupos) g.padre.style.paddingBottom = ''
      for (const g of grupos) for (const it of g.items) {
        it.el.style.transition = 'none'
        it.el.style.transform = ''
      }
      requestAnimationFrame(() => grupos.forEach((g) => g.items.forEach((it) => (it.el.style.transition = ''))))
    }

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
      // Primero se cierran los detalles abiertos (sin animar) y luego se mide, así las medidas son las reales.
      document.body.classList.add('arrastrando-algo')
      medirGrupos()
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
      let h = nuevo?.tipo === 'destino' ? null : calcularHueco(ev.clientX, ev.clientY)
      if (h) {
        const { otros, ins, grupo } = h
        if (grupo === origen && ins === origen.yo) nuevo = null // en su mismo lugar
        else if (otros.length) {
          const el = otros[Math.min(ins, otros.length - 1)].el
          nuevo = { tipo: el.dataset.soltar, valor: el.dataset.valor, lado: ins < otros.length ? 'antes' : 'despues', el }
        } else {
          const col = grupo.padre.closest('[data-soltar="columna"]')
          nuevo = col ? { tipo: 'columna', valor: col.dataset.valor, lado: null, el: col } : null
        }
        if (nuevo && !ref.current.puedeSoltar(item, nuevo)) (nuevo = null), (h = null)
      } else {
        const sobreSiMisma = (nuevo?.tipo === 'fila' || nuevo?.tipo === 'carta') && String(nuevo.valor) === String(item.id)
        if (nuevo && (sobreSiMisma || !ref.current.puedeSoltar(item, nuevo))) nuevo = null
      }
      if ((h?.grupo !== hueco?.grupo || h?.ins !== hueco?.ins) && !quieto) {
        if (h && hueco) sfx('deslizar', 0.3)
        hueco = h
        moverHermanos(h)
      }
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
      quitarHermanos()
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
      hueco = null
      moverHermanos(null)
      const r = origen?.items[origen.yo].r || nodo.getBoundingClientRect()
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
      const destino = hueco
        ? { x: hueco.left, y: hueco.top }
        : lugar.tipo === 'destino'
          ? { x: r.left + r.width / 2 - fis.dx * 0.4, y: r.top + r.height / 2 - fis.dy * 0.4, escala: 0.4 }
          : lugar.tipo === 'columna'
            ? { x: r.left + 8, y: Math.min(fis.y, r.bottom - 60) }
            : { x: r.left, y: final.lado === 'antes' ? r.top - 4 : r.bottom - fantasma.offsetHeight + 4 }
      caer(destino, () => {
        if (!hueco) {
          // A otra lista o a Hoy: las filas que quedan suben deslizándose a ocupar su lugar.
          const tipo = nodo.dataset.soltar
          const antes = new Map()
          for (const g of grupos) for (const it of g.items) antes.set(it.el.dataset.valor, { x: it.r.left, y: it.r.top })
          const padres = [...new Set(grupos.map((g) => g.padre))]
          limpiar()
          let listo = false
          const reacomodar = () => {
            if (listo) return
            listo = true
            obs.disconnect()
            const todos = document.querySelectorAll(`[data-soltar="${tipo}"]`)
            todos.forEach((el) => (el.style.animation = 'none'))
            deslizar(todos, antes)
          }
          const obs = new MutationObserver(reacomodar)
          padres.forEach((p) => obs.observe(p, { childList: true }))
          Promise.resolve(ref.current.alSoltar(item, final)).finally(() => setTimeout(() => (listo || obs.disconnect(), (listo = true)), 1500))
          return
        }
        // La carta se queda donde cayó y el hueco abierto hasta que la lista se reacomoda de verdad;
        // entonces cada fila se desliza de donde se veía a su lugar nuevo (FLIP), sin saltos.
        const padres = [...new Set(grupos.map((g) => g.padre))]
        let listo = false
        const terminar = () => {
          if (listo) return
          listo = true
          observador.disconnect()
          clearTimeout(reserva)
          const tipo = nodo.dataset.soltar
          const clave = (el) => el.dataset.valor
          const antes = new Map()
          for (const g of grupos) for (const it of g.items) antes.set(clave(it.el), { x: it.r.left + (it.dx || 0), y: it.r.top + (it.dy || 0) })
          antes.set(String(item.id), { x: hueco.left, y: hueco.top })
          const todos = document.querySelectorAll(`[data-soltar="${tipo}"]`)
          // Al reacomodarse, el navegador volvería a correr la animación de entrada de cada fila
          // (por eso "aparecían de la nada"): ya están en pantalla, así que se apaga.
          todos.forEach((el) => (el.style.animation = 'none'))
          limpiar()
          deslizar(todos, antes)
        }
        const observador = new MutationObserver(terminar)
        padres.forEach((p) => observador.observe(p, { childList: true }))
        const reserva = setTimeout(terminar, 2500)
        // Si no cambió nada (o ya respondió el servidor), se termina en el siguiente cuadro.
        Promise.resolve(ref.current.alSoltar(item, final))
          .catch(() => {})
          .finally(() => setTimeout(() => requestAnimationFrame(terminar), 30))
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
