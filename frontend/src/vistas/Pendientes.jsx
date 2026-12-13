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

const SIN_OPCIONES = { fecha_limite: '', repetir: '', pasos: '' }

function FormNueva({ listaId, cambiar, compacto, hoy = false }) {
  const [texto, setTexto] = useState('')
  const [minutos, setMinutos] = useState(25)
  const [abiertas, setAbiertas] = useState(false)
  const [paraHoy, setParaHoy] = useState(hoy)
  const [op, setOp] = useState(SIN_OPCIONES)
  const cuantas = [op.fecha_limite, op.repetir, op.pasos.trim()].filter(Boolean).length + (paraHoy && !hoy ? 1 : 0)
  return (
    <form
      className="nueva-tarea"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!texto.trim()) return
        const cuerpo = { lista_id: listaId, texto, minutos, hoy: paraHoy, ...op, fecha_limite: op.fecha_limite || null }
        if (await cambiar('/api/tareas', cuerpo, 'ok')) {
          setTexto('')
          setOp(SIN_OPCIONES)
          setParaHoy(hoy)
          setAbiertas(false)
        }
      }}
    >
      <input
        value={texto}
        maxLength={200}
        placeholder={compacto ? 'Agregar pendiente…' : hoy ? 'Agregar algo para hoy…' : 'Ej: leer el capítulo 3 de física'}
        onChange={(e) => setTexto(e.target.value)}
      />
      <select value={minutos} onChange={(e) => setMinutos(Number(e.target.value))} title="Minutos de la sesión">
        {MINUTOS.map((m) => (
          <option key={m} value={m}>
            {m} min
          </option>
        ))}
      </select>
      <button
        type="button"
        className={`icono opciones-nueva ${abiertas ? 'activo' : ''}`}
        data-sfx="abrir"
        onClick={() => setAbiertas(!abiertas)}
        title="Más opciones: Hoy, fecha límite, repetir y pasos"
      >
        <Icono nombre="engrane" tamano={18} />
        {cuantas > 0 && <b className="cuantas">{cuantas}</b>}
      </button>
      <button type="submit" className="azul" disabled={!texto.trim()} title="Agregar">
        <Icono nombre="mas" tamano={20} />
      </button>
      {abiertas && (
        <div className="nueva-opciones">
          <label className="check">
            <input type="checkbox" checked={paraHoy} onChange={(e) => setParaHoy(e.target.checked)} />
            ☀ Para hoy
          </label>
          <label>
            Fecha límite
            <input type="date" value={op.fecha_limite} onChange={(e) => setOp({ ...op, fecha_limite: e.target.value })} />
          </label>
          <label>
            Repetir
            <select value={op.repetir} onChange={(e) => setOp({ ...op, repetir: e.target.value })}>
              {Object.entries(REPETIR).map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="ancho">
            Pasos pequeños (uno por línea)
            <textarea
              rows={3}
              maxLength={4000}
              value={op.pasos}
              placeholder={'Abrir el libro en la página 40\nLeer 2 páginas\nHacer el ejercicio 1'}
              onChange={(e) => setOp({ ...op, pasos: e.target.value })}
            />
          </label>
        </div>
      )}
    </form>
  )
}

export const REPETIR = { '': 'No se repite', diario: 'Cada día', laborables: 'De lunes a viernes', semanal: 'Cada semana' }

// "vence mañana", "en 3 días"… y si conviene pintarlo de alerta.
export function textoLimite(dias) {
  if (dias === null || dias === undefined) return null
  if (dias < 0) return { texto: dias === -1 ? 'venció ayer' : `venció hace ${-dias} días`, clase: 'vencida' }
  if (dias === 0) return { texto: 'vence hoy', clase: 'vencida' }
  if (dias === 1) return { texto: 'vence mañana', clase: 'pronto' }
  if (dias < 7) return { texto: `en ${dias} días`, clase: dias <= 3 ? 'pronto' : '' }
  return { texto: `en ${dias} días`, clase: '' }
}

