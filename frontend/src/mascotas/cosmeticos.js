import { Lienzo, bolita } from './pixel.js'

// Cada cosmético se dibuja UNA sola vez, tomando como referencia el punto (16, 20).
// Al ponérselo a una mascota, se mueve completo hasta su punto de anclaje.
// Los lentes además reciben `sep` (qué tan separados tiene los ojos esa mascota)
// para poner cada vidrio justo sobre cada ojo: por eso le quedan bien a todas.

export const REF = { x: 16, y: 20 }

// Orden fijo de capas (de atrás hacia adelante). Una ranura por tipo.
export const RANURAS = [
  { id: 'cuello', nombre: 'Cuello' },
  { id: 'ojos', nombre: 'Lentes' },
  { id: 'cabeza', nombre: 'Sombrero' },
]

function birrete() {
  const l = new Lienzo()
  l.rect(11, 16, 20, 20, (x, y) => (y === 20 ? '#0f1828' : x >= 18 ? '#16223a' : '#243552'))
  l.rect(10, 13, 21, 13, '#3a5280')
  l.rect(7, 14, 24, 15, (x, y) => (y === 14 ? '#3a5280' : '#2a3d62'))
  l.rect(10, 16, 21, 16, '#16223a')
  l.rect(15, 13, 16, 13, '#5c7bb3')
  // Borla dorada
  l.rect(17, 14, 22, 14, '#fdb53a')
  l.rect(23, 14, 23, 18, '#fdb53a')
  l.rect(22, 19, 24, 21, (x) => (x === 24 ? '#b5780f' : '#fdb53a'))
  return l
}

function corona() {
  const l = new Lienzo()
  const oro = (x, y) => (y >= 19 ? '#b5780f' : x >= 19 ? '#d99419' : x <= 11 ? '#ffe08a' : '#fdb53a')
  l.rect(10, 16, 21, 20, oro)
  l.rect(10, 13, 11, 15, oro)
  l.rect(15, 12, 16, 15, oro)
  l.rect(20, 13, 21, 15, oro)
  l.rect(12, 15, 14, 15, oro); l.rect(17, 15, 19, 15, oro)
  l.pon(10, 12, '#fff6d0'); l.pon(15, 11, '#fff6d0'); l.pon(16, 11, '#fff6d0'); l.pon(21, 12, '#fdb53a')
  l.rect(15, 17, 16, 18, '#f2574b'); l.pon(15, 17, '#ffb0a8')
  l.pon(12, 18, '#2c9df0'); l.pon(19, 18, '#43c28e')
  return l
}

function gorroLana() {
  const l = new Lienzo()
  l.elipse(16, 19, 8.5, 7, (nx, ny, x, y) => {
    if (y > 17) return null
    const raya = x % 3 === 0
    return nx + ny > 0.5 ? (raya ? '#7d241d' : '#a6342b') : raya ? '#c9433a' : '#f2574b'
  })
  for (const k of [...l.px.keys()]) if (l.px.get(k) === null) l.px.delete(k)
  l.rect(7, 17, 24, 20, (x, y) => (y === 20 || x >= 22 ? '#cfc8b8' : x % 2 ? '#fbf8ef' : '#e8e1d0'))
  l.elipse(16, 10.5, 2.6, 2.4, bolita(['#ffffff', '#fbf8ef', '#cfc8b8']))
  return l
}

function sombreroMago() {
  const l = new Lienzo()
  l.triangulo([9, 19], [23, 19], [17.5, 5], (x, y) => (x >= 18 ? '#5a2f8c' : '#7b4bb3'))
  l.rect(18, 4, 19, 5, '#7b4bb3'); l.rect(20, 3, 21, 4, '#5a2f8c'); l.pon(22, 4, '#5a2f8c')
  l.rect(10, 16, 22, 17, (x) => (x >= 19 ? '#b5780f' : '#fdb53a'))
  l.rect(5, 18, 26, 20, (x, y) => (y === 20 ? '#3c1f63' : x >= 22 ? '#4a2878' : '#6a3ea3'))
  l.pon(14, 11, '#fff07a'); l.pon(13, 12, '#fff07a'); l.pon(15, 12, '#fff07a'); l.pon(14, 13, '#fff07a')
  l.pon(18, 9, '#fff07a'); l.pon(17, 14, '#ffe08a')
  return l
}

