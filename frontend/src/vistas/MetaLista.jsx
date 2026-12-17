import { useEffect, useState } from 'react'
import { enviar, obtener } from '../api.js'
import { sfx } from '../sonido.js'
import { confeti } from '../efectos.js'
import { ordenarPorUrgencia } from '../arranque.js'
import { t as tr, tServidor, fecha as formatoFecha } from '../idioma.js'

// La meta de una lista (opcional). Una sola pregunta: «¿Esta lista se termina algún día?»
// - Sí, es un proyecto (todo): terminar todos sus pendientes, con fecha si quieres.
// - No, es un área (semana): X horas por semana; se vuelve a llenar cada lunes.
// Se ve como una barra con una rayita blanca: dónde deberías ir hoy para llegar a tiempo.

const ESTADOS = {
  al_dia: { texto: 'Vas al día', clase: 'bien' },
  adelantada: { texto: 'Vas adelantado', clase: 'bien' },
  atrasada: { texto: 'Vas atrasado', clase: 'mal' },
  vencida: { texto: 'Se pasó la fecha', clase: 'mal' },
  lograda: { texto: '¡Lograda!', clase: 'lograda' },
  sin_fecha: { texto: 'Sin fecha', clase: '' },
  sin_pendientes: { texto: 'Agrega pendientes', clase: '' },
  semana_cumplida: { texto: '¡Cumplida esta semana!', clase: 'lograda' },
}

const cumplida = (m) => m?.ritmo?.estado === 'lograda'

const redondo = (n) => (Math.abs(n) >= 10 ? Math.round(n) : Math.round(n * 10) / 10)
const enDias = (n) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const diaCorto = (f) => formatoFecha(`${f}T12:00`, { day: 'numeric', month: 'short' })

export function textoHoras(minutos) {
  const m = Math.round(minutos || 0)
  if (m < 60) return tr('{n} min', { n: m })
  const h = Math.floor(m / 60)
  const resto = m % 60
  return resto ? tr('{h} h {m} min', { h, m: resto }) : tr('{n} h', { n: h })
}

function cantidad(meta, n) {
  return meta.tipo === 'semana' ? textoHoras(n * 60) : tr('{n} pendientes', { n: redondo(n) })
}

export function nombreMeta(meta) {
  if (meta.tipo === 'semana') return tr('{n} h por semana', { n: redondo(meta.objetivo) })
  const que = tr('Terminar el proyecto')
  return meta.fecha ? `${que} · ${tr('hasta el {fecha}', { fecha: diaCorto(meta.fecha) })}` : que
}

// "Te faltan 10 h en 19 días: unos 33 min al día" en palabras sencillas.
export function textoRitmo(meta) {
  const r = meta.ritmo
  if (meta.tipo === 'semana') {
    if (r.estado === 'lograda') return tr('¡Listo por esta semana! El lunes empieza otra.')
    if (r.dias_quedan === 1) return tr('Te faltan {falta} y hoy es el último día de la semana.', { falta: cantidad(meta, r.falta) })
    return tr('Te faltan {falta} esta semana: unos {al_dia} al día.', { falta: cantidad(meta, r.falta), al_dia: textoHoras(r.por_dia * 60) })
  }
  if (r.estado === 'lograda') return meta.lograda ? tr('La lograste el {fecha}.', { fecha: diaCorto(meta.lograda) }) : ''
  if (r.estado === 'sin_pendientes') return tr('Agrega los pendientes de este proyecto para medir tu avance.')
  if (r.estado === 'vencida') return tr('Te faltaron {falta}. Puedes ponerle otra fecha.', { falta: cantidad(meta, r.falta) })
  if (r.por_dia == null) return tr('Te faltan {falta}.', { falta: cantidad(meta, r.falta) })
  if (r.por_dia >= 0.67 && r.por_dia < 1) return tr('Te faltan {falta} en {dias} días: casi todos los días.', { falta: cantidad(meta, r.falta), dias: r.dias_quedan })
  if (r.por_dia < 1) {
    return tr('Te faltan {falta} en {dias} días: uno cada {cada} días.', { falta: cantidad(meta, r.falta), dias: r.dias_quedan, cada: Math.max(2, Math.round(1 / r.por_dia)) })
  }
  return tr('Te faltan {falta} en {dias} días: unos {al_dia} al día.', { falta: cantidad(meta, r.falta), dias: r.dias_quedan, al_dia: cantidad(meta, r.por_dia) })
}

export function estadoMeta(meta) {
  if (meta.tipo === 'semana' && cumplida(meta)) return ESTADOS.semana_cumplida
  return ESTADOS[meta.ritmo.estado] || ESTADOS.sin_fecha
}

// La barra con la rayita "aquí deberías ir hoy".
export function MetaBarra({ meta, porcentaje }) {
  const marca = meta.ritmo.esperado != null && meta.objetivo ? Math.min(100, (100 * meta.ritmo.esperado) / meta.objetivo) : null
  const p = porcentaje ?? meta.porcentaje
  return (
    <div className={`meta-barra ${estadoMeta(meta).clase}`} title={marca != null ? tr('La rayita es donde deberías ir hoy para llegar a tiempo') : undefined}>
      <span className="meta-relleno" style={{ width: `${p}%` }} />
      {marca != null && !meta.lograda && <i className="meta-deberias" style={{ left: `${marca}%` }} />}
    </div>
  )
}

