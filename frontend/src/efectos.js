// Efectos visuales de juego: partículas, textos flotantes, sacudidas y destellos.
// Se dibujan encima de todo con elementos temporales que se borran solos.
import { sfx } from './sonido.js'
import { llenarPixel } from './pixel.jsx'
import { llenarOndula } from './Ondula.jsx'
import { nivel } from './apariencia.js'

const sinMovimiento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function capa() {
  let c = document.getElementById('capa-efectos')
  if (!c) {
    c = document.createElement('div')
    c.id = 'capa-efectos'
    // Dentro de #pantalla, para que se curve igual que la app (ver barril.js).
    ;(document.getElementById('pantalla') || document.body).appendChild(c)
  }
  return c
}

function centro(elemento) {
  if (!elemento) return { x: window.innerWidth / 2, y: window.innerHeight / 2 }
  const r = elemento.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}

// Lluvia de partículas (por defecto monedas) que salen desde un elemento o un punto.
export function estallido(origen, { simbolo = '🪙', cantidad = 14 } = {}) {
  cantidad = Math.round(cantidad * nivel('particulas'))
  if (sinMovimiento() || cantidad <= 0) return
  const { x, y } = origen instanceof Element ? centro(origen) : origen || centro()
  const c = capa()
  for (let i = 0; i < cantidad; i++) {
    const p = document.createElement('span')
    p.className = 'particula'
    p.textContent = simbolo
    const angulo = Math.random() * Math.PI * 2
    const distancia = 60 + Math.random() * 110
    p.style.left = `${x}px`
    p.style.top = `${y}px`
    p.style.setProperty('--dx', `${Math.cos(angulo) * distancia}px`)
    p.style.setProperty('--dy', `${Math.sin(angulo) * distancia - 40}px`)
    p.style.setProperty('--giro', `${Math.random() * 720 - 360}deg`)
    p.style.animationDelay = `${Math.random() * 80}ms`
    c.appendChild(p)
    setTimeout(() => p.remove(), 1100)
  }
}

// Texto que sube y desaparece, como "+5" o "COMBO x1.5".
export function textoFlotante(origen, texto, tipo = 'bueno') {
  const { x, y } = origen instanceof Element ? centro(origen) : origen || centro()
  const t = document.createElement('span')
  t.className = `texto-flotante ${tipo}`
  llenarPixel(t, texto)
  t.style.left = `${x}px`
  t.style.top = `${y}px`
  capa().appendChild(t)
  setTimeout(() => t.remove(), 1300)
}

// Un letrero grande en medio de la pantalla ("¡NIVEL 3!", "MISIÓN INICIADA").
export function letrero(texto, tipo = 'bueno') {
  const l = document.createElement('div')
  l.className = `letrero ${tipo}`
  llenarOndula(l, texto)
  capa().appendChild(l)
  setTimeout(() => l.remove(), 1800)
}

export function sacudir(intensidad = 'fuerte') {
  if (sinMovimiento() || nivel('sacudidas') <= 0) return
  const app = document.querySelector('main')
  if (!app) return
  app.classList.remove('sacudida', 'sacudida-suave')
  void app.offsetWidth // reinicia la animación
  app.classList.add(intensidad === 'suave' ? 'sacudida-suave' : 'sacudida')
}

export function destello(tipo = 'malo') {
  const d = document.createElement('div')
  d.className = `destello ${tipo}`
  capa().appendChild(d)
  setTimeout(() => d.remove(), 600)
}

