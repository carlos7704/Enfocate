// Texto con letras que se mecen en ola, una tras otra.
// El texto completo queda para lectores de pantalla; las letras sueltas se ocultan.
export default function Ondula({ texto, className = '', retraso = 90 }) {
  return (
    <span className={`ondula ${className}`} aria-label={texto}>
      {Array.from(texto).map((letra, i) => (
        <span key={i} aria-hidden="true" style={{ animationDelay: `${-i * retraso}ms` }}>
          {letra === ' ' ? ' ' : letra}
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
  Array.from(texto).forEach((letra, i) => {
    const s = document.createElement('span')
    s.setAttribute('aria-hidden', 'true')
    s.style.animationDelay = `${-i * retraso}ms`
    s.textContent = letra === ' ' ? ' ' : letra
    elemento.appendChild(s)
  })
}