// Etiquetas chiquitas junto al nombre: pasos, fecha límite, repetición y tomates.
function Etiquetas({ t, pomodoro }) {
  const limite = textoLimite(t.dias_para_limite)
  const pasosHechos = t.pasos.filter((p) => p.hecho).length
  return (
    <span className="tarea-etiquetas">
      {t.pasos.length > 0 && (
        <span className="chip-tarea" title="Pasos hechos">
          ☰ {pasosHechos}/{t.pasos.length}
        </span>
      )}
      {limite && !t.hecha && (
        <span className={`chip-tarea ${limite.clase}`} title={`Fecha límite: ${t.fecha_limite}`}>
          📅 {limite.texto}
        </span>
      )}
      {t.repetir && (
        <span className="chip-tarea" title={REPETIR[t.repetir]}>
          ↻
        </span>
      )}
      {pomodoro ? (
        <span className={`chip-tarea ${t.tomates >= t.tomates_estimados ? 'lleno' : ''}`} title="Pomodoros hechos / estimados">
          🍅 {t.tomates}/{t.tomates_estimados}
        </span>
      ) : (
        t.sesiones > 0 && <small> · {Math.round(t.minutos_estudiados)} min estudiados</small>
      )}
    </span>
  )
}

// Lo que se abre debajo de un pendiente: sus pasos, la fecha límite y si se repite.
function Detalle({ t, cambiar }) {
  const [paso, setPaso] = useState('')
  async function agregar(texto) {
    if (!texto.trim()) return
    if (await cambiar(`/api/tareas/${t.id}/pasos`, { texto }, 'ok')) setPaso('')
  }
  return (
    <div className="tarea-detalle">
      <div className="pasos">
        <span className="nota">Pasos pequeños: el primero debería tomarte menos de 2 minutos.</span>
        <ul>
          {t.pasos.map((p) => (
            <li key={p.id} className={p.hecho ? 'hecho' : ''}>
              <button
                className="casilla mini"
                data-sfx="ninguno"
                onClick={() => cambiar(`/api/pasos/${p.id}`, { hecho: !p.hecho }, p.hecho ? 'desmarcar' : 'marcar')}
                title={p.hecho ? 'Desmarcar' : 'Marcar paso'}
              >
                {p.hecho ? '✓' : ''}
              </button>
              <span>{p.texto}</span>
              <button className="chico icono peligro-suave" data-sfx="borrar" onClick={() => cambiar(`/api/pasos/${p.id}/borrar`)} title="Borrar paso">
                <Icono nombre="cruz" tamano={12} />
              </button>
            </li>
          ))}
        </ul>
        <form
          className="fila"
          onSubmit={(e) => {
            e.preventDefault()
            agregar(paso)
          }}
        >
          <input
            value={paso}
            maxLength={120}
            placeholder={t.pasos.length ? 'Otro paso…' : 'Ej: abrir el libro en la página 40'}
            onChange={(e) => setPaso(e.target.value)}
            onPaste={(e) => {
              // Pegar varias líneas crea un paso por línea.
              const texto = e.clipboardData.getData('text')
              if (texto.includes('\n')) {
                e.preventDefault()
                agregar(texto)
              }
            }}
          />
          <button type="submit" disabled={!paso.trim()} title="Agregar paso">
            <Icono nombre="mas" tamano={16} />
          </button>
        </form>
      </div>
      <div className="tarea-opciones">
        <label>
          Fecha límite
          <span className="fila">
            <input type="date" value={t.fecha_limite || ''} onChange={(e) => cambiar(`/api/tareas/${t.id}`, { fecha_limite: e.target.value || null })} />
            {t.fecha_limite && (
              <button className="chico icono" onClick={() => cambiar(`/api/tareas/${t.id}`, { fecha_limite: null })} title="Quitar fecha">
                <Icono nombre="cruz" tamano={12} />
              </button>
            )}
          </span>
        </label>
        <label>
          Repetir
          <select value={t.repetir || ''} onChange={(e) => cambiar(`/api/tareas/${t.id}`, { repetir: e.target.value })}>
            {Object.entries(REPETIR).map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  )
}

// Tareas terminadas seguidas (en menos de 12 s) suben el combo: más chispas y un tono más alto.
let ultimaHecha = 0
let comboTareas = 0

function Tarea({ t, cambiar, empezar, primera, ultima, compacto, restantes = 2, lista, sinMover }) {
  const [editando, setEditando] = useState(false)
  const [abierta, setAbierta] = useState(false)
  const pomodoro = modoSesion() === 'pomodoro'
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
    <>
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
          {lista && <small className="tarea-lista"> · {lista}</small>}
        </span>
      )}
      {!editando && <Etiquetas t={t} pomodoro={pomodoro} />}
      <button className="chico tarea-minutos" data-sfx="tab" onClick={siguienteDuracion} disabled={t.hecha} title="Cambiar duración">
        {t.minutos} min
      </button>
      {!t.hecha && (
        <button
          className={`chico icono tarea-hoy ${t.en_hoy ? 'activo' : ''}`}
          data-sfx="tab"
          onClick={() => cambiar(`/api/tareas/${t.id}`, { hoy: !t.en_hoy })}
          title={t.en_hoy ? 'Quitar de Hoy' : 'Agregar a Hoy'}
        >
          ☀
        </button>
      )}
      {!compacto && (
        <>
          <button className={`chico icono ${abierta ? 'activo' : ''}`} data-sfx="abrir" onClick={() => setAbierta(!abierta)} title="Pasos, fecha límite y repetir">
            {abierta ? '▾' : '▸'}
          </button>
          {!sinMover && (
            <>
              <button className="chico icono" data-sfx="mover" onClick={() => cambiar(`/api/tareas/${t.id}/mover`, { direccion: -1 })} disabled={primera} title="Subir">
                <Icono nombre="arriba" tamano={16} />
              </button>
              <button className="chico icono" data-sfx="mover" onClick={() => cambiar(`/api/tareas/${t.id}/mover`, { direccion: 1 })} disabled={ultima} title="Bajar">
                <Icono nombre="abajo" tamano={16} />
              </button>
            </>
          )}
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
    {abierta && !compacto && (
      <li className="tarea-detalle-li">
        <Detalle t={t} cambiar={cambiar} />
      </li>
    )}
    </>
  )
}

