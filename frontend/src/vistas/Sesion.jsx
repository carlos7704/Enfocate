import { useEffect, useRef, useState } from 'react'
import { ARTICULOS, MOTIVOS, reloj } from '../api.js'
import { estallido, letrero, textoFlotante } from '../efectos.js'
import { sfx } from '../sonido.js'
import { Pixel } from '../pixel.jsx'
import Mascota from './Mascota.jsx'
import Contador from '../Contador.jsx'
import { RodilloTexto } from '../Rodillo.jsx'
import Icono from '../Icono.jsx'
import QueSigue from './QueSigue.jsx'
import { t, tServidor } from '../idioma.js'

const HITOS = [25, 50, 75]
const ESCALONES_COMBO = [1, 1.25, 1.5, 1.75]

const DE_SESION = ['radar', 'escudo', 'potenciador', 'pausa_extra']

// Cuando tachas el último paso: ¿terminaste la tarea? «Todavía no» deja agregar el paso que falta.
function PasosListos({ pasos, tarea, accion, terminarTarea }) {
  const [falta, setFalta] = useState(false)
  const [paso, setPaso] = useState('')
  if (!tarea) return <div className="paso-actual listo">✓ {t('Todos los pasos listos')} ({pasos.total}/{pasos.total})</div>
  if (falta)
    return (
      <form
        className="paso-actual paso-falta"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!paso.trim()) return
          if (await accion(`/api/tareas/${tarea.id}/pasos`, { texto: paso })) {
            sfx('ok')
            setPaso('')
            setFalta(false)
          }
        }}
      >
        <input value={paso} maxLength={120} autoFocus placeholder={t('¿Qué te falta? Escribe el siguiente paso')} onChange={(e) => setPaso(e.target.value)} />
        <button type="submit" className="chico" disabled={!paso.trim()} title={t('Agregar paso')}>
          <Icono nombre="mas" tamano={16} />
        </button>
      </form>
    )
  return (
    <div className="paso-actual listo pregunta-tarea">
      <span>✓ {t('Todos los pasos listos')} · <b>{t('¿Terminaste la tarea?')}</b></span>
      <button className="chico primario" data-sfx="ninguno" onClick={terminarTarea}>
        {t('Sí, terminé')}
      </button>
      <button className="chico" data-sfx="abrir" onClick={() => setFalta(true)}>
        {t('Todavía no')}
      </button>
    </div>
  )
}

// El paso pequeño en el que vas de tu pendiente: se tacha aquí mismo sin salir de la sesión.
function PasoActual({ pasos, tarea, accion, terminarTarea }) {
  const [marcado, setMarcado] = useState(null)
  const actual = pasos.actual
  if (!actual) return <PasosListos pasos={pasos} tarea={tarea} accion={accion} terminarTarea={terminarTarea} />
  const recien = marcado === actual.id
  return (
    <div className={`paso-actual ${recien ? 'listo' : ''}`}>
      <button
        className="casilla mini"
        data-sfx="ninguno"
        disabled={recien}
        title={t('Paso hecho')}
        onClick={async () => {
          setMarcado(actual.id)
          sfx('tarea', 1)
          if (!(await accion(`/api/pasos/${actual.id}`, { hecho: true }))) setMarcado(null)
        }}
      >
        {recien ? '✓' : ''}
      </button>
      <span>
        <b>{t('Paso {n}/{total}:', { n: pasos.hechos + 1, total: pasos.total })}</b> {actual.texto}
      </span>
    </div>
  )
}

