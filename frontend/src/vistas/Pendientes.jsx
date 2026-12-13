import { useCallback, useEffect, useState } from 'react'
import { enviar, obtener } from '../api.js'
import { desbloquearAudio, sfx } from '../sonido.js'
import { celebrarTarea } from '../efectos.js'
import { modoSesion, recordarArranque } from '../arranque.js'
import Icono from '../Icono.jsx'

const MINUTOS = [15, 25, 50, 90]

// Carga las listas y da una función para cambiarlas (cada ruta devuelve las listas nuevas).
function useListas(avisar) {
  const [listas, setListas] = useState(null)
  useEffect(() => {
    obtener('/api/tareas')
      .then(setListas)
      .catch(() => avisar('No pude cargar tus pendientes', 'malo'))
  }, [avisar])
  const cambiar = useCallback(
    async (ruta, cuerpo, sonido = 'click') => {
      try {
        const l = await enviar(ruta, cuerpo)
        setListas(l)
        if (sonido) sfx(sonido)
        return l
      } catch (error) {
        sfx('error')
        avisar(error.message, 'malo')
        return null
      }
    },
    [avisar],
  )
  return [listas, cambiar]
}

function FormNueva({ listaId, cambiar, compacto }) {
  const [texto, setTexto] = useState('')
  const [minutos, setMinutos] = useState(25)
  return (
    <form
      className="nueva-tarea"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!texto.trim()) return
        if (await cambiar('/api/tareas', { lista_id: listaId, texto, minutos }, 'ok')) setTexto('')
      }}
    >
      <input
        value={texto}
        maxLength={200}
        placeholder={compacto ? 'Agregar pendiente…' : 'Ej: leer el capítulo 3 de física'}
        onChange={(e) => setTexto(e.target.value)}
      />
      <select value={minutos} onChange={(e) => setMinutos(Number(e.target.value))} title="Minutos de la sesión">
        {MINUTOS.map((m) => (
          <option key={m} value={m}>
            {m} min
          </option>
        ))}
      </select>
      <button type="submit" className="azul" disabled={!texto.trim()} title="Agregar">
        <Icono nombre="mas" tamano={20} />
      </button>
    </form>
  )
}

// Tareas terminadas seguidas (en menos de 12 s) suben el combo: más chispas y un tono más alto.
let ultimaHecha = 0
let comboTareas = 0

