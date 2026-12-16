import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { obtener } from '../api.js'
import { desbloquearAudio } from '../sonido.js'
import {
  configPomodoro,
  empezar,
  fijarModoSesion,
  minutosPreferidos,
  modoSesion,
  ordenarPorUrgencia,
  recordarArranque,
  pomodorosPreferidos,
  textoPomodoro,
} from '../arranque.js'
import Mascota from './Mascota.jsx'
import Racha, { ResumenRacha } from './Racha.jsx'
import Misiones, { ResumenMisiones } from './Misiones.jsx'
import Plegable from './Plegable.jsx'
import { PendientesCompacto } from './Pendientes.jsx'
import { HabitosDeHoy, MapaConstancia, ResumenHabitos, useHabitos } from './Habitos.jsx'
import { CuentaPara } from './MetaLista.jsx'
import Icono from '../Icono.jsx'
import { t } from '../idioma.js'

export default function Inicio({ perfil, accion, avisar, verPendientes }) {
  const [mision, setMision] = useState('')
  const [minutos, setMinutos] = useState(minutosPreferidos)
  const [modo, setModo] = useState(modoSesion)
  const [pomodoros, setPomodoros] = useState(pomodorosPreferidos)
  const [cfg, setCfg] = useState(null)
  const [listas, setListas] = useState([])
  const [elegidaId, setElegidaId] = useState(null) // null = sesión libre
  const [habitos, cambiarHabitos] = useHabitos(avisar)
  const [cambiarJefe, setCambiarJefe] = useState(false)
  // Acordeón de la columna derecha: Hábitos está abierto siempre; al pasar el mouse por otra
  // tarjeta, esa se abre y Hábitos se cierra para hacerle espacio.
  const [enfoque, setEnfoque] = useState(null)
  // La columna derecha cabe siempre en la pantalla (sin scroll): se mide su alto disponible.
  const lateral = useRef(null)
  useLayoutEffect(() => {
    const el = lateral.current
    if (!el) return
    const ajustar = () => {
      const top = el.getBoundingClientRect().top + window.scrollY
      el.style.maxHeight = window.innerWidth > 1100 ? `${Math.max(360, window.innerHeight - top - 14)}px` : ''
    }
    ajustar()
    window.addEventListener('resize', ajustar)
    return () => window.removeEventListener('resize', ajustar)
  })
  const acordeon = (id) => ({
    abierta: (enfoque ?? 'habitos') === id,
    alPedir: (si) => setEnfoque((e) => (si ? id : e === id ? null : e)),
  })
  const esPomodoro = modo === 'pomodoro'
  useEffect(() => {
    configPomodoro().then(setCfg)
    obtener('/api/tareas')
      .then(setListas)
      .catch(() => setListas([]))
  }, [])

  // Tus pendientes, lo más urgente primero (Hoy, por vencer…).
  const pendientes = ordenarPorUrgencia(listas.flatMap((l) => l.tareas.filter((x) => !x.hecha)))
  const elegida = pendientes.find((x) => x.id === elegidaId) || null
  const listaDe = (x) => listas.find((l) => l.id === x?.lista_id)
  const atajos = pendientes.slice(0, 3)
  if (elegida && !atajos.includes(elegida)) atajos.push(elegida)

  function elegir(x) {
    setElegidaId(x?.id ?? null)
    if (x) {
      // Se propone lo que le falta; puedes cambiarlo abajo.
      setMinutos(Math.round(x.minutos_faltan ?? x.minutos))
      setPomodoros(x.tomates_faltan || 1)
    }
  }

  function iniciar(e) {
    e.preventDefault()
    desbloquearAudio()
    if (elegida) {
      recordarArranque({ mision: elegida.texto, minutos: Number(minutos), tarea_id: elegida.id })
      accion(`/api/tareas/${elegida.id}/iniciar`, esPomodoro ? { pomodoro: true, pomodoros } : { minutos: Number(minutos) })
      return
    }
    empezar(accion, { mision, minutos: Number(minutos), ...(esPomodoro ? { pomodoros } : {}) })
  }

  const jefe = perfil?.jefe
  return (
    <div className="inicio">
      <div className="columna-principal">
      <form className="tarjeta nueva-sesion compacta" onSubmit={iniciar}>
        <div className="nueva-cabeza">
          <h2>{t('Nueva misión')}</h2>
          <Mascota animo="feliz" tamano={44} sinGlobo dormir />
        </div>
        <div className="en-que">
          <span className="etiqueta-campo">{t('¿En qué vas a trabajar?')}</span>
          <div className="chips-pendientes">
            <button type="button" className={`chico ${elegida ? '' : 'activo'}`} data-sfx="tab" onClick={() => elegir(null)}>
              {t('Libre')}
            </button>
            {atajos.map((x) => (
              <button type="button" key={x.id} className={`chico ${elegida?.id === x.id ? 'activo' : ''}`} data-sfx="tab" onClick={() => elegir(x)} title={t(listaDe(x)?.nombre || '')}>
                {x.en_hoy && '☀ '}
                {x.texto}
              </button>
            ))}
            {pendientes.length > atajos.length && (
              <select
                className="otro-pendiente"
                value=""
                onChange={(e) => elegir(pendientes.find((x) => x.id === Number(e.target.value)))}
                aria-label={t('Otro pendiente')}
              >
                <option value="">{t('Otro…')}</option>
                {listas.map((l) => {
                  const de = pendientes.filter((x) => x.lista_id === l.id && !atajos.includes(x))
                  return de.length ? (
                    <optgroup key={l.id} label={t(l.nombre)}>
                      {de.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.texto}
                        </option>
                      ))}
                    </optgroup>
                  ) : null
                })}
              </select>
            )}
          </div>
          {!elegida && (
            <input
              value={mision}
              onChange={(e) => setMision(e.target.value)}
              placeholder={t('Misión (opcional). Ej: resolver 3 ejercicios de BDD')}
              maxLength={200}
              autoFocus
            />
          )}
          <CuentaPara tarea={elegida} lista={listaDe(elegida)} />
        </div>
        <div className="fila-modo">
        <div className="modo-sesion" role="tablist" aria-label={t('Modo de sesión')}>
          {[
            ['pomodoro', '🍅 Pomodoro'],
            ['normal', 'Normal'],
          ].map(([id, nombre]) => (
            <button
              type="button"
              key={id}
              data-sfx="tab"
              className={modo === id ? 'activo' : ''}
              onClick={() => {
                setModo(id)
                fijarModoSesion(id)
              }}
            >
              {t(nombre)}
            </button>
          ))}
        </div>
        {esPomodoro && (
            <div className="minutos" role="group" aria-label={t('Pomodoros')}>
              {[1, 2, 3, 4].map((n) => (
                <button type="button" key={n} className={pomodoros === n ? 'activo' : ''} onClick={() => setPomodoros(n)}>
                  {n} 🍅
                </button>
              ))}
              <input
                type="number"
                min="1"
                max="12"
                className={`otro-numero ${pomodoros > 4 ? 'activo' : ''}`}
                title={t('Otro número')}
                placeholder={t('Otro')}
                value={pomodoros > 4 ? pomodoros : ''}
                onChange={(e) => e.target.value && setPomodoros(Math.max(1, Math.min(12, Math.round(Number(e.target.value)) || 1)))}
              />
            </div>
        )}
        {!esPomodoro && (
            <div className="minutos" role="group" aria-label={t('Minutos')}>
              {[25, 50, 90].map((m) => (
                <button type="button" key={m} className={Number(minutos) === m ? 'activo' : ''} onClick={() => setMinutos(m)}>
                  {t('{n} min', { n: m })}
                </button>
              ))}
              <input
                type="number"
                min="1"
                max="600"
                className={`otro-numero ${![25, 50, 90].includes(Number(minutos)) ? 'activo' : ''}`}
                title={t('Otro número')}
                placeholder={t('Otro')}
                value={[25, 50, 90].includes(Number(minutos)) ? '' : minutos}
                onChange={(e) => Number(e.target.value) > 0 && setMinutos(e.target.value)}
              />
            </div>
        )}
        </div>
        {esPomodoro && cfg && (
          <p className="nota pomodoro-detalle">
            {t('{texto} con descansos de {corto} min (largo de {largo} cada {cada}).', { texto: textoPomodoro(pomodoros, cfg), corto: cfg.corto, largo: cfg.largo, cada: cfg.cada })}
          </p>
        )}
        <button
          className="primario grande boton-empezar"
          type="submit"
          data-sfx="ninguno"
          title={t('Las distracciones suman strikes secretos. Nunca sabrás cuántos faltan para el screamer.')}
        >
          <Icono nombre="play" tamano={18} /> {t('Empezar a estudiar')}
        </button>
      </form>
      <PendientesCompacto avisar={avisar} accion={accion} verTodo={verPendientes} />
      </div>

      {perfil && (
        <div className="columna-lateral ajustada" ref={lateral}>
          <Plegable id="racha" {...acordeon('racha')} className={`racha-tarjeta ${perfil.racha_en_peligro ? 'en-peligro' : ''}`} resumen={<ResumenRacha perfil={perfil} />}>
            <Racha perfil={perfil} dentro />
          </Plegable>
          <Plegable id="misiones" {...acordeon('misiones')} resumen={<ResumenMisiones misiones={perfil.misiones_diarias} />}>
            <Misiones misiones={perfil.misiones_diarias} dentro />
          </Plegable>
          <Plegable id="jefe" {...acordeon('jefe')} className="jefe" resumen={<ResumenJefe jefe={jefe} />}>
          {jefe?.dificultad ? (
            <>
              <p>
                {t('{n} de {total} horas esta semana', { n: jefe.horas_semana, total: jefe.horas })}
                {jefe.cobrado ? ` · ${t('¡Derrotado!')} 🏆` : ` · ${t('premio {n}', { n: jefe.monedas })} 🪙`}
              </p>
              <div className="barra">
                <span style={{ width: `${Math.min(100, (100 * jefe.horas_semana) / jefe.horas)}%` }} />
              </div>
            </>
          ) : (
            <p className="nota">{t('Elige la dificultad de esta semana: junta esas horas enfocadas y gana su premio.')}</p>
          )}
          {jefe?.dificultad && !jefe.cobrado && !cambiarJefe && (
            <button type="button" className="chico enlace" data-sfx="abrir" onClick={() => setCambiarJefe(true)}>
              {t('Subir dificultad')}
            </button>
          )}
          {jefe && (!jefe.dificultad || cambiarJefe) && (
            <div className="dificultades">
              {jefe.opciones.map((o, i) => {
                const actual = jefe.opciones.findIndex((x) => x.id === jefe.dificultad)
                const bloqueada = jefe.cobrado || (jefe.fijada_esta_semana && actual >= 0 && i < actual)
                return (
                  <button
                    key={o.id}
                    type="button"
                    className={`dificultad ${o.id === jefe.dificultad ? 'elegida' : ''}`}
                    disabled={bloqueada || o.id === jefe.dificultad}
                    title={bloqueada && !jefe.cobrado ? t('Esta semana solo puedes subir la dificultad') : t('{h} h enfocadas para ganar {n} monedas', { h: o.horas, n: o.monedas })}
                    onClick={() => accion('/api/jefe-semanal', { dificultad: o.id })}
                  >
                    <b>{t(o.nombre)}</b>
                    <span>{o.horas} h</span>
                    <span className="dificultad-premio">{o.monedas} 🪙</span>
                  </button>
                )
              })}
            </div>
          )}
          {cambiarJefe && jefe?.fijada_esta_semana && !jefe.cobrado && <p className="nota chica">{t('Esta semana puedes subir la dificultad, pero no bajarla.')}</p>}
          </Plegable>
          <Plegable id="habitos" className="plegable-habitos" resumen={<ResumenHabitos datos={habitos} />} {...acordeon('habitos')}>
            <HabitosDeHoy
              datos={habitos}
              cambiar={cambiarHabitos}
              conMapa
              compacto
              sinCabeza
              verTodos={() => {
                localStorage.setItem('planear_abrir', 'habitos')
                verPendientes()
              }}
            />
          </Plegable>
        </div>
      )}
    </div>
  )
}

// Resumen de una línea del jefe semanal: horas de la semana y su barra.
function ResumenJefe({ jefe }) {
  return (
    <span className="resumen-plegable">
      <span className="resumen-icono jefe-icono">{jefe?.cobrado ? '🏆' : '👾'}</span>
      <span className="resumen-titulo">{t('Jefe semanal')}</span>
      {jefe?.dificultad ? (
        <>
          <span className={`pastilla ${jefe.cobrado ? 'bien' : ''}`}>
            {jefe.horas_semana}/{jefe.horas} h
          </span>
          <span className="barra mini resumen-barra">
            <span style={{ width: `${Math.min(100, (100 * jefe.horas_semana) / jefe.horas)}%` }} />
          </span>
        </>
      ) : (
        <span className="pastilla peligro">{t('Elige dificultad')}</span>
      )}
    </span>
  )
}
