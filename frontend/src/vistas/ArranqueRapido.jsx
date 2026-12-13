import { useEffect, useRef, useState } from 'react'
import { obtener } from '../api.js'
import {
  ordenarPorUrgencia,
  bloquesPara,
  configPomodoro,
  fijarModoSesion,
  minutosPreferidos,
  modoSesion,
  pomodorosPreferidos,
  textoPomodoro,
  ultimoArranque,
} from '../arranque.js'
import { sfx } from '../sonido.js'
import Icono from '../Icono.jsx'

const MINUTOS = [15, 25, 50, 90]
const POMODOROS = [1, 2, 3, 4]

// Ventana de "Empezar ya": eliges un pendiente con un clic o escribes una misión
// nueva. Enter con el campo vacío empieza lo que está marcado.
// Arriba eliges el modo: Pomodoro (bloques con descansos) o Normal (minutos seguidos).
export default function ArranqueRapido({ empezar, cerrar }) {
  const [tareas, setTareas] = useState(null)
  const [marcada, setMarcada] = useState(0)
  const [texto, setTexto] = useState('')
  const [minutos, setMinutos] = useState(minutosPreferidos)
  const [modo, setModo] = useState(modoSesion)
  const [pomodoros, setPomodoros] = useState(pomodorosPreferidos)
  const [cfg, setCfg] = useState(null)
  const campo = useRef(null)
  const esPomodoro = modo === 'pomodoro'

  useEffect(() => {
    configPomodoro().then(setCfg)
  }, [])

  function cambiarModo(m) {
    setModo(m)
    fijarModoSesion(m)
    campo.current?.focus()
  }

  useEffect(() => {
    obtener('/api/tareas')
      .then((listas) => {
        const pendientes = []
        for (const l of listas) for (const t of l.tareas) if (!t.hecha) pendientes.push({ ...t, lista: t.en_hoy ? `☀ Hoy · ${l.nombre}` : l.nombre })
        pendientes.splice(0, pendientes.length, ...ordenarPorUrgencia(pendientes))
        const u = ultimoArranque()
        // Si tu última misión no era un pendiente, también se ofrece.
        if (u?.mision && !u.tarea_id && !pendientes.some((t) => t.texto === u.mision)) {
          pendientes.push({ id: null, texto: u.mision, minutos: u.minutos || 25, lista: 'Última misión' })
        }
        setTareas(pendientes.slice(0, 6))
      })
      .catch(() => setTareas([]))
    campo.current?.focus()
  }, [])

  const opciones = tareas || []
  function arrancar(i = marcada) {
    const extra = esPomodoro ? { pomodoros } : {}
    if (texto.trim()) return empezar({ mision: texto.trim(), minutos, ...extra })
    const t = opciones[i]
    if (t) {
      // Un pendiente en Pomodoro: sus minutos se vuelven bloques (lo calcula Python).
      if (t.id) return empezar({ mision: t.texto, minutos: t.minutos, tarea_id: t.id, pomodoro: esPomodoro })
      return empezar({ mision: t.texto, minutos: t.minutos, ...(esPomodoro ? { pomodoros: bloquesPara(t.minutos, cfg?.enfoque || 25) } : {}) })
    }
    empezar({ mision: '', minutos, ...extra })
  }

  function tecla(e) {
    if (e.key === 'Escape') cerrar()
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !texto && opciones.length) {
      e.preventDefault()
      setMarcada((m) => (m + (e.key === 'ArrowDown' ? 1 : opciones.length - 1)) % opciones.length)
      sfx('hover')
    }
  }

  return (
    <div className="modal-fondo" onClick={cerrar} onKeyDown={tecla}>
      <div className="tarjeta modal arranque-rapido" onClick={(e) => e.stopPropagation()}>
        <h2>¿Qué vas a hacer?</h2>
        <div className="modo-sesion" role="tablist" aria-label="Modo de sesión">
          <button type="button" data-sfx="tab" className={esPomodoro ? 'activo' : ''} onClick={() => cambiarModo('pomodoro')}>
            🍅 Pomodoro
          </button>
          <button type="button" data-sfx="tab" className={!esPomodoro ? 'activo' : ''} onClick={() => cambiarModo('normal')}>
            Normal
          </button>
        </div>
        <form
          className="arranque-nueva"
          onSubmit={(e) => {
            e.preventDefault()
            arrancar()
          }}
        >
          <input
            ref={campo}
            value={texto}
            maxLength={200}
            placeholder={opciones.length ? 'Escribe una misión nueva… o elige abajo' : 'Escribe tu misión (opcional)'}
            onChange={(e) => setTexto(e.target.value)}
          />
          {esPomodoro ? (
            <div className="minutos" title="Cuántos pomodoros">
              {POMODOROS.map((n) => (
                <button type="button" key={n} data-sfx="tab" className={pomodoros === n ? 'activo' : ''} onClick={() => setPomodoros(n)}>
                  {n} 🍅
                </button>
              ))}
            </div>
          ) : (
            <div className="minutos">
              {MINUTOS.map((m) => (
                <button type="button" key={m} data-sfx="tab" className={minutos === m ? 'activo' : ''} onClick={() => setMinutos(m)}>
                  {m}
                </button>
              ))}
            </div>
          )}
          {esPomodoro && cfg && (
            <p className="nota pomodoro-detalle">
              {textoPomodoro(pomodoros, cfg)} · descanso {cfg.corto} min
              {pomodoros > cfg.cada ? ` (largo de ${cfg.largo} cada ${cfg.cada})` : ''} · cámbialo en Ajustes → Pomodoro
            </p>
          )}
          {texto.trim() && (
            <button className="primario grande" type="submit" data-sfx="ninguno">
              <Icono nombre="play" tamano={18} /> Empezar · {esPomodoro ? textoPomodoro(pomodoros, cfg) : `${minutos} min`}
            </button>
          )}
        </form>
        {!texto.trim() && (
          <>
            {tareas === null ? (
              <p className="nota">Cargando tus pendientes…</p>
            ) : opciones.length ? (
              <ul className="arranque-lista">
                {opciones.map((t, i) => (
                  <li key={`${t.id}-${t.texto}`}>
                    <button
                      data-sfx="ninguno"
                      className={marcada === i ? 'marcada' : ''}
                      onMouseEnter={() => setMarcada(i)}
                      onClick={() => arrancar(i)}
                    >
                      <span className="arranque-play">
                        <Icono nombre="play" tamano={14} />
                      </span>
                      <span className="arranque-texto">
                        {t.texto}
                        <small>{t.lista}</small>
                      </span>
                      <span className="arranque-min">
                        {esPomodoro ? `🍅 ×${bloquesPara(t.minutos, cfg?.enfoque || 25)}` : `${Math.round(t.minutos)} min`}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <button className="primario grande" data-sfx="ninguno" onClick={() => arrancar()}>
                <Icono nombre="play" tamano={18} /> Sesión libre · {esPomodoro ? textoPomodoro(pomodoros, cfg) : `${minutos} min`}
              </button>
            )}
          </>
        )}
        <p className="nota arranque-ayuda">Enter empieza · ↑ ↓ elige · Esc cierra</p>
      </div>
    </div>
  )
}
