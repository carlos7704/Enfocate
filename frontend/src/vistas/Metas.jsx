import { useCallback, useEffect, useState } from 'react'
import { enviar, obtener } from '../api.js'
import { sfx } from '../sonido.js'
import { confeti } from '../efectos.js'
import { t as tr, tServidor, fecha as formatoFecha } from '../idioma.js'

// Metas: algo grande con una fecha (estudiar 20 h este mes, terminar un proyecto).
// La barra muestra dónde vas y una rayita dónde deberías ir hoy para llegar a tiempo,
// y abajo te dice cuánto te toca al día. Así sabes si vas bien sin hacer cuentas.

const ICONOS = ['🎯', '🏁', '📚', '🎓', '💻', '🎮', '🎸', '🎨', '🏃', '💰', '✈️', '📖', '🧠', '🌱']

const TIPOS = {
  horas: { icono: '⏱', nombre: 'Horas de estudio', ayuda: 'Cuenta sola las horas que te enfocas en Enfócate desde hoy.' },
  proyecto: { icono: '📋', nombre: 'Proyecto', ayuda: 'Sigue una de tus listas: avanza cada vez que tachas un pendiente.' },
  habito: { icono: '🔥', nombre: 'Hábito', ayuda: 'Cuenta los días que cumples uno de tus hábitos.' },
  manual: { icono: '✍', nombre: 'A mano', ayuda: 'Para lo que pasa fuera de la app: tú anotas cuánto llevas.' },
}

const ESTADOS = {
  al_dia: { texto: 'Vas al día', clase: 'bien' },
  adelantada: { texto: 'Vas adelantado', clase: 'bien' },
  atrasada: { texto: 'Vas atrasado', clase: 'mal' },
  vencida: { texto: 'Se pasó la fecha', clase: 'mal' },
  lograda: { texto: '¡Lograda!', clase: 'lograda' },
  sin_fecha: { texto: 'Sin fecha', clase: '' },
}

const IDEAS = [
  { nombre: 'Estudiar 20 h este mes', icono: '📚', tipo: 'horas', objetivo: 20, dias: 30 },
  { nombre: 'Terminar mi proyecto', icono: '💻', tipo: 'proyecto', dias: 30 },
  { nombre: 'Leer 30 días', icono: '📖', tipo: 'habito', objetivo: 30, dias: 45 },
  { nombre: 'Ahorrar para algo', icono: '💰', tipo: 'manual', objetivo: 1000, unidad: 'pesos', dias: 90 },
]

const enDias = (n) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const redondo = (n) => (Math.abs(n) >= 10 ? Math.round(n) : Math.round(n * 10) / 10)

export function useMetas(avisar) {
  const [datos, setDatos] = useState(null)
  const cargar = useCallback(() => {
    obtener('/api/metas')
      .then(setDatos)
      .catch(() => avisar(tr('No pude cargar tus metas'), 'malo'))
  }, [avisar])
  useEffect(cargar, [cargar])
  const cambiar = useCallback(
    async (ruta, cuerpo, sonido = 'click') => {
      try {
        const antes = datos
        const d = await enviar(ruta, cuerpo)
        setDatos(d)
        // Festejo cuando una meta se acaba de lograr.
        const nueva = d.metas.some((m) => m.lograda && !antes?.metas.find((x) => x.id === m.id)?.lograda)
        if (nueva && antes) {
          sfx('logro')
          confeti(70)
        } else if (sonido) sfx(sonido)
        return d
      } catch (error) {
        sfx('error')
        avisar(tServidor(error.message), 'malo')
        return null
      }
    },
    [avisar, datos],
  )
  return [datos, cambiar, cargar]
}

function cantidad(m, n) {
  if (m.tipo === 'horas') return tr('{n} h', { n: redondo(n) })
  if (m.tipo === 'proyecto') return tr('{n} pendientes', { n: redondo(n) })
  if (m.tipo === 'habito') return tr('{n} días', { n: redondo(n) })
  return `${redondo(n)} ${m.unidad}`.trim()
}

