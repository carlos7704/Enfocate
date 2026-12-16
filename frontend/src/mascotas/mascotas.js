import { Lienzo, bolita, mezcla, tono } from './pixel.js'

// Cada mascota es distinta (forma, tamaño, dónde tiene los ojos), pero todas
// guardan los mismos PUNTOS DE ANCLAJE. Un cosmético solo sabe "yo voy en la
// cabeza" y la mascota le dice en qué píxel está su cabeza.
//   cabeza: donde se apoya el ala del sombrero
//   ojos:   punto medio entre los ojos y la distancia (sep) de ahí a cada ojo
//   cuello: donde se amarra la bufanda o el moño

const TINTA = '#16232a'
const BLANCO = '#fbf8ef'
const ROSA = '#ff8fa8'

// Hacia dónde mira y si tiene los ojos cerrados (parpadeo o dormido).
// Sprite.jsx lo fija justo antes de dibujar (dx, dy de -1 a 1).
let CARA = { dx: 0, dy: 0, cerrado: false }
export function conCara(cara, dibujar) {
  const antes = CARA
  CARA = { dx: 0, dy: 0, cerrado: false, ...cara }
  try {
    return dibujar()
  } finally {
    CARA = antes
  }
}

// Ojo de 2 × 3 con brillo. `x` es el píxel izquierdo. Cerrado = una rayita.
function ojo(l, x, y, color = TINTA, brillo = BLANCO) {
  if (CARA.cerrado) {
    l.rect(x, y + 2, x + 1, y + 2, color)
    return
  }
  const { dx, dy } = CARA
  l.rect(x + dx, y + dy, x + 1 + dx, y + 2 + dy, color)
  l.pon(x + 1 + dx, y + dy, brillo)
}

function foco({ cuerpo: [c, b, o], detalle: [dc, db, dob] }) {
  const l = new Lienzo()
  l.elipse(16, 14, 9.5, 9.5, bolita([c, b, o], '#ffffff'))
  l.rect(11, 20, 20, 23, (x) => (x >= 18 ? o : b))
  for (let y = 24; y <= 28; y++) l.rect(11, y, 20, y, (x) => (y % 2 ? (x >= 18 ? dob : db) : x >= 18 ? db : dc))
  l.rect(13, 29, 18, 29, mezcla(dob, '#101830', 0.4))
  l.rect(14, 30, 17, 30, mezcla(dob, '#101830', 0.6))
  ojo(l, 12, 13)
  ojo(l, 18, 13)
  l.pon(14, 17, TINTA); l.pon(15, 18, TINTA); l.pon(16, 18, TINTA); l.pon(17, 17, TINTA)
  l.rect(9, 16, 10, 16, ROSA); l.rect(21, 16, 22, 16, ROSA)
  return l
}

function gato({ cuerpo: pelo, detalle: panza }) {
  const l = new Lienzo()
  const [c, b, o] = pelo
  const brillo = mezcla(c, '#ffffff', 0.5)
  // Cuerpo y cola
  l.elipse(16, 27, 8, 4.6, bolita(pelo, brillo))
  l.elipse(16, 28, 4.5, 3, bolita(panza))
  for (const [x, y] of [[24, 28], [25, 27], [26, 26], [26, 25], [27, 24], [27, 23]]) l.rect(x, y, x + 1, y, b)
  // Orejas
  l.triangulo([5.5, 13], [8, 2.5], [14.5, 10], (x, y) => (y < 7 ? c : b))
  l.triangulo([26.5, 13], [24, 2.5], [17.5, 10], (x, y) => (y < 7 ? b : o))
  l.triangulo([8, 9.5], [8.6, 5.5], [11.8, 9.5], ROSA)
  l.triangulo([24, 9.5], [23.4, 5.5], [20.2, 9.5], '#e06d88')
  // Cabeza
  l.elipse(16, 17, 10.5, 7.8, bolita(pelo, brillo))
  for (const x of [12, 15, 16, 19]) l.rect(x, 10, x, 11, o)
  l.elipse(16, 20.5, 4.5, 2.6, panza[1])
  ojo(l, 11, 16)
  ojo(l, 19, 16)
  l.rect(15, 19, 16, 19, ROSA)
  l.pon(14, 21, TINTA); l.pon(15, 20, TINTA); l.pon(16, 20, TINTA); l.pon(17, 21, TINTA)
  l.rect(8, 19, 9, 19, ROSA); l.rect(22, 19, 23, 19, ROSA)
  // Patitas
  l.rect(11, 30, 13, 30, panza[0]); l.rect(18, 30, 20, 30, panza[0])
  return l
}

