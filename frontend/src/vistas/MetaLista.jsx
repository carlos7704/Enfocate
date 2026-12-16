import { useEffect, useState } from 'react'
import { enviar, obtener } from '../api.js'
import { sfx } from '../sonido.js'
import { confeti } from '../efectos.js'
import { ordenarPorUrgencia } from '../arranque.js'
import { t as tr, tServidor, fecha as formatoFecha } from '../idioma.js'

// La meta de una lista (opcional): «terminar todo» o «juntar X horas», con fecha.
// Se ve como una barra con una rayita blanca: dónde deberías ir hoy para llegar a tiempo.

const ESTADOS = {
  al_dia: { texto: 'Vas al día', clase: 'bien' },
  adelantada: { texto: 'Vas adelantado', clase: 'bien' },
  atrasada: { texto: 'Vas atrasado', clase: 'mal' },
  vencida: { texto: 'Se pasó la fecha', clase: 'mal' },
  lograda: { texto: '¡Lograda!', clase: 'lograda' },
  sin_fecha: { texto: 'Sin fecha', clase: '' },
  sin_pendientes: { texto: 'Agrega pendientes', clase: '' },
}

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
  return meta.tipo === 'horas' ? tr('{n} h', { n: redondo(n) }) : tr('{n} pendientes', { n: redondo(n) })
}

export function nombreMeta(meta) {
  const que = meta.tipo === 'horas' ? tr('Juntar {n} h', { n: redondo(meta.objetivo) }) : tr('Terminar todo')
  return meta.fecha ? `${que} · ${tr('hasta el {fecha}', { fecha: diaCorto(meta.fecha) })}` : que
}

// "Te faltan 10 h en 19 días: unos 33 min al día" en palabras sencillas.
export function textoRitmo(meta) {
  const r = meta.ritmo
  if (r.estado === 'lograda') return meta.lograda ? tr('La lograste el {fecha}.', { fecha: diaCorto(meta.lograda) }) : ''
  if (r.estado === 'sin_pendientes') return tr('Agrega los pendientes de este proyecto para medir tu avance.')
  if (r.estado === 'vencida') return tr('Te faltaron {falta}. Puedes ponerle otra fecha.', { falta: cantidad(meta, r.falta) })
  if (r.por_dia == null) return tr('Te faltan {falta}.', { falta: cantidad(meta, r.falta) })
  if (meta.tipo === 'horas') {
    return tr('Te faltan {falta} en {dias} días: unos {al_dia} al día.', { falta: cantidad(meta, r.falta), dias: r.dias_quedan, al_dia: textoHoras(r.por_dia * 60) })
  }
  if (r.por_dia >= 0.67 && r.por_dia < 1) return tr('Te faltan {falta} en {dias} días: casi todos los días.', { falta: cantidad(meta, r.falta), dias: r.dias_quedan })
  if (r.por_dia < 1) {
    return tr('Te faltan {falta} en {dias} días: uno cada {cada} días.', { falta: cantidad(meta, r.falta), dias: r.dias_quedan, cada: Math.max(2, Math.round(1 / r.por_dia)) })
  }
  return tr('Te faltan {falta} en {dias} días: unos {al_dia} al día.', { falta: cantidad(meta, r.falta), dias: r.dias_quedan, al_dia: cantidad(meta, r.por_dia) })
}

export function estadoMeta(meta) {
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
  const [tipo, setTipo] = useState(m?.tipo || 'todo')
  const [horas, setHoras] = useState(m?.tipo === 'horas' ? m.objetivo : 10)
  const [fecha, setFecha] = useState(m?.fecha || enDias(30))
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
        if (await cambiar(`/api/tareas/listas/${lista.id}/meta`, { meta: tipo, horas: tipo === 'horas' ? Number(horas) : null, fecha: fecha || null }, 'ok')) cerrar()
      }}
    >
      <div className="segmentos">
        <button type="button" className={`chico ${tipo === 'todo' ? 'activo' : ''}`} data-sfx="tab" onClick={() => setTipo('todo')}>
          ✓ {tr('Terminar todo')}
        </button>
        <button type="button" className={`chico ${tipo === 'horas' ? 'activo' : ''}`} data-sfx="tab" onClick={() => setTipo('horas')}>
          ⏱ {tr('Juntar horas')}
        </button>
        {tipo === 'horas' && (
          <span className="fila meta-horas">
            <input type="number" min="1" max="10000" step="any" value={horas} onChange={(e) => setHoras(e.target.value)} />
            <span className="nota">{tr('horas')}</span>
          </span>
        )}
      </div>
      <div className="segmentos">
        {rapidas.map(([texto, valor]) => (
          <button type="button" key={texto} className={`chico ${fecha === valor ? 'activo' : ''}`} data-sfx="tab" onClick={() => setFecha(valor)}>
            {tr(texto)}
          </button>
        ))}
        <input type="date" value={fecha} min={enDias(0)} onChange={(e) => setFecha(e.target.value)} />
      </div>
      <p className="nota">
        {tipo === 'todo' ? tr('Avanza cada vez que tachas un pendiente de esta lista.') : tr('Avanza con el tiempo que estudias en los pendientes de esta lista.')}
      </p>
      <div className="acciones">
        {m && (
          <button type="button" className="chico peligro-suave" onClick={async () => (await cambiar(`/api/tareas/listas/${lista.id}/meta`, { meta: '' })) && cerrar()}>
            {tr('Quitar meta')}
          </button>
        )}
        <button type="button" className="chico" data-sfx="cerrar" onClick={cerrar}>
          {tr('Cancelar')}
        </button>
        <button type="submit" className="chico primario">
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
          {tr('¿Es un proyecto con fecha? Ponle una meta y te digo si vas a tiempo.')}
        </span>
        <button className="chico" data-sfx="abrir" onClick={() => setEditando(true)}>
          🎯 {tr('Ponerle meta')}
        </button>
      </div>
    )
  }
  const estado = estadoMeta(m)
  return (
    <div className={`meta-lista ${estado.clase}`}>
      <div className="meta-lista-cabeza">
        <b>🎯 {nombreMeta(m)}</b>
        <span className="nota">
          {m.tipo === 'todo' ? `${m.actual} / ${m.objetivo}` : `${textoHoras(m.actual * 60)} / ${redondo(m.objetivo)} h`}
          {lista.minutos > 0 && m.tipo === 'todo' && ` · ⏱ ${textoHoras(lista.minutos)}`}
        </span>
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
            🎯 {nombreMeta(m)} · <em className={estadoMeta(m).clase}>{tr(estadoMeta(m).texto)}</em>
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
      if (a?.meta?.lograda && !a.meta_antes?.lograda) {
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
