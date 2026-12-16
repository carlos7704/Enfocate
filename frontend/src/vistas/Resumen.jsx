import { AvanceSesion } from './MetaLista.jsx'
import Ondula from '../Ondula.jsx'
import { useEffect, useRef, useState } from 'react'
import { DESGLOSE, nivelParaXp, RESULTADOS, reloj, xpParaNivel } from '../api.js'
import { t } from '../idioma.js'
import { confeti, estallido, letrero } from '../efectos.js'
import { sfx } from '../sonido.js'
import Mascota from './Mascota.jsx'
import Icono from '../Icono.jsx'
import Contador from '../Contador.jsx'
import Rodillo from '../Rodillo.jsx'
import LlamaViva from './LlamaViva.jsx'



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
  if (m < 60) return t('{n} min', { n: m })
  return t('{h} h {m} min', { h: Math.floor(m / 60), m: String(m % 60).padStart(2, '0') })
}

// La frase que te compara con tus sesiones anteriores. Nunca regaña: si te fue
// peor, solo te recuerda tu promedio.
function comparar(resumen) {
  const c = resumen.comparacion
  if (!c) return null
  if (c.es_record) return { clase: 'record', texto: t('¡Récord personal!'), detalle: t('Tu mejor marca era {t}', { t: minutos(c.record_anterior_s) }) }
  if (c.promedio_s == null) return { clase: 'neutral', texto: t('Tu primera marca'), detalle: t('Desde aquí te comparas contigo mismo') }
  const diferencia = resumen.segundos_enfocados - c.promedio_s
  const uno = c.sesiones === 1
  const promedio = minutos(c.promedio_s)
  if (diferencia >= 60)
    return {
      clase: 'mejor',
      texto: t('+{t} sobre tu promedio', { t: minutos(diferencia) }),
      detalle: uno ? t('Promedio de tu sesión anterior: {t}', { t: promedio }) : t('Promedio de tus últimas {n} sesiones: {t}', { n: c.sesiones, t: promedio }),
    }
  return {
    clase: 'neutral',
    texto: t('Tu promedio: {t}', { t: promedio }),
    detalle: uno ? t('De tu sesión anterior') : t('De tus últimas {n} sesiones', { n: c.sesiones }),
  }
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
  const relojes = useRef([])

  const premios = [
    ...(resumen.misiones_cumplidas || []).map((m) => ({ ...m, tipo: 'mision' })),
    ...(resumen.logros_nuevos || []).map((l) => ({ ...l, tipo: 'logro' })),
  ]

  useEffect(() => {
    const timers = relojes.current
    const despues = (ms, fn) => timers.push(setTimeout(fn, ms))
    let ms = 300
    sfx(bien ? 'victoria' : 'derrota')

    // 1. Minutos enfocados: el número corre y aparece la comparación.
    despues(ms, () => setEtapa(ETAPAS.enfoque))
    // El número sube a saltos y cada salto suena una vez: lo que ves y lo que
    // oyes van juntos. Con pocos minutos es un tic por minuto; con muchos, a lo
    // más 24 saltos. Empieza rápido y frena al final, como un marcador.
    const totalMin = Math.floor((resumen.segundos_enfocados || 0) / 60)
    const saltos = Math.max(1, Math.min(totalMin, 24))
    const duracionConteo = Math.min(1500, 250 + saltos * 70)
    let finConteo = ms + 150
    for (let i = 1; i <= saltos; i++) {
      const cuando = ms + 150 + Math.round(duracionConteo * (1 - Math.sqrt(1 - i / saltos)))
      finConteo = cuando
      despues(cuando, () => {
        setEnfocados(Math.round((totalMin * i) / saltos) * 60)
        sfx('tic', i / saltos)
      })
    }
    if (resumen.comparacion && !resumen.comparacion.es_record) despues(finConteo + 150, () => sfx('comparar'))
    if (resumen.comparacion?.es_record) {
      despues(finConteo + 150, () => {
        sfx('nivel')
        estallido(heroeRef.current, { cantidad: 22 })
        letrero(t('¡RÉCORD!'), 'bueno')
      })
    }
    ms = finConteo + (resumen.comparacion?.es_record ? 1050 : 450)

    // 2. Tomates: se voltean uno por uno.
    if (tomates.length) {
      despues(ms, () => setEtapa(ETAPAS.tomates))
      tomates.forEach((estado, i) => {
        despues(ms + 150 + i * 260, () => {
          setTomatesVisibles(i + 1)
          sfx(estado === 'limpio' ? 'marcar' : estado === 'hecho' ? 'carta' : 'desmarcar')
        })
      })
      ms += 150 + tomates.length * 260 + 350
    }

    // 3. Cartas: mejor tramo, hoy y racha.
    despues(ms, () => {
      setEtapa(ETAPAS.cartas)
    })
    // Una carta por sonido, al ritmo en que se reparten.
    ;[0, 1, 2].forEach((i) => despues(ms + i * 140, () => sfx('repartir', i)))
    if (subioRacha) {
      despues(ms + 700, () => {
        setRacha(resumen.racha)
        sfx('racha')
      })
      ms += 400
    }
    ms += 1000

    // 4. Lo que más te distrajo (solo si hubo algo).
    if (resumen.distractor) {
      despues(ms, () => {
        setEtapa(ETAPAS.distractor)
        sfx('distraccion')
      })
      ms += 700
    }

    // 5. Monedas y XP, al final y más chicos.
    if (!lineaBase) {
      despues(ms, () => {
        setEtapa(ETAPAS.recompensa)
        sfx('abrir')
      })
      if (resumen.monedas > 0) {
        const pasos = Math.min(20, resumen.monedas)
        for (let i = 1; i <= pasos; i++) {
          despues(ms + 200 + i * 40, () => {
            setMonedas(Math.round((resumen.monedas * i) / pasos))
            if (i % 3 === 0 || i === pasos) sfx('moneda')
          })
        }
        despues(ms + 250 + pasos * 40, () => estallido(totalRef.current, { cantidad: 12 }))
        ms += 250 + pasos * 40 + 200
      }
      if (resumen.xp_despues > resumen.xp_antes) {
        if (resumen.nivel_despues > resumen.nivel_antes) {
          despues(ms + 100, () => {
            setBarra({ nivel: resumen.nivel_antes, porcentaje: 100 })
            sfx('xp')
          })
          despues(ms + 1000, () => {
            sfx('nivel')
            confeti()
            letrero(t('¡NIVEL {n}!', { n: resumen.nivel_despues }), 'bueno')
            setBarra({ ...progresoNivel(resumen.xp_despues), reinicio: true })
          })
          ms += 2100
        } else {
          despues(ms + 100, () => {
            setBarra(progresoNivel(resumen.xp_despues))
            sfx('xp')
          })
          ms += 1100
        }
      } else {
        ms += 400
      }
    }

    // 6. Misiones cumplidas y logros nuevos, uno por uno.
    if (premios.length) {
      despues(ms, () => setEtapa(ETAPAS.premios))
      premios.forEach((_, i) => {
        despues(ms + 200 + i * 600, () => {
          setPremiosVisibles(i + 1)
          sfx('logro')
        })
      })
      ms += 200 + premios.length * 600 + 200
    }

    // 7. Detalle y botones.
    despues(ms, () => {
      setEtapa(ETAPAS.final)
      sfx('pagina')
    })
    return () => timers.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function saltarAnimacion() {
    if (saltar.current || etapa >= ETAPAS.final) return
    saltar.current = true
    // Al saltar se cancelan los pasos que faltaban (y sus sonidos) y suena uno solo.
    relojes.current.forEach(clearTimeout)
    sfx('pagina')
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
          <span>{t('tiempo activo')}</span>
        </div>
        <div>
          <b>{resumen.porcentaje_enfocado}%</b>
          <span>{t('enfocado')}</span>
        </div>
        <div>
          <b>{t(RESULTADOS[resumen.resultado]) || resumen.resultado}</b>
          <span>{t('resultado')}</span>
        </div>
        <div>
          <b>{resumen.strikes}</b>
          <span>{t('strikes')}</span>
        </div>
        <div>
          <b>{resumen.screamers}</b>
          <span>{t('screamers')}</span>
        </div>
        {!resumen.pomodoros && (
          <div>
            <b>{resumen.pausas}</b>
            <span>{t('pausas')}</span>
          </div>
        )}
      </div>
      {!lineaBase && resumen.desglose.length > 0 && (
        <table className="desglose">
          <tbody>
            {resumen.desglose.map((d) => (
              <tr key={d.motivo}>
                <td>{t(DESGLOSE[d.motivo]) || d.motivo}</td>
                <td>+{d.monedas} 🪙</td>
              </tr>
            ))}
            <tr className="total">
              <td>{t('Total')}</td>
              <td>+{resumen.monedas} 🪙</td>
            </tr>
          </tbody>
        </table>
      )}
      <button data-sfx="cerrar" onClick={() => setVerDetalle(false)}>
        {t('Cerrar detalle')}
      </button>
    </div>
  )

  const notas = [
    lineaBase && t('Modo línea base: esta sesión solo se registró, sin monedas.'),
    !lineaBase && resumen.resultado === 'completa' && resumen.minutos_planeados < 20 && t('Las sesiones de menos de 20 minutos no dan bonos.'),
    resumen.resultado === 'abandonada' && t('Saliste antes de 10 minutos enfocados: la sesión no da monedas.'),
    resumen.radar_del_cofre && '📡 ' + t('¡El cofre te dio un radar gratis!'),
    resumen.dias_congelados.length > 0 && '🧊 ' + t('Un congelador salvó tu racha ({dias}).', { dias: resumen.dias_congelados.join(', ') }),
  ].filter(Boolean)

  const tachadas = resumen.tareas_completadas || (resumen.tarea_completada ? [resumen.tarea_completada] : [])
  return (
    <div className="tarjeta resumen" onClick={saltarAnimacion}>
      <div className="resumen-cabeza">
        <Mascota animo={bien ? 'celebrando' : 'triste'} tamano={54} sinGlobo />
        <div>
          <h1 className={bien ? 'titulo-victoria' : ''}><Ondula texto={bien ? t('¡Sesión superada!') : t('Fin de la partida')} /></h1>
          <p className="mision">
            🎯 {t(resumen.mision)} {resumen.mision_cumplida ? '✅' : ''}
            {tachadas.length > 0 && (
              <span className="tarea-tachada">
                {' · 📋 '}
                {tachadas.length === 1 && tachadas[0] === resumen.mision ? t('Tachada de tus pendientes') : t('Tachaste: {lista}', { lista: tachadas.join(' · ') })}
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="resumen-columnas">
        <div className="resumen-col">
          {etapa >= ETAPAS.enfoque && (
            <div ref={heroeRef} className={`heroe-enfoque carta repartida ${comparacion?.clase || ''}`}>
              <span className="heroe-etiqueta">{t('Tiempo enfocado')}</span>
              <b className="heroe-valor">
                <span key={enfocados} className={`contador ${enfocados ? "golpe" : ""}`}>{minutos(enfocados)}</span>
              </b>
              {comparacion && (
                <span className={`comparacion-chip ${comparacion.clase}`}>
                  {comparacion.clase === 'mejor' && <Icono nombre="arriba" tamano={16} />}
                  {comparacion.clase === 'record' && <Icono nombre="trofeo" tamano={18} />}
                  {comparacion.texto}
                </span>
              )}
              {comparacion && <small className="comparacion-detalle">{comparacion.detalle}</small>}
            {etapa >= ETAPAS.tomates && tomates.length > 0 && (
              <div className="fila-tomates">
                <div className="tomates-final">
                  {tomates.slice(0, tomatesVisibles).map((estado, i) => (
                    <span key={i} className={`tomate-final ${estado}`} title={t({ limpio: 'Limpio: sin strikes', hecho: 'Hecho, con alguna distracción', pendiente: 'No se hizo' }[estado])}>
                      🍅
                    </span>
                  ))}
                </div>
                <small>
                  {t('{n} de {total} pomodoros', { n: resumen.tomates.length, total: resumen.pomodoros.bloques })} ·{' '}
                  <b className="dorado">{limpios === 1 ? t('1 limpio') : t('{n} limpios', { n: limpios })}</b>
                </small>
              </div>
            )}
            </div>
          )}


        </div>

        <div className="resumen-col">
          {etapa >= ETAPAS.cartas && (
            <div className="cartas-resumen">
              <div className="mini-carta carta repartida" style={{ '--i': 0 }}>
                <Icono nombre="objetivo" tamano={22} />
                <b>{minutos(resumen.segundos_mejor_tramo)}</b>
                <span>{t('seguidos sin distraerte')}</span>
              </div>
              <div className="mini-carta carta repartida" style={{ '--i': 1 }}>
                <Icono nombre="reloj" tamano={22} />
                <b>{minutos(resumen.segundos_enfocados_hoy)}</b>
                <span>{t('enfocado hoy')}</span>
              </div>
              <div className={`mini-carta carta repartida racha-carta ${subioRacha ? 'subio' : ''}`} style={{ '--i': 2 }}>
                <span className="flama-grande">{racha > 0 ? <LlamaViva dias={racha} tamano={24} /> : <Icono nombre="llama_gris" tamano={22} />}</span>
                <b>
                  <Contador valor={racha} golpe={subioRacha} /> {racha === 1 ? t('día') : t('días')}
                </b>
                <span>{t('de racha')} {subioRacha && <em className="mas-uno">+1</em>}</span>
              </div>
            </div>
          )}

          {!lineaBase && etapa >= ETAPAS.recompensa && (
            <div className="recompensa-resumen aparece-suave">
              <div ref={totalRef} className="total-monedas chico">
                +<Rodillo valor={monedas} sonido={false} /> <Icono nombre="moneda" tamano={28} />
              </div>
              <div className="bloque-xp">
                <div className="fila-xp">
                  <span>{t('NV {n}', { n: barra.nivel })}</span>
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
                <div key={`${p.tipo}-${p.id}`} className={`premio premio-${p.tipo} ${p.medalla ? `premio-${p.medalla}` : ''}`} title={p.tipo === 'logro' ? t('¡Logro desbloqueado!') : t('Misión diaria cumplida')}>
                  <span className="premio-icono">{p.icono}</span>
                  <div>
                    <small>{p.tipo === 'logro' ? t('Logro') : t('Misión')}</small>
                    <b>{t(p.nombre)}{p.tipo === 'logro' && p.niveles > 1 && p.nombre_nivel ? ` · ${t(p.nombre_nivel)}` : ''}</b>
                  </div>
                  {p.monedas ? <span className="premio-monedas">+{p.monedas} 🪙</span> : null}
                </div>
              ))}
            </div>
          )}

          {etapa >= ETAPAS.final && <AvanceSesion resumen={resumen} />}
          {etapa >= ETAPAS.distractor && resumen.distractor && (
            <p className="distractor aparece-suave">
              👀 {t('Lo que más te sacó:')} <b>{t(resumen.distractor.nombre)}</b> (
              {resumen.distractor.veces === 1 ? t('1 vez') : t('{n} veces', { n: resumen.distractor.veces })})
            </p>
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
            {t('Ver detalle')}
          </button>
          {otraRonda && (
            <button className="azul grande" data-sfx="ninguno" onClick={otraRonda} title={t('Empieza otra sesión con la misma misión')}>
              {t('Otra ronda')}
            </button>
          )}
          <button className="primario grande" data-sfx="ok" onClick={alCerrar}>
            {t('Continuar')}
          </button>
        </div>
      ) : (
        <p className="nota saltar">{t('Toca para saltar la animación')}</p>
      )}
      {verDetalle && detalle}
    </div>
  )
}
