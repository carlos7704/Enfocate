import { useEffect, useState } from 'react'
import { t } from '../idioma.js'
import Sprite from '../mascotas/Sprite.jsx'
import { useMascota } from '../mascotas/estado.js'
import { vestido } from './MiMascota.jsx'

// "Foco": la mascota de Enfócate. Un foquito dibujado en vector (formas redondas,
// ojos grandes y brillo), que cambia de color y de cara según cómo vas.
const COLOR = {
  feliz: ['#ffc800', '#e0a800'],
  concentrado: ['#ffc800', '#e0a800'],
  celebrando: ['#ffd84d', '#e0a800'],
  preocupado: ['#ff9600', '#cc7700'],
  asustado: ['#ff6b6b', '#e02e2e'],
  dormido: ['#8aa0ab', '#6b808a'],
  triste: ['#8aa0ab', '#6b808a'],
}

const TINTA = '#2b3a40'

function Ojo({ x, animo }) {
  if (animo === 'dormido') {
    return <path d={`M${x - 6} 45 q6 5 12 0`} stroke={TINTA} strokeWidth="3.2" fill="none" strokeLinecap="round" />
  }
  if (animo === 'celebrando') {
    return <path d={`M${x - 6} 47 q6 -8 12 0`} stroke={TINTA} strokeWidth="3.6" fill="none" strokeLinecap="round" />
  }
  const grande = animo === 'asustado'
  return (
    <g className="ojo">
      <ellipse cx={x} cy="44" rx={grande ? 8 : 7} ry={grande ? 10 : 8.5} fill="#fff" />
      <circle cx={x + (animo === 'preocupado' ? -1 : 1)} cy={grande ? 44 : 46} r={grande ? 3 : 4.6} fill={TINTA} />
      <circle cx={x + 2.5} cy={grande ? 41 : 43} r="1.7" fill="#fff" />
      {animo === 'concentrado' && <path d={`M${x - 8} 37.5 h16`} stroke={TINTA} strokeWidth="3" strokeLinecap="round" />}
      {animo === 'preocupado' && (
        <path d={x < 50 ? `M${x - 7} 35 l12 -3` : `M${x - 5} 32 l12 3`} stroke={TINTA} strokeWidth="3" strokeLinecap="round" />
      )}
      {animo === 'triste' && (
        <path d={x < 50 ? `M${x - 7} 34 l12 3` : `M${x - 5} 37 l12 -3`} stroke={TINTA} strokeWidth="3" strokeLinecap="round" />
      )}
    </g>
  )
}

const BOCAS = {
  feliz: <path d="M41 56 q9 9 18 0" stroke={TINTA} strokeWidth="3.4" fill="none" strokeLinecap="round" />,
  concentrado: <path d="M44 58 q6 3 12 0" stroke={TINTA} strokeWidth="3.2" fill="none" strokeLinecap="round" />,
  preocupado: <path d="M42 60 q4 -4 8 0 q4 4 8 0" stroke={TINTA} strokeWidth="3" fill="none" strokeLinecap="round" />,
  asustado: <ellipse cx="50" cy="60" rx="5" ry="6.5" fill={TINTA} />,
  dormido: <circle cx="50" cy="58" r="2.6" fill={TINTA} />,
  celebrando: (
    <>
      <path d="M39 54 h22 q-2 13 -11 13 q-9 0 -11 -13z" fill={TINTA} />
      <path d="M44 63 q6 -5 12 0 q-2 4 -6 4 q-4 0 -6 -4z" fill="#ff7b9c" />
    </>
  ),
  triste: (
    <>
      <path d="M42 61 q8 -7 16 0" stroke={TINTA} strokeWidth="3.2" fill="none" strokeLinecap="round" />
      <path className="lagrima" d="M33 52 q-3 5 0 7 q3 -2 0 -7z" fill="#84d8ff" />
    </>
  ),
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

// Las frases de fábrica (traducidas) más las tuyas (tal cual las escribiste).
// Con "Solo mis frases", si tienes alguna para este momento, salen solo las tuyas.
function frasesPara(animo, m) {
  const fabrica = (FRASES[animo] || FRASES.feliz).map((f) => t(f))
  const f = m?.frases
  const mias = (f?.lista || []).filter((x) => x.momento === animo && x.texto.trim()).map((x) => x.texto)
  if (!mias.length) return fabrica
  return f.solo_mias ? mias : [...fabrica, ...mias]
}

// dormir: fuera de la sesión se duerme si dejas el mouse quieto un rato.
export default function Mascota({ animo = 'feliz', mensaje, tamano = 96, sinGlobo = false, dormir = false }) {
  const elegida = useMascota()
  const opciones = frasesPara(animo, elegida)
  const [indice, setIndice] = useState(0)
  useEffect(() => {
    setIndice(Math.floor(Math.random() * 1000))
    const cambio = setInterval(() => setIndice((i) => i + 1), 9000)
    return () => clearInterval(cambio)
  }, [animo])

  const frase = mensaje || opciones[indice % opciones.length]
  const [base, sombra] = COLOR[animo] || COLOR.feliz
  return (
    <div className={`mascota mascota-${animo}`}>
      {!sinGlobo && (
        <div key={frase} className="mascota-globo">
          {frase}
        </div>
      )}
      {elegida ? <Sprite {...vestido(elegida)} tamano={tamano * 1.25} mirada dormir={dormir} cerrado={animo === 'dormido'} /> : <svg width={tamano} height={tamano} viewBox="0 0 100 100" role="img" aria-label={t('Foco, la mascota: {frase}', { frase })}>
        <circle className="mascota-halo" cx="50" cy="42" r="44" fill={base} />
        <g className="mascota-cuerpo">
          {/* Vidrio del foco */}
          <path d="M50 9a33 33 0 0 1 23 56.5c-3 3-4.5 6-4.5 9.5H31.5c0-3.5-1.5-6.5-4.5-9.5A33 33 0 0 1 50 9z" fill={base} />
          <path d="M71 21a33 33 0 0 1 2 44.5c-3 3-4.5 6-4.5 9.5H58c0-4 2-7 5-10a30 30 0 0 0 8-44z" fill={sombra} opacity=".55" />
          <ellipse cx="35" cy="24" rx="7" ry="4.5" transform="rotate(-35 35 24)" fill="#fff" opacity=".75" />
          {/* Rosca */}
          <rect x="33" y="74" width="34" height="8" rx="4" fill="#c7d2d6" />
          <rect x="35" y="81" width="30" height="8" rx="4" fill="#a3b1b6" />
          <path d="M42 89h16l-3 6h-10z" fill="#52656d" />
          {/* Cara */}
          {['feliz', 'celebrando', 'concentrado'].includes(animo) && (
            <>
              <ellipse cx="31" cy="55" rx="5" ry="3" fill="#ff7b9c" opacity=".55" />
              <ellipse cx="69" cy="55" rx="5" ry="3" fill="#ff7b9c" opacity=".55" />
            </>
          )}
          <Ojo x={39} animo={animo} />
          <Ojo x={61} animo={animo} />
          {BOCAS[animo] || BOCAS.feliz}
        </g>
      </svg>}
      {animo === 'dormido' && <span className="zzz">z z z</span>}
    </div>
  )
}
