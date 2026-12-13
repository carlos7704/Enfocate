import Ondula from '../Ondula.jsx'
import { useEffect, useRef, useState } from 'react'
import { DESGLOSE, nivelParaXp, reloj, xpParaNivel } from '../api.js'
import { confeti, estallido, letrero } from '../efectos.js'
import { sfx } from '../sonido.js'
import Mascota from './Mascota.jsx'
import Icono from '../Icono.jsx'
import Contador from '../Contador.jsx'

const RESULTADOS = { completa: 'Completa', antes: 'Terminada antes', abandonada: 'Abandonada' }

// La pantalla final pone primero TU PROGRESO (qué tanto te enfocaste y si mejoraste)
// y al final las monedas: compararte contigo mismo motiva más que solo el premio.
// Etapas, una tras otra:
// 1 minutos enfocados · 2 tomates · 3 cartas (mejor tramo, hoy, racha) · 4 distractor
// 5 monedas y XP · 6 misiones y logros · 7 detalle y botones.
const ETAPAS = { enfoque: 1, tomates: 2, cartas: 3, distractor: 4, recompensa: 5, premios: 6, final: 7 }

function progresoNivel(xp) {
  const n = nivelParaXp(xp)
  const base = xpParaNivel(n)
  return { nivel: n, porcentaje: (100 * (xp - base)) / (xpParaNivel(n + 1) - base) }
}