// "Te tocan unos 25 min al día" en palabras sencillas.
function textoRitmo(m) {
  const r = m.ritmo
  if (r.estado === 'lograda') return m.lograda ? tr('La lograste el {fecha}.', { fecha: formatoFecha(`${m.lograda}T12:00`, { day: 'numeric', month: 'long' }) }) : ''
  if (r.estado === 'vencida') return tr('Te faltaron {falta}. Puedes ponerle otra fecha.', { falta: cantidad(m, r.falta) })
  if (r.por_dia == null) return tr('Te faltan {falta}. Ponle fecha y te digo cuánto hacer al día.', { falta: cantidad(m, r.falta) })
  let alDia
  if (m.tipo === 'horas') {
    const min = r.por_dia * 60
    alDia = min < 60 ? tr('{n} min', { n: Math.max(1, Math.round(min)) }) : tr('{n} h', { n: redondo(r.por_dia) })
  } else if (m.tipo === 'proyecto' || m.tipo === 'habito') {
    if (r.por_dia >= 0.67 && r.por_dia < 1) {
      return tr('Te faltan {falta} en {dias} días: casi todos los días.', { falta: cantidad(m, r.falta), dias: r.dias_quedan })
    }
    if (r.por_dia < 1) {
      const cada = Math.max(2, Math.round(1 / r.por_dia))
      return tr('Te faltan {falta} en {dias} días: uno cada {cada} días.', { falta: cantidad(m, r.falta), dias: r.dias_quedan, cada })
    }
    alDia = cantidad(m, r.por_dia)
  } else alDia = cantidad(m, r.por_dia)
  return tr('Te faltan {falta} en {dias} días: unos {al_dia} al día.', { falta: cantidad(m, r.falta), dias: r.dias_quedan, al_dia: alDia })
}

function TarjetaMeta({ m, cambiar, abrirLista, alEditar }) {
  const [confirmar, setConfirmar] = useState(false)
  const estado = ESTADOS[m.ritmo.estado] || ESTADOS.sin_fecha
  const marca = m.ritmo.esperado != null && m.objetivo ? Math.min(100, (100 * m.ritmo.esperado) / m.objetivo) : null
  const paso = m.objetivo >= 200 ? Math.round(m.objetivo / 20) : m.objetivo >= 40 ? 5 : 1
  const origen =
    m.tipo === 'proyecto'
      ? tr('Proyecto: {lista}', { lista: m.lista ? tr(m.lista) : '—' })
      : m.tipo === 'habito'
        ? tr('Hábito: {habito}', { habito: m.habito ? `${m.habito_icono} ${m.habito}` : '—' })
        : tr(TIPOS[m.tipo].nombre)
  return (
    <li className={`meta-tarjeta ${estado.clase}`}>
      <div className="meta-cabeza">
        <span className="meta-icono">{m.icono}</span>
        <span className="meta-titulo">
          <b>{m.nombre}</b>
          <small>
            {origen}
            {m.fecha_limite && ` · ${tr('hasta el {fecha}', { fecha: formatoFecha(`${m.fecha_limite}T12:00`, { day: 'numeric', month: 'short' }) })}`}
          </small>
        </span>
        <span className={`chip-tarea estado-meta ${estado.clase}`}>{tr(estado.texto)}</span>
      </div>

      <div className="meta-barra" title={marca != null ? tr('La rayita es donde deberías ir hoy para llegar a tiempo') : undefined}>
        <span className="meta-relleno" style={{ width: `${m.porcentaje}%` }} />
        {[25, 50, 75].map((p) => (
          <i key={p} className={`meta-hito ${m.porcentaje >= p ? 'pasado' : ''}`} style={{ left: `${p}%` }} />
        ))}
        {marca != null && !m.lograda && <i className="meta-deberias" style={{ left: `${marca}%` }} />}
      </div>

      <div className="meta-pie">
        <span className="meta-numeros">
          <b>{redondo(m.actual)}</b> / {cantidad(m, m.objetivo)}
          <em>{m.porcentaje}%</em>
        </span>
        <span className="nota meta-ritmo">{m.perdida ? tr('Lo que seguía esta meta ya no existe. Puedes borrarla.') : textoRitmo(m)}</span>
        <span className="meta-acciones">
          {m.tipo === 'manual' && (
            <>
              <button className="chico" disabled={m.actual <= 0} onClick={() => cambiar(`/api/metas/${m.id}/avanzar`, { sumar: -Math.min(paso, m.actual) })}>
                −{paso}
              </button>
              <button className="chico primario" onClick={() => cambiar(`/api/metas/${m.id}/avanzar`, { sumar: paso }, 'moneda')}>
                +{paso}
              </button>
            </>
          )}
          {m.tipo === 'proyecto' && m.lista && (
            <button className="chico" data-sfx="tab" onClick={() => abrirLista(m.lista_id)}>
              {tr('Abrir lista')}
            </button>
          )}
          <button className="chico icono" data-sfx="abrir" title={tr('Editar')} onClick={alEditar}>
            ✎
          </button>
          <button
            className="chico icono peligro-suave"
            title={confirmar ? tr('¿Seguro? Clic otra vez') : tr('Borrar meta')}
            onClick={() => {
              if (confirmar) cambiar(`/api/metas/${m.id}/borrar`, {}, 'borrar')
              else {
                setConfirmar(true)
                sfx('alerta')
                setTimeout(() => setConfirmar(false), 3000)
              }
            }}
          >
            {confirmar ? '?' : '×'}
          </button>
        </span>
      </div>
    </li>
  )
}

