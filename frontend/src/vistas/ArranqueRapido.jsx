import { useEffect, useRef, useState } from 'react'
import { obtener } from '../api.js'
import { minutosPreferidos, ultimoArranque } from '../arranque.js'
import { sfx } from '../sonido.js'
import Icono from '../Icono.jsx'

const MINUTOS = [15, 25, 50, 90]

// Ventana de "Empezar ya": eliges un pendiente con un clic o escribes una misión
// nueva. Enter con el campo vacío empieza lo que está marcado.
export default function ArranqueRapido({ empezar, cerrar }) {
  const [tareas, setTareas] = useState(null)
  const [marcada, setMarcada] = useState(0)
  const [texto, setTexto] = useState('')
  const [minutos, setMinutos] = useState(minutosPreferidos)
  const campo = useRef(null)

  useEffect(() => {
    obtener('/api/tareas')
      .then((listas) => {
        const pendientes = []
        for (const l of listas) for (const t of l.tareas) if (!t.hecha) pendientes.push({ ...t, lista: l.nombre })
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
    if (texto.trim()) return empezar({ mision: texto.trim(), minutos })
    const t = opciones[i]
    if (t) return empezar({ mision: t.texto, minutos: t.minutos, tarea_id: t.id || undefined })
    empezar({ mision: '', minutos })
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
          <div className="minutos">
            {MINUTOS.map((m) => (
              <button type="button" key={m} data-sfx="tab" className={minutos === m ? 'activo' : ''} onClick={() => setMinutos(m)}>
                {m}
              </button>
            ))}
          </div>
          {texto.trim() && (
            <button className="primario grande" type="submit" data-sfx="ninguno">
              <Icono nombre="play" tamano={18} /> Empezar · {minutos} min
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
                      <span className="arranque-min">{Math.round(t.minutos)} min</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <button className="primario grande" data-sfx="ninguno" onClick={() => arrancar()}>
                <Icono nombre="play" tamano={18} /> Sesión libre · {minutos} min
              </button>
            )}
          </>
        )}
        <p className="nota arranque-ayuda">Enter empieza · ↑ ↓ elige · Esc cierra</p>
      </div>
    </div>
  )
}
