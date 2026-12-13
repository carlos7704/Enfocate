import { useCallback, useEffect, useState } from 'react'
import { enviar, obtener } from '../api.js'
import { desbloquearAudio, sfx } from '../sonido.js'
import { celebrarTarea } from '../efectos.js'
import { modoSesion, recordarArranque, desplegarPasos } from '../arranque.js'
import Icono from '../Icono.jsx'
// En este archivo "t" es un pendiente (tarea), así que el traductor se llama "tr".
import { t as tr, tServidor } from '../idioma.js'

const MINUTOS = [15, 25, 50, 90]

// Carga las listas y da una función para cambiarlas (cada ruta devuelve las listas nuevas).
function useListas(avisar) {
  const [listas, setListas] = useState(null)
  useEffect(() => {
    obtener('/api/tareas')
      .then(setListas)
      .catch(() => avisar(tr('No pude cargar tus pendientes'), 'malo'))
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
        avisar(tServidor(error.message), 'malo')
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
        placeholder={compacto ? tr('Agregar pendiente…') : hoy ? tr('Agregar algo para hoy…') : tr('Ej: leer el capítulo 3 de física')}
        onChange={(e) => setTexto(e.target.value)}
      />
      <select value={minutos} onChange={(e) => setMinutos(Number(e.target.value))} title={tr('Minutos de la sesión')}>
        {MINUTOS.map((m) => (
          <option key={m} value={m}>
            {tr('{n} min', { n: m })}
          </option>
        ))}
      </select>
      <button
        type="button"
        className={`icono opciones-nueva ${abiertas ? 'activo' : ''}`}
        data-sfx="abrir"
        onClick={() => setAbiertas(!abiertas)}
        title={tr('Más opciones: Hoy, fecha límite, repetir y pasos')}
      >
        <Icono nombre="engrane" tamano={18} />
        {cuantas > 0 && <b className="cuantas">{cuantas}</b>}
      </button>
      <button type="submit" className="azul" disabled={!texto.trim()} title={tr('Agregar')}>
        <Icono nombre="mas" tamano={20} />
      </button>
      {abiertas && (
        <div className="nueva-opciones">
          <label className="check">
            <input type="checkbox" checked={paraHoy} onChange={(e) => setParaHoy(e.target.checked)} />
            ☀ {tr('Para hoy')}
          </label>
          <label>
            {tr('Fecha límite')}
            <input type="date" value={op.fecha_limite} onChange={(e) => setOp({ ...op, fecha_limite: e.target.value })} />
          </label>
          <label>
            {tr('Repetir')}
            <select value={op.repetir} onChange={(e) => setOp({ ...op, repetir: e.target.value })}>
              {Object.entries(REPETIR).map(([v, n]) => (
                <option key={v} value={v}>
                  {tr(n)}
                </option>
              ))}
            </select>
          </label>
          <label className="ancho">
            {tr('Pasos pequeños (uno por línea)')}
            <textarea
              rows={3}
              maxLength={4000}
              value={op.pasos}
              placeholder={[tr('Abrir el libro en la página 40'), tr('Leer 2 páginas'), tr('Hacer el ejercicio 1')].join('\n')}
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
  if (dias < 0) return { texto: dias === -1 ? tr('venció ayer') : tr('venció hace {n} días', { n: -dias }), clase: 'vencida' }
  if (dias === 0) return { texto: tr('vence hoy'), clase: 'vencida' }
  if (dias === 1) return { texto: tr('vence mañana'), clase: 'pronto' }
  if (dias < 7) return { texto: tr('en {n} días', { n: dias }), clase: dias <= 3 ? 'pronto' : '' }
  return { texto: tr('en {n} días', { n: dias }), clase: '' }
}

// Etiquetas chiquitas junto al nombre: pasos, fecha límite, repetición y tomates.
function Etiquetas({ t, pomodoro, alPulsarPasos }) {
  const limite = textoLimite(t.dias_para_limite)
  const pasosHechos = t.pasos.filter((p) => p.hecho).length
  return (
    <span className="tarea-etiquetas">
      {t.pasos.length > 0 && (
        <span
          className={`chip-tarea ${alPulsarPasos ? 'pulsable' : ''}`}
          title={alPulsarPasos ? tr('Ver los pasos') : tr('Pasos hechos')}
          onClick={alPulsarPasos}
        >
          ☰ {pasosHechos}/{t.pasos.length}
        </span>
      )}
      {limite && !t.hecha && (
        <span className={`chip-tarea ${limite.clase}`} title={tr('Fecha límite: {fecha}', { fecha: t.fecha_limite })}>
          📅 {limite.texto}
        </span>
      )}
      {t.repetir && (
        <span className="chip-tarea" title={tr(REPETIR[t.repetir])}>
          ↻
        </span>
      )}
      {pomodoro ? (
        <span className={`chip-tarea ${t.tomates >= t.tomates_estimados ? 'lleno' : ''}`} title={tr('Pomodoros hechos / estimados')}>
          🍅 {t.tomates}/{t.tomates_estimados}
        </span>
      ) : (
        t.sesiones > 0 && <small> · {tr('{n} min estudiados', { n: Math.round(t.minutos_estudiados) })}</small>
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
        <span className="nota">{tr('Pasos pequeños: el primero debería tomarte menos de 2 minutos.')}</span>
        <ul>
          {t.pasos.map((p) => (
            <li key={p.id} className={p.hecho ? 'hecho' : ''}>
              <button
                className="casilla mini"
                data-sfx="ninguno"
                onClick={() => cambiar(`/api/pasos/${p.id}`, { hecho: !p.hecho }, p.hecho ? 'desmarcar' : 'marcar')}
                title={p.hecho ? tr('Desmarcar') : tr('Marcar paso')}
              >
                {p.hecho ? '✓' : ''}
              </button>
              <span>{p.texto}</span>
              <button className="chico icono peligro-suave" data-sfx="borrar" onClick={() => cambiar(`/api/pasos/${p.id}/borrar`)} title={tr('Borrar paso')}>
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
            placeholder={t.pasos.length ? tr('Otro paso…') : tr('Ej: abrir el libro en la página 40')}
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
          <button type="submit" disabled={!paso.trim()} title={tr('Agregar paso')}>
            <Icono nombre="mas" tamano={16} />
          </button>
        </form>
      </div>
      <div className="tarea-opciones">
        <label>
          {tr('Fecha límite')}
          <span className="fila">
            <input type="date" value={t.fecha_limite || ''} onChange={(e) => cambiar(`/api/tareas/${t.id}`, { fecha_limite: e.target.value || null })} />
            {t.fecha_limite && (
              <button className="chico icono" onClick={() => cambiar(`/api/tareas/${t.id}`, { fecha_limite: null })} title={tr('Quitar fecha')}>
                <Icono nombre="cruz" tamano={12} />
              </button>
            )}
          </span>
        </label>
        <label>
          {tr('Repetir')}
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

  const conPasos = compacto && t.pasos.length > 0
  const Fila = conPasos ? 'div' : 'li'
  const fila = (
    <Fila className={`tarea ${t.hecha ? 'hecha' : ''} ${t.en_curso ? 'en-curso' : ''} ${celebrando ? 'celebrando' : ''}`}>
      <button className="casilla" data-sfx="ninguno" onClick={marcar} title={t.hecha ? tr('Desmarcar') : tr('Marcar como hecha')}>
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
        <span className="tarea-texto" onDoubleClick={() => !compacto && setEditando(true)} title={compacto ? t.texto : tr('Doble clic para editar')}>
          {t.texto}
          {lista && <small className="tarea-lista"> · {tr(lista)}</small>}
        </span>
      )}
      {!editando && <Etiquetas t={t} pomodoro={pomodoro} alPulsarPasos={conPasos ? () => setAbierta(!abierta) : undefined} />}
      <button className="chico tarea-minutos" data-sfx="tab" onClick={siguienteDuracion} disabled={t.hecha} title={tr('Cambiar duración')}>
        {tr('{n} min', { n: t.minutos })}
      </button>
      {!t.hecha && (
        <button
          className={`chico icono tarea-hoy ${t.en_hoy ? 'activo' : ''}`}
          data-sfx="tab"
          onClick={() => cambiar(`/api/tareas/${t.id}`, { hoy: !t.en_hoy })}
          title={t.en_hoy ? tr('Quitar de Hoy') : tr('Agregar a Hoy')}
        >
          ☀
        </button>
      )}
      {!compacto && (
        <>
          <button className={`chico icono ${abierta ? 'activo' : ''}`} data-sfx="abrir" onClick={() => setAbierta(!abierta)} title={tr('Pasos, fecha límite y repetir')}>
            {abierta ? '▾' : '▸'}
          </button>
          {!sinMover && (
            <>
              <button className="chico icono" data-sfx="mover" onClick={() => cambiar(`/api/tareas/${t.id}/mover`, { direccion: -1 })} disabled={primera} title={tr('Subir')}>
                <Icono nombre="arriba" tamano={16} />
              </button>
              <button className="chico icono" data-sfx="mover" onClick={() => cambiar(`/api/tareas/${t.id}/mover`, { direccion: 1 })} disabled={ultima} title={tr('Bajar')}>
                <Icono nombre="abajo" tamano={16} />
              </button>
            </>
          )}
          <button className="chico icono peligro-suave" data-sfx="borrar" onClick={() => cambiar(`/api/tareas/${t.id}/borrar`)} title={tr('Borrar')}>
            <Icono nombre="cruz" tamano={14} />
          </button>
        </>
      )}
      {!t.hecha && (
        <button className="primario chico tarea-jugar" data-sfx="ninguno" onClick={() => empezar(t)} title={tr('Empezar una sesión con esta tarea')}>
          <Icono nombre="play" tamano={16} />
        </button>
      )}
    </Fila>
  )

  // En Estudiar, un pendiente con pasos se despliega al pasar el mouse (o con clic en ☰).
  if (conPasos) {
    return (
      <li className={`tarea-caja ${desplegarPasos() ? 'auto' : ''} ${abierta ? 'abierta' : ''}`}>
        {fila}
        <div className="pasos-mini">
          <div>
            <ul>
              {t.pasos.map((p) => (
                <li key={p.id} className={p.hecho ? 'hecho' : ''}>
                  <button
                    className="casilla mini"
                    data-sfx="ninguno"
                    onClick={() => cambiar(`/api/pasos/${p.id}`, { hecho: !p.hecho }, p.hecho ? 'desmarcar' : 'marcar')}
                    title={p.hecho ? tr('Desmarcar') : tr('Marcar paso')}
                  >
                    {p.hecho ? '✓' : ''}
                  </button>
                  <span>{p.texto}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </li>
    )
  }

  return (
    <>
    {fila}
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
        <h2><Icono nombre="lista" tamano={28} /> {tr('Pendientes')}</h2>
        {(listas.length > 1 || hayHoy) && (
          <select value={elegida} onChange={(e) => setListaId(e.target.value === 'hoy' ? 'hoy' : Number(e.target.value))}>
            {hayHoy && <option value="hoy">☀ {tr('Hoy')}</option>}
            {listas.map((l) => (
              <option key={l.id} value={l.id}>
                {tr(l.nombre)}
              </option>
            ))}
          </select>
        )}
        <button className="chico" data-sfx="tab" onClick={verTodo}>
          {tr('Ver todo')}
        </button>
      </div>
      {total > 0 && (
        <div className="barra mini" title={tr('{n} de {total} hechas', { n: hechas, total })}>
          <span style={{ width: `${(100 * hechas) / total}%` }} />
        </div>
      )}
      <ul className="lista-tareas">
        {pendientes.slice(0, 5).map((t) => (
          <Tarea key={t.id} t={t} cambiar={cambiar} empezar={iniciarTarea(accion)} compacto restantes={pendientes.length} />
        ))}
        {pendientes.length === 0 && (
          <li className="nota vacia">{lista ? tr('Nada pendiente. Agrega algo para empezarlo con un clic.') : tr('¡Hiciste todo lo de hoy!') + ' 🎉'}</li>
        )}
        {pendientes.length > 5 && <li className="nota vacia">{tr('y {n} más…', { n: pendientes.length - 5 })}</li>}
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
        <h1>☀ {tr('Hoy')}</h1>
        <span className="nota">
          {tr('{n} pendiente(s) · {m} min', { n: pendientes.length, m: minutosTotales })}
        </span>
      </div>

      <FormNueva listaId={listas[0].id} cambiar={cambiar} hoy />

      <ul className="lista-tareas">
        {pendientes.map((t) => (
          <Tarea key={t.id} t={t} cambiar={cambiar} empezar={iniciarTarea(accion)} sinMover restantes={pendientes.length} lista={t.lista} />
        ))}
        {pendientes.length === 0 && (
          <li className="nota vacia">
            {hechas.length ? tr('¡Hiciste todo lo de hoy!') + ' 🎉' : tr('Elige de 1 a 3 cosas para hoy con ☀. Menos es más: lo importante es empezar.')}
          </li>
        )}
      </ul>
      {pendientes.length > 3 && <p className="nota aviso-hoy">{tr('Llevas {n} cosas para hoy. Con 3 bien hechas ya es un gran día.', { n: pendientes.length })}</p>}

      {sugeridas.length > 0 && (
        <div className="sugeridas">
          <h3>{tr('Sugerencias')}</h3>
          <ul className="lista-tareas">
            {sugeridas.map((t) => (
              <li key={t.id} className="tarea sugerida">
                <span className={`chip-tarea ${t.sugerida === 'quedó pendiente' ? '' : 'vencida'}`}>{tServidor(t.sugerida)}</span>
                <span className="tarea-texto">
                  {t.texto}
                  <small className="tarea-lista"> · {tr(t.lista)}</small>
                </span>
                <button className="chico" data-sfx="ok" onClick={() => cambiar(`/api/tareas/${t.id}`, { hoy: true })}>
                  ☀ {tr('A Hoy')}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {hechas.length > 0 && (
        <div className="hechas">
          <button className="chico" onClick={() => setVerHechas(!verHechas)}>
            {verHechas ? '▾' : '▸'} {tr('Hechas hoy ({n})', { n: hechas.length })}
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

  if (!listas) return <p className="cargando">{tr('Cargando…')}</p>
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
        <h2>{tr('Mis listas')}</h2>
        <nav>
          <button data-sfx="tab" className={`boton-hoy ${enHoy ? 'activo' : ''}`} onClick={() => setListaId('hoy')}>
            <span>☀ {tr('Hoy')}</span>
            <b>{hoy.pendientes.length}</b>
          </button>
          {listas.map((l) => {
            const n = l.tareas.filter((t) => !t.hecha).length
            return (
              <button key={l.id} data-sfx="tab" className={!enHoy && l.id === lista.id ? 'activo' : ''} onClick={() => setListaId(l.id)}>
                <span>{tr(l.nombre)}</span>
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
          <input value={nombreNueva} maxLength={60} placeholder={tr('Nueva lista')} onChange={(e) => setNombreNueva(e.target.value)} />
          <button type="submit" disabled={!nombreNueva.trim()} title={tr('Crear lista')}>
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
              <button type="submit">{tr('Guardar')}</button>
            </form>
          ) : (
            <h1
              title={tr('Doble clic para renombrar')}
              onDoubleClick={() => {
                setNombre(lista.nombre)
                setRenombrando(true)
              }}
            >
              {tr(lista.nombre)}
            </h1>
          )}
          <span className="nota">
            {tr('{n} pendiente(s) · {m} min', { n: pendientes.length, m: minutosTotales })}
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
          {pendientes.length === 0 && <li className="nota vacia">{tr('¡Todo listo en esta lista!')} 🎉</li>}
        </ul>

        {hechas.length > 0 && (
          <div className="hechas">
            <button className="chico" onClick={() => setVerHechas(!verHechas)}>
              {verHechas ? '▾' : '▸'} {tr('Hechas ({n})', { n: hechas.length })}
            </button>
            {verHechas && (
              <>
                <ul className="lista-tareas">
                  {hechas.map((t) => (
                    <Tarea key={t.id} t={t} cambiar={cambiar} empezar={() => {}} primera ultima />
                  ))}
                </ul>
                <button className="chico" onClick={() => cambiar(`/api/tareas/listas/${lista.id}/borrar-hechas`)}>
                  {tr('Borrar las hechas')}
                </button>
              </>
            )}
          </div>
        )}

        <div className="acciones pie-lista">
          <span className="nota">{tr('Doble clic para editar. ▸ abre pasos, fecha límite y repetir. ☀ lo manda a Hoy. ▶ empieza al instante.')}</span>
          {listas.length > 1 && (
            <button
              className="chico peligro-suave"
              onClick={() => {
                if (lista.tareas.length === 0 || borrarConfirmado(lista)) {
                  cambiar(`/api/tareas/listas/${lista.id}/borrar`)
                  setListaId(null)
                } else {
                  sfx('alerta')
                  avisar(tr('La lista tiene {n} tarea(s). Haz clic otra vez para borrarla.', { n: lista.tareas.length }), 'malo')
                }
              }}
            >
              {tr('Borrar lista')}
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
