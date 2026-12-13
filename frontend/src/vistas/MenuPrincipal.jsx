import { useEffect, useRef, useState } from 'react'
import Ondula from '../Ondula.jsx'
import { sfx } from '../sonido.js'
import Mascota from './Mascota.jsx'
import Icono from '../Icono.jsx'
import { t } from '../idioma.js'

// "Iniciar" entra al juego con la barra de opciones a la izquierda (como antes).
// "Empezar ya" sigue aquí para arrancar una sesión sin pasar por esa pantalla.
const OPCIONES = [
  ['inicio', 'Iniciar'],
  ['empezar', 'Empezar ya'],
  ['pendientes', 'Pendientes'],
  ['tienda', 'Tienda'],
  ['historial', 'Historial'],
  ['metricas', 'Métricas'],
  ['logros', 'Logros'],
  ['bloqueos', 'Prohibidos'],
  ['ajustes', 'Ajustes'],
  ['tutorial', '¿Cómo se juega?'],
  ['salir', 'Salir'],
]
const CHICAS = ['tutorial', 'salir'] // van abajo, pequeñas

// Pantalla de título, como la de un videojuego. Se maneja con el mouse o con
// las flechas del teclado y Enter.
export default function MenuPrincipal({ perfil, elegir, propuesta }) {
  const [marcada, setMarcada] = useState(0)
  const marcadaRef = useRef(0)
  marcadaRef.current = marcada

  useEffect(() => {
    function tecla(e) {
      if (e.target.matches?.('input') || document.querySelector('.tutorial, .modal-fondo')) return
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        setMarcada((m) => (m + (e.key === 'ArrowDown' ? 1 : OPCIONES.length - 1)) % OPCIONES.length)
        sfx('hover')
      } else if (e.key === 'Enter') {
        e.preventDefault()
        elegir(OPCIONES[marcadaRef.current][0])
      }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [elegir])

  return (
    <div className="menu-principal">
      <h1 className="titulo-juego">
        <Ondula texto="ENFÓCATE" retraso={120} />
      </h1>
      <div className="menu-mascota">
        <Mascota animo="feliz" tamano={120} />
      </div>
      <p className="subtitulo-juego">{t('Estudia. No te distraigas. No sabes cuándo viene el susto.')}</p>
      <nav className="menu-opciones">
        {OPCIONES.map(([id, nombre], i) => (
          <button
            key={id}
            data-sfx={id === 'empezar' ? 'ninguno' : 'tab'}
            className={`opcion-menu repartida ${i === 0 ? 'opcion-iniciar' : ''} ${CHICAS.includes(id) ? 'opcion-chica' : ''} ${marcada === i ? 'marcada' : ''}`}
            style={{ '--i': i }}
            onMouseEnter={() => setMarcada(i)}
            onClick={() => elegir(id)}
            title={
              id === 'empezar'
                ? propuesta?.mision
                  ? t('Empieza una sesión al instante. Siguiente: {mision}', { mision: propuesta.mision })
                  : t('Empieza una sesión al instante: elige un pendiente o escribe una misión')
                : undefined
            }
          >
            <span className="flecha">{marcada === i ? '▶' : ''}</span>
            {t(nombre)}
          </button>
        ))}
      </nav>
      {perfil?.racha_en_peligro && (
        <p className="aviso-racha">🔥 {t('¡Tu racha de {n} día(s) está en peligro! Estudia hoy para no perderla.', { n: perfil.racha })}</p>
      )}
      {perfil && (
        <p className="menu-perfil">
          <span style={{ color: 'var(--naranja)' }}>
            <Icono nombre={perfil.racha > 0 ? 'llama' : 'llama_gris'} /> {perfil.racha}
          </span>
          <span style={{ color: 'var(--oro)' }}>
            <Icono nombre="moneda" /> {perfil.saldo}
          </span>
          <span style={{ color: 'var(--azul)' }}>
            <Icono nombre="rayo" /> {t('Nivel {n}', { n: perfil.nivel })}
          </span>
        </p>
      )}
      <p className="menu-ayuda">{t('Enter para iniciar · ↑ ↓ para moverte')}</p>
    </div>
  )
}
