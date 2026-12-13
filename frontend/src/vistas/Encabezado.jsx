import Ondula from '../Ondula.jsx'
import { useEffect, useRef, useState } from 'react'
import { estaSilenciado, fijarSilencio, sfx } from '../sonido.js'
import { textoFlotante } from '../efectos.js'
import Contador from '../Contador.jsx'
import Icono from '../Icono.jsx'

const SECCIONES = [
  ['inicio', 'Estudiar', 'inicio'],
  ['pendientes', 'Pendientes', 'lista'],
  ['logros', 'Logros', 'logros'],
  ['tienda', 'Tienda', 'tienda'],
  ['metricas', 'Métricas', 'grafica'],
  ['historial', 'Historial', 'historial'],
  ['bloqueos', 'Prohibidos', 'prohibido'],
  ['ajustes', 'Ajustes', 'engrane'],
]

export default function Encabezado({ perfil, vista, setVista, enSesion, conectado, tema, setTema, pedirSalir }) {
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

  const conLateral = !enSesion && vista !== 'menu'
  return (
    <>
      {/* La barra siempre existe y entra o sale deslizándose, para que el cambio
          entre sesión y menú no dé un salto. Escondida no se puede usar (inert). */}
      {(
        <aside className={`lateral ${conLateral ? '' : 'escondida'}`} inert={!conLateral} aria-hidden={!conLateral}>
          <button className="marca" data-sfx="tab" title="Volver al menú principal" onClick={() => setVista('menu')}>
            <span className="marca-carta"><Ondula texto="ENFÓCATE" retraso={110} /></span>
          </button>
          <nav>
            {SECCIONES.map(([id, nombre, icono]) => (
              <button key={id} data-sfx="tab" className={vista === id ? 'activo' : ''} onClick={() => setVista(id)}>
                <Icono nombre={icono} tamano={30} />
                <span>{nombre}</span>
              </button>
            ))}
          </nav>
          <button className="boton-salir" data-sfx="tab" onClick={pedirSalir}>
            <Icono nombre="salir" tamano={30} />
            <span>Salir</span>
          </button>
        </aside>
      )}
      <header className="encabezado">
        {!conLateral && vista !== 'menu' && (
          <button
            className="marca"
            data-sfx="tab"
            disabled={enSesion}
            title={enSesion ? undefined : 'Volver al menú principal'}
            onClick={() => setVista('menu')}
          >
            <span className="marca-carta"><Ondula texto="ENFÓCATE" retraso={110} /></span>
          </button>
        )}
        {!conectado && <span className="desconectado">Sin conexión</span>}
        {perfil && (
          <div className="stats">
            <span className={`stat racha ${perfil.racha > 0 ? 'viva' : ''}`} title={`Racha de días. Bono: +${Math.round(perfil.bono_racha * 100)}%`}>
              <Icono nombre={perfil.racha > 0 ? 'llama' : 'llama_gris'} tamano={26} />
              <Contador valor={perfil.racha} />
            </span>
            <span ref={monedasRef} className={`stat monedas ${sube ? 'sube' : ''}`} title="Monedas">
              <Icono nombre="moneda" tamano={26} />
              <Contador valor={perfil.saldo} duracion={900} />
            </span>
            <span className="stat nivel" title={`${perfil.xp} XP`}>
              <Icono nombre="rayo" tamano={26} />
              <span className="nivel-texto">Nv {perfil.nivel}</span>
              <span className="barra-xp">
                <span style={{ width: `${progreso}%` }} />
              </span>
            </span>
            {perfil.skin && (
              <button className="chico" onClick={() => setTema(tema === 'neon' ? 'normal' : 'neon')}>
                {tema === 'neon' ? 'Normal' : 'Neón'}
              </button>
            )}
            <button
              className="boton-icono"
              data-sfx="ninguno"
              onClick={alternarSonido}
              title={silencio ? 'Activar sonidos' : 'Silenciar sonidos (el screamer sigue sonando)'}
            >
              <Icono nombre={silencio ? 'silencio' : 'sonido'} tamano={22} />
            </button>
          </div>
        )}
      </header>
    </>
  )
}
