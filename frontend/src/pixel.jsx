// Antes la fuente pixelada no dibujaba bien las mayúsculas con acento y había que
// pintarlas a mano. La fuente actual (Pixelify Sans) ya las trae, así que estas
// funciones solo devuelven el texto tal cual. Se dejan para no tocar cada pantalla.
export function Pixel({ children }) {
  return children
}

// Lo mismo para elementos creados sin React (los letreros de efectos.js).
export function llenarPixel(elemento, texto) {
  elemento.textContent = texto
}