function lentesRedondos(sep) {
  const l = new Lienzo()
  const montura = '#5b3a1e'
  for (const cx of [REF.x - sep, REF.x + sep]) {
    l.elipse(cx, REF.y + 0.5, 3.1, 2.8, (nx, ny) => (nx * nx + ny * ny > 0.42 ? montura : null))
  }
  for (const k of [...l.px.keys()]) if (l.px.get(k) === null) l.px.delete(k)
  for (const cx of [REF.x - sep, REF.x + sep]) l.pon(cx - 2, REF.y - 1, '#ffffff')
  for (let x = REF.x - sep + 3; x < REF.x + sep - 3; x++) l.pon(x, REF.y - 1, montura)
  l.pon(REF.x - sep - 4, REF.y - 1, montura); l.pon(REF.x + sep + 3, REF.y - 1, montura)
  return l
}

function lentesSol(sep) {
  const l = new Lienzo()
  for (const cx of [REF.x - sep, REF.x + sep]) {
    l.rect(cx - 3, REF.y - 1, cx + 2, REF.y + 1, '#111a1f')
    l.rect(cx - 2, REF.y + 2, cx + 1, REF.y + 2, '#111a1f')
    l.pon(cx - 2, REF.y - 1, '#7fa3b3'); l.pon(cx - 1, REF.y, '#7fa3b3')
  }
  for (let x = REF.x - sep + 3; x < REF.x + sep - 3; x++) l.pon(x, REF.y - 1, '#111a1f')
  l.pon(REF.x - sep - 4, REF.y - 1, '#111a1f'); l.pon(REF.x + sep + 3, REF.y - 1, '#111a1f')
  return l
}

function lentesCorazon(sep) {
  const l = new Lienzo()
  for (const cx of [REF.x - sep, REF.x + sep]) {
    const x0 = cx - 3
    l.rect(x0, REF.y - 2, x0 + 1, REF.y - 2, '#ff4f7b'); l.rect(x0 + 4, REF.y - 2, x0 + 5, REF.y - 2, '#ff4f7b')
    l.rect(x0, REF.y - 1, x0 + 5, REF.y, '#ff4f7b')
    l.rect(x0 + 1, REF.y + 1, x0 + 4, REF.y + 1, '#d92f5a')
    l.rect(x0 + 2, REF.y + 2, x0 + 3, REF.y + 2, '#d92f5a')
    l.pon(x0, REF.y - 2, '#ffc2d2')
  }
  for (let x = REF.x - sep + 3; x < REF.x + sep - 3; x++) l.pon(x, REF.y - 1, '#d92f5a')
  return l
}

function bufanda() {
  const l = new Lienzo()
  const tela = (x, y) => (x % 4 < 2 ? (y === 21 ? '#1a68a8' : '#2c9df0') : y === 21 ? '#cfc8b8' : '#fbf8ef')
  l.rect(8, 19, 23, 21, tela)
  l.rect(19, 22, 21, 26, (x, y) => (y % 2 ? '#2c9df0' : '#fbf8ef'))
  l.pon(19, 27, '#2c9df0'); l.pon(21, 27, '#2c9df0')
  return l
}

function mono() {
  const l = new Lienzo()
  l.triangulo([10.5, 17], [10.5, 24], [16, 20.5], (x, y) => (y <= 18 ? '#ff8a80' : '#f2574b'))
  l.triangulo([21.5, 17], [21.5, 24], [16, 20.5], (x, y) => (y >= 22 ? '#a6342b' : '#d9473c'))
  l.rect(15, 19, 16, 21, '#a6342b'); l.pon(15, 19, '#f2574b')
  return l
}

// Solo el dibujo y su ranura. Precio, nivel y rareza los manda Python (economia.json).
export const COSMETICOS = [
  { id: 'gorro', ranura: 'cabeza', dibuja: gorroLana },
  { id: 'birrete', ranura: 'cabeza', dibuja: birrete },
  { id: 'mago', ranura: 'cabeza', dibuja: sombreroMago },
  { id: 'corona', ranura: 'cabeza', dibuja: corona },
  { id: 'lentes', ranura: 'ojos', dibuja: lentesRedondos },
  { id: 'sol', ranura: 'ojos', dibuja: lentesSol },
  { id: 'corazon', ranura: 'ojos', dibuja: lentesCorazon },
  { id: 'bufanda', ranura: 'cuello', dibuja: bufanda },
  { id: 'mono', ranura: 'cuello', dibuja: mono },
]

export const RAREZAS = {
  comun: { nombre: 'Común', color: '#a9bcc2' },
  raro: { nombre: 'Raro', color: '#2c9df0' },
  epico: { nombre: 'Épico', color: '#b77cf2' },
  legendario: { nombre: 'Legendario', color: '#fdb53a' },
}