function FormMeta({ inicial, datos, cambiar, cerrar }) {
  const editando = Boolean(inicial?.id)
  const [f, setF] = useState(() => ({
    nombre: '',
    icono: '🎯',
    tipo: 'horas',
    objetivo: '',
    unidad: '',
    lista_id: datos.listas[0]?.id ?? '',
    habito_id: datos.habitos[0]?.id ?? '',
    fecha_limite: '',
    ...(inicial || {}),
    ...(inicial?.dias ? { fecha_limite: enDias(inicial.dias) } : {}),
  }))
  const pon = (c) => setF((x) => ({ ...x, ...c }))
  const guardar = async (e) => {
    e.preventDefault()
    const cuerpo = { nombre: f.nombre, icono: f.icono, fecha_limite: f.fecha_limite || null }
    if (!editando) cuerpo.tipo = f.tipo
    if (f.tipo !== 'proyecto' && (!editando || Number(f.objetivo) !== inicial.objetivo)) cuerpo.objetivo = Number(f.objetivo) || 0
    if (f.tipo === 'proyecto') cuerpo.lista_id = Number(f.lista_id)
    if (f.tipo === 'habito') cuerpo.habito_id = Number(f.habito_id)
    if (f.tipo === 'manual') cuerpo.unidad = f.unidad
    const r = await cambiar(editando ? `/api/metas/${inicial.id}` : '/api/metas', cuerpo, 'ok')
    if (r) cerrar()
  }
  const rapidas = [
    ['Sin fecha', ''],
    ['1 semana', enDias(7)],
    ['1 mes', enDias(30)],
    ['3 meses', enDias(90)],
  ]
  return (
    <form className="form-habito form-meta" onSubmit={guardar}>
      <input
        className="form-habito-nombre"
        value={f.nombre}
        maxLength={50}
        autoFocus
        placeholder={tr('¿Qué quieres lograr? Ej: pasar el examen de inglés')}
        onChange={(e) => pon({ nombre: e.target.value })}
      />
      <div className="iconos-habito">
        {ICONOS.map((i) => (
          <button type="button" key={i} className={`chico ${f.icono === i ? 'activo' : ''}`} data-sfx="tab" onClick={() => pon({ icono: i })}>
            {i}
          </button>
        ))}
      </div>

      {!editando && (
        <>
          <h4>{tr('¿Cómo se mide?')}</h4>
          <div className="segmentos">
            {Object.entries(TIPOS).map(([k, v]) => (
              <button type="button" key={k} className={`chico ${f.tipo === k ? 'activo' : ''}`} data-sfx="tab" onClick={() => pon({ tipo: k })}>
                {v.icono} {tr(v.nombre)}
              </button>
            ))}
          </div>
          <p className="nota">{tr(TIPOS[f.tipo].ayuda)}</p>
        </>
      )}

      {f.tipo === 'horas' && (
        <div className="fila meta-habito">
          <input type="number" min="1" step="any" value={f.objetivo} placeholder="20" onChange={(e) => pon({ objetivo: e.target.value })} />
          <span className="nota">{tr('horas enfocadas')}</span>
        </div>
      )}
      {f.tipo === 'proyecto' && (
        <div className="fila meta-habito">
          <select value={f.lista_id} onChange={(e) => pon({ lista_id: e.target.value })}>
            {datos.listas.map((l) => (
              <option key={l.id} value={l.id}>
                {tr(l.nombre)}
              </option>
            ))}
          </select>
          <span className="nota">{tr('La meta es tachar todos sus pendientes.')}</span>
        </div>
      )}
      {f.tipo === 'habito' &&
        (datos.habitos.length ? (
          <div className="fila meta-habito">
            <select value={f.habito_id} onChange={(e) => pon({ habito_id: e.target.value })}>
              {datos.habitos.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.icono} {h.nombre}
                </option>
              ))}
            </select>
            <input type="number" min="1" value={f.objetivo} placeholder="30" onChange={(e) => pon({ objetivo: e.target.value })} />
            <span className="nota">{tr('días cumplidos')}</span>
          </div>
        ) : (
          <p className="nota aviso-hoy">{tr('Primero crea un hábito en la sección Hábitos.')}</p>
        ))}
      {f.tipo === 'manual' && (
        <div className="fila meta-habito">
          <input type="number" min="1" step="any" value={f.objetivo} placeholder="100" onChange={(e) => pon({ objetivo: e.target.value })} />
          <input value={f.unidad} maxLength={16} placeholder={tr('pesos, km, libros…')} onChange={(e) => pon({ unidad: e.target.value })} />
        </div>
      )}

      <h4>{tr('¿Para cuándo?')}</h4>
      <div className="segmentos">
        {rapidas.map(([texto, valor]) => (
          <button type="button" key={texto} className={`chico ${f.fecha_limite === valor ? 'activo' : ''}`} data-sfx="tab" onClick={() => pon({ fecha_limite: valor })}>
            {tr(texto)}
          </button>
        ))}
        <input type="date" value={f.fecha_limite || ''} min={enDias(0)} onChange={(e) => pon({ fecha_limite: e.target.value })} />
      </div>

      <div className="acciones">
        <button type="button" className="chico" data-sfx="cerrar" onClick={cerrar}>
          {tr('Cancelar')}
        </button>
        <button type="submit" className="primario chico" disabled={!f.nombre.trim() || (f.tipo === 'habito' && !datos.habitos.length)}>
          {editando ? tr('Guardar') : tr('Crear meta')}
        </button>
      </div>
    </form>
  )
}

