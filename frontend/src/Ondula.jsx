// Texto con letras que se mecen en ola, una tras otra.
// El texto completo queda para lectores de pantalla; las letras sueltas se ocultan.

// Trozos que se pueden mover por separado. En hindi (devanagari) las letras se unen
// entre sí, así que se mueve palabra por palabra; en los demás, letra por letra
// (Intl.Segmenter no parte los acentos ni los emojis).
const segmentador = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null
export function trozos(texto) {
  if (/[ऀ-ॿ]/.test(texto)) return texto.split(/(\s+)/).filter(Boolean)
  return segmentador ? Array.from(segmentador.segment(texto), (s) => s.segment) : Array.from(texto)
}

export default function Ondula({ texto, className = '', retraso = 90 }) {
  return (
    <span className={`ondula ${className}`} aria-label={texto}>
      {trozos(texto).map((letra, i) => (
        <span key={i} aria-hidden="true" style={{ animationDelay: `${-i * retraso}ms` }}>
          {/^\s+$/.test(letra) ? '\u00a0' : letra}
        </span>
      ))}
    </span>
  )
}

// Lo mismo para elementos creados sin React (letreros de efectos.js).
export function llenarOndula(elemento, texto, retraso = 70) {
  elemento.textContent = ''
  elemento.setAttribute('aria-label', texto)
  elemento.classList.add('ondula')
  trozos(texto).forEach((letra, i) => {
    const s = document.createElement('span')
    s.setAttribute('aria-hidden', 'true')
    s.style.animationDelay = `${-i * retraso}ms`
    s.textContent = /^\s+$/.test(letra) ? '\u00a0' : letra
    elemento.appendChild(s)
  })
}