// Editor de la meta: tipo, horas y fecha. Sin meta = solo una lista.
function EditorMeta({ lista, cambiar, cerrar }) {
  const m = lista.meta_info
  const [tipo, setTipo] = useState(m?.tipo || null)
  const [horas, setHoras] = useState(m?.tipo === 'semana' ? m.objetivo : 5)
  const [fecha, setFecha] = useState(m?.fecha || '')
  const rapidas = [
    ['Sin fecha', ''],
    ['1 semana', enDias(7)],
    ['1 mes', enDias(30)],
    ['3 meses', enDias(90)],
  ]
  return (
    <form
      className="editor-meta"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!tipo) return
        const datos = tipo === 'semana' ? { meta: 'semana', horas: Number(horas) } : { meta: 'todo', fecha: fecha || null }
        if (await cambiar(`/api/tareas/listas/${lista.id}/meta`, datos, 'ok')) cerrar()
      }}
    >
      <b>{tr('¿Esta lista se termina algún día?')}</b>
      <div className="tipos-meta">
        <button type="button" className={`tipo-meta ${tipo === 'todo' ? 'activo' : ''}`} data-sfx="tab" onClick={() => setTipo('todo')}>
          <span>🏁 {tr('Sí, es un proyecto')}</span>
          <small>{tr('Ej: un videojuego, una exposición, un examen')}</small>
        </button>
        <button type="button" className={`tipo-meta ${tipo === 'semana' ? 'activo' : ''}`} data-sfx="tab" onClick={() => setTipo('semana')}>
          <span>🔁 {tr('No, es un área')}</span>
          <small>{tr('Ej: la escuela, la guitarra, un idioma')}</small>
        </button>
      </div>
      {tipo === 'todo' && (
        <>
          <span className="nota">{tr('¿Para cuándo lo quieres terminar?')}</span>
          <div className="segmentos">
            {rapidas.map(([texto, valor]) => (
              <button type="button" key={texto} className={`chico ${fecha === valor ? 'activo' : ''}`} data-sfx="tab" onClick={() => setFecha(valor)}>
                {tr(texto)}
              </button>
            ))}
            <input type="date" value={fecha} min={enDias(0)} onChange={(e) => setFecha(e.target.value)} />
          </div>
        </>
      )}
      {tipo === 'semana' && (
        <>
          <span className="nota">{tr('¿Cuántas horas a la semana le quieres dedicar?')}</span>
          <div className="segmentos">
            {[2, 5, 10].map((n) => (
              <button type="button" key={n} className={`chico ${Number(horas) === n ? 'activo' : ''}`} data-sfx="tab" onClick={() => setHoras(n)}>
                {tr('{n} h', { n })}
              </button>
            ))}
            <span className="fila meta-horas">
              <input type="number" min="1" max="80" step="any" value={horas} onChange={(e) => setHoras(e.target.value)} />
              <span className="nota">{tr('horas')}</span>
            </span>
          </div>
        </>
      )}
      {tipo && (
        <p className="nota">
          {tipo === 'todo'
            ? tr('Avanza cada vez que tachas un pendiente de esta lista.')
            : tr('Avanza con el tiempo que estudias con un pendiente de esta lista. Se vuelve a llenar cada lunes.')}
        </p>
      )}
      <div className="acciones">
        {m && (
          <button type="button" className="chico peligro-suave" onClick={async () => (await cambiar(`/api/tareas/listas/${lista.id}/meta`, { meta: '' })) && cerrar()}>
            {tr('Quitar meta')}
          </button>
        )}
        <button type="button" className="chico" data-sfx="cerrar" onClick={cerrar}>
          {tr('Cancelar')}
        </button>
        <button type="submit" className="chico primario" disabled={!tipo}>
          {tr('Guardar')}
        </button>
      </div>
    </form>
  )
}

// Cabeza de la lista: su tiempo total y su meta (o el botón para ponerle una).
export function CabezaMeta({ lista, cambiar }) {
  const [editando, setEditando] = useState(false)
  const m = lista.meta_info
  if (editando) return <EditorMeta lista={lista} cambiar={cambiar} cerrar={() => setEditando(false)} />
  if (!m) {
    return (
      <div className="meta-lista vacia">
        <span className="nota">
          {lista.minutos > 0 && <>⏱ {tr('{tiempo} dedicados', { tiempo: textoHoras(lista.minutos) })} · </>}
          {tr('Ponle una meta y te digo si vas a tiempo.')}
        </span>
        <button className="chico" data-sfx="abrir" onClick={() => setEditando(true)}>
          🎯 {tr('Ponerle meta')}
        </button>
      </div>
    )
  }
  const estado = estadoMeta(m)
  return (
    <div className={`meta-lista ${estado.clase}`} title={textoRitmo(m)}>
      <div className="meta-lista-cabeza">
        <b>🎯 {nombreMeta(m)}</b>
        <span className="nota">
          {m.tipo === 'todo'
            ? `${m.actual} / ${m.objetivo}`
            : tr('{llevas} de {n} h esta semana', { llevas: textoHoras(m.actual * 60), n: redondo(m.objetivo) })}
          {lista.minutos > 0 && m.tipo === 'todo' && ` · ⏱ ${textoHoras(lista.minutos)}`}
        </span>
        {m.semanas_seguidas > 1 && (
          <span className="chip-tarea racha-semanas" title={tr('Semanas seguidas cumpliendo la meta')}>
            🔥 {tr('{n} semanas', { n: m.semanas_seguidas })}
          </span>
        )}
        <span className={`chip-tarea estado-meta ${estado.clase}`}>{tr(estado.texto)}</span>
        <button className="chico icono" data-sfx="abrir" title={tr('Cambiar la meta')} onClick={() => setEditando(true)}>
          ✎
        </button>
      </div>
      <MetaBarra meta={m} />
      <span className="nota meta-ritmo">{textoRitmo(m)}</span>
    </div>
  )
}

