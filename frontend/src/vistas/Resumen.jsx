import Ondula from '../Ondula.jsx'
import { useEffect, useRef, useState } from 'react'
import { DESGLOSE, nivelParaXp, reloj, xpParaNivel } from '../api.js'
import { confeti, estallido, letrero } from '../efectos.js'
import { sfx } from '../sonido.js'
import Mascota from './Mascota.jsx'
import Icono from '../Icono.jsx'

const RESULTADOS = { completa: 'Completa', antes: 'Terminada antes', abandonada: 'Abandonada' }

// Etapas de la celebración, una tras otra (como al terminar una lección):
// 1 monedas que caen · 2 barra de XP · 3 racha · 4 misiones y logros · 5 detalles y botón.
const ETAPAS = { monedas: 1, xp: 2, racha: 3, premios: 4, final: 5 }

function progresoNivel(xp) {
  const n = nivelParaXp(xp)
  const base = xpParaNivel(n)
  return { nivel: n, porcentaje: (100 * (xp - base)) / (xpParaNivel(n + 1) - base) }
}

export default function Resumen({ resumen, alCerrar, otraRonda }) {
  const lineaBase = resumen.modo === 'linea_base'
  const gano = resumen.monedas > 0
  const [etapa, setEtapa] = useState(0)
  const [monedas, setMonedas] = useState(0)
  const [barra, setBarra] = useState(() => progresoNivel(resumen.xp_antes ?? 0))
  const [racha, setRacha] = useState(resumen.racha_antes ?? resumen.racha)
  const [premiosVisibles, setPremiosVisibles] = useState(0)
  const totalRef = useRef(null)
  const saltar = useRef(false)

  const premios = [
    ...(resumen.misiones_cumplidas || []).map((m) => ({ ...m, tipo: 'mision' })),
    ...(resumen.logros_nuevos || []).map((l) => ({ ...l, tipo: 'logro' })),
  ]

  useEffect(() => {
    const timers = []
    const despues = (ms, fn) => timers.push(setTimeout(fn, ms))
    let t = 300
    sfx(gano ? 'victoria' : lineaBase ? 'ok' : 'derrota')

    // 1. Monedas: cuentan de una en una con sonido.
    despues(t, () => setEtapa(ETAPAS.monedas))
    if (!lineaBase && resumen.monedas > 0) {
      const pasos = Math.min(30, resumen.monedas)
      for (let i = 1; i <= pasos; i++) {
        despues(t + 600 + i * 45, () => {
          setMonedas(Math.round((resumen.monedas * i) / pasos))
          if (i % 3 === 0) sfx('moneda')
        })
      }
      despues(t + 600 + pasos * 45 + 50, () => estallido(totalRef.current, { cantidad: 16 }))
      t += 600 + pasos * 45 + 500
    } else {
      t += 700
    }

    // 2. XP: la barra se llena; si cruzas de nivel, confeti y letrero.
    despues(t, () => setEtapa(ETAPAS.xp))
    if (!lineaBase && resumen.xp_despues > resumen.xp_antes) {
      const subio = resumen.nivel_despues > resumen.nivel_antes
      if (subio) {
        despues(t + 200, () => setBarra({ nivel: resumen.nivel_antes, porcentaje: 100 }))
        despues(t + 1100, () => {
          sfx('nivel')
          confeti()
          letrero(`¡NIVEL ${resumen.nivel_despues}!`, 'bueno')
          setBarra({ ...progresoNivel(resumen.xp_despues), reinicio: true })
        })
        t += 2400
      } else {
        despues(t + 200, () => {
          setBarra(progresoNivel(resumen.xp_despues))
          sfx('xp')
        })
        t += 1300
      }
    } else {
      t += 500
    }

    // 3. Racha.
    despues(t, () => setEtapa(ETAPAS.racha))
    if (resumen.racha > (resumen.racha_antes ?? resumen.racha)) {
      despues(t + 300, () => {
        setRacha(resumen.racha)
        sfx('racha')
      })
      t += 1300
    } else {
      t += 600
    }

    // 4. Misiones cumplidas y logros nuevos, uno por uno.
    despues(t, () => setEtapa(ETAPAS.premios))
    premios.forEach((_, i) => {
      despues(t + 200 + i * 650, () => {
        setPremiosVisibles(i + 1)
        sfx('logro')
      })
    })
    t += 200 + premios.length * 650 + 300

    // 5. Detalles y botón para seguir.
    despues(t, () => setEtapa(ETAPAS.final))
    return () => timers.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function saltarAnimacion() {
    if (saltar.current || etapa >= ETAPAS.final) return
    saltar.current = true
    setMonedas(resumen.monedas)
    setBarra(progresoNivel(resumen.xp_despues ?? 0))
    setRacha(resumen.racha)
    setPremiosVisibles(premios.length)
    setEtapa(ETAPAS.final)
  }

  return (
    <div className="tarjeta resumen" onClick={saltarAnimacion}>
      <Mascota animo={gano || lineaBase ? 'celebrando' : 'triste'} tamano={84} />
      <h1 className={gano ? 'titulo-victoria' : ''}><Ondula texto={gano ? '¡Sesión superada!' : 'Fin de la partida'} /></h1>
      <p className="mision">
        🎯 {resumen.mision} {resumen.mision_cumplida ? '✅' : ''}
      </p>
      {resumen.tarea_completada && <p className="tarea-tachada">📋 Tachada de tus pendientes</p>}

      {!lineaBase && etapa >= ETAPAS.monedas && (
        <div ref={totalRef} className="total-monedas explota">
          +{monedas} <Icono nombre="moneda" tamano={52} />
        </div>
      )}

      {!lineaBase && etapa >= ETAPAS.xp && (
        <div className="bloque-xp aparece">
          <div className="fila-xp">
            <span>NV {barra.nivel}</span>
            <span className="xp-ganada">+{(resumen.xp_despues ?? 0) - (resumen.xp_antes ?? 0)} XP</span>
          </div>
          <div className="barra barra-xp-grande">
            <span className={barra.reinicio ? 'sin-transicion' : ''} style={{ width: `${barra.porcentaje}%` }} />
          </div>
        </div>
      )}

      {etapa >= ETAPAS.racha && (
        <div className={`bloque-racha aparece ${racha > (resumen.racha_antes ?? racha) ? 'subio' : ''}`}>
          <span className="flama-grande"><Icono nombre="llama" tamano={34} /></span> Racha de <b>{racha}</b> día(s)
          {racha > (resumen.racha_antes ?? racha) && <span className="mas-uno">+1</span>}
        </div>
      )}

      {etapa >= ETAPAS.premios && premiosVisibles > 0 && (
        <div className="premios">
          {premios.slice(0, premiosVisibles).map((p) => (
            <div key={`${p.tipo}-${p.id}`} className={`premio premio-${p.tipo}`}>
              <span className="premio-icono">{p.icono}</span>
              <div>
                <small>{p.tipo === 'logro' ? '¡Logro desbloqueado!' : 'Misión diaria cumplida'}</small>
                <b>{p.nombre}</b>
              </div>
              {p.monedas ? <span className="premio-monedas">+{p.monedas} 🪙</span> : null}
            </div>
          ))}
        </div>
      )}

      {etapa >= ETAPAS.final && (
        <div className="detalles-resumen aparece">
          <div className="cifras">
            <div>
              <b>{reloj(resumen.segundos_activos)}</b>
              <span>tiempo activo</span>
            </div>
            <div>
              <b>{resumen.porcentaje_enfocado}%</b>
              <span>enfocado</span>
            </div>
            <div>
              <b>{resumen.strikes}</b>
              <span>strikes</span>
            </div>
            <div>
              <b>{resumen.screamers}</b>
              <span>screamers</span>
            </div>
            <div>
              <b>{resumen.pausas}</b>
              <span>pausas</span>
            </div>
            <div>
              <b>{RESULTADOS[resumen.resultado] || resumen.resultado}</b>
              <span>resultado</span>
            </div>
          </div>
          {lineaBase ? (
            <p>Modo línea base: esta sesión solo se registró.</p>
          ) : (
            resumen.desglose.length > 0 && (
              <table className="desglose">
                <tbody>
                  {resumen.desglose.map((d) => (
                    <tr key={d.motivo}>
                      <td>{DESGLOSE[d.motivo] || d.motivo}</td>
                      <td>+{d.monedas} 🪙</td>
                    </tr>
                  ))}
                  <tr className="total">
                    <td>Total</td>
                    <td>+{resumen.monedas} 🪙</td>
                  </tr>
                </tbody>
              </table>
            )
          )}
          {!lineaBase && resumen.resultado === 'completa' && resumen.minutos_planeados < 20 && (
            <p className="nota">Las sesiones de menos de 20 minutos no dan bonos.</p>
          )}
          {resumen.resultado === 'abandonada' && (
            <p className="nota">Saliste antes de 10 minutos enfocados: la sesión no da monedas.</p>
          )}
          {resumen.radar_del_cofre && <p>📡 ¡El cofre te dio un radar gratis!</p>}
          {resumen.dias_congelados.length > 0 && (
            <p>🧊 Un congelador salvó tu racha ({resumen.dias_congelados.join(', ')}).</p>
          )}
          <div className="acciones-resumen">
            {otraRonda && (
              <button className="azul grande" data-sfx="ninguno" onClick={otraRonda} title="Empieza otra sesión con la misma misión">
                Otra ronda
              </button>
            )}
            <button className="primario grande" data-sfx="ok" onClick={alCerrar}>
              Continuar
            </button>
          </div>
        </div>
      )}
      {etapa < ETAPAS.final && <p className="nota saltar">Toca para saltar la animación</p>}
    </div>
  )
}
