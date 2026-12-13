import { useEffect, useRef, useState } from 'react'
import { estaSilenciado, fijarSilencio, sfx } from '../sonido.js'
import { textoFlotante } from '../efectos.js'
import { Pixel } from '../pixel.jsx'
import Contador from '../Contador.jsx'

const SECCIONES = [
  ['inicio', 'Inicio'],
  ['pendientes', 'Pendientes'],
  ['tienda', 'Tienda'],
  ['historial', 'Historial'],
  ['metricas', 'Métricas'],
  ['logros', 'Logros'],
  ['bloqueos', 'Prohibidos'],
  ['ajustes', 'Ajustes'],
]

export default function Encabezado({ perfil, vista, setVista, enSesion, conectado, tema, setTema }) {
  const [silencio, setSilencio] = useState(estaSilenciado())
  const [sube, setSube] = useState(false)
  const monedasRef = useRef(null)
  const saldoAnterior = useRef(null)

  // Cuando cambian tus monedas, el contador rebota y muestra la diferencia.
  useEffect(() => {
    if (!perfil) return
    const antes = saldoAnterior.current
    if (antes !== null && perfil.saldo !== antes) {
      const diferencia = perfil.saldo - antes
      textoFlotante(monedasRef.current, `${diferencia > 0 ? '+' : ''}${diferencia}`, diferencia > 0 ? 'bueno' : 'malo')
      setSube(true)
      setTimeout(() => setSube(false), 500)
    }
    saldoAnterior.current = perfil.saldo
  }, [perfil])

  const progreso = perfil
    ? (100 * (perfil.xp - perfil.xp_nivel_actual)) / (perfil.xp_siguiente_nivel - perfil.xp_nivel_actual)
    : 0

  function alternarSonido() {
    const nuevo = !silencio
    fijarSilencio(nuevo)
    setSilencio(nuevo)
    if (!nuevo) sfx('ok')
  }

  return (
    <header className="encabezado">
      <button
        className="marca"
        data-sfx="tab"
        disabled={enSesion}
        title={enSesion ? undefined : 'Volver al menú principal'}
        onClick={() => setVista('menu')}
      >
        <Pixel>ENFÓCATE</Pixel>
      </button>
      {!enSesion && vista !== 'menu' && (
        <nav>
          {SECCIONES.map(([id, nombre]) => (
            <button key={id} data-sfx="tab" className={vista === id ? 'activo' : ''} onClick={() => setVista(id)}>
              {nombre}
            </button>
          ))}
        </nav>
      )}
      {perfil && (
        <div className="stats">
          <span ref={monedasRef} className={`stat monedas ${sube ? 'sube' : ''}`} title="Monedas">
            🪙 <Contador valor={perfil.saldo} duracion={900} />
          </span>
          <span className="stat" title={`${perfil.xp} XP`}>
            NV {perfil.nivel}
            <span className="barra-xp">
              <span style={{ width: `${progreso}%` }} />
            </span>
          </span>
          <span className="stat racha" title={`Racha de días. Bono: +${Math.round(perfil.bono_racha * 100)}%`}>
            🔥 <Contador valor={perfil.racha} />
          </span>
          {perfil.skin && (
            <button className="chico" onClick={() => setTema(tema === 'neon' ? 'normal' : 'neon')}>
              🎨 {tema === 'neon' ? 'Normal' : 'Neón'}
            </button>
          )}
          <button
            className="chico"
            data-sfx="ninguno"
            onClick={alternarSonido}
            title={silencio ? 'Activar sonidos' : 'Silenciar sonidos (el screamer sigue sonando)'}
          >
            {silencio ? '🔇' : '🔊'}
          </button>
        </div>
      )}
      {!conectado && <span className="desconectado">
          <Pixel>SIN CONEXIÓN</Pixel>
        </span>}
    </header>
  )
}