function buho({ cuerpo: pluma, detalle: [, cara] }) {
  const l = new Lienzo()
  const [c, b, o] = pluma
  l.triangulo([5, 13], [6.5, 3.5], [12, 9], (x, y) => (y < 7 ? c : b))
  l.triangulo([27, 13], [25.5, 3.5], [20, 9], (x, y) => (y < 7 ? b : o))
  l.elipse(16, 19, 10.5, 11, bolita(pluma, mezcla(c, '#ffffff', 0.5)))
  // Panza con plumas
  l.elipse(16, 25, 6, 4.6, cara)
  const marca = mezcla(b, o, 0.5)
  for (const [x, y] of [[13, 24], [18, 24], [15, 26], [16, 26], [12, 27], [19, 27]]) {
    l.pon(x, y, marca); l.pon(x + (x < 16 ? 1 : -1), y + 1, marca)
  }
  // Discos de la cara y ojos grandes
  l.elipse(12, 17, 4.6, 4.6, cara)
  l.elipse(20, 17, 4.6, 4.6, cara)
  l.elipse(12, 17, 3, 3, BLANCO)
  l.elipse(20, 17, 3, 3, BLANCO)
  if (CARA.cerrado) {
    l.elipse(12, 17, 3, 3, cara); l.rect(10, 17, 13, 17, TINTA)
    l.elipse(20, 17, 3, 3, cara); l.rect(18, 17, 21, 17, TINTA)
  } else {
    const { dx, dy } = CARA
    l.rect(11 + dx, 16 + dy, 12 + dx, 17 + dy, TINTA); l.pon(12 + dx, 16 + dy, BLANCO)
    l.rect(19 + dx, 16 + dy, 20 + dx, 17 + dy, TINTA); l.pon(20 + dx, 16 + dy, BLANCO)
  }
  // Pico y patas
  l.rect(15, 20, 16, 21, '#fdb53a'); l.rect(15, 22, 16, 22, '#d18a17')
  l.rect(11, 30, 13, 30, '#fdb53a'); l.rect(18, 30, 20, 30, '#fdb53a')
  return l
}

function gota({ cuerpo: [c, b, o], detalle: [, mejilla] }) {
  const l = new Lienzo()
  l.elipse(16, 23, 12, 11, bolita([c, b, o], '#ffffff'))
  for (let y = 31; y <= 34; y++) for (let x = 0; x < 32; x++) l.quita(x, y)
  l.rect(5, 28, 26, 30, (x, y) => (y === 30 || x >= 23 ? o : b))
  // Brillos y una gotita que escurre
  l.rect(9, 15, 10, 16, '#ffffff'); l.pon(8, 18, mezcla(c, '#ffffff', 0.5))
  l.rect(25, 25, 25, 27, o); l.pon(25, 28, o)
  ojo(l, 11, 18)
  ojo(l, 19, 18)
  l.rect(15, 22, 16, 22, TINTA); l.rect(15, 23, 16, 23, ROSA)
  l.rect(8, 21, 9, 21, mejilla); l.rect(22, 21, 23, 21, mejilla)
  return l
}

function robot({ cuerpo: [c, b, o], detalle: [dc, luz] }) {
  const l = new Lienzo()
  const metal = (x, y, x1, y1, x2, y2) => (y === y1 ? c : y === y2 || x === x2 ? o : b)
  // Cuerpo, brazos, pies
  l.rect(13, 20, 18, 20, '#7d8f96')
  l.rect(9, 21, 22, 29, (x, y) => metal(x, y, 9, 21, 22, 29))
  l.quita(9, 21); l.quita(22, 21); l.quita(9, 29); l.quita(22, 29)
  l.rect(12, 23, 19, 26, '#102a3a')
  l.rect(13, 24, 14, 24, '#ff6b6b'); l.rect(16, 24, 17, 24, '#fdb53a'); l.rect(13, 25, 18, 25, '#43c28e')
  l.rect(6, 22, 7, 26, '#a3b1b6'); l.rect(24, 22, 25, 26, '#7d8f96')
  l.rect(10, 30, 14, 30, '#52656d'); l.rect(17, 30, 21, 30, '#52656d')
  // Cabeza con pantalla
  l.rect(7, 7, 24, 19, (x, y) => metal(x, y, 7, 7, 24, 19))
  for (const [x, y] of [[7, 7], [24, 7], [7, 19], [24, 19]]) l.quita(x, y)
  l.rect(5, 11, 6, 15, '#a3b1b6'); l.rect(25, 11, 26, 15, '#7d8f96')
  l.rect(9, 9, 22, 17, '#102a3a')
  l.rect(9, 9, 22, 9, '#173a50')
  ojo(l, 12, 12, luz, dc)
  ojo(l, 18, 12, luz, dc)
  l.rect(14, 16, 17, 16, luz); l.pon(13, 15, luz); l.pon(18, 15, luz)
  return l
}

// La antena del robot se esconde cuando trae sombrero (así no lo atraviesa).
function antenaRobot() {
  const l = new Lienzo()
  l.rect(15, 3, 16, 6, '#a3b1b6')
  l.rect(14, 1, 17, 2, '#f2574b'); l.pon(14, 1, '#ff9a90')
  return l
}

