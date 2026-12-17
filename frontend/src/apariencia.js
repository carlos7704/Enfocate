// Ajustes de imagen con intensidad (0 a 100 %), como en los juegos: CRT, fondo,
// cartas, partículas, sacudidas y tamaño del texto. Se guardan en este equipo
// (localStorage) y se aplican al instante con variables CSS.

export const DEFECTO = {
  crt_lineas: 50,
  crt_sombra: 50,
  crt_curva: 50,
  crt_resplandor: 50,
  fondo_velocidad: 100,
  fondo_intensidad: 100,
  cartas: 100,
  particulas: 100,
  sacudidas: 100,
  texto: 100,
  // Animaciones: 1 = sí, 0 = no. «animaciones» en 0 las quita casi todas (como «movimiento reducido»).
  animaciones: 1,
  resorte: 1,
  rodillos: 1,
  graficas: 1,
  mascota_viva: 1,
}

function leer() {
  let guardado = {}
  try {
    guardado = JSON.parse(localStorage.getItem('apariencia') || '{}') || {}
  } catch {
    /* dañado: se usan los de fábrica */
  }
  const datos = { ...DEFECTO }
  for (const clave of Object.keys(DEFECTO)) {
    if (Number.isFinite(guardado[clave])) datos[clave] = guardado[clave]
  }
  // Antes el CRT solo se prendía o apagaba: si estaba apagado, queda en 0.
  if (!localStorage.getItem('apariencia') && localStorage.getItem('crt') === '0') {
    datos.crt_lineas = datos.crt_sombra = datos.crt_curva = datos.crt_resplandor = 0
  }
  return datos
}

let actual = leer()

export const apariencia = () => ({ ...actual })
// Valor de 0 a 1 (o más, si el deslizador pasa de 100 %).
export const nivel = (clave) => actual[clave] / 100

// Sin movimiento: lo pide Windows/macOS («reducir movimiento») o lo apagaste en Ajustes → Imagen.
export const sinMovimiento = () => actual.animaciones === 0 || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
// ¿Está encendida esta animación? (resorte, rodillos, graficas, mascota_viva)
export const permite = (clave) => !sinMovimiento() && actual[clave] !== 0

export function aplicarApariencia() {
  const r = document.documentElement.style
  const k = (clave) => actual[clave] / 100
  r.setProperty('--crt-lineas', (0.7 * k('crt_lineas')).toFixed(3))
  r.setProperty('--crt-sombra', (1.1 * k('crt_sombra')).toFixed(3))
  r.setProperty('--crt-curva', `${Math.round(44 * k('crt_curva'))}px`)
  r.setProperty('--crt-resplandor', (0.07 * k('crt_resplandor')).toFixed(3))
  r.setProperty('--fondo-intensidad', k('fondo_intensidad').toFixed(2))
  r.setProperty('--mece', k('cartas').toFixed(2))
  r.setProperty('--sacudida', k('sacudidas').toFixed(2))
  r.setProperty('--escala-texto', k('texto').toFixed(2))
  const sinCrt = ['crt_lineas', 'crt_sombra', 'crt_curva', 'crt_resplandor'].every((c) => actual[c] === 0)
  document.body.classList.toggle('sin-crt', sinCrt)
  document.body.classList.toggle('sin-movimiento', actual.animaciones === 0)
}

export function fijarApariencia(cambios) {
  actual = { ...actual, ...cambios }
  localStorage.setItem('apariencia', JSON.stringify(actual))
  aplicarApariencia()
}

export function restablecerApariencia() {
  fijarApariencia({ ...DEFECTO })
}