export default function Sesion({ estado, perfil, accion, avisar, ultimoStrike }) {
  const [confirmarSalida, setConfirmarSalida] = useState(false)
  const [tachada, setTachada] = useState(null) // texto del pendiente recién tachado: abre «¿Qué sigue?»
  const [ahora, setAhora] = useState(Date.now())
  useEffect(() => {
    const reloj1 = setInterval(() => setAhora(Date.now()), 1000)
    return () => clearInterval(reloj1)
  }, [])

  const pausada = estado.fase === 'pausada'
  // Modo Pomodoro: el anillo muestra el bloque (o el descanso) en curso, no toda la sesión.
  const pomo = estado.pomodoro
  const descanso = estado.fase === 'descanso'
  const espera = estado.fase === 'espera'
  const quieto = pausada || descanso || espera // nadie te vigila en este momento
  let total = estado.minutos_planeados * 60
  let restante = estado.segundos_restantes
  if (pomo) {
    if (descanso) [total, restante] = [pomo.segundos_descanso, pomo.descanso_restante_s]
    else if (espera) [total, restante] = [1, 0]
    else [total, restante] = [pomo.segundos_enfoque, pomo.segundos_bloque_restantes]
  }
  const progreso = Math.min(100, Math.max(0, (100 * (total - restante)) / total))
  const distraido = !quieto && estado.distracciones.length > 0
  // Pomodoros ya terminados: en descanso o espera el bloque anterior ya cuenta.
  const hechos = pomo ? pomo.bloque - 1 : 0
  const strikeReciente = ahora - ultimoStrike < 30000
  const lineaBase = estado.modo === 'linea_base'
  const animo = pausada
    ? 'dormido'
    : descanso || espera
      ? 'feliz'
      : ahora - ultimoStrike < 3500
      ? 'asustado'
      : distraido
        ? 'preocupado'
        : 'concentrado'

  // Respuestas en vivo: te avisan si vas bien o si algo te está distrayendo.
  const monedasRef = useRef(null)
  const comboRef = useRef(null)
  const anterior = useRef(null)
  const [rebota, setRebota] = useState('')
  useEffect(() => {
    const previo = anterior.current
    anterior.current = { distraido, monedas: estado.monedas_sesion, combo: estado.multiplicador }
    if (!previo || lineaBase) return
    if (distraido && !previo.distraido) sfx('alerta')
    if (!distraido && previo.distraido) {
      sfx('ok')
      textoFlotante(comboRef.current, t('¡DE VUELTA!'), 'info')
    }
    // Las monedas suben sin sonido: durante el estudio cualquier ruido distrae.
    if (estado.monedas_sesion > previo.monedas) {
      textoFlotante(monedasRef.current, `+${estado.monedas_sesion - previo.monedas}`, 'bueno')
      setRebota('monedas')
    }
    if (estado.multiplicador > previo.combo) {
      sfx('combo')
      letrero(`COMBO x${estado.multiplicador}`, 'info')
      estallido(comboRef.current, { simbolo: '⚡', cantidad: 8 })
      setRebota('combo')
    } else if (estado.multiplicador < previo.combo) {
      textoFlotante(comboRef.current, 'COMBO ↓', 'malo')
      setRebota('combo')
    }
  }, [distraido, estado.monedas_sesion, estado.multiplicador, lineaBase])
  // Hitos de 25, 50 y 75 %: una pequeña celebración a mitad de camino.
  const relojRef = useRef(null)
  const hitoPasado = useRef(null)
  useEffect(() => {
    const alcanzado = HITOS.filter((h) => progreso >= h).pop() ?? 0
    if (hitoPasado.current === null) {
      hitoPasado.current = alcanzado
      return
    }
    if (alcanzado > hitoPasado.current && !lineaBase && !pomo) {
      sfx('hito')
      letrero(alcanzado === 50 ? t('¡MITAD DEL CAMINO!') : `${alcanzado}%!`, 'info')
      estallido(relojRef.current, { simbolo: '★', cantidad: 12 })
    }
    hitoPasado.current = alcanzado
  }, [progreso, lineaBase])

  useEffect(() => {
    if (!rebota) return
    const espera1 = setTimeout(() => setRebota(""), 500)
    return () => clearTimeout(espera1)
  }, [rebota])

  async function comprar(id, boton) {
    const r = await accion('/api/tienda/comprar', { articulo: id })
    if (r) {
      sfx('compra')
      estallido(boton, { simbolo: ARTICULOS[id]?.icono || '✨', cantidad: 8 })
    }
    if (r) avisar(r.strikes !== undefined ? '📡 ' + t('Llevas {n} strike(s) en el contador secreto', { n: r.strikes }) : tServidor(r.mensaje), 'bueno')
  }

  async function terminar(forzar = false) {
    // Si sale bien, el aviso se queda hasta que cambia la pantalla (cerrarlo antes
    // dejaba ver la sesión un instante: ese era el parpadeo).
    await accion('/api/sesion/terminar', { forzar })
  }

  // «Terminé la tarea»: se tacha sin acabar la sesión y eliges qué sigue.
  async function terminarTarea(e) {
    const texto = estado.tarea?.texto
    const boton = e?.currentTarget
    if (await accion('/api/sesion/terminar-tarea')) {
      sfx('tarea', 1)
      if (boton) estallido(boton, { simbolo: '✓', cantidad: 10 })
      setTachada(texto)
    }
  }

  function terminarAqui() {
    setTachada(null)
    if (estado.puede_terminar_antes) terminar()
    else setConfirmarSalida(true)
  }

  return (
    <div className={`sesion ${distraido ? 'distraido' : ''} ${pausada || espera ? 'pausada' : ''} ${descanso ? 'en-descanso' : ''}`}>
      <div className="tarjeta reloj-tarjeta">
        <div className="mision">🎯 {t(estado.mision)}</div>
        {estado.tareas_hechas?.length > 0 && (
          <div className="tareas-tachadas nota">✓ {estado.tareas_hechas.join(' · ')}</div>
        )}
        {estado.tarea?.excedida && (
          <div className="nota aviso-excedida">{t('Ya pasaste el tiempo que estimaste. Prueba dividirla en pasos pequeños.')}</div>
        )}
        {estado.pasos && <PasoActual pasos={estado.pasos} tarea={estado.tarea} accion={accion} terminarTarea={terminarTarea} />}
        {estado.tarea?.notas && <div className="notas-sesion" title={estado.tarea.notas}>✎ {estado.tarea.notas}</div>}
        {pomo && (
          <div className="tomates" title={t('{n} de {total} pomodoros · {limpios} sin strikes', { n: hechos, total: pomo.bloques, limpios: pomo.limpios })}>
            {Array.from({ length: pomo.bloques }, (_, i) => (
              <span key={i} className={i < hechos ? 'hecho' : i === hechos && estado.fase === 'activa' ? 'actual' : ''}>
                🍅
              </span>
            ))}
          </div>
        )}
        <div className="anillo" ref={relojRef}>
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle className="anillo-pista" cx="60" cy="60" r="52" pathLength="100" />
            <circle
              className="anillo-progreso"
              cx="60"
              cy="60"
              r="52"
              pathLength="100"
              strokeDasharray={`${progreso} 100`}
            />
            {!pomo && HITOS.map((h) => {
              const angulo = (h / 100) * 2 * Math.PI // el svg ya está girado para empezar arriba
              return (
                <circle
                  key={h}
                  className={`anillo-hito ${progreso >= h ? 'pasado' : ''}`}
                  cx={60 + 52 * Math.cos(angulo)}
                  cy={60 + 52 * Math.sin(angulo)}
                  r="3.4"
                />
              )
            })}
          </svg>
          <div className="anillo-centro">
            <div className="reloj"><RodilloTexto texto={reloj(restante)} duracion={380} sonido={false} sentido="corto" orden={false} /></div>
            <div className="anillo-porcentaje">
              {!pomo
                ? t('{n}% completado', { n: Math.floor(progreso) })
                : descanso
                  ? pomo.descanso_largo ? t('Descanso largo') : t('Descanso corto')
                  : espera
                    ? t('Te espero {t}', { t: reloj(pomo.espera_restante_s) })
                    : t('Pomodoro {n} de {total}', { n: pomo.bloque, total: pomo.bloques })}
            </div>
          </div>
        </div>
        <div className="estado-texto">
          <Pixel>
            {pausada
              ? `❚❚ ${t('PAUSA')} · ${reloj(estado.pausa_restante_s)}`
              : descanso
                ? '☕ ' + t('DESCANSO · AQUÍ NO TE VIGILO')
                : espera
                  ? pomo.espera === 'enfoque'
                    ? '⏰ ' + t('SE ACABÓ EL DESCANSO')
                    : '🍅 ' + t('¡POMODORO TERMINADO!')
                  : distraido
                ? '⚠ ' + t('DISTRACCIÓN')
                : '● ' + t('ENFOCADO')}
          </Pixel>
        </div>
        {distraido && (
          <div className="distracciones">{estado.distracciones.map((m) => t(MOTIVOS[m]) || m).join(' · ')}</div>
        )}
      </div>

      <div className="indicadores">
        {estado.modo !== 'linea_base' && (
          <>
            <div ref={comboRef} className={`tarjeta indicador carta combo ${rebota === 'combo' ? 'sube' : ''}`}>
              <div className="valor"><Icono nombre="rayo" tamano={28} />x{estado.multiplicador}</div>
              <div className="medidor-combo" title={t('Se llena mientras sigues enfocado sin strikes')}>
                {ESCALONES_COMBO.map((m) => (
                  <span key={m} className={estado.multiplicador >= m ? 'lleno' : ''}>
                    {estado.multiplicador < m && m === ESCALONES_COMBO.find((x) => x > estado.multiplicador) && (
                      <i style={{ width: `${(estado.combo_progreso ?? 0) * 100}%` }} />
                    )}
                  </span>
                ))}
              </div>
              <div className="etiqueta">
                {t('Combo')}
                {estado.minutos_para_siguiente_combo != null
                  ? ' · ' + t('{n} min para x{x}', { n: Math.ceil(estado.minutos_para_siguiente_combo), x: ESCALONES_COMBO.find((x) => x > estado.multiplicador) })
                  : ' · ' + t('¡MÁXIMO!')}
              </div>
            </div>
            <div ref={monedasRef} className={`tarjeta indicador carta monedas ${rebota === 'monedas' ? 'sube' : ''}`}>
              <div className="valor"><Icono nombre="moneda" tamano={28} /><Contador valor={estado.monedas_sesion} sonido={false} /></div>
              <div className="etiqueta">{t('Monedas de esta sesión')}</div>
            </div>
          </>
        )}
        <div className="tarjeta indicador carta">
          <div className="valor" style={{ color: estado.porcentaje_enfocado >= 80 ? 'var(--bueno)' : estado.porcentaje_enfocado >= 50 ? 'var(--aviso)' : 'var(--malo)' }}>
            <Contador valor={estado.porcentaje_enfocado} golpe={false} />%
          </div>
          <div className="etiqueta">{t('Tiempo enfocado')}</div>
        </div>
        {estado.escudo_activo && (
          <div className="tarjeta indicador carta bueno">
            <div className="valor">🛡️</div>
            <div className="etiqueta">{t('Escudo listo')}</div>
          </div>
        )}
        {estado.potenciador_restante_s > 0 && (
          <div className="tarjeta indicador carta bueno">
            <div className="valor">⚡ {reloj(estado.potenciador_restante_s)}</div>
            <div className="etiqueta">{t('Potenciador x2')}</div>
          </div>
        )}
      </div>

      <div className="acciones">
        {pomo ? (
          espera ? (
            <button className="primario grande" data-sfx="reanudar" onClick={() => accion('/api/sesion/continuar')}>
              {pomo.espera === 'enfoque' ? '▶ ' + t('Empezar pomodoro {n}', { n: pomo.bloque }) : '☕ ' + t('Empezar descanso')}
            </button>
          ) : descanso ? (
            <button data-sfx="reanudar" onClick={() => accion('/api/sesion/continuar')}>
              {t('Saltar descanso')}
            </button>
          ) : pausada ? (
            <button className="primario" data-sfx="reanudar" onClick={() => accion('/api/sesion/reanudar')}>
              {t('Reanudar')}
            </button>
          ) : (
            <button data-sfx="pausa" onClick={() => accion('/api/sesion/pausar')} disabled={estado.pausas_restantes <= 0}>
              {estado.pausas_restantes > 0 ? t('Pausa (1 por bloque)') : t('Pausa usada en este bloque')}
            </button>
          )
        ) : pausada ? (
          <button className="primario" data-sfx="reanudar" onClick={() => accion('/api/sesion/reanudar')}>
            {t('Reanudar')}
          </button>
        ) : (
          <button data-sfx="pausa" onClick={() => accion('/api/sesion/pausar')} disabled={estado.pausas_restantes <= 0}>
            {t('Pausa ({n} restantes)', { n: estado.pausas_restantes })}
          </button>
        )}
        {estado.tarea && (
          <button className="azul" data-sfx="ninguno" onClick={terminarTarea} title={t('Tacha el pendiente y elige qué sigue, sin acabar la sesión')}>
            ✓ {t('Terminé la tarea')}
          </button>
        )}
        <button onClick={() => (estado.puede_terminar_antes ? terminar() : setConfirmarSalida(true))}>
          {estado.tareas_hechas?.length && !estado.tarea ? t('Terminar aquí') : t('Terminar antes')}
        </button>
        {strikeReciente && estado.modo !== 'linea_base' && (
          <button
            className="chico"
            onClick={async () => {
              if (await accion('/api/sesion/falso-positivo')) avisar(t('Anotado como falso positivo. ¡Gracias!'), 'bueno')
            }}
          >
            {t('Ese strike fue un error')}
          </button>
        )}
      </div>

      {estado.modo !== 'linea_base' && perfil && (
        <div className="tarjeta tienda-sesion">
          <h3>{t('Tienda de sesión')} · <Icono nombre="moneda" tamano={20} /> {perfil.saldo}</h3>
          <div className="articulos-sesion">
            {perfil.tienda
              .filter((a) => DE_SESION.includes(a.id))
              .map((a) => (
                <button
                  key={a.id}
                  data-sfx="ninguno"
                  disabled={!a.disponible}
                  title={tServidor(a.motivo) || t(a.efecto)}
                  onClick={(e) => comprar(a.id, e.currentTarget)}
                >
                  <span className="icono-art"><Icono nombre={ARTICULOS[a.id]?.svg} tamano={34} /></span>
                  <span>{t(ARTICULOS[a.id]?.nombre)}</span>
                  <small>{a.disponible ? `${a.precio} 🪙` : tServidor(a.motivo)}</small>
                </button>
              ))}
          </div>
        </div>
      )}

      {/* Foco va aparte (no encima del reloj) para no tapar tu misión ni tus pasos. */}
      <div className="mascota-sesion">
        <Mascota animo={animo} tamano={80} />
      </div>

      {tachada !== null && (
        <QueSigue texto={tachada} accion={accion} terminarAqui={terminarAqui} cerrar={() => setTachada(null)} />
      )}

      {confirmarSalida && (
        <div className="modal-fondo">
          <div className="tarjeta modal">
            <h2>{t('¿Salir ya?')}</h2>
            <p>{t('Llevas menos de 10 minutos enfocado. Si terminas ahora pierdes todas las monedas de esta sesión.')}</p>
            <div className="acciones">
              <button className="primario" onClick={() => setConfirmarSalida(false)}>
                {t('Seguir estudiando')}
              </button>
              <button className="peligro" onClick={() => terminar(true)}>
                {t('Salir y perder monedas')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
