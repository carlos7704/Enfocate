// Paletas de colores (se desbloquean con el artículo "Paleta de colores" de la tienda).
// Una paleta son 6 colores: fondo y los 5 acentos. Todo lo demás (paneles, bordes,
// sombras oscuras, el fondo animado) se calcula a partir de ellos.

export const CLASICO = { fondo: '#0f1a1f', azul: '#2c9df0', verde: '#43c28e', oro: '#fdb53a', rojo: '#f2574b', morado: '#b77cf2' }

export const PALETAS = {
  clasico: { nombre: 'Clásico', ...CLASICO },
  neon: { nombre: 'Neón', fondo: '#170f26', azul: '#ce82ff', verde: '#3ee0b0', oro: '#ffd23f', rojo: '#ff4f8b', morado: '#7aa2ff' },
  atardecer: { nombre: 'Atardecer', fondo: '#1f1219', azul: '#ff8a5c', verde: '#7fd48a', oro: '#ffc857', rojo: '#e84a5f', morado: '#c38bdc' },
  oceano: { nombre: 'Océano', fondo: '#0a1626', azul: '#3fc5f0', verde: '#2ed3a8', oro: '#f7d06b', rojo: '#ff6b6b', morado: '#8f9bff' },
  bosque: { nombre: 'Bosque', fondo: '#101a12', azul: '#6cc4a1', verde: '#9bd35a', oro: '#e9c46a', rojo: '#e76f51', morado: '#b39ddb' },
  caramelo: { nombre: 'Caramelo', fondo: '#1d1424', azul: '#ff7eb6', verde: '#64dfb2', oro: '#ffd166', rojo: '#ff5d73', morado: '#a78bfa' },
  grafito: { nombre: 'Grafito', fondo: '#141516', azul: '#d6d6d6', verde: '#8fd19e', oro: '#e8c170', rojo: '#e57373', morado: '#b0a4d6' },
}

export const CAMPOS = [
  ['azul', 'Principal'],
  ['verde', 'Éxito'],
  ['oro', 'Monedas'],
  ['rojo', 'Peligro'],
  ['morado', 'Especial'],
  ['fondo', 'Fondo'],
]

const aRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const aHex = (rgb) => '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')
const mezcla = (a, b, k) => aHex(aRgb(a).map((v, i) => v + (aRgb(b)[i] - v) * k))

// ¿Es una de las 7 paletas de fábrica? (las personalizadas piden la mejora de nivel 2)
export function esPredefinida(p) {
  return Object.values(PALETAS).some((q) => CAMPOS.every(([c]) => q[c].toLowerCase() === (p[c] || '').toLowerCase()))
}

export function leerPaleta() {
  try {
    const p = JSON.parse(localStorage.getItem('paleta') || 'null')
    if (p && CAMPOS.every(([c]) => /^#[0-9a-f]{6}$/i.test(p[c] || ''))) return p
  } catch {
    /* paleta dañada: se usa la clásica */
  }
  return { ...CLASICO }
}

export function guardarPaleta(p) {
  localStorage.setItem('paleta', JSON.stringify(p))
}

// Colores en 0..1 para el fondo animado (WebGL).
let paletaActual = { ...CLASICO }
export function colorGL(nombre, brillo = 1) {
  return aRgb(paletaActual[nombre]).map((v) => (v / 255) * brillo)
}

// Pone la paleta en las variables CSS de toda la app y avisa al fondo animado.
export function aplicarPaleta(p) {
  paletaActual = { ...CLASICO, ...p }
  const r = document.documentElement.style
  const f = paletaActual.fondo
  const blanco = '#ffffff'
  const negro = '#000000'
  r.setProperty('--fondo', f)
  r.setProperty('--panel', mezcla(f, blanco, 0.15))
  r.setProperty('--panel-2', mezcla(f, blanco, 0.07))
  r.setProperty('--borde', mezcla(f, blanco, 0.3))
  r.setProperty('--borde-2', mezcla(f, blanco, 0.4))
  r.setProperty('--contorno', mezcla(f, negro, 0.4))
  r.setProperty('--suave', mezcla(f, blanco, 0.65))
  for (const [nombre, oscuro] of [['azul', '--azul-osc'], ['verde', '--verde-osc'], ['oro', '--oro-oscuro'], ['rojo', '--rojo-osc'], ['morado', '--morado-osc']]) {
    r.setProperty(`--${nombre}`, paletaActual[nombre])
    r.setProperty(oscuro, mezcla(paletaActual[nombre], negro, 0.35))
  }
  // El naranja sale entre el oro y el rojo.
  const naranja = mezcla(paletaActual.oro, paletaActual.rojo, 0.4)
  r.setProperty('--naranja', naranja)
  r.setProperty('--naranja-osc', mezcla(naranja, negro, 0.35))
  window.dispatchEvent(new Event('paleta'))
}
