// Pixel art hecho con código: cada mascota y cada cosmético se "pinta" en una
// cuadrícula de 32 × 32 píxeles. Luego se dibuja como SVG (escala sin borrarse)
// y cada capa recibe su propio contorno oscuro, como las cartas de la app.

export const TAM = 32
export const CONTORNO = '#0a1215'

export class Lienzo {
  constructor() {
    this.px = new Map() // "x,y" -> color
  }
  pon(x, y, color) {
    if (x < -8 || y < -8 || x >= TAM + 8 || y >= TAM + 8 || !color) return
    this.px.set(`${x},${y}`, color)
  }
  quita(x, y) {
    this.px.delete(`${x},${y}`)
  }
  hay(x, y) {
    return this.px.has(`${x},${y}`)
  }
  // Rectángulo de x1..x2 y y1..y2 (incluidos).
  rect(x1, y1, x2, y2, color) {
    for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) this.pon(x, y, typeof color === 'function' ? color(x, y) : color)
  }
  // Elipse con centro (cx, cy). `pinta(nx, ny, x, y)` recibe la posición normalizada (-1..1).
  elipse(cx, cy, rx, ry, pinta) {
    for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
      for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
        const nx = (x + 0.5 - cx) / rx
        const ny = (y + 0.5 - cy) / ry
        if (nx * nx + ny * ny <= 1) this.pon(x, y, typeof pinta === 'function' ? pinta(nx, ny, x, y) : pinta)
      }
    }
  }
  // Triángulo con esquinas en coordenadas libres.
  triangulo(a, b, c, pinta) {
    const minX = Math.floor(Math.min(a[0], b[0], c[0]))
    const maxX = Math.ceil(Math.max(a[0], b[0], c[0]))
    const minY = Math.floor(Math.min(a[1], b[1], c[1]))
    const maxY = Math.ceil(Math.max(a[1], b[1], c[1]))
    const lado = (p, q, r) => (p[0] - r[0]) * (q[1] - r[1]) - (q[0] - r[0]) * (p[1] - r[1])
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const p = [x + 0.5, y + 0.5]
        const d1 = lado(p, a, b)
        const d2 = lado(p, b, c)
        const d3 = lado(p, c, a)
        const neg = d1 < 0 || d2 < 0 || d3 < 0
        const pos = d1 > 0 || d2 > 0 || d3 > 0
        if (!(neg && pos)) this.pon(x, y, typeof pinta === 'function' ? pinta(x, y) : pinta)
      }
    }
  }
  // Copia simétrica: lo que está a la izquierda de x = 16 se repite a la derecha.
  espejo(desde = 0, hasta = 15) {
    for (const [k, c] of [...this.px]) {
      const [x, y] = k.split(',').map(Number)
      if (x >= desde && x <= hasta) this.pon(TAM - 1 - x, y, c)
    }
  }
  movido(dx, dy) {
    const otro = new Lienzo()
    for (const [k, c] of this.px) {
      const [x, y] = k.split(',').map(Number)
      otro.pon(x + dx, y + dy, c)
    }
    return otro
  }
}

// Sombreado de "bolita": luz arriba a la izquierda, sombra abajo a la derecha.
export function bolita([claro, base, oscuro], brillo = '#ffffff') {
  return (nx, ny) => {
    const d = (nx + 0.42) ** 2 + (ny + 0.5) ** 2
    if (d < 0.035) return brillo
    if (nx + ny * 1.1 > 0.85 || ny > 0.78) return oscuro
    if (nx + ny < -0.75) return claro
    return base
  }
}

// El contorno: cada píxel vacío que toca (arriba, abajo o a los lados) uno lleno.
export function contorno(lienzo) {
  const borde = new Lienzo()
  for (const k of lienzo.px.keys()) {
    const [x, y] = k.split(',').map(Number)
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!lienzo.hay(x + dx, y + dy)) borde.pon(x + dx, y + dy, CONTORNO)
    }
  }
  return borde
}

// Convierte el lienzo en rectángulos (une píxeles seguidos del mismo color en una fila).
export function aRects(lienzo) {
  const filas = new Map()
  for (const [k, c] of lienzo.px) {
    const [x, y] = k.split(',').map(Number)
    if (!filas.has(y)) filas.set(y, [])
    filas.get(y).push([x, c])
  }
  const rects = []
  for (const [y, fila] of filas) {
    fila.sort((a, b) => a[0] - b[0])
    let inicio = fila[0]
    let largo = 1
    for (let i = 1; i <= fila.length; i++) {
      const p = fila[i]
      if (p && p[0] === inicio[0] + largo && p[1] === inicio[1]) {
        largo++
      } else {
        rects.push({ x: inicio[0], y, w: largo, c: inicio[1] })
        inicio = p
        largo = 1
      }
    }
  }
  return rects
}

// ---- Colores: a partir de un color base saca su versión clara y oscura (para los temas).
function aRgb(hex) {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
function aHex([r, g, b]) {
  return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')
}
export function mezcla(a, b, t) {
  const x = aRgb(a)
  const y = aRgb(b)
  return aHex(x.map((v, i) => v + (y[i] - v) * t))
}
export function tono(base) {
  // Claro: hacia un blanco cálido. Oscuro: hacia un azul muy oscuro (las sombras de la app).
  return [mezcla(base, '#fff6e0', 0.38), base, mezcla(base, '#101830', 0.34)]
}
