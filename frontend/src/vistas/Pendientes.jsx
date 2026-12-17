import { useCallback, useEffect, useRef, useState } from 'react'
import { enviar, obtener } from '../api.js'
import { desbloquearAudio, sfx } from '../sonido.js'
import { celebrarTarea } from '../efectos.js'
import { modoSesion, recordarArranque, desplegarPasos } from '../arranque.js'
import Icono from '../Icono.jsx'
import { useArrastreFisico } from '../arrastre.js'
import Tablero from './Tablero.jsx'
import Habitos, { HabitosDeHoy, useHabitos } from './Habitos.jsx'
import { CabezaMeta, textoHoras } from './MetaLista.jsx'
// En este archivo "t" es un pendiente (tarea), así que el traductor se llama "tr".
import { t as tr, tServidor } from '../idioma.js'
import { sinMovimiento } from '../apariencia.js'

const MINUTOS = [15, 25, 50, 90]

// Cada lista recuerda si la ves como lista o como tablero.
function vistasGuardadas() {
  try {
    return JSON.parse(localStorage.getItem('vista_listas') || '{}')
  } catch {
    return {}
  }
}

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

// Fecha local AAAA-MM-DD a "dias" de hoy.
function fechaEn(dias) {
  const d = new Date()
  d.setDate(d.getDate() + dias)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Un botoncito de opción: se ilumina el elegido; otro clic en el elegido lo quita.
function Chip({ activo, children, onClick, titulo }) {
  return (
    <button type="button" className={`chico chip-opcion ${activo ? 'activo' : ''}`} data-sfx="tab" onClick={onClick} title={titulo}>
      {children}
    </button>
  )
}

// Agregar un pendiente. Al escribir se despliegan solas las opciones para personalizarlo
// (Hoy, duración, fecha límite, repetir y pasos) como botoncitos de un clic; Enter lo agrega.
function FormNueva({ listaId, cambiar, compacto, hoy = false, alAgregar }) {
  const [texto, setTexto] = useState('')
  const [minutos, setMinutos] = useState(25)
  const [paraHoy, setParaHoy] = useState(hoy)
  const [op, setOp] = useState(SIN_OPCIONES)
  const [conPasos, setConPasos] = useState(false)
  const abiertas = texto.trim().length > 0
  const fechas = [
    [tr('Hoy'), fechaEn(0)],
    [tr('Mañana'), fechaEn(1)],
    [tr('En una semana'), fechaEn(7)],
  ]
  const fechaPropia = op.fecha_limite && !fechas.some(([, f]) => f === op.fecha_limite)
  return (
    <form
      className={`nueva-tarea ${compacto ? '' : 'simple'} ${abiertas ? 'escribiendo' : ''}`}
      onSubmit={async (e) => {
        e.preventDefault()
        if (!texto.trim()) return
        const cuerpo = { lista_id: listaId, texto, minutos, hoy: paraHoy, ...op, fecha_limite: op.fecha_limite || null }
        const l = await cambiar('/api/tareas', cuerpo, 'ok')
        if (l) {
          setTexto('')
          setOp(SIN_OPCIONES)
          setParaHoy(hoy)
          setConPasos(false)
          alAgregar?.(l)
        }
      }}
      onKeyDown={(e) => e.key === 'Escape' && setTexto('')}
    >
      <input
        value={texto}
        maxLength={200}
        placeholder={compacto ? tr('Agregar pendiente…') : hoy ? tr('Agregar algo para hoy…') : tr('Agrega un pendiente y presiona Enter…')}
        onChange={(e) => setTexto(e.target.value)}
      />
      <button type="submit" className="azul" disabled={!texto.trim()} title={tr('Agregar')}>
        <Icono nombre="mas" tamano={20} />
      </button>
      <div className="nueva-opciones-caja" aria-hidden={!abiertas}>
        <div>
          <div className="nueva-opciones">
            <div className="fila-opcion">
              <span className="nombre-opcion">⏲ {tr('Duración')}</span>
              {MINUTOS.map((m) => (
                <Chip key={m} activo={minutos === m} onClick={() => setMinutos(m)}>
                  {tr('{n} min', { n: m })}
                </Chip>
              ))}
              {!hoy && (
                <Chip activo={paraHoy} onClick={() => setParaHoy(!paraHoy)} titulo={tr('Para hoy')}>
                  ☀ {tr('Para hoy')}
                </Chip>
              )}
              <Chip activo={conPasos} onClick={() => setConPasos(!conPasos)} titulo={tr('Pasos pequeños (uno por línea)')}>
                ☰ {tr('Pasos')}
              </Chip>
            </div>
            <div className="fila-opcion">
              <span className="nombre-opcion">📅 {tr('Fecha límite')}</span>
              {fechas.map(([nombre, f]) => (
                <Chip key={f} activo={op.fecha_limite === f} onClick={() => setOp({ ...op, fecha_limite: op.fecha_limite === f ? '' : f })}>
                  {nombre}
                </Chip>
              ))}
              <input
                type="date"
                className={`fecha-opcion ${fechaPropia ? 'activo' : ''}`}
                value={op.fecha_limite}
                tabIndex={abiertas ? 0 : -1}
                onChange={(e) => setOp({ ...op, fecha_limite: e.target.value })}
                title={tr('Otra fecha')}
              />
            </div>
            <div className="fila-opcion">
              <span className="nombre-opcion">🔁 {tr('Repetir')}</span>
              {Object.entries(REPETIR_CORTO).map(([v, n]) => (
                <Chip key={v} activo={op.repetir === v} onClick={() => setOp({ ...op, repetir: v })} titulo={tr(REPETIR[v])}>
                  {tr(n)}
                </Chip>
              ))}
            </div>
            {conPasos && (
              <textarea
                rows={3}
                maxLength={4000}
                value={op.pasos}
                autoFocus
                placeholder={[tr('Abrir el libro en la página 40'), tr('Leer 2 páginas'), tr('Hacer el ejercicio 1')].join('\n')}
                onChange={(e) => setOp({ ...op, pasos: e.target.value })}
              />
            )}
          </div>
        </div>
      </div>
    </form>
  )
}

export const REPETIR = { '': 'No se repite', diario: 'Cada día', laborables: 'De lunes a viernes', semanal: 'Cada semana' }
const REPETIR_CORTO = { '': 'No', diario: 'Diario', laborables: 'Lun a vie', semanal: 'Semanal' }

// "vence mañana", "en 3 días"… y si conviene pintarlo de alerta.
export function textoLimite(dias) {
  if (dias === null || dias === undefined) return null
  if (dias < 0) return { texto: dias === -1 ? tr('venció ayer') : tr('venció hace {n} días', { n: -dias }), clase: 'vencida' }
  if (dias === 0) return { texto: tr('vence hoy'), clase: 'vencida' }
  if (dias === 1) return { texto: tr('vence mañana'), clase: 'pronto' }
  if (dias < 7) return { texto: tr('en {n} días', { n: dias }), clase: dias <= 3 ? 'pronto' : '' }
  return { texto: tr('en {n} días', { n: dias }), clase: '' }
}

// Etiquetas chiquitas junto al nombre: pasos, fecha límite, repetición, Hoy y tomates.
// Con "resumidas" solo lo que importa a simple vista (Hoy, pasos, fecha); el resto sale al desplegar.
export function Etiquetas({ t, pomodoro, alPulsarPasos, conHoy, conNotas, resumidas, sinPasos }) {
  const limite = textoLimite(t.dias_para_limite)
  const pasosHechos = t.pasos.filter((p) => p.hecho).length
  return (
    <span className="tarea-etiquetas">
      {conHoy && t.en_hoy && !t.hecha && (
        <span className="chip-tarea pronto" title={tr('Está en Hoy')}>
          ☀
        </span>
      )}
      {t.pasos.length > 0 && !sinPasos && (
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
      {!resumidas && t.repetir && (
        <span className="chip-tarea" title={tr(REPETIR[t.repetir])}>
          ↻
        </span>
      )}
      {!resumidas && conNotas && t.notas && (
        <span className="chip-tarea" title={t.notas}>
          ✎
        </span>
      )}
      {resumidas ? null : pomodoro ? (
        <span className={`chip-tarea ${t.tomates >= t.tomates_estimados ? 'lleno' : ''}`} title={tr('Pomodoros hechos / estimados')}>
          🍅 {t.tomates}/{t.tomates_estimados}
        </span>
      ) : (
        null
      )}
      {!resumidas && t.minutos_estudiados >= 1 && (
        <span className="chip-tarea" title={tr('Tiempo que le has dedicado')}>
          ⏱ {textoHoras(t.minutos_estudiados)}
        </span>
      )}
    </span>
  )
}

// Tareas terminadas seguidas (en menos de 12 s) suben el combo: más chispas y un tono más alto.
let ultimaHecha = 0
let comboTareas = 0

// La casilla con su celebración (la usan la fila de la pestaña y la de Estudiar).
function useMarcar(t, cambiar, restantes) {
  const [celebrando, setCelebrando] = useState(false)
  async function marcar(e) {
    e.stopPropagation()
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
    // La fila se encoge suave al final, así la lista se cierra sin brincar.
    const fila = e.currentTarget.closest('li') || e.currentTarget.closest('.tarea')
    let encoge = null
    await new Promise((r) => setTimeout(r, 600))
    if (fila && !sinMovimiento()) {
      fila.classList.add('se-encoge')
      const cs = getComputedStyle(fila)
      encoge = fila.animate(
        [
          { height: `${fila.offsetHeight}px`, paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom, marginBottom: cs.marginBottom },
          { height: '0px', paddingTop: '0px', paddingBottom: '0px', marginBottom: '0px' },
        ],
        { duration: 300, easing: 'cubic-bezier(.5, 0, .75, 0)', fill: 'forwards' },
      )
      await encoge.finished.catch(() => {})
    } else await new Promise((r) => setTimeout(r, 250))
    const ok = await cambiar(`/api/tareas/${t.id}`, { hecha: true }, null)
    // Ya está en «Hechas»: se quita el encogido (React puede reusar el mismo elemento).
    requestAnimationFrame(() => {
      encoge?.cancel()
      fila?.classList.remove('se-encoge')
    })
    if (!ok) setCelebrando(false)
  }
  return [celebrando, marcar]
}

function Casilla({ t, celebrando, marcar }) {
  return (
    <button className="casilla" data-sfx="ninguno" onClick={marcar} title={t.hecha ? tr('Desmarcar') : tr('Marcar como hecha')}>
      {t.hecha || celebrando ? (
        <svg className="palomita" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : null}
    </button>
  )
}

// Lo que se despliega al pasar el mouse (o con ☰): notas, pasos para palomear y los datos
// que no caben en la fila. Se abre con un pequeño retraso para que pasar de largo no mueva nada.
function Detalle({ t, cambiar, pomodoro, children }) {
  const conPasos = t.pasos.length > 0
  return (
    <div className="detalle-tarea" onClick={(e) => e.stopPropagation()}>
      <div>
        <div className="detalle-dentro">
          {t.notas && <p className="detalle-notas">{t.notas}</p>}
          {conPasos && (
            <ul className="detalle-pasos">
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
          )}
          <div className="detalle-pie">
            <Etiquetas t={t} pomodoro={pomodoro} sinPasos />
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}

// Fila de la pestaña: casilla, nombre, unas pocas etiquetas y ▶. Un clic abre su panel.
// Se arrastra para ordenarla o soltarla en otra lista (o en Hoy).
function FilaTarea({ t, cambiar, empezar, restantes = 2, lista, elegida, alElegir, arrastre }) {
  const [celebrando, marcar] = useMarcar(t, cambiar, restantes)
  const pomodoro = modoSesion() === 'pomodoro'
  const sobre = arrastre?.sobre
  const marca = sobre?.tipo === 'fila' && String(sobre.valor) === String(t.id) ? `soltar-${sobre.lado}` : ''
  const movible = !!arrastre && !t.hecha
  return (
    <li
      className={`tarea fila-tarea ${t.hecha ? 'hecha' : ''} ${t.en_curso ? 'en-curso' : ''} ${celebrando ? 'celebrando' : ''} ${
        elegida ? 'elegida' : ''
      } ${arrastre?.id === t.id ? 'arrastrando' : ''} ${marca}`}
      onClick={(e) => {
        e.stopPropagation()
        alElegir(t.id)
      }}
      onPointerDown={movible ? (e) => arrastre.agarrar(e, t) : undefined}
      data-soltar={movible ? 'fila' : undefined}
      data-valor={movible ? t.id : undefined}
      title={tr('Clic para ver y editar todo')}
    >
      {arrastre && !t.hecha && (
        <span className="asa" aria-hidden="true" title={tr('Arrastra para mover')}>
          ⋮⋮
        </span>
      )}
      <Casilla t={t} celebrando={celebrando} marcar={marcar} />
      <span className="tarea-texto">
        {t.texto}
        {lista && <small className="tarea-lista"> · {tr(lista)}</small>}
      </span>
      <Etiquetas t={t} pomodoro={pomodoro} conHoy={!lista} resumidas />
      {!t.hecha && (
        <button
          className="primario chico tarea-jugar"
          data-sfx="ninguno"
          onClick={(e) => {
            e.stopPropagation()
            empezar(t)
          }}
          title={tr('Empezar una sesión con esta tarea')}
        >
          <Icono nombre="play" tamano={16} />
        </button>
      )}
      {desplegarPasos() && !t.hecha && <Detalle t={t} cambiar={cambiar} pomodoro={pomodoro} />}
    </li>
  )
}

// Fila de Estudiar (compacta): casilla, nombre y ▶. Al pasar el mouse (o con ☰) se despliegan
// las notas, los pasos, la duración y ☀ Hoy.
function Tarea({ t, cambiar, empezar, restantes = 2 }) {
  const [abierta, setAbierta] = useState(false)
  const pomodoro = modoSesion() === 'pomodoro'
  const [celebrando, marcar] = useMarcar(t, cambiar, restantes)

  function siguienteDuracion() {
    const i = MINUTOS.indexOf(t.minutos)
    cambiar(`/api/tareas/${t.id}`, { minutos: MINUTOS[(i + 1) % MINUTOS.length] })
  }

  return (
    <li className={`tarea-caja ${desplegarPasos() ? 'auto' : ''} ${abierta ? 'abierta' : ''}`}>
      <div className={`tarea ${t.hecha ? 'hecha' : ''} ${t.en_curso ? 'en-curso' : ''} ${celebrando ? 'celebrando' : ''}`}>
        <Casilla t={t} celebrando={celebrando} marcar={marcar} />
        <span className="tarea-texto" title={t.texto}>
          {t.texto}
        </span>
        <Etiquetas t={t} pomodoro={pomodoro} alPulsarPasos={() => setAbierta(!abierta)} resumidas />
        {!t.hecha && (
          <button className="primario chico tarea-jugar" data-sfx="ninguno" onClick={() => empezar(t)} title={tr('Empezar una sesión con esta tarea')}>
            <Icono nombre="play" tamano={16} />
          </button>
        )}
      </div>
      <Detalle t={t} cambiar={cambiar} pomodoro={pomodoro}>
        <button className="chico tarea-minutos" data-sfx="tab" onClick={siguienteDuracion} disabled={t.hecha} title={tr('Cambiar duración')}>
          ⏲ {tr('{n} min', { n: t.minutos })}
        </button>
        {!t.hecha && (
          <button
            className={`chico tarea-hoy ${t.en_hoy ? 'activo' : ''}`}
            data-sfx="tab"
            onClick={() => cambiar(`/api/tareas/${t.id}`, { hoy: !t.en_hoy })}
            title={t.en_hoy ? tr('Quitar de Hoy') : tr('Agregar a Hoy')}
          >
            ☀ {t.en_hoy ? tr('En Hoy') : tr('A Hoy')}
          </button>
        )}
      </Detalle>
    </li>
  )
}

// Un campo de texto que guarda solo al salir de él (o con Enter si es de una línea).
// Con "ajustable" es un área que crece con el texto pero Enter guarda (para nombres largos).
export function CampoQueGuarda({ valor, guardar, multilinea, ajustable, ...resto }) {
  const [texto, setTexto] = useState(valor)
  const cancelado = useRef(false)
  useEffect(() => setTexto(valor), [valor])
  const listo = () => {
    if (cancelado.current) {
      cancelado.current = false
      return
    }
    if (texto.trim() !== (valor || '').trim()) guardar(texto)
  }
  const props = {
    value: texto,
    onChange: (e) => setTexto(e.target.value),
    onBlur: listo,
    ...resto,
  }
  if (multilinea) return <textarea {...props} />
  const Etiqueta = ajustable ? 'textarea' : 'input'
  return (
    <Etiqueta
      {...props}
      rows={ajustable ? 1 : undefined}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          e.currentTarget.blur()
        }
        if (e.key === 'Escape') {
          cancelado.current = true
          setTexto(valor)
          e.currentTarget.blur()
          e.stopPropagation()
        }
      }}
    />
  )
}

function enDias(n) {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Todo lo de un pendiente en un solo lugar, siempre a la vista: nada escondido en doble clics.
function PanelTarea({ t, listas, cambiar, empezar, borrar, cerrar }) {
  const [paso, setPaso] = useState('')
  const pomodoro = modoSesion() === 'pomodoro'
  const ed = (cuerpo, sonido) => cambiar(`/api/tareas/${t.id}`, cuerpo, sonido)
  async function agregarPaso(texto) {
    if (!texto.trim()) return
    if (await cambiar(`/api/tareas/${t.id}/pasos`, { texto }, 'ok')) setPaso('')
  }
  const rapidas = [
    [tr('Hoy'), enDias(0)],
    [tr('Mañana'), enDias(1)],
    [tr('En 3 días'), enDias(3)],
    [tr('En una semana'), enDias(7)],
  ]
  const columnas = listas.find((l) => l.id === t.lista_id)?.columnas || []
  const duraciones = MINUTOS.includes(t.minutos) ? MINUTOS : [...MINUTOS, t.minutos].sort((a, b) => a - b)
  return (
    <aside className="tarjeta panel-tarea" key={t.id} onClick={(e) => e.stopPropagation()}>
      <div className="panel-cabeza">
        <CampoQueGuarda
          ajustable
          className="panel-titulo"
          valor={t.texto}
          maxLength={200}
          guardar={(texto) => ed({ texto }, 'ok')}
          title={tr('Clic para cambiar el nombre')}
        />
        <button className="chico icono" data-sfx="cerrar" onClick={cerrar} title={tr('Cerrar (Esc)')}>
          <Icono nombre="cruz" tamano={14} />
        </button>
      </div>

      <section>
        <h4>{tr('Pasos')}</h4>
        {t.pasos.length === 0 && <p className="nota">{tr('Divídelo en pasos pequeños: el primero debería tomarte menos de 2 minutos.')}</p>}
        <ul className="panel-pasos">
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
              <CampoQueGuarda ajustable valor={p.texto} maxLength={120} guardar={(texto) => cambiar(`/api/pasos/${p.id}`, { texto })} />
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
            agregarPaso(paso)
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
                agregarPaso(texto)
              }
            }}
          />
          <button type="submit" disabled={!paso.trim()} title={tr('Agregar paso')}>
            <Icono nombre="mas" tamano={16} />
          </button>
        </form>
      </section>

      <section>
        <h4>{tr('Duración')}</h4>
        <div className="segmentos">
          {duraciones.map((m) => (
            <button key={m} className={`chico ${t.minutos === m ? 'activo' : ''}`} data-sfx="tab" disabled={t.hecha} onClick={() => ed({ minutos: m })}>
              {m}
            </button>
          ))}
          <span className="nota">
            {tr('min')}
            {pomodoro
              ? ` · 🍅 ${tr('{n} de {total}', { n: t.tomates, total: t.tomates_estimados })}`
              : t.sesiones > 0 && ` · ${tr('{n} min estudiados', { n: Math.round(t.minutos_estudiados) })}`}
          </span>
        </div>
      </section>

      {!t.hecha && (
        <section>
          <h4>{tr('Cuándo')}</h4>
          <div className="segmentos">
            <button className={`chico ${t.en_hoy ? 'activo oro' : ''}`} data-sfx="tab" onClick={() => ed({ hoy: !t.en_hoy })}>
              ☀ {t.en_hoy ? tr('En Hoy') : tr('Para hoy')}
            </button>
          </div>
          <span className="sub">{tr('Fecha límite')}</span>
          <div className="segmentos">
            {rapidas.map(([nombre, fecha]) => (
              <button key={nombre} className={`chico ${t.fecha_limite === fecha ? 'activo' : ''}`} data-sfx="tab" onClick={() => ed({ fecha_limite: fecha })}>
                {nombre}
              </button>
            ))}
            <input type="date" value={t.fecha_limite || ''} onChange={(e) => ed({ fecha_limite: e.target.value || null })} title={tr('Otra fecha')} />
            {t.fecha_limite && (
              <button className="chico icono" onClick={() => ed({ fecha_limite: null })} title={tr('Quitar fecha')}>
                <Icono nombre="cruz" tamano={12} />
              </button>
            )}
          </div>
          <span className="sub">{tr('Repetir')}</span>
          <div className="segmentos">
            {Object.keys(REPETIR).map((v) => (
              <button key={v} className={`chico ${(t.repetir || '') === v ? 'activo' : ''}`} data-sfx="tab" onClick={() => ed({ repetir: v })} title={tr(REPETIR[v])}>
                {tr(REPETIR_CORTO[v])}
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <h4>{tr('Notas y material')}</h4>
        <CampoQueGuarda
          multilinea
          rows={3}
          maxLength={2000}
          valor={t.notas || ''}
          placeholder={tr('Página, capítulo, enlace o lo que necesitas tener a la mano. Se ve en la sesión.')}
          guardar={(notas) => ed({ notas }, 'ok')}
        />
      </section>

      {columnas.length > 0 && (
        <section>
          <h4>{tr('Columna del tablero')}</h4>
          <div className="segmentos">
            {columnas.map((c) => (
              <button
                key={c.id}
                className={`chico ${t.columna === c.id ? 'activo' : ''}`}
                data-sfx="tab"
                onClick={() => t.columna !== c.id && cambiar(`/api/tareas/${t.id}/columna`, { columna_id: c.id }, c.tipo === 'hecho' ? 'tarea' : 'mover')}
              >
                {tr(c.nombre)}
              </button>
            ))}
          </div>
        </section>
      )}

      {listas.length > 1 && (
        <section>
          <h4>{tr('Lista')}</h4>
          <select value={t.lista_id} onChange={(e) => ed({ lista_id: Number(e.target.value) }, 'mover')}>
            {listas.map((l) => (
              <option key={l.id} value={l.id}>
                {tr(l.nombre)}
              </option>
            ))}
          </select>
        </section>
      )}

      <div className="panel-pie">
        {!t.hecha && (
          <button className="primario panel-empezar" data-sfx="ninguno" onClick={() => empezar(t)}>
            <Icono nombre="play" tamano={18} /> {tr('Empezar')}
          </button>
        )}
        <button className="peligro-suave" data-sfx="borrar" onClick={() => borrar(t)} title={tr('Borrar')}>
          {tr('Borrar')}
        </button>
      </div>
    </aside>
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

// Lo que tiene fecha límite, agrupado: vencido, hoy, mañana, esta semana y después.
function deProximos(listas) {
  const conFecha = listas
    .flatMap((l) => l.tareas.map((t) => ({ ...t, lista: l.nombre })))
    .filter((t) => !t.hecha && t.dias_para_limite !== null && t.dias_para_limite !== undefined)
    .sort((a, b) => a.dias_para_limite - b.dias_para_limite)
  const grupos = [
    [tr('Vencido'), (d) => d < 0],
    [tr('Hoy'), (d) => d === 0],
    [tr('Mañana'), (d) => d === 1],
    [tr('Esta semana'), (d) => d >= 2 && d <= 6],
    [tr('Más adelante'), (d) => d >= 7],
  ]
  return grupos.map(([nombre, f]) => ({ nombre, tareas: conFecha.filter((t) => f(t.dias_para_limite)) })).filter((g) => g.tareas.length)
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
          <Tarea key={t.id} t={t} cambiar={cambiar} empezar={iniciarTarea(accion)} restantes={pendientes.length} />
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

// Sección plegable de las ya hechas.
function Hechas({ titulo, tareas, filas, children }) {
  const [ver, setVer] = useState(false)
  if (!tareas.length) return null
  return (
    <div className="hechas">
      <button className="chico" onClick={() => setVer(!ver)}>
        {ver ? '▾' : '▸'} {titulo}
      </button>
      {ver && (
        <>
          <ul className="lista-tareas">{tareas.map(filas)}</ul>
          {children}
        </>
      )}
    </div>
  )
}

// "Hoy": de 1 a 3 cosas elegidas de cualquier lista. Se vacía cada noche y al día
// siguiente te sugiere lo que quedó pendiente y lo que está por vencer.
function VistaHoy({ listas, cambiar, fila, habitos }) {
  const { pendientes, hechas, sugeridas } = deHoy(listas)
  const minutosTotales = pendientes.reduce((a, t) => a + t.minutos, 0)
  return (
    <section className="tarjeta pendientes">
      <div className="pendientes-cabeza">
        <h1>☀ {tr('Hoy')}</h1>
        <span className="nota">{tr('{n} pendiente(s) · {m} min', { n: pendientes.length, m: minutosTotales })}</span>
      </div>

      <FormNueva listaId={listas[0].id} cambiar={cambiar} hoy />

      {habitos}

      <ul className="lista-tareas">
        {pendientes.map((t) => fila(t, { lista: t.lista, restantes: pendientes.length }))}
        {pendientes.length === 0 && (
          <li className="nota vacia">
            {hechas.length ? tr('¡Hiciste todo lo de hoy!') + ' 🎉' : tr('Elige de 1 a 3 cosas para hoy: arrástralas aquí o usa ☀ en su panel. Lo importante es empezar.')}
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

      <ConFecha listas={listas} fila={fila} sin={new Set([...pendientes, ...sugeridas].map((t) => t.id))} />

      <Hechas titulo={tr('Hechas hoy ({n})', { n: hechas.length })} tareas={hechas} filas={(t) => fila(t, { lista: t.lista })} />
    </section>
  )
}

// Lo que tiene fecha (antes "Próximos"), dentro de Hoy: sin repetir lo que ya está arriba.
function ConFecha({ listas, fila, sin }) {
  const grupos = deProximos(listas)
    .map((g) => ({ ...g, tareas: g.tareas.filter((t) => !sin.has(t.id)) }))
    .filter((g) => g.tareas.length)
  if (!grupos.length) return null
  return (
    <div className="con-fecha">
      <h3>📅 {tr('Con fecha')}</h3>
      {grupos.map((g) => (
        <div key={g.nombre} className="grupo-proximos">
          <h4>{g.nombre}</h4>
          <ul className="lista-tareas">{g.tareas.map((t) => fila(t, { lista: t.lista }))}</ul>
        </div>
      ))}
    </div>
  )
}

// Arrastrar y soltar (con física, ver arrastre.js): dentro de una lista ordena; sobre otra
// lista (o Hoy) de la barra la manda ahí.
function useArrastre(cambiar, buscar, siguiente) {
  return useArrastreFisico({
    alSoltar(t, lugar) {
      if (lugar.tipo === 'destino') {
        if (lugar.valor === 'hoy') return cambiar(`/api/tareas/${t.id}`, { hoy: true }, 'ok')
        return cambiar(`/api/tareas/${t.id}/colocar`, { lista_id: Number(lugar.valor), antes_de: null }, 'mover')
      }
      const otra = buscar(Number(lugar.valor))
      if (!otra) return
      const antes = lugar.lado === 'despues' ? siguiente(otra) : otra.id
      if (antes === t.id) return
      return cambiar(`/api/tareas/${t.id}/colocar`, { lista_id: otra.lista_id, antes_de: antes ?? null }, 'mover')
    },
  })
}

// Borrar con «Deshacer»: el pendiente se esconde y se borra de verdad a los 6 segundos.
function useBorrarConDeshacer(cambiar) {
  const [porBorrar, setPorBorrar] = useState(null) // { t, timer }
  const ref = useRef(null)
  ref.current = porBorrar
  const confirmar = useCallback(
    (pb) => {
      clearTimeout(pb.timer)
      cambiar(`/api/tareas/${pb.t.id}/borrar`, undefined, null)
    },
    [cambiar],
  )
  // Si sales de la pantalla con uno pendiente de borrar, se borra.
  useEffect(() => () => ref.current && confirmar(ref.current), [confirmar])
  return {
    oculto: porBorrar?.t.id,
    porBorrar,
    borrar(t) {
      if (ref.current) confirmar(ref.current)
      ref.current = null
      sfx('borrar')
      const timer = setTimeout(() => {
        if (ref.current?.t.id !== t.id) return
        confirmar(ref.current)
        ref.current = null
        setPorBorrar(null)
      }, 6000)
      ref.current = { t, timer }
      setPorBorrar(ref.current)
    },
    deshacer() {
      if (!ref.current) return
      clearTimeout(ref.current.timer)
      ref.current = null
      setPorBorrar(null)
      sfx('ok')
    },
  }
}

// Pestaña completa: Hoy, Próximos y tus listas; cada pendiente se abre en un panel.
export default function Pendientes({ avisar, accion }) {
  const [listas, cambiar] = useListas(avisar)
  const [habitos, cambiarHabitos, recargarHabitos] = useHabitos(avisar)
  // Desde Estudiar, «Ver todos» los hábitos abre Planear directo en Hábitos.
  const [listaId, setListaId] = useState(() => {
    const abrir = localStorage.getItem('planear_abrir')
    localStorage.removeItem('planear_abrir')
    return abrir || null
  })
  const [nombreNueva, setNombreNueva] = useState('')
  const [renombrando, setRenombrando] = useState(false)
  const [elegidaId, setElegidaId] = useState(null)
  const [vistas, setVistas] = useState(vistasGuardadas)
  const refs = useRef({})
  const arrastre = useArrastre(
    cambiar,
    (id) => refs.current.todas?.find((t) => t.id === id),
    (t) => refs.current.siguiente?.(t),
  )
  const borrado = useBorrarConDeshacer(cambiar)

  useEffect(() => {
    const tecla = (e) => {
      if (e.key === 'Escape' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) setElegidaId(null)
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])

  if (!listas) return <p className="cargando">{tr('Cargando…')}</p>

  // Lo que está por borrarse ya no se ve en ningún lado.
  const visibles = listas.map((l) => ({ ...l, tareas: l.tareas.filter((t) => t.id !== borrado.oculto) }))
  const hoy = deHoy(visibles)
  // Si ya elegiste algo para hoy (o hay algo por vencer), se abre en "Hoy".
  const vista = listaId ?? (hoy.pendientes.length + hoy.hechas.length + hoy.sugeridas.length + (habitos?.tocan_hoy || 0) > 0 ? 'hoy' : visibles[0].id)
  const lista = visibles.find((l) => l.id === vista) || visibles[0]
  const pendientes = lista.tareas.filter((t) => !t.hecha)
  const hechas = lista.tareas.filter((t) => t.hecha)
  const minutosTotales = pendientes.reduce((a, t) => a + t.minutos, 0)
  const enTablero = vistas[lista.id] === 'tablero'
  const cambiarVista = (v) => {
    const nuevas = { ...vistas, [lista.id]: v }
    setVistas(nuevas)
    localStorage.setItem('vista_listas', JSON.stringify(nuevas))
  }
  const todas = visibles.flatMap((l) => l.tareas)
  const elegida = todas.find((t) => t.id === elegidaId)
  const empezar = iniciarTarea(accion)
  const elegir = (id) => setElegidaId((actual) => (actual === id ? null : id))

  const siguiente = (t) => {
    const i = pendientes.findIndex((x) => x.id === t.id)
    return pendientes[i + 1]?.id ?? null
  }
  refs.current = { todas, siguiente }
  const fila = (t, extra = {}) => (
    <FilaTarea
      key={t.id}
      t={t}
      cambiar={cambiar}
      empezar={empezar}
      elegida={t.id === elegidaId}
      alElegir={elegir}
      {...extra}
    />
  )
  const filaArrastrable = (t, extra) => fila(t, { ...extra, arrastre })
  const sobreBoton = arrastre.sobre?.tipo === 'destino' ? arrastre.sobre.valor : null

  const botonLista = (destino, contenido, activo, extraClase = '') => (
    <button
      key={destino}
      data-sfx="tab"
      className={`${extraClase} ${activo ? 'activo' : ''} ${sobreBoton === String(destino) ? 'destino' : ''}`}
      onClick={() => {
        setListaId(destino)
        if (destino === 'habitos') recargarHabitos()
        setRenombrando(false)
        setElegidaId(null)
      }}
      data-soltar={destino === 'habitos' ? undefined : 'destino'}
      data-valor={destino === 'habitos' ? undefined : destino}
    >
      {contenido}
    </button>
  )

  return (
    <div className={`pendientes-vista ${elegida ? 'con-panel' : ''} ${vista !== 'hoy' && vista !== 'habitos' ? 'viendo-lista' : ''}`} onClick={() => setElegidaId(null)}>
      <aside className="tarjeta listas-lado" onClick={(e) => e.stopPropagation()}>
        <nav>
          {botonLista('hoy', <><span>☀ {tr('Hoy')}</span><b>{hoy.pendientes.length}</b></>, vista === 'hoy', 'boton-hoy')}
          {botonLista(
            'habitos',
            <><span>🔥 {tr('Hábitos')}</span><b>{habitos?.habitos.length ? `${habitos.hechos_hoy}/${habitos.tocan_hoy}` : ''}</b></>,
            vista === 'habitos',
            'boton-hoy',
          )}
        </nav>
        <h3 className="listas-titulo">{tr('Listas')}</h3>
        <nav>
          {visibles.map((l) =>
            botonLista(
              l.id,
              <><span>{tr(l.nombre)}</span><b>{l.tareas.filter((t) => !t.hecha).length}</b></>,
              vista === l.id,
            ),
          )}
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
          <input value={nombreNueva} maxLength={60} placeholder={tr('Nueva lista')} title={tr('Nueva lista (estudio, proyecto, hobby…)')} onChange={(e) => setNombreNueva(e.target.value)} />
          <button type="submit" disabled={!nombreNueva.trim()} title={tr('Crear lista')}>
            <Icono nombre="mas" tamano={18} />
          </button>
        </form>
      </aside>

      <div className="pendientes-centro" onClick={(e) => e.target === e.currentTarget && setElegidaId(null)}>
        {vista === 'hoy' ? (
          <VistaHoy
            listas={visibles}
            cambiar={cambiar}
            fila={fila}
            habitos={<HabitosDeHoy datos={habitos} cambiar={cambiarHabitos} verTodos={() => setListaId('habitos')} />}
          />
        ) : vista === 'habitos' ? (
          <Habitos datos={habitos} cambiar={cambiarHabitos} />
        ) : (
          <section className={`tarjeta pendientes ${enTablero ? 'en-tablero' : ''}`} onClick={(e) => e.stopPropagation()}>
            <div className="pendientes-cabeza">
              {renombrando ? (
                <CampoQueGuarda
                  className="renombrar"
                  valor={lista.nombre}
                  maxLength={60}
                  autoFocus
                  guardar={async (nombre) => {
                    await cambiar(`/api/tareas/listas/${lista.id}`, { nombre })
                    setRenombrando(false)
                  }}
                  onBlurCapture={() => setTimeout(() => setRenombrando(false), 0)}
                />
              ) : (
                <h1>
                  {tr(lista.nombre)}
                  <button className="chico icono" data-sfx="abrir" onClick={() => setRenombrando(true)} title={tr('Cambiar el nombre')}>
                    ✎
                  </button>
                </h1>
              )}
              <span className="nota">{tr('{n} pendiente(s) · {m} min', { n: pendientes.length, m: minutosTotales })}</span>
              <div className="cambiar-vista" role="tablist">
                <button className={`chico ${enTablero ? '' : 'activo'}`} data-sfx="tab" onClick={() => cambiarVista('lista')}>
                  ☰ {tr('Lista')}
                </button>
                <button className={`chico ${enTablero ? 'activo' : ''}`} data-sfx="tab" onClick={() => cambiarVista('tablero')}>
                  ▦ {tr('Tablero')}
                </button>
              </div>
            </div>
            <CabezaMeta key={lista.id} lista={lista} cambiar={cambiar} />

            {enTablero ? (
              <Tablero lista={lista} cambiar={cambiar} empezar={empezar} elegidaId={elegidaId} alElegir={elegir} />
            ) : (
              <>
                <FormNueva listaId={lista.id} cambiar={cambiar} />

                <ul className="lista-tareas">
                  {pendientes.map((t) => filaArrastrable(t, { restantes: pendientes.length }))}
                  {pendientes.length === 0 && <li className="nota vacia">{tr('¡Todo listo en esta lista!')} 🎉</li>}
                </ul>

                <Hechas titulo={tr('Hechas ({n})', { n: hechas.length })} tareas={hechas} filas={(t) => fila(t)}>
                  <button className="chico" onClick={() => cambiar(`/api/tareas/listas/${lista.id}/borrar-hechas`)}>
                    {tr('Borrar las hechas')}
                  </button>
                </Hechas>
              </>
            )}

            <div className="acciones pie-lista">
              <span className="nota">
                {enTablero
                  ? tr('Arrastra las cartas entre columnas. Soltarla en Hecho la tacha; ▶ la pasa a Haciendo y empieza.')
                  : tr('Clic en un pendiente para ver y editar todo. Arrástralo para ordenarlo o suéltalo en otra lista o en Hoy.')}
              </span>
              {visibles.length > 1 && (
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

      {elegida && (
        <PanelTarea
          key={elegida.id}
          t={elegida}
          listas={visibles}
          cambiar={cambiar}
          empezar={empezar}
          borrar={(t) => {
            setElegidaId(null)
            borrado.borrar(t)
          }}
          cerrar={() => setElegidaId(null)}
        />
      )}

      {borrado.porBorrar && (
        <div className="deshacer" onClick={(e) => e.stopPropagation()}>
          <span>{tr('Borraste «{texto}»', { texto: borrado.porBorrar.t.texto })}</span>
          <button className="chico" data-sfx="ninguno" onClick={borrado.deshacer}>
            {tr('Deshacer')}
          </button>
        </div>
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