// En Estudiar: a qué suma tu tiempo si eliges un pendiente.
export function CuentaPara({ tarea, lista }) {
  if (!tarea) return <p className="nota cuenta-para">{tr('Sesión libre: si quieres, al terminar la sumas a un pendiente.')}</p>
  const m = lista?.meta_info
  return (
    <div className="cuenta-para con-tarea">
      <span>
        {tr('Tu tiempo suma a')} <b>📋 {tr(lista?.nombre || '')}</b>
        {tarea.minutos_estudiados > 0 && <> · ⏱ {tr('llevas {tiempo} en este pendiente', { tiempo: textoHoras(tarea.minutos_estudiados) })}</>}
      </span>
      {m && !m.lograda && (
        <>
          <span className="cuenta-para-meta">
            🎯 {m.tipo === 'semana' ? tr('{llevas} de {n} h esta semana', { llevas: textoHoras(m.actual * 60), n: redondo(m.objetivo) }) : nombreMeta(m)} ·{' '}
            <em className={estadoMeta(m).clase}>{tr(estadoMeta(m).texto)}</em>
          </span>
          <MetaBarra meta={m} />
        </>
      )}
    </div>
  )
}

// En el resumen: cuánto avanzaron tus listas y, si fue libre, «¿A qué lo sumo?».
export function AvanceSesion({ resumen }) {
  const [r, setR] = useState(resumen)
  const [opciones, setOpciones] = useState(null)
  const [libre, setLibre] = useState(false)
  const [error, setError] = useState(null)
  useEffect(() => {
    if (resumen.minutos_libres < 1) return
    obtener('/api/tareas')
      .then((listas) => {
        const todas = listas.flatMap((l) => l.tareas.filter((x) => !x.hecha).map((x) => ({ ...x, lista: l.nombre })))
        setOpciones(ordenarPorUrgencia(todas).slice(0, 4))
      })
      .catch(() => setOpciones([]))
  }, [resumen])

  const asignar = async (tarea) => {
    try {
      const nuevo = await enviar('/api/sesion/asignar', { tarea_id: tarea.id })
      setR(nuevo)
      const a = nuevo.avance_listas?.[0]
      if ((a?.meta?.lograda && !a.meta_antes?.lograda) || (cumplida(a?.meta) && !cumplida(a?.meta_antes))) {
        sfx('logro')
        confeti(70)
      } else sfx('ok')
    } catch (error) {
      sfx('error')
      setError(tServidor(error.message))
    }
  }

  const avances = r.avance_listas || []
  if (!avances.length && (r.minutos_libres < 1 || libre || !opciones?.length)) return null
  return (
    <div className="avance-sesion aparece-suave" onClick={(e) => e.stopPropagation()}>
      {avances.map((a) => (
        <div key={a.lista} className="avance-lista">
          <span>
            +{textoHoras(a.minutos)} {tr('en')} <b>📋 {tr(a.lista || '')}</b>
          </span>
          {a.meta && (
            <>
              <span className="nota">
                🎯 {a.meta_antes ? `${a.meta_antes.porcentaje}% → ` : ''}
                <b className={estadoMeta(a.meta).clase}>{a.meta.porcentaje}%</b> · {tr(estadoMeta(a.meta).texto)}
              </span>
              <MetaBarra meta={a.meta} />
            </>
          )}
        </div>
      ))}
      {r.minutos_libres >= 1 && !libre && opciones?.length > 0 && (
        <div className="a-que-lo-sumo">
          <b>{tr('¿A qué sumo estos {tiempo}?', { tiempo: textoHoras(r.minutos_libres) })}</b>
          <div className="chips-pendientes">
            {opciones.map((x) => (
              <button key={x.id} className="chico" data-sfx="ninguno" onClick={() => asignar(x)}>
                {x.texto} <small>· {tr(x.lista)}</small>
              </button>
            ))}
            <button className="chico activo" data-sfx="click" onClick={() => setLibre(true)}>
              {tr('No, fue libre')}
            </button>
          </div>
          {error && <p className="nota error-chico">{error}</p>}
        </div>
      )}
    </div>
  )
}
