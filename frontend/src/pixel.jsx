// La fuente pixelada dibuja las mayúsculas con acento (Ó, É...) más chicas y se ven
// chuecas. Aquí ponemos la letra sin acento y le dibujamos el acento encima con CSS.
const SIN_ACENTO = { Á: 'A', É: 'E', Í: 'I', Ó: 'O', Ú: 'U' }
const PATRON = /([ÁÉÍÓÚ])/

export function Pixel({ children }) {
  if (typeof children !== 'string') return children
  return children.split(PATRON).map((parte, i) =>
    SIN_ACENTO[parte] ? (
      <span key={i} className="con-acento">
        {SIN_ACENTO[parte]}
      </span>
    ) : (
      parte
    ),
  )
}

// Lo mismo para elementos creados sin React (los letreros de efectos.js).
export function llenarPixel(elemento, texto) {
  for (const parte of texto.split(PATRON)) {
    if (SIN_ACENTO[parte]) {
      const s = document.createElement('span')
      s.className = 'con-acento'
      s.textContent = SIN_ACENTO[parte]
      elemento.appendChild(s)
    } else if (parte) {
      elemento.appendChild(document.createTextNode(parte))
    }
  }
}