function Tarea({ t, cambiar, empezar, primera, ultima, compacto, restantes = 2 }) {
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState(t.texto)
  const [celebrando, setCelebrando] = useState(false)

  async function marcar(e) {
    if (celebrando) return
    if (t.hecha) {
      cambiar(`/api/tareas/${t.id}`, { hecha: false }, 'desmarcar')
      return
    }
    // Primero la celebración y después la tarea se va a "Hechas", para que se alcance a ver.
    const ahora = Date.now()
    comboTareas = ahora - ultimaHecha < 12000 ? comboTareas + 1 : 1
    ultimaHecha = ahora
    const listaCompleta = restantes === 1
    setCelebrando(true)
    sfx('tarea', comboTareas)
    if (listaCompleta) setTimeout(() => sfx('listaCompleta'), 380)
    celebrarTarea(e.currentTarget, { combo: comboTareas, listaCompleta })
    await new Promise((r) => setTimeout(r, 850))
    const ok = await cambiar(`/api/tareas/${t.id}`, { hecha: true }, null)
    if (!ok) setCelebrando(false)
  }

  function siguienteDuracion() {
    const i = MINUTOS.indexOf(t.minutos)
    cambiar(`/api/tareas/${t.id}`, { minutos: MINUTOS[(i + 1) % MINUTOS.length] })
  }

  return (
    <li className={`tarea ${t.hecha ? 'hecha' : ''} ${t.en_curso ? 'en-curso' : ''} ${celebrando ? 'celebrando' : ''}`}>
      <button className="casilla" data-sfx="ninguno" onClick={marcar} title={t.hecha ? 'Desmarcar' : 'Marcar como hecha'}>
        {t.hecha || celebrando ? (
          <svg className="palomita" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : null}
      </button>
      {editando ? (
        <form
          className="tarea-edicion"
          onSubmit={async (e) => {
            e.preventDefault()
            if (await cambiar(`/api/tareas/${t.id}`, { texto })) setEditando(false)
          }}
        >
          <input value={texto} maxLength={200} autoFocus onChange={(e) => setTexto(e.target.value)} onBlur={() => setEditando(false)} />
        </form>
      ) : (
        <span className="tarea-texto" onDoubleClick={() => !compacto && setEditando(true)} title={compacto ? t.texto : 'Doble clic para editar'}>
          {t.texto}
          {t.sesiones > 0 && <small> · {Math.round(t.minutos_estudiados)} min estudiados</small>}
        </span>
      )}
      <button className="chico tarea-minutos" data-sfx="tab" onClick={siguienteDuracion} disabled={t.hecha} title="Cambiar duración">
        {t.minutos} min
      </button>
      {!compacto && (
        <>
          <button className="chico icono" data-sfx="mover" onClick={() => cambiar(`/api/tareas/${t.id}/mover`, { direccion: -1 })} disabled={primera} title="Subir">
            <Icono nombre="arriba" tamano={16} />
          </button>
          <button className="chico icono" data-sfx="mover" onClick={() => cambiar(`/api/tareas/${t.id}/mover`, { direccion: 1 })} disabled={ultima} title="Bajar">
            <Icono nombre="abajo" tamano={16} />
          </button>
          <button className="chico icono peligro-suave" data-sfx="borrar" onClick={() => cambiar(`/api/tareas/${t.id}/borrar`)} title="Borrar">
            <Icono nombre="cruz" tamano={14} />
          </button>
        </>
      )}
      {!t.hecha && (
        <button className="primario chico tarea-jugar" data-sfx="ninguno" onClick={() => empezar(t)} title="Empezar una sesión con esta tarea">
          <Icono nombre="play" tamano={16} />
        </button>
      )}
    </li>
  )
}

function iniciarTarea(accion) {
  return (t) => {
    desbloquearAudio()
    recordarArranque({ mision: t.texto, minutos: t.minutos, tarea_id: t.id })
    accion(`/api/tareas/${t.id}/iniciar`, { pomodoro: modoSesion() === 'pomodoro' })
  }
}

// Versión chica para la pantalla de Inicio: lo próximo por hacer, listo para empezar.
export function PendientesCompacto({ avisar, accion, verTodo }) {
  const [listas, cambiar] = useListas(avisar)
  const [listaId, setListaId] = useState(null)
  if (!listas) return null
  const lista = listas.find((l) => l.id === listaId) || listas[0]
  const pendientes = lista.tareas.filter((t) => !t.hecha)
  const hechas = lista.tareas.length - pendientes.length
  return (
    <div className="tarjeta pendientes compacto">
      <div className="pendientes-cabeza">
        <h2><Icono nombre="lista" tamano={28} /> Pendientes</h2>
        {listas.length > 1 && (
          <select value={lista.id} onChange={(e) => setListaId(Number(e.target.value))}>
            {listas.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nombre}
              </option>
            ))}
          </select>
        )}
        <button className="chico" data-sfx="tab" onClick={verTodo}>
          Ver todo
        </button>
      </div>
      {lista.tareas.length > 0 && (
        <div className="barra mini" title={`${hechas} de ${lista.tareas.length} hechas`}>
          <span style={{ width: `${(100 * hechas) / lista.tareas.length}%` }} />
        </div>
      )}
      <ul className="lista-tareas">
        {pendientes.slice(0, 5).map((t) => (
          <Tarea key={t.id} t={t} cambiar={cambiar} empezar={iniciarTarea(accion)} compacto restantes={pendientes.length} />
        ))}
        {pendientes.length === 0 && <li className="nota vacia">Nada pendiente. Agrega algo para empezarlo con un clic.</li>}
        {pendientes.length > 5 && <li className="nota vacia">y {pendientes.length - 5} más…</li>}
      </ul>
      <FormNueva listaId={lista.id} cambiar={cambiar} compacto />
    </div>
  )
}