// Sonido y reacción para todos los botones y campos, sin tocar cada pantalla:
// - pasar el mouse: "tic" suave
// - clic: sonido del botón (data-sfx="..." para uno especial)
// - clic en un botón deshabilitado: sonido de error y el botón tiembla
export function activarRespuestasGlobales() {
  let ultimoHover = null
  document.addEventListener('pointerover', (e) => {
    const boton = e.target.closest?.('button, .seleccionable')
    if (boton && boton !== ultimoHover && !boton.disabled) sfx('hover')
    ultimoHover = boton
  })
  document.addEventListener('pointerdown', (e) => {
    const boton = e.target.closest?.('button, .seleccionable')
    if (!boton) return
    if (boton.disabled) {
      sfx('error')
      boton.classList.remove('negado')
      void boton.offsetWidth
      boton.classList.add('negado')
      return
    }
    const nombre = boton.dataset.sfx || 'click'
    if (nombre !== 'ninguno') sfx(nombre)
  })
  document.addEventListener('keydown', (e) => {
    if (e.target.matches?.('input, textarea') && e.key.length === 1) sfx('escribir')
    else if (e.target.matches?.('input, textarea') && e.key === 'Backspace') sfx('borrar')
  })
  document.addEventListener('focusin', (e) => {
    if (e.target.matches?.('input:not([type=range]), select, textarea')) sfx('enfoque')
  })
  // Deslizadores: un "tic" que sube de tono con el valor (sin saturar).
  let ultimoTic = 0
  document.addEventListener('input', (e) => {
    const r = e.target
    if (!r.matches?.('input[type=range]')) return
    const ahora = performance.now()
    if (ahora - ultimoTic < 45) return
    ultimoTic = ahora
    const min = Number(r.min || 0)
    const max = Number(r.max || 100)
    sfx('deslizar', (Number(r.value) - min) / (max - min || 1))
  })
  document.addEventListener('change', (e) => {
    if (e.target.matches?.('select')) sfx('tab')
  })
  // Ventanas y avisos que aparecen: suenan solos, sin tocar cada pantalla.
  new MutationObserver((cambios) => {
    for (const c of cambios) {
      for (const n of c.addedNodes) {
        if (!(n instanceof Element)) continue
        if (n.matches('.modal-fondo') || n.querySelector?.('.modal')) sfx('abrir')
        else if (n.matches('.aviso-bueno, .aviso-info')) sfx('aviso')
      }
      for (const n of c.removedNodes) {
        if (n instanceof Element && n.matches('.modal-fondo')) sfx('cerrar')
      }
    }
  }).observe(document.body, { childList: true, subtree: true })
}

// Confeti que cae desde arriba (para subir de nivel o logros grandes).
export function confeti(cantidad = 90) {
  cantidad = Math.round(cantidad * nivel('particulas'))
  if (sinMovimiento() || cantidad <= 0) return
  const c = capa()
  const colores = ['#fdb53a', '#2c9df0', '#f2574b', '#43c28e', '#b77cf2', '#ffffff']
  for (let i = 0; i < cantidad; i++) {
    const p = document.createElement('span')
    p.className = 'confeti'
    p.style.left = `${Math.random() * 100}vw`
    p.style.background = colores[i % colores.length]
    p.style.setProperty('--x', `${Math.random() * 200 - 100}px`)
    p.style.setProperty('--giro', `${Math.random() * 1080 - 540}deg`)
    p.style.animationDuration = `${1.6 + Math.random() * 1.4}s`
    p.style.animationDelay = `${Math.random() * 0.4}s`
    p.style.width = `${6 + Math.random() * 6}px`
    p.style.height = `${8 + Math.random() * 8}px`
    c.appendChild(p)
    setTimeout(() => p.remove(), 3500)
  }
}

// Celebración al terminar un pendiente: onda expansiva, chispas de colores,
// un texto que salta y, si era el último de la lista, confeti y letrero.
// "combo" sube si terminas varias tareas seguidas (1, 2, 3...).
const FRASES = ['¡HECHO!', '¡LISTO!', '¡ESO!', '¡BIEN!', '¡FUERA!', '¡TACHADO!']
const COLORES_CHISPA = ['#43c28e', '#fdb53a', '#2c9df0', '#b77cf2', '#ffffff']
export function celebrarTarea(casilla, { combo = 1, listaCompleta = false } = {}) {
  const { x, y } = centro(casilla)
  const c = capa()
  if (!sinMovimiento()) {
    for (let k = 0; k < 2; k++) {
      const o = document.createElement('span')
      o.className = 'onda-tarea'
      o.style.left = `${x}px`
      o.style.top = `${y}px`
      o.style.animationDelay = `${k * 110}ms`
      c.appendChild(o)
      setTimeout(() => o.remove(), 900)
    }
    const cantidad = Math.round(Math.min(34, 16 + combo * 5) * nivel('particulas'))
    for (let i = 0; i < cantidad; i++) {
      const p = document.createElement('span')
      p.className = 'chispa'
      const angulo = (i / cantidad) * Math.PI * 2 + Math.random() * 0.4
      const distancia = 50 + Math.random() * (70 + combo * 15)
      p.style.left = `${x}px`
      p.style.top = `${y}px`
      p.style.background = COLORES_CHISPA[i % COLORES_CHISPA.length]
      p.style.setProperty('--dx', `${Math.cos(angulo) * distancia}px`)
      p.style.setProperty('--dy', `${Math.sin(angulo) * distancia}px`)
      p.style.setProperty('--tam', `${5 + Math.random() * 5}px`)
      c.appendChild(p)
      setTimeout(() => p.remove(), 900)
    }
  }
  const frase = FRASES[Math.floor(Math.random() * FRASES.length)]
  textoFlotante({ x: x + 60, y: y - 30 }, combo > 1 ? `${frase} x${combo}` : frase, 'exito')
  if (listaCompleta) {
    setTimeout(() => {
      confeti(130)
      letrero('¡LISTA COMPLETA!')
    }, 350)
  }
}
