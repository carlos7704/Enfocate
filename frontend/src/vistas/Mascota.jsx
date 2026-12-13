import { useEffect, useState } from 'react'

// "Foco": la mascota de Enfócate. Un foquito-robot en pixel art (16x16) que
// reacciona a lo que pasa. Cada letra del dibujo es un color; los ojos y la boca
// se dibujan encima según el ánimo.
const CUERPO = [
  '.......AA.......',
  '.......DD.......',
  '....DDDDDDDD....',
  '...DBBBBBBBBD...',
  '..DBLLBBBBBBBD..',
  '..DBLBBBBBBBBD..',
  '..DBBBBBBBBBBD..',
  '..DBBBBBBBBBBD..',
  '..DBBBBBBBBBBD..',
  '..DBBBBBBBBBBD..',
  '...DBBBBBBBBD...',
  '....DDDDDDDD....',
  '.....DGGGGD.....',
  '.....DGGGGD.....',
  '......DDDD......',
  '................',
]

const p = (fila, col, c = 'E', ojo = false) => ({ fila, col, c, ojo })
const OJOS = [p(6, 5, 'E', true), p(7, 5, 'E', true), p(6, 10, 'E', true), p(7, 10, 'E', true)]

const CARAS = {
  concentrado: [...OJOS, p(9, 7), p(9, 8)],
  feliz: [...OJOS, p(8, 5), p(9, 6), p(9, 7), p(9, 8), p(9, 9), p(8, 10), p(8, 4, 'C'), p(8, 11, 'C')],
  preocupado: [...OJOS, p(9, 5), p(8, 6), p(8, 7), p(8, 8), p(8, 9), p(9, 10), p(5, 4), p(5, 11), p(6, 14, 'W'), p(7, 14, 'W')],
  dormido: [p(7, 4), p(7, 5), p(7, 10), p(7, 11), p(9, 7)],
  celebrando: [
    p(7, 4), p(6, 5), p(7, 6), p(7, 9), p(6, 10), p(7, 11),
    p(8, 6), p(8, 7), p(8, 8), p(8, 9), p(9, 6, 'M'), p(9, 7, 'M'), p(9, 8, 'M'), p(9, 9, 'M'),
    p(8, 4, 'C'), p(8, 11, 'C'),
  ],
  asustado: [
    p(5, 4), p(5, 5), p(6, 4), p(6, 5), p(5, 10), p(5, 11), p(6, 10), p(6, 11),
    p(8, 7), p(8, 8), p(9, 7), p(9, 8),
  ],
  triste: [...OJOS, p(9, 5), p(8, 6), p(8, 7), p(8, 8), p(8, 9), p(9, 10), p(8, 4, 'W')],
}

const COLORES = {
  A: 'var(--oro)',
  D: '#0a0919',
  L: '#ffffffcc',
  E: '#0a0919',
  G: '#8e8ac4',
  C: '#ff7aa8',
  W: '#7fd3ff',
  M: '#ff3d81',
}

const FRASES = {
  feliz: ['¿Listo para una misión?', '¡Hoy toca subir de nivel!', 'Yo te cuido el enfoque 💡'],
  concentrado: ['¡Así se hace!', 'Modo enfoque: ON', 'Sigue, vas muy bien', 'Cada minuto cuenta 🪙', 'Yo no digo nada... sigue 🤫'],
  preocupado: ['Ey... ¿y la misión?', 'Eso no parece estudio 👀', 'Vuelve, vuelve...', 'El screamer se acerca...'],
  dormido: ['Zzz... respira', 'Tómate tu agua 💧', 'Estira la espalda'],
  celebrando: ['¡LO LOGRASTE!', '¡Eres una máquina!', '¡Qué sesión!'],
  asustado: ['¡TE VI!', '¡¿Qué fue eso?!'],
  triste: ['La próxima sale mejor', 'No pasa nada, inténtalo otra vez'],
}

export default function Mascota({ animo = 'feliz', mensaje, tamano = 96, sinGlobo = false }) {
  const [indice, setIndice] = useState(0)
  useEffect(() => {
    setIndice(Math.floor(Math.random() * FRASES[animo].length))
    const t = setInterval(() => setIndice((i) => i + 1), 9000)
    return () => clearInterval(t)
  }, [animo])

  const frase = mensaje || FRASES[animo][indice % FRASES[animo].length]
  const cara = CARAS[animo] || CARAS.feliz
  return (
    <div className={`mascota mascota-${animo}`}>
      {!sinGlobo && (
        <div key={frase} className="mascota-globo">
          {frase}
        </div>
      )}
      <svg
        width={tamano}
        height={tamano}
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        role="img"
        aria-label={`Foco, la mascota: ${frase}`}
      >
        {CUERPO.flatMap((fila, y) =>
          [...fila].map((c, x) =>
            c === '.' ? null : (
              <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={c === 'B' ? 'var(--color-mascota)' : COLORES[c]} />
            ),
          ),
        )}
        {cara.map(({ fila, col, c, ojo }) => (
          <rect key={`c${fila}-${col}`} className={ojo ? 'ojo' : ''} x={col} y={fila} width="1" height="1" fill={COLORES[c]} />
        ))}
      </svg>
      {animo === 'dormido' && <span className="zzz">z z z</span>}
    </div>
  )
}