// Pestaña completa: varias listas, ordenar, editar y borrar.
export default function Pendientes({ avisar, accion }) {
  const [listas, cambiar] = useListas(avisar)
  const [listaId, setListaId] = useState(null)
  const [nombreNueva, setNombreNueva] = useState('')
  const [renombrando, setRenombrando] = useState(false)
  const [nombre, setNombre] = useState('')
  const [verHechas, setVerHechas] = useState(false)

  if (!listas) return <p className="cargando">Cargando…</p>
  const lista = listas.find((l) => l.id === listaId) || listas[0]
  const pendientes = lista.tareas.filter((t) => !t.hecha)
  const hechas = lista.tareas.filter((t) => t.hecha)
  const minutosTotales = pendientes.reduce((a, t) => a + t.minutos, 0)

  return (
    <div className="pendientes-vista">
      <aside className="tarjeta listas-lado">
        <h2>Mis listas</h2>
        <nav>
          {listas.map((l) => {
            const n = l.tareas.filter((t) => !t.hecha).length
            return (
              <button key={l.id} data-sfx="tab" className={l.id === lista.id ? 'activo' : ''} onClick={() => setListaId(l.id)}>
                <span>{l.nombre}</span>
                <b>{n}</b>
              </button>
            )
          })}
        </nav>
        <form
          className="fila"
          onSubmit={async (e) => {
            e.preventDefault()
            const l = await cambiar('/api/tareas/listas', { nombre: nombreNueva }, 'ok')
            if (l) {
              setNombreNueva('')
              setListaId(l[l.length - 1].id)
            }
          }}
        >
          <input value={nombreNueva} maxLength={60} placeholder="Nueva lista" onChange={(e) => setNombreNueva(e.target.value)} />
          <button type="submit" disabled={!nombreNueva.trim()} title="Crear lista">
            <Icono nombre="mas" tamano={18} />
          </button>
        </form>
      </aside>

      <section className="tarjeta pendientes">
        <div className="pendientes-cabeza">
          {renombrando ? (
            <form
              className="fila"
              onSubmit={async (e) => {
                e.preventDefault()
                if (await cambiar(`/api/tareas/listas/${lista.id}`, { nombre })) setRenombrando(false)
              }}
            >
              <input value={nombre} maxLength={60} autoFocus onChange={(e) => setNombre(e.target.value)} />
              <button type="submit">Guardar</button>
            </form>
          ) : (
            <h1
              title="Doble clic para renombrar"
              onDoubleClick={() => {
                setNombre(lista.nombre)
                setRenombrando(true)
              }}
            >
              {lista.nombre}
            </h1>
          )}
          <span className="nota">
            {pendientes.length} pendiente(s) · {minutosTotales} min
          </span>
        </div>

        <FormNueva listaId={lista.id} cambiar={cambiar} />

        <ul className="lista-tareas">
          {pendientes.map((t, i) => (
            <Tarea
              key={t.id}
              t={t}
              cambiar={cambiar}
              empezar={iniciarTarea(accion)}
              primera={i === 0}
              ultima={i === pendientes.length - 1}
              restantes={pendientes.length}
            />
          ))}
          {pendientes.length === 0 && <li className="nota vacia">¡Todo listo en esta lista! 🎉</li>}
        </ul>

        {hechas.length > 0 && (
          <div className="hechas">
            <button className="chico" onClick={() => setVerHechas(!verHechas)}>
              {verHechas ? '▾' : '▸'} Hechas ({hechas.length})
            </button>
            {verHechas && (
              <>
                <ul className="lista-tareas">
                  {hechas.map((t) => (
                    <Tarea key={t.id} t={t} cambiar={cambiar} empezar={() => {}} primera ultima />
                  ))}
                </ul>
                <button className="chico" onClick={() => cambiar(`/api/tareas/listas/${lista.id}/borrar-hechas`)}>
                  Borrar las hechas
                </button>
              </>
            )}
          </div>
        )}

        <div className="acciones pie-lista">
          <span className="nota">Doble clic en una tarea o en el título para editarlos. ▶ empieza la sesión al instante.</span>
          {listas.length > 1 && (
            <button
              className="chico peligro-suave"
              onClick={() => {
                if (lista.tareas.length === 0 || borrarConfirmado(lista)) {
                  cambiar(`/api/tareas/listas/${lista.id}/borrar`)
                  setListaId(null)
                } else {
                  sfx('alerta')
                  avisar(`La lista tiene ${lista.tareas.length} tarea(s). Haz clic otra vez para borrarla.`, 'malo')
                }
              }}
            >
              Borrar lista
            </button>
          )}
        </div>
      </section>
    </div>
  )
}

// Evitamos cuadros de diálogo del navegador: se pide un segundo clic en vez de confirm().
const pendientesDeBorrar = new Set()
function borrarConfirmado(lista) {
  if (pendientesDeBorrar.has(lista.id)) {
    pendientesDeBorrar.delete(lista.id)
    return true
  }
  pendientesDeBorrar.add(lista.id)
  setTimeout(() => pendientesDeBorrar.delete(lista.id), 3000)
  return false
}
