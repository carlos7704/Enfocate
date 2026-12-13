// Pantalla curva (barrel distortion), como una tele vieja: el centro se ve un poco
// más grande y las orillas se doblan hacia adentro.
//
// Cómo funciona:
// - Toda la app vive dentro de #pantalla. Un filtro SVG (feDisplacementMap) mueve
//   cada pixel según un "mapa" que se dibuja una sola vez por tamaño de ventana.
//   La intensidad solo cambia el número `scale` del filtro: mover el deslizador no
//   vuelve a dibujar nada (así no parpadea).
// - El navegador decide los clics con las posiciones SIN curvar. Por eso, con la
//   curva encendida, se esconde el cursor normal y se dibuja uno propio DENTRO de la
//   pantalla curva: se dobla igual que todo lo demás y siempre queda encima de lo
//   que de verdad vas a tocar.

const NS = 'http://www.w3.org/2000/svg'
const CURVA_MAXIMA = 0.16 // con el deslizador en 100 %
const RESOLUCION_MAPA = 4 // el mapa se dibuja a 1/4 del tamaño y el filtro lo suaviza

let nivelActual = 0
let filtro = null
let imagenMapa = null
let desplazamiento = null
let cursor = null
let tamanoMapa = ''

// Mapa de desplazamiento: rojo = cuánto se mueve en x, verde = cuánto en y (0.5 = nada).
// Para el pixel en c (de -1 a 1) se toma el color de c·(1 + k·|c|²)/(1 + k): las
// orillas del centro quedan fijas, el centro crece y las esquinas se recortan.
// El desplazamiento es k/(1+k)·c·(|c|² − 1); su forma no depende de k, así que se
// dibuja una vez y la intensidad va en `scale`.
function dibujarMapa(ancho, alto) {
  const w = Math.max(2, Math.round(ancho / RESOLUCION_MAPA))
  const h = Math.max(2, Math.round(alto / RESOLUCION_MAPA))
  const lienzo = document.createElement('canvas')
  lienzo.width = w
  lienzo.height = h
  const ctx = lienzo.getContext('2d')
  const datos = ctx.createImageData(w, h)
  const mayor = Math.max(ancho, alto)
  const fx = ancho / mayor
  const fy = alto / mayor
  for (let j = 0; j < h; j++) {
    const cy = ((j + 0.5) / h) * 2 - 1
    for (let i = 0; i < w; i++) {
      const cx = ((i + 0.5) / w) * 2 - 1
      const f = cx * cx + cy * cy - 1
      const p = (j * w + i) * 4
      // En pixeles: dx = k/(1+k)·cx·f·ancho/2. Con scale = mayor·k/(1+k), el color es
      // 0.5 + dx/scale = 0.5 + 0.5·cx·f·(ancho/mayor); |cx·f| ≤ 1, así que cabe en 0..255.
      datos.data[p] = Math.round(255 * (0.5 + 0.5 * cx * f * fx))
      datos.data[p + 1] = Math.round(255 * (0.5 + 0.5 * cy * f * fy))
      datos.data[p + 2] = 128
      datos.data[p + 3] = 255
    }
  }
  ctx.putImageData(datos, 0, 0)
  return lienzo.toDataURL('image/png')
}

function crearFiltro() {
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'
  filtro = document.createElementNS(NS, 'filter')
  filtro.id = 'filtro-barril'
  filtro.setAttribute('filterUnits', 'userSpaceOnUse')
  filtro.setAttribute('primitiveUnits', 'userSpaceOnUse')
  filtro.setAttribute('color-interpolation-filters', 'sRGB') // si no, el mapa se lee con otra curva de color
  filtro.setAttribute('x', '0')
  filtro.setAttribute('y', '0')
  imagenMapa = document.createElementNS(NS, 'feImage')
  imagenMapa.setAttribute('x', '0')
  imagenMapa.setAttribute('y', '0')
  imagenMapa.setAttribute('preserveAspectRatio', 'none')
  imagenMapa.setAttribute('result', 'mapa')
  desplazamiento = document.createElementNS(NS, 'feDisplacementMap')
  desplazamiento.setAttribute('in', 'SourceGraphic')
  desplazamiento.setAttribute('in2', 'mapa')
  desplazamiento.setAttribute('xChannelSelector', 'R')
  desplazamiento.setAttribute('yChannelSelector', 'G')
  filtro.append(imagenMapa, desplazamiento)
  svg.append(filtro)
  document.body.append(svg)
}

function ajustarTamano() {
  const ancho = window.innerWidth
  const alto = window.innerHeight
  const clave = `${ancho}x${alto}`
  if (clave === tamanoMapa) return
  tamanoMapa = clave
  for (const el of [filtro, imagenMapa]) {
    el.setAttribute('width', String(ancho))
    el.setAttribute('height', String(alto))
  }
  imagenMapa.setAttribute('href', dibujarMapa(ancho, alto))
  ponerEscala()
}

function ponerEscala() {
  const k = CURVA_MAXIMA * nivelActual
  const mayor = Math.max(window.innerWidth, window.innerHeight)
  desplazamiento?.setAttribute('scale', ((mayor * k) / (1 + k)).toFixed(2))
}

// ---------- Cursor propio (solo con la curva encendida) ----------

const SELECTOR_MANO = 'button, a[href], select, summary, label, [role="button"], input[type="range"], input[type="checkbox"], input[type="radio"], input[type="file"], .carta'
const SELECTOR_TEXTO = 'input:not([type]), input[type="text"], input[type="number"], input[type="search"], textarea, [contenteditable="true"]'

function crearCursor(pantalla) {
  cursor = document.createElement('div')
  cursor.id = 'cursor-crt'
  cursor.setAttribute('aria-hidden', 'true')
  pantalla.append(cursor)
  let visible = false
  const mover = (e) => {
    if (!nivelActual || e.pointerType === 'touch') return
    cursor.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`
    if (!visible) {
      visible = true
      cursor.classList.add('visible')
    }
  }
  window.addEventListener('pointermove', mover, { passive: true })
  window.addEventListener('pointerdown', mover, { passive: true })
  document.addEventListener('pointerover', (e) => {
    const t = e.target instanceof Element ? e.target : null
    const deshabilitado = t?.closest('button:disabled, input:disabled, select:disabled')
    const forma = !t || deshabilitado ? 'flecha' : t.closest(SELECTOR_TEXTO) ? 'texto' : t.closest(SELECTOR_MANO) ? 'mano' : 'flecha'
    if (cursor.dataset.forma !== forma) cursor.dataset.forma = forma
  })
  document.documentElement.addEventListener('pointerleave', () => {
    visible = false
    cursor.classList.remove('visible')
  })
}

// ---------- Uso ----------

export function iniciarBarril() {
  const pantalla = document.getElementById('pantalla')
  if (!pantalla || filtro) return
  crearFiltro()
  crearCursor(pantalla)
  let espera = null
  window.addEventListener('resize', () => {
    clearTimeout(espera)
    espera = setTimeout(() => nivelActual && ajustarTamano(), 150)
  })
}

// nivel de 0 a 1 (0 = apagado: sin filtro ni cursor propio).
export function fijarBarril(nivel) {
  nivelActual = Math.max(0, nivel || 0)
  const pantalla = document.getElementById('pantalla')
  if (!pantalla || !filtro) return
  if (nivelActual > 0) {
    ajustarTamano()
    ponerEscala()
  }
  pantalla.classList.toggle('curva', nivelActual > 0)
  document.documentElement.classList.toggle('con-curva', nivelActual > 0)
}