export default function Metas({ datos, cambiar, abrirLista }) {
  const [form, setForm] = useState(null)
  const [verLogradas, setVerLogradas] = useState(false)
  if (!datos) return <p className="cargando">{tr('Cargando…')}</p>
  const activas = datos.metas.filter((m) => !m.lograda)
  const logradas = datos.metas.filter((m) => m.lograda)
  const tarjeta = (m) => <TarjetaMeta key={m.id} m={m} cambiar={cambiar} abrirLista={abrirLista} alEditar={() => setForm(m)} />
  return (
    <section className="tarjeta pendientes metas" onClick={(e) => e.stopPropagation()}>
      <div className="pendientes-cabeza">
        <h1>🎯 {tr('Metas')}</h1>
        {datos.metas.length > 0 && <span className="nota">{tr('{n} en camino · {m} logradas', { n: activas.length, m: logradas.length })}</span>}
        {!form && datos.metas.length > 0 && (
          <button className="chico primario empujar" data-sfx="abrir" onClick={() => setForm({})}>
            + {tr('Nueva meta')}
          </button>
        )}
      </div>

      {form && <FormMeta key={form.id || form.nombre || 'nueva'} inicial={form.id || form.tipo ? form : null} datos={datos} cambiar={cambiar} cerrar={() => setForm(null)} />}

      {activas.length > 0 && <ul className="lista-metas">{activas.map(tarjeta)}</ul>}

      {datos.metas.length === 0 && !form && (
        <div className="habitos-vacio">
          <p>{tr('Una meta es algo más grande con fecha: te digo si vas a tiempo y cuánto te toca cada día para llegar.')}</p>
          <div className="ideas-habito">
            {IDEAS.map((idea) => (
              <button key={idea.nombre} className="chico" data-sfx="abrir" onClick={() => setForm({ ...idea, nombre: tr(idea.nombre), unidad: idea.unidad ? tr(idea.unidad) : '' })}>
                {idea.icono} {tr(idea.nombre)}
              </button>
            ))}
          </div>
          <button className="primario" data-sfx="abrir" onClick={() => setForm({})}>
            + {tr('Crear mi propia meta')}
          </button>
        </div>
      )}

      {logradas.length > 0 && (
        <div className="hechas">
          <button className="chico" data-sfx="abrir" onClick={() => setVerLogradas((v) => !v)}>
            {verLogradas ? '▾' : '▸'} {tr('Logradas ({n})', { n: logradas.length })}
          </button>
          {verLogradas && <ul className="lista-metas">{logradas.map(tarjeta)}</ul>}
        </div>
      )}
    </section>
  )
}