function iniciarTarea(accion) {
  return (t) => {
    desbloquearAudio()
    recordarArranque({ mision: t.texto, minutos: t.minutos, tarea_id: t.id })
    accion(`/api/tareas/${t.id}/iniciar`, { pomodoro: modoSesion() === 'pomodoro' })
  }
}

// Todo lo que está en "Hoy" (de cualquier lista) y lo que conviene agregar.
export function deHoy(listas) {
  const todas = listas.flatMap((l) => l.tareas.map((t) => ({ ...t, lista: l.nombre })))
  const hoy = todas.filter((t) => t.en_hoy)
  return {
    pendientes: hoy.filter((t) => !t.hecha),
    hechas: hoy.filter((t) => t.hecha),
    sugeridas: todas.filter((t) => t.sugerida),
  }
}

// Versión chica para la pantalla de Inicio: lo próximo por hacer, listo para empezar.
// Si tienes algo en "Hoy", eso va primero.
export function PendientesCompacto({ avisar, accion, verTodo }) {
  const [listas, cambiar] = useListas(avisar)
  const [listaId, setListaId] = useState(null)
  if (!listas) return null
  const hoy = deHoy(listas)
  const hayHoy = hoy.pendientes.length + hoy.hechas.length > 0
  const elegida = listaId ?? (hayHoy ? 'hoy' : listas[0].id)
  const lista = elegida === 'hoy' ? null : listas.find((l) => l.id === elegida) || listas[0]
  const pendientes = lista ? lista.tareas.filter((t) => !t.hecha) : hoy.pendientes
  const total = lista ? lista.tareas.length : hoy.pendientes.length + hoy.hechas.length
  const hechas = total - pendientes.length
  return (
    <div className="tarjeta pendientes compacto">
      <div className="pendientes-cabeza">
        <h2><Icono nombre="lista" tamano={28} /> Pendientes</h2>
        {(listas.length > 1 || hayHoy) && (
          <select value={elegida} onChange={(e) => setListaId(e.target.value === 'hoy' ? 'hoy' : Number(e.target.value))}>
            {hayHoy && <option value="hoy">☀ Hoy</option>}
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
      {total > 0 && (
        <div className="barra mini" title={`${hechas} de ${total} hechas`}>
          <span style={{ width: `${(100 * hechas) / total}%` }} />
        </div>
      )}
      <ul className="lista-tareas">
        {pendientes.slice(0, 5).map((t) => (
          <Tarea key={t.id} t={t} cambiar={cambiar} empezar={iniciarTarea(accion)} compacto restantes={pendientes.length} />
        ))}
        {pendientes.length === 0 && (
          <li className="nota vacia">{lista ? 'Nada pendiente. Agrega algo para empezarlo con un clic.' : '¡Hiciste todo lo de hoy! 🎉'}</li>
        )}
        {pendientes.length > 5 && <li className="nota vacia">y {pendientes.length - 5} más…</li>}
      </ul>
      <FormNueva listaId={lista ? lista.id : listas[0].id} cambiar={cambiar} compacto hoy={!lista} />
    </div>
  )
}

// "Hoy": de 1 a 3 cosas elegidas de cualquier lista. Se vacía cada noche y al día
// siguiente te sugiere lo que quedó pendiente y lo que está por vencer.
function VistaHoy({ listas, cambiar, accion }) {
  const [verHechas, setVerHechas] = useState(false)
  const { pendientes, hechas, sugeridas } = deHoy(listas)
  const minutosTotales = pendientes.reduce((a, t) => a + t.minutos, 0)
  return (
    <section className="tarjeta pendientes">
      <div className="pendientes-cabeza">
        <h1>☀ Hoy</h1>
        <span className="nota">
          {pendientes.length} pendiente(s) · {minutosTotales} min
        </span>
      </div>

      <FormNueva listaId={listas[0].id} cambiar={cambiar} hoy />

      <ul className="lista-tareas">
        {pendientes.map((t) => (
          <Tarea key={t.id} t={t} cambiar={cambiar} empezar={iniciarTarea(accion)} sinMover restantes={pendientes.length} lista={t.lista} />
        ))}
        {pendientes.length === 0 && (
          <li className="nota vacia">
            {hechas.length ? '¡Hiciste todo lo de hoy! 🎉' : 'Elige de 1 a 3 cosas para hoy con ☀. Menos es más: lo importante es empezar.'}
          </li>
        )}
      </ul>
      {pendientes.length > 3 && <p className="nota aviso-hoy">Llevas {pendientes.length} cosas para hoy. Con 3 bien hechas ya es un gran día.</p>}

      {sugeridas.length > 0 && (
        <div className="sugeridas">
          <h3>Sugerencias</h3>
          <ul className="lista-tareas">
            {sugeridas.map((t) => (
              <li key={t.id} className="tarea sugerida">
                <span className={`chip-tarea ${t.sugerida === 'quedó pendiente' ? '' : 'vencida'}`}>{t.sugerida}</span>
                <span className="tarea-texto">
                  {t.texto}
                  <small className="tarea-lista"> · {t.lista}</small>
                </span>
                <button className="chico" data-sfx="ok" onClick={() => cambiar(`/api/tareas/${t.id}`, { hoy: true })}>
                  ☀ A Hoy
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {hechas.length > 0 && (
        <div className="hechas">
          <button className="chico" onClick={() => setVerHechas(!verHechas)}>
            {verHechas ? '▾' : '▸'} Hechas hoy ({hechas.length})
          </button>
          {verHechas && (
            <ul className="lista-tareas">
              {hechas.map((t) => (
                <Tarea key={t.id} t={t} cambiar={cambiar} empezar={() => {}} sinMover lista={t.lista} />
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}

// Pestaña completa: "Hoy", varias listas, ordenar, editar y borrar.
export default function Pendientes({ avisar, accion }) {
  const [listas, cambiar] = useListas(avisar)
  const [listaId, setListaId] = useState(null)
  const [nombreNueva, setNombreNueva] = useState('')
  const [renombrando, setRenombrando] = useState(false)
  const [nombre, setNombre] = useState('')
  const [verHechas, setVerHechas] = useState(false)

  if (!listas) return <p className="cargando">Cargando…</p>
  const hoy = deHoy(listas)
  // Si ya elegiste algo para hoy (o hay algo por vencer), se abre en "Hoy".
  const elegida = listaId ?? (hoy.pendientes.length + hoy.hechas.length + hoy.sugeridas.length > 0 ? 'hoy' : listas[0].id)
  const enHoy = elegida === 'hoy'
  const lista = listas.find((l) => l.id === elegida) || listas[0]
  const pendientes = lista.tareas.filter((t) => !t.hecha)
  const hechas = lista.tareas.filter((t) => t.hecha)
  const minutosTotales = pendientes.reduce((a, t) => a + t.minutos, 0)

  return (
    <div className="pendientes-vista">
      <aside className="tarjeta listas-lado">
        <h2>Mis listas</h2>
        <nav>
          <button data-sfx="tab" className={`boton-hoy ${enHoy ? 'activo' : ''}`} onClick={() => setListaId('hoy')}>
            <span>☀ Hoy</span>
            <b>{hoy.pendientes.length}</b>
          </button>
          {listas.map((l) => {
            const n = l.tareas.filter((t) => !t.hecha).length
            return (
              <button key={l.id} data-sfx="tab" className={!enHoy && l.id === lista.id ? 'activo' : ''} onClick={() => setListaId(l.id)}>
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

      {enHoy ? (
        <VistaHoy listas={listas} cambiar={cambiar} accion={accion} />
      ) : (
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
          <span className="nota">Doble clic para editar. ▸ abre pasos, fecha límite y repetir. ☀ lo manda a Hoy. ▶ empieza al instante.</span>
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
      )}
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