// 2700 s -> "45 min"; 4500 s -> "1 h 15 min"
function minutos(segundos) {
  const m = Math.floor((segundos || 0) / 60)
  if (m < 60) return `${m} min`
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`
}

// La frase que te compara con tus sesiones anteriores. Nunca regaña: si te fue
// peor, solo te recuerda tu promedio.
function comparar(resumen) {
  const c = resumen.comparacion
  if (!c) return null
  if (c.es_record) return { clase: 'record', texto: '¡Récord personal!', detalle: `Tu mejor marca era ${minutos(c.record_anterior_s)}` }
  if (c.promedio_s == null) return { clase: 'neutral', texto: 'Tu primera marca', detalle: 'Desde aquí te comparas contigo mismo' }
  const diferencia = resumen.segundos_enfocados - c.promedio_s
  const ultimas = c.sesiones === 1 ? 'tu sesión anterior' : `tus últimas ${c.sesiones} sesiones`
  if (diferencia >= 60) return { clase: 'mejor', texto: `+${minutos(diferencia)} sobre tu promedio`, detalle: `Promedio de ${ultimas}: ${minutos(c.promedio_s)}` }
  return { clase: 'neutral', texto: `Tu promedio: ${minutos(c.promedio_s)}`, detalle: `De ${ultimas}` }
}

export default function Resumen({ resumen, alCerrar, otraRonda }) {
  const lineaBase = resumen.modo === 'linea_base'
  const gano = resumen.monedas > 0
  const bien = gano || (lineaBase && resumen.resultado !== 'abandonada')
  const comparacion = comparar(resumen)
  const tomates = resumen.tomates
    ? [
        ...resumen.tomates.map((limpio) => (limpio ? 'limpio' : 'hecho')),
        ...Array(Math.max(0, (resumen.pomodoros?.bloques || 0) - resumen.tomates.length)).fill('pendiente'),
      ]
    : []
  const subioRacha = resumen.racha > (resumen.racha_antes ?? resumen.racha)

  const [etapa, setEtapa] = useState(0)
  const [enfocados, setEnfocados] = useState(0)
  const [tomatesVisibles, setTomatesVisibles] = useState(0)
  const [monedas, setMonedas] = useState(0)
  const [barra, setBarra] = useState(() => progresoNivel(resumen.xp_antes ?? 0))
  const [racha, setRacha] = useState(resumen.racha_antes ?? resumen.racha)
  const [premiosVisibles, setPremiosVisibles] = useState(0)
  const [verDetalle, setVerDetalle] = useState(false)
  const totalRef = useRef(null)
  const heroeRef = useRef(null)
  const saltar = useRef(false)

  const premios = [
    ...(resumen.misiones_cumplidas || []).map((m) => ({ ...m, tipo: 'mision' })),
    ...(resumen.logros_nuevos || []).map((l) => ({ ...l, tipo: 'logro' })),
  ]

  useEffect(() => {
    const timers = []
    const despues = (ms, fn) => timers.push(setTimeout(fn, ms))
    let t = 300
    sfx(bien ? 'victoria' : 'derrota')

    // 1. Minutos enfocados: el número corre y aparece la comparación.
    despues(t, () => setEtapa(ETAPAS.enfoque))
    despues(t + 150, () => setEnfocados(resumen.segundos_enfocados))
    if (resumen.comparacion?.es_record) {
      despues(t + 1100, () => {
        sfx('nivel')
        estallido(heroeRef.current, { cantidad: 22 })
        letrero('¡RÉCORD!', 'bueno')
      })
      t += 600
    }
    t += 1300

    // 2. Tomates: se voltean uno por uno.
    if (tomates.length) {
      despues(t, () => setEtapa(ETAPAS.tomates))
      tomates.forEach((estado, i) => {
        despues(t + 150 + i * 260, () => {
          setTomatesVisibles(i + 1)
          sfx(estado === 'limpio' ? 'marcar' : estado === 'hecho' ? 'carta' : 'desmarcar')
        })
      })
      t += 150 + tomates.length * 260 + 350
    }

    // 3. Cartas: mejor tramo, hoy y racha.
    despues(t, () => {
      setEtapa(ETAPAS.cartas)
      sfx('carta')
    })
    if (subioRacha) {
      despues(t + 700, () => {
        setRacha(resumen.racha)
        sfx('racha')
      })
      t += 400
    }
    t += 1000

    // 4. Lo que más te distrajo (solo si hubo algo).
    if (resumen.distractor) {
      despues(t, () => setEtapa(ETAPAS.distractor))
      t += 700
    }

    // 5. Monedas y XP, al final y más chicos.
    if (!lineaBase) {
      despues(t, () => setEtapa(ETAPAS.recompensa))
      if (resumen.monedas > 0) {
        const pasos = Math.min(20, resumen.monedas)
        for (let i = 1; i <= pasos; i++) {
          despues(t + 200 + i * 40, () => {
            setMonedas(Math.round((resumen.monedas * i) / pasos))
            if (i % 3 === 0) sfx('moneda')
          })
        }
        despues(t + 250 + pasos * 40, () => estallido(totalRef.current, { cantidad: 12 }))
        t += 250 + pasos * 40 + 200
      }
      if (resumen.xp_despues > resumen.xp_antes) {
        if (resumen.nivel_despues > resumen.nivel_antes) {
          despues(t + 100, () => setBarra({ nivel: resumen.nivel_antes, porcentaje: 100 }))
          despues(t + 1000, () => {
            sfx('nivel')
            confeti()
            letrero(`¡NIVEL ${resumen.nivel_despues}!`, 'bueno')
            setBarra({ ...progresoNivel(resumen.xp_despues), reinicio: true })
          })
          t += 2100
        } else {
          despues(t + 100, () => {
            setBarra(progresoNivel(resumen.xp_despues))
            sfx('xp')
          })
          t += 1100
        }
      } else {
        t += 400
      }
    }

    // 6. Misiones cumplidas y logros nuevos, uno por uno.
    if (premios.length) {
      despues(t, () => setEtapa(ETAPAS.premios))
      premios.forEach((_, i) => {
        despues(t + 200 + i * 600, () => {
          setPremiosVisibles(i + 1)
          sfx('logro')
        })
      })
      t += 200 + premios.length * 600 + 200
    }

    // 7. Detalle y botones.
    despues(t, () => setEtapa(ETAPAS.final))
    return () => timers.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function saltarAnimacion() {
    if (saltar.current || etapa >= ETAPAS.final) return
    saltar.current = true
    setEnfocados(resumen.segundos_enfocados)
    setTomatesVisibles(tomates.length)
    setMonedas(resumen.monedas)
    setBarra(progresoNivel(resumen.xp_despues ?? 0))
    setRacha(resumen.racha)
    setPremiosVisibles(premios.length)
    setEtapa(ETAPAS.final)
  }

  const limpios = tomates.filter((e) => e === 'limpio').length

  const detalle = (
    <div className="detalle-flotante" onClick={(e) => e.stopPropagation()}>
      <div className="cifras cifras-chicas">
        <div>
          <b>{reloj(resumen.segundos_activos)}</b>
          <span>tiempo activo</span>
        </div>
        <div>
          <b>{resumen.porcentaje_enfocado}%</b>
          <span>enfocado</span>
        </div>
        <div>
          <b>{RESULTADOS[resumen.resultado] || resumen.resultado}</b>
          <span>resultado</span>
        </div>
        <div>
          <b>{resumen.strikes}</b>
          <span>strikes</span>
        </div>
        <div>
          <b>{resumen.screamers}</b>
          <span>screamers</span>
        </div>
        {!resumen.pomodoros && (
          <div>
            <b>{resumen.pausas}</b>
            <span>pausas</span>
          </div>
        )}
      </div>
      {!lineaBase && resumen.desglose.length > 0 && (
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
      )}
      <button data-sfx="cerrar" onClick={() => setVerDetalle(false)}>
        Cerrar detalle
      </button>
    </div>
  )

  const notas = [
    lineaBase && 'Modo línea base: esta sesión solo se registró, sin monedas.',
    !lineaBase && resumen.resultado === 'completa' && resumen.minutos_planeados < 20 && 'Las sesiones de menos de 20 minutos no dan bonos.',
    resumen.resultado === 'abandonada' && 'Saliste antes de 10 minutos enfocados: la sesión no da monedas.',
    resumen.radar_del_cofre && '📡 ¡El cofre te dio un radar gratis!',
    resumen.dias_congelados.length > 0 && `🧊 Un congelador salvó tu racha (${resumen.dias_congelados.join(', ')}).`,
  ].filter(Boolean)

  return (
    <div className="tarjeta resumen" onClick={saltarAnimacion}>
      <div className="resumen-cabeza">
        <Mascota animo={bien ? 'celebrando' : 'triste'} tamano={54} sinGlobo />
        <div>
          <h1 className={bien ? 'titulo-victoria' : ''}><Ondula texto={bien ? '¡Sesión superada!' : 'Fin de la partida'} /></h1>
          <p className="mision">
            🎯 {resumen.mision} {resumen.mision_cumplida ? '✅' : ''}
            {resumen.tarea_completada && <span className="tarea-tachada"> · 📋 Tachada de tus pendientes</span>}
          </p>
        </div>
      </div>

      <div className="resumen-columnas">
        <div className="resumen-col">
          {etapa >= ETAPAS.enfoque && (
            <div ref={heroeRef} className={`heroe-enfoque carta repartida ${comparacion?.clase || ''}`}>
              <span className="heroe-etiqueta">Tiempo enfocado</span>
              <b className="heroe-valor">
                <Contador valor={enfocados} duracion={1100} formato={minutos} golpe={false} />
              </b>
              {comparacion && (
                <span className={`comparacion-chip ${comparacion.clase}`}>
                  {comparacion.clase === 'mejor' && <Icono nombre="arriba" tamano={16} />}
                  {comparacion.clase === 'record' && <Icono nombre="trofeo" tamano={18} />}
                  {comparacion.texto}
                </span>
              )}
              {comparacion && <small className="comparacion-detalle">{comparacion.detalle}</small>}
            </div>
          )}

          {etapa >= ETAPAS.tomates && tomates.length > 0 && (
            <div className="fila-tomates">
              <div className="tomates-final">
                {tomates.slice(0, tomatesVisibles).map((estado, i) => (
                  <span key={i} className={`tomate-final ${estado}`} title={{ limpio: 'Limpio: sin strikes', hecho: 'Hecho, con alguna distracción', pendiente: 'No se hizo' }[estado]}>
                    🍅
                  </span>
                ))}
              </div>
              <small>
                {resumen.tomates.length} de {resumen.pomodoros.bloques} pomodoros · <b className="dorado">{limpios} limpio{limpios === 1 ? '' : 's'}</b>
              </small>
            </div>
          )}

          {etapa >= ETAPAS.distractor && resumen.distractor && (
            <p className="distractor aparece-suave">
              👀 Lo que más te sacó: <b>{resumen.distractor.nombre}</b> ({resumen.distractor.veces} {resumen.distractor.veces === 1 ? 'vez' : 'veces'})
            </p>
          )}
        </div>

        <div className="resumen-col">
          {etapa >= ETAPAS.cartas && (
            <div className="cartas-resumen">
              <div className="mini-carta carta repartida" style={{ '--i': 0 }}>
                <Icono nombre="objetivo" tamano={22} />
                <b>{minutos(resumen.segundos_mejor_tramo)}</b>
                <span>seguidos sin distraerte</span>
              </div>
              <div className="mini-carta carta repartida" style={{ '--i': 1 }}>
                <Icono nombre="reloj" tamano={22} />
                <b>{minutos(resumen.segundos_enfocados_hoy)}</b>
                <span>enfocado hoy</span>
              </div>
              <div className={`mini-carta carta repartida racha-carta ${subioRacha ? 'subio' : ''}`} style={{ '--i': 2 }}>
                <span className="flama-grande"><Icono nombre="llama" tamano={22} /></span>
                <b>
                  <Contador valor={racha} golpe={subioRacha} /> {racha === 1 ? 'día' : 'días'}
                </b>
                <span>de racha {subioRacha && <em className="mas-uno">+1</em>}</span>
              </div>
            </div>
          )}

          {!lineaBase && etapa >= ETAPAS.recompensa && (
            <div className="recompensa-resumen aparece-suave">
              <div ref={totalRef} className="total-monedas chico">
                +{monedas} <Icono nombre="moneda" tamano={28} />
              </div>
              <div className="bloque-xp">
                <div className="fila-xp">
                  <span>NV {barra.nivel}</span>
                  <span className="xp-ganada">+{(resumen.xp_despues ?? 0) - (resumen.xp_antes ?? 0)} XP</span>
                </div>
                <div className="barra barra-xp-grande">
                  <span className={barra.reinicio ? 'sin-transicion' : ''} style={{ width: `${barra.porcentaje}%` }} />
                </div>
              </div>
            </div>
          )}

          {etapa >= ETAPAS.premios && premiosVisibles > 0 && (
            <div className="premios premios-chicos">
              {premios.slice(0, premiosVisibles).map((p) => (
                <div key={`${p.tipo}-${p.id}`} className={`premio premio-${p.tipo}`} title={p.tipo === 'logro' ? '¡Logro desbloqueado!' : 'Misión diaria cumplida'}>
                  <span className="premio-icono">{p.icono}</span>
                  <div>
                    <small>{p.tipo === 'logro' ? 'Logro' : 'Misión'}</small>
                    <b>{p.nombre}</b>
                  </div>
                  {p.monedas ? <span className="premio-monedas">+{p.monedas} 🪙</span> : null}
                </div>
              ))}
            </div>
          )}

          {etapa >= ETAPAS.final && notas.length > 0 && (
            <div className="notas-resumen aparece-suave">
              {notas.map((n) => <p key={n} className="nota">{n}</p>)}
            </div>
          )}
        </div>
      </div>

      {etapa >= ETAPAS.final ? (
        <div className="acciones-resumen aparece-suave">
          <button className="enlace-detalle" data-sfx="abrir" onClick={() => setVerDetalle(true)}>
            Ver detalle
          </button>
          {otraRonda && (
            <button className="azul grande" data-sfx="ninguno" onClick={otraRonda} title="Empieza otra sesión con la misma misión">
              Otra ronda
            </button>
          )}
          <button className="primario grande" data-sfx="ok" onClick={alCerrar}>
            Continuar
          </button>
        </div>
      ) : (
        <p className="nota saltar">Toca para saltar la animación</p>
      )}
      {verDetalle && detalle}
    </div>
  )
}