// Colores de cada tema. "cuerpo" y "detalle" son las dos partes que puedes pintar
// a tu gusto con la mejora. Los temas que se pueden elegir los dice economia.json.
const T = (cuerpo, detalle) => ({ cuerpo: tono(cuerpo), detalle: tono(detalle) })
export const TEMAS = {
  foco: {
    original: { nombre: 'Original', cuerpo: ['#fff0a8', '#fdc93f', '#e0962a'], detalle: ['#d5dde0', '#a3b1b6', '#7d8f96'] },
    menta: { nombre: 'Menta', ...T('#5fe0b0', '#a3b1b6') },
    rubi: { nombre: 'Rubí', ...T('#ff5c78', '#d8b26a') },
    noche: { nombre: 'Noche', ...T('#7484ff', '#5b6670') },
  },
  michi: {
    original: { nombre: 'Original', cuerpo: ['#ffc27a', '#f08a2c', '#b8621a'], detalle: ['#fff3dc', '#ffe6c0', '#e8c493'] },
    gris: { nombre: 'Gris', ...T('#9aa7b0', '#f4f1e8') },
    negro: { nombre: 'Negro', ...T('#3d4350', '#a6aebb') },
    siames: { nombre: 'Siamés', ...T('#eadbc0', '#8a6448') },
  },
  lechu: {
    original: { nombre: 'Original', cuerpo: ['#d4aaff', '#b77cf2', '#7b4bb3'], detalle: ['#f5ebff', '#e9d6ff', '#c9b0e6'] },
    nieve: { nombre: 'Nieve', ...T('#dfe7ec', '#fffbea') },
    cafe: { nombre: 'Café', ...T('#a8774f', '#f0d9b5') },
    cielo: { nombre: 'Cielo', ...T('#4fa3ff', '#d8ecff') },
  },
  gota: {
    original: { nombre: 'Original', cuerpo: ['#8af0c2', '#43c28e', '#2a8460'], detalle: ['#ffd0db', '#ff9fb4', '#e06d88'] },
    agua: { nombre: 'Agua', ...T('#4fb6ff', '#ff9fb4') },
    lava: { nombre: 'Lava', ...T('#ff6f3d', '#ffe08a') },
    uva: { nombre: 'Uva', ...T('#a86bff', '#ff9fb4') },
  },
  bit: {
    original: { nombre: 'Original', cuerpo: ['#8fd0ff', '#2c9df0', '#1a68a8'], detalle: ['#e6ffff', '#5ff2ff', '#2bb8c8'] },
    rojo: { nombre: 'Rojo', ...T('#f2574b', '#ffe08a') },
    oro: { nombre: 'Oro', ...T('#f0a92e', '#5ff2ff') },
    menta: { nombre: 'Menta', ...T('#3fbf8a', '#c9ffe6') },
  },
}

// Los colores con que se dibuja: tema elegido, o tus colores propios (tema "propio").
export function paleta(id, tema, propios) {
  const temas = TEMAS[id] || TEMAS.foco
  const base = temas[tema] || temas.original
  if (tema !== 'propio' || !propios) return base
  return {
    cuerpo: propios.cuerpo ? tono(propios.cuerpo) : temas.original.cuerpo,
    detalle: propios.detalle ? tono(propios.detalle) : temas.original.detalle,
  }
}

export const MASCOTAS = [
  {
    id: 'foco', nombre: 'Foco', especie: 'Foquito',
    dibuja: foco,
    anclas: { cabeza: { x: 16, y: 7 }, ojos: { x: 16, y: 14, sep: 3 }, cuello: { x: 16, y: 22 } },
  },
  {
    id: 'michi', nombre: 'Michi', especie: 'Gato',
    dibuja: gato,
    anclas: { cabeza: { x: 16, y: 11 }, ojos: { x: 16, y: 17, sep: 4 }, cuello: { x: 16, y: 24 } },
  },
  {
    id: 'lechu', nombre: 'Lechu', especie: 'Búho',
    dibuja: buho,
    anclas: { cabeza: { x: 16, y: 10 }, ojos: { x: 16, y: 17, sep: 4 }, cuello: { x: 16, y: 23 } },
  },
  {
    id: 'gota', nombre: 'Gota', especie: 'Slime',
    dibuja: gota,
    anclas: { cabeza: { x: 16, y: 14 }, ojos: { x: 16, y: 19, sep: 4 }, cuello: { x: 16, y: 25 } },
  },
  {
    id: 'bit', nombre: 'Bit', especie: 'Robot',
    dibuja: robot,
    extraSinSombrero: antenaRobot,
    anclas: { cabeza: { x: 16, y: 9 }, ojos: { x: 16, y: 13, sep: 3 }, cuello: { x: 16, y: 20 } },
  },
]
