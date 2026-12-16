import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { enviar, obtener } from '../api.js'
import { sfx } from '../sonido.js'
import { celebrarTarea } from '../efectos.js'
import { t as tr, tServidor, local } from '../idioma.js'

// Hábitos: cosas que quieres hacer seguido (leer, practicar guitarra, beber agua).
// Se ven como la semana en cuadritos; la racha cuenta días seguidos y la fuerza
// sube y baja poco a poco, así un día malo no borra todo lo que llevas.

const ICONOS = ['✅', '📖', '📚', '✍️', '💻', '🏃', '💪', '🧘', '🎸', '🎹', '🎨', '💧', '🥗', '🛏️', '🗣️', '🌱']

const FRECUENCIAS = { diario: 'Cada día', dias: 'Días concretos', semana: 'Veces por semana' }
const TIPOS = { si_no: 'Sí o no', cantidad: 'Cantidad', auto: 'Minutos de estudio' }

// Ideas para empezar con un clic.
const IDEAS = [
  { nombre: 'Estudiar 30 min', icono: '📚', auto: 'minutos', meta: 30 },
  { nombre: 'Leer 10 páginas', icono: '📖', tipo: 'cantidad', meta: 10, unidad: 'páginas' },
  { nombre: 'Practicar guitarra', icono: '🎸', frecuencia: 'semana', veces: 3 },
  { nombre: 'Hacer ejercicio', icono: '🏃', frecuencia: 'dias', dias: [0, 2, 4] },
  { nombre: 'Beber agua', icono: '💧', tipo: 'cantidad', meta: 8, unidad: 'vasos' },
]

// Nombre corto del día en el idioma elegido (L, M, X… / M, T, W…).
const diaCorto = (fecha, forma = 'narrow') => new Date(`${fecha}T12:00`).toLocaleDateString(local(), { weekday: forma })
const numeroDia = (fecha) => Number(fecha.slice(8, 10))

export function useHabitos(avisar) {
  const [datos, setDatos] = useState(null)
  const cargar = useCallback(() => {
    obtener('/api/habitos')
      .then(setDatos)
      .catch(() => avisar(tr('No pude cargar tus hábitos'), 'malo'))
  }, [avisar])
  useEffect(cargar, [cargar])
  const cambiar = useCallback(
    async (ruta, cuerpo, sonido = 'click') => {
      try {
        const d = await enviar(ruta, cuerpo)
        setDatos(d)
        if (sonido) sfx(sonido)
        return d
      } catch (error) {
        sfx('error')
        avisar(tServidor(error.message), 'malo')
        return null
      }
    },
    [avisar],
  )
  return [datos, cambiar, cargar]
}

export function textoFrecuencia(h) {
  if (h.frecuencia === 'semana') return tr('{n} veces por semana', { n: h.veces })
  if (h.frecuencia === 'dias') {
    // 2026-12-07 fue lunes: sirve para sacar el nombre de cada día.
    return h.dias.map((d) => diaCorto(`2026-12-${String(7 + d).padStart(2, '0')}`, 'short')).join(', ')
  }
  return tr('Cada día')
}

function textoMeta(h) {
  if (h.tipo !== 'cantidad') return ''
  return `${h.meta} ${h.unidad || ''}`.trim()
}

function textoRacha(h) {
  return h.frecuencia === 'semana' ? tr('{n} sem', { n: h.racha }) : tr('{n} días', { n: h.racha })
}

// Un cuadrito de la semana. Sí/no: clic = hecho → descanso → vacío.
// Cantidad: clic abre un campo para escribir cuánto. Automáticos: solo se ven.
function Cuadrito({ h, d, cambiar, hoy, limite }) {
  const [escribiendo, setEscribiendo] = useState(false)
  const ref = useRef(null)
  const viejo = (new Date(hoy) - new Date(d.fecha)) / 86400000 > limite
  const bloqueado = d.futuro || viejo || (h.auto && !d.descanso && d.hecho)
  const estado = d.descanso ? 'descanso' : d.hecho ? 'hecho' : d.avance > 0 ? 'parcial' : d.toca ? 'vacio' : 'libre'
  const esHoy = d.fecha === hoy
  const titulo = d.descanso
    ? tr('Descanso: no cuenta ni rompe la racha')
    : h.tipo === 'cantidad'
      ? `${d.valor} / ${textoMeta(h)}`
      : d.hecho
        ? tr('Hecho')
        : d.toca
          ? tr('Toca este día')
          : tr('No toca, pero si lo haces cuenta')

  const marcar = async (cuerpo, sonido) => {
    const r = await cambiar(`/api/habitos/${h.id}/marcar`, { fecha: d.fecha, ...cuerpo }, sonido)
    const nuevo = r?.habitos.find((x) => x.id === h.id)?.semana.find((x) => x.fecha === d.fecha)
    if (nuevo?.hecho && !d.hecho && ref.current) celebrarTarea(ref.current)
  }
  const clic = () => {
    if (h.auto) {
      // En los automáticos solo se elige si ese día fue de descanso.
      marcar({ valor: 0, descanso: !d.descanso }, d.descanso ? 'desmarcar' : 'click')
    } else if (h.tipo === 'cantidad' && !d.descanso) {
      setEscribiendo(true)
    } else if (d.descanso) {
      marcar({ valor: 0, descanso: false }, 'desmarcar')
    } else if (d.hecho) {
      marcar({ valor: 0, descanso: true }, 'click')
    } else {
      marcar({ valor: 1 }, 'tarea')
    }
  }

  if (escribiendo) {
    return (
      <form
        className="cuadrito escribiendo"
        onSubmit={(e) => {
          e.preventDefault()
          const v = Number(new FormData(e.currentTarget).get('valor') || 0)
          setEscribiendo(false)
          marcar({ valor: Math.max(0, v) }, v >= h.meta ? 'tarea' : 'click')
        }}
      >
        <input
          name="valor"
          type="number"
          min="0"
          step="any"
          defaultValue={d.valor || ''}
          autoFocus
          onBlur={(e) => e.currentTarget.form.requestSubmit()}
          onKeyDown={(e) => e.key === 'Escape' && setEscribiendo(false)}
        />
      </form>
    )
  }
  return (
    <button
      ref={ref}
      className={`cuadrito ${estado} ${esHoy ? 'hoy' : ''} ${d.antes ? 'antes' : ''}`}
      style={{ '--avance': `${Math.round(d.avance * 100)}%` }}
      disabled={bloqueado}
      data-sfx="ninguno"
      title={titulo}
      onContextMenu={(e) => {
        // Clic derecho: marcar o quitar descanso directamente.
        e.preventDefault()
        if (!bloqueado) marcar({ valor: 0, descanso: !d.descanso }, 'click')
      }}
      onClick={clic}
    >
      {d.descanso ? '💤' : d.hecho ? '✓' : h.tipo === 'cantidad' && d.valor ? <small>{d.valor}</small> : ''}
    </button>
  )
}

// Mapa tipo GitHub: columnas = semanas, filas = días (lunes arriba). "dias" es la lista de días
// con { fecha, avance 0..1, fuera, descanso, toca }. Con "maximo" se ven solo las últimas semanas.
// Con "lleno" se ven siempre las últimas "maximo" semanas a todo lo ancho (como en GitHub),
// aunque el hábito sea nuevo: lo de antes queda como cuadritos vacíos por llenar.
// "meses" pone el nombre del mes arriba y los días de la semana a la izquierda.
// Con "detalle(dia)" el mapa se vuelve vivo: los cuadritos cerca del mouse crecen y se hacen
// a un lado (como una lupa), suena, queda un rastro y, si te detienes, sale una mini ventana.
const ESPERA_MINI = 650 // ms quieto sobre un día para que salga la mini ventana (solo fecha y %)
const LUPA = { radio: 3.2, crece: 0.38, empuja: 0.28, elegido: 1.55 } // radio y empuje en cuadritos

export function Mapa({ h, dias, maximo, lleno, hoy, detalle, meses, ancho }) {
  const [sobre, setSobre] = useState(null) // { d, x, y, abajo } en coordenadas de la pantalla
  const [mostrar, setMostrar] = useState(false)
  const [fijo, setFijo] = useState(null) // fecha del día abierto con clic (ahí sí sale todo el detalle)
  const ultimoSonido = useRef(0)
  const caja = useRef(null)
  const centros = useRef(null)
  const cuadro = useRef(0)
  const espera = useRef(null)
  useEffect(() => () => (clearTimeout(espera.current), cancelAnimationFrame(cuadro.current)), [])
  const lista = dias || h.historial
  const semanas = []
  for (let i = 0; i < lista.length; i += 7) semanas.push(lista.slice(i, i + 7))
  if (!lleno) {
    // Sin semanas vacías de antes de crear el hábito (pero al menos 12 para que se vea como mapa).
    const primera = semanas.findIndex((s) => s.some((d) => !d.fuera))
    semanas.splice(0, Math.max(0, Math.min(primera, semanas.length - 12)))
  }
  if (maximo && semanas.length > maximo) semanas.splice(0, semanas.length - maximo)

  // Nombre del mes en la columna donde empieza (la que tiene el día 1), como en GitHub.
  const nombreMes = (s, i) => {
    const uno = s.find((d) => d.fecha.slice(8, 10) === '01')
    // La primera columna lleva su mes solo si queda espacio antes del siguiente.
    const d = uno || (i === 0 && Number(s[0].fecha.slice(8, 10)) <= 17 ? s[0] : null)
    if (!d) return ''
    return new Date(`${d.fecha}T12:00`).toLocaleDateString(local(), { month: 'short' }).replace('.', '')
  }

  // Lupa: cada cuadrito crece y se aleja del mouse según qué tan cerca está.
  function medir() {
    centros.current = [...caja.current.querySelectorAll('.mapa-dia')].map((el) => ({
      el,
      x: el.offsetLeft + el.offsetWidth / 2,
      y: el.offsetTop + el.offsetHeight / 2,
      t: el.offsetWidth,
    }))
  }
  function lupa(e) {
    if (!detalle || !caja.current) return
    const { clientX, clientY } = e
    cancelAnimationFrame(cuadro.current)
    cuadro.current = requestAnimationFrame(() => {
      if (!centros.current) medir()
      const r = caja.current.getBoundingClientRect()
      const px = clientX - r.left + caja.current.scrollLeft
      const py = clientY - r.top
      for (const c of centros.current) {
        const tam = c.t + 3
        const dx = c.x - px
        const dy = c.y - py
        const dist = Math.hypot(dx, dy) / tam
        const f = Math.max(0, 1 - dist / LUPA.radio)
        if (!f) {
          if (c.el.style.transform) c.el.style.transform = ''
          continue
        }
        const suave = f * f * (3 - 2 * f)
        const empuje = (LUPA.empuja * tam * Math.sin(Math.PI * Math.min(1, dist / LUPA.radio))) / Math.max(dist, 0.001) / tam
        const escala = c.el.classList.contains('sobre') ? LUPA.elegido : 1 + LUPA.crece * suave
        c.el.style.transform = `translate(${(dx * empuje).toFixed(1)}px, ${(dy * empuje).toFixed(1)}px) scale(${escala.toFixed(3)})`
      }
    })
  }
  function soltarLupa() {
    cancelAnimationFrame(cuadro.current)
    clearTimeout(espera.current)
    for (const c of centros.current || []) c.el.style.transform = ''
    centros.current = null
    setSobre(null)
    setMostrar(false)
    setFijo(null)
  }

  function entrar(e, d) {
    if (!detalle || d.fuera) return
    const el = e.currentTarget
    el.classList.remove('rastro')
    const r = el.getBoundingClientRect()
    setSobre({ d, x: r.left + r.width / 2, y: r.top, abajo: r.bottom })
    // La mini ventana espera a que te detengas: así puedes recorrer el mapa con calma.
    setMostrar(false)
    setFijo(null)
    clearTimeout(espera.current)
    espera.current = setTimeout(() => {
      const r2 = el.getBoundingClientRect()
      setSobre({ d, x: r2.left + r2.width / 2, y: r2.top, abajo: r2.bottom })
      setMostrar(true)
    }, ESPERA_MINI)
    const ahora = performance.now()
    if (ahora - ultimoSonido.current > 40) {
      ultimoSonido.current = ahora
      sfx('tic', d.avance)
    }
  }
  // Clic en un día: la mini ventana se abre con todo lo que hiciste (otro clic la cierra).
  function abrirDia(e, d) {
    clearTimeout(espera.current)
    const r = e.currentTarget.getBoundingClientRect()
    setSobre({ d, x: r.left + r.width / 2, y: r.top, abajo: r.bottom })
    const abrir = fijo !== d.fecha
    setFijo(abrir ? d.fecha : null)
    setMostrar(!abrir ? false : true)
    sfx(abrir ? 'abrir' : 'cerrar')
  }
  function salir(e) {
    if (!detalle) return
    const el = e.currentTarget
    // Rastro: el cuadrito se queda marcado y se apaga poco a poco.
    el.classList.remove('rastro')
    void el.offsetWidth
    el.classList.add('rastro')
  }

  const primeraSemana = semanas.find((s) => s.length === 7) || semanas[0] || []
  return (
    <div
      ref={caja}
      className={`mapa-habito ${lleno ? 'lleno' : ''} ${ancho ? 'ancho' : ''} ${detalle ? 'vivo' : ''} ${meses ? 'con-meses' : ''}`}
      aria-label={tr('Últimos meses')}
      onPointerEnter={() => detalle && medir()}
      onPointerMove={lupa}
      onPointerLeave={soltarLupa}
    >
      {meses && (
        <div className="mapa-semana mapa-letras" aria-hidden="true">
          <span className="mapa-mes" />
          {primeraSemana.map((d, i) => (
            <span key={i} className="mapa-letra">
              {i % 2 === 0 && i < 6 ? diaCorto(d.fecha, 'short').replace('.', '') : ''}
            </span>
          ))}
        </div>
      )}
      {semanas.map((s, i) => (
        <div key={i} className="mapa-semana">
          {meses && <span className="mapa-mes">{nombreMes(s, i)}</span>}
          {s.map((d) => (
            <span
              key={d.fecha}
              className={`mapa-dia ${d.fuera ? (lleno && hoy && d.fecha <= hoy ? 'antes' : 'fuera') : ''} ${d.descanso ? 'descanso' : ''} ${!d.toca ? 'libre' : ''} ${sobre?.d.fecha === d.fecha ? 'sobre' : ''} ${d.fecha === hoy ? 'es-hoy' : ''}`}
              style={{ '--avance': d.avance }}
              title={detalle || d.fuera ? undefined : `${d.fecha} · ${Math.round(d.avance * 100)}%`}
              onPointerEnter={(e) => entrar(e, d)}
              onPointerLeave={salir}
              onClick={detalle && !d.fuera ? (e) => abrirDia(e, d) : undefined}
            />
          ))}
        </div>
      ))}
      {sobre && (mostrar || fijo) && detalle &&
        createPortal(
          <MiniDia {...sobre} hoy={hoy} abierta={fijo === sobre.d.fecha}>
            {fijo === sobre.d.fecha ? detalle(sobre.d) : null}
          </MiniDia>,
          document.body,
        )}
    </div>
  )
}

// Mini ventana sobre el cuadrito: fecha, porcentaje y lo que hiciste ese día.
// Se mueve con transform (sin fundidos) y nunca se sale de la pantalla.
function MiniDia({ d, x, y, abajo, hoy, abierta, children }) {
  const ancho = abierta ? 200 : 112
  const izq = Math.max(8, Math.min(window.innerWidth - ancho - 8, x - ancho / 2))
  const arriba = y > (abierta ? 170 : 70) // si no cabe arriba, va abajo del cuadrito
  const pct = Math.round(d.avance * 100)
  return (
    <div
      className={`mini-dia ${arriba ? '' : 'abajo'} ${abierta ? 'abierta' : 'corta'}`}
      style={{ width: ancho, transform: `translate(${izq}px, ${arriba ? y - 10 : abajo + 10}px) translateY(${arriba ? '-100%' : '0'})`, '--flecha': `${x - izq}px` }}
      aria-hidden="true"
    >
      <div className="mini-dia-dentro">
        <div className="mini-dia-cabeza">
          <span className="mini-dia-fecha">
            {d.fecha === hoy
              ? tr('Hoy')
              : new Date(`${d.fecha}T12:00`).toLocaleDateString(local(), abierta ? { weekday: 'short', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short' })}
          </span>
          <b className={`mini-dia-pct ${pct >= 100 ? 'lleno' : ''}`} style={{ '--avance': d.avance }}>
            {d.toca || pct ? `${pct}%` : '—'}
          </b>
        </div>
        {abierta && (
          <div className="barra mini">
            <span style={{ width: `${pct}%` }} />
          </div>
        )}
        {children}
      </div>
    </div>
  )
}

function FilaHabito({ h, datos, cambiar, abierto, alAbrir, alEditar }) {
  const [confirmar, setConfirmar] = useState(false)
  return (
    <li className={`fila-habito ${abierto ? 'abierta' : ''}`}>
      <div className="fila-habito-linea">
        <button className="habito-nombre" data-sfx="abrir" onClick={alAbrir} title={tr('Ver historial y opciones')}>
          <span className="habito-icono">{h.icono}</span>
          <span className="habito-texto">
            <b>{h.nombre}</b>
            <small>
              {textoFrecuencia(h)}
              {h.tipo === 'cantidad' && ` · ${textoMeta(h)}`}
              {h.auto && ` · ⚡ ${tr('se marca solo')}`}
            </small>
          </span>
        </button>
        <div className="habito-semana">
          {h.semana.map((d) => (
            <Cuadrito key={d.fecha} h={h} d={d} cambiar={cambiar} hoy={datos.hoy} limite={datos.dias_para_corregir} />
          ))}
        </div>
        <span className={`habito-racha ${h.racha ? 'viva' : ''}`} title={tr('Racha actual')}>
          🔥 {textoRacha(h)}
        </span>
        <span className="habito-fuerza" title={tr('Fuerza del hábito: sube cuando cumples y baja poco a poco cuando no')}>
          <span className="barra mini">
            <span style={{ width: `${h.fuerza}%` }} />
          </span>
          <b>{h.fuerza}%</b>
        </span>
      </div>
      {abierto && (
        <div className="habito-detalle">
          <Mapa h={h} />
          <div className="habito-datos">
            <span>
              <b>{h.fuerza}%</b>
              {tr('Fuerza')}
            </span>
            <span>
              <b>{textoRacha(h)}</b>
              {tr('Racha')}
            </span>
            <span>
              <b>{h.frecuencia === 'semana' ? tr('{n} sem', { n: h.mejor_racha }) : tr('{n} días', { n: h.mejor_racha })}</b>
              {tr('Mejor racha')}
            </span>
            {h.frecuencia === 'semana' && (
              <span>
                <b>
                  {h.hechos_semana}/{h.veces}
                </b>
                {tr('Esta semana')}
              </span>
            )}
          </div>
          <p className="nota">{tr('Clic derecho en un cuadrito lo marca como descanso (no cuenta ni rompe la racha).')}</p>
          <div className="acciones">
            <button className="chico" data-sfx="abrir" onClick={alEditar}>
              ✎ {tr('Editar')}
            </button>
            <button
              className="chico peligro-suave"
              onClick={() => {
                if (confirmar) cambiar(`/api/habitos/${h.id}/borrar`, {}, 'borrar')
                else {
                  setConfirmar(true)
                  sfx('alerta')
                  setTimeout(() => setConfirmar(false), 3000)
                }
              }}
            >
              {confirmar ? tr('¿Seguro? Clic otra vez') : tr('Borrar hábito')}
            </button>
          </div>
        </div>
      )}
    </li>
  )
}

const VACIO = { nombre: '', icono: '✅', frecuencia: 'diario', dias: [0, 1, 2, 3, 4], veces: 3, tipo: 'si_no', meta: '', unidad: '' }

function FormHabito({ inicial, cambiar, cerrar }) {
  const editando = Boolean(inicial?.id)
  const [f, setF] = useState(() =>
    inicial ? { ...VACIO, ...inicial, tipo: inicial.auto ? 'auto' : inicial.tipo, dias: inicial.dias?.length ? inicial.dias : VACIO.dias } : VACIO,
  )
  const pon = (cambio) => setF((x) => ({ ...x, ...cambio }))
  const guardar = async (e) => {
    e.preventDefault()
    const cuerpo = {
      nombre: f.nombre,
      icono: f.icono,
      frecuencia: f.frecuencia,
      dias: f.dias,
      veces: Number(f.veces),
      tipo: f.tipo === 'auto' ? 'cantidad' : f.tipo,
      auto: f.tipo === 'auto' ? 'minutos' : '',
      unidad: f.tipo === 'auto' ? 'min' : f.unidad,
    }
    if (f.tipo !== 'si_no') cuerpo.meta = Number(f.meta) || (f.tipo === 'auto' ? 30 : 0)
    const r = editando ? await cambiar(`/api/habitos/${inicial.id}`, cuerpo, 'ok') : await cambiar('/api/habitos', cuerpo, 'ok')
    if (r) cerrar()
  }
  // 2026-12-07 fue lunes.
  const semana = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ d, fecha: `2026-12-${String(7 + d).padStart(2, '0')}` }))
  return (
    <form className="form-habito" onSubmit={guardar}>
      <div className="fila">
        <input
          className="form-habito-nombre"
          value={f.nombre}
          maxLength={40}
          autoFocus
          placeholder={tr('¿Qué quieres hacer seguido? Ej: leer, correr, dibujar')}
          onChange={(e) => pon({ nombre: e.target.value })}
        />
      </div>
      <div className="iconos-habito">
        {ICONOS.map((i) => (
          <button type="button" key={i} className={`chico ${f.icono === i ? 'activo' : ''}`} data-sfx="tab" onClick={() => pon({ icono: i })}>
            {i}
          </button>
        ))}
      </div>

      <h4>{tr('¿Cada cuándo?')}</h4>
      <div className="segmentos">
        {Object.entries(FRECUENCIAS).map(([k, v]) => (
          <button type="button" key={k} className={`chico ${f.frecuencia === k ? 'activo' : ''}`} data-sfx="tab" onClick={() => pon({ frecuencia: k })}>
            {tr(v)}
          </button>
        ))}
      </div>
      {f.frecuencia === 'dias' && (
        <div className="segmentos dias-habito">
          {semana.map(({ d, fecha }) => (
            <button
              type="button"
              key={d}
              className={`chico ${f.dias.includes(d) ? 'activo' : ''}`}
              data-sfx="tab"
              onClick={() => pon({ dias: f.dias.includes(d) ? f.dias.filter((x) => x !== d) : [...f.dias, d].sort() })}
            >
              {diaCorto(fecha, 'short')}
            </button>
          ))}
        </div>
      )}
      {f.frecuencia === 'semana' && (
        <div className="segmentos">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <button type="button" key={n} className={`chico ${Number(f.veces) === n ? 'activo' : ''}`} data-sfx="tab" onClick={() => pon({ veces: n })}>
              {n}
            </button>
          ))}
          <span className="nota">{tr('veces por semana, el día que quieras')}</span>
        </div>
      )}

      <h4>{tr('¿Cómo se cuenta?')}</h4>
      <div className="segmentos">
        {Object.entries(TIPOS).map(([k, v]) => (
          <button type="button" key={k} className={`chico ${f.tipo === k ? 'activo' : ''}`} data-sfx="tab" onClick={() => pon({ tipo: k })}>
            {k === 'auto' && '⚡ '}
            {tr(v)}
          </button>
        ))}
      </div>
      {f.tipo === 'cantidad' && (
        <div className="fila meta-habito">
          <input type="number" min="1" step="any" value={f.meta} placeholder="10" onChange={(e) => pon({ meta: e.target.value })} />
          <input value={f.unidad} maxLength={12} placeholder={tr('páginas, vasos, km…')} onChange={(e) => pon({ unidad: e.target.value })} />
          <span className="nota">{tr('al día')}</span>
        </div>
      )}
      {f.tipo === 'auto' && (
        <div className="fila meta-habito">
          <input type="number" min="1" max="600" value={f.meta} placeholder="30" onChange={(e) => pon({ meta: e.target.value })} />
          <span className="nota">{tr('min enfocados al día. Se marca solo con tus sesiones de Enfócate.')}</span>
        </div>
      )}

      <div className="acciones">
        <button type="button" className="chico" data-sfx="cerrar" onClick={cerrar}>
          {tr('Cancelar')}
        </button>
        <button type="submit" className="primario chico" disabled={!f.nombre.trim()}>
          {editando ? tr('Guardar') : tr('Crear hábito')}
        </button>
      </div>
    </form>
  )
}

export default function Habitos({ datos, cambiar }) {
  const [abierto, setAbierto] = useState(null)
  const [form, setForm] = useState(null) // null | {} (nuevo) | hábito (editar)
  if (!datos) return <p className="cargando">{tr('Cargando…')}</p>
  const { habitos } = datos
  return (
    <section className="tarjeta pendientes habitos" onClick={(e) => e.stopPropagation()}>
      <div className="pendientes-cabeza">
        <h1>🔥 {tr('Hábitos')}</h1>
        {habitos.length > 0 && (
          <span className="nota">{tr('{n} de {total} hoy', { n: datos.hechos_hoy, total: datos.tocan_hoy })}</span>
        )}
        {!form && habitos.length > 0 && (
          <button className="chico primario empujar" data-sfx="abrir" onClick={() => setForm({})}>
            + {tr('Nuevo hábito')}
          </button>
        )}
      </div>

      {form && <FormHabito key={form.id || 'nuevo'} inicial={form.id ? form : null} cambiar={cambiar} cerrar={() => setForm(null)} />}

      {habitos.length > 0 && <MapaConstancia datos={datos} maximo={53} ancho />}

      {habitos.length > 0 && (
        <>
          <div className="fila-habito-linea cabeza-semana">
            <span />
            <div className="habito-semana">
              {habitos[0].semana.map((d) => (
                <span key={d.fecha} className={d.fecha === datos.hoy ? 'hoy' : ''}>
                  {diaCorto(d.fecha)}
                  <small>{numeroDia(d.fecha)}</small>
                </span>
              ))}
            </div>
            <span className="nota">{tr('Racha')}</span>
            <span className="nota">{tr('Fuerza')}</span>
          </div>
          <ul className="lista-habitos">
            {habitos.map((h) => (
              <FilaHabito
                key={h.id}
                h={h}
                datos={datos}
                cambiar={cambiar}
                abierto={abierto === h.id}
                alAbrir={() => setAbierto((a) => (a === h.id ? null : h.id))}
                alEditar={() => setForm(h)}
              />
            ))}
          </ul>
          <p className="nota pie-lista">{tr('Clic en un cuadrito para marcarlo (otro clic = descanso). Puedes corregir la última semana.')}</p>
        </>
      )}

      {habitos.length === 0 && !form && (
        <div className="habitos-vacio">
          <p>{tr('Un hábito es algo que quieres hacer seguido. Empieza con uno pequeño: es mejor 10 minutos diarios que 2 horas un día.')}</p>
          <div className="ideas-habito">
            {IDEAS.map((idea) => (
              <button key={idea.nombre} className="chico" data-sfx="ok" onClick={() => cambiar('/api/habitos', { ...idea, nombre: tr(idea.nombre), unidad: idea.unidad ? tr(idea.unidad) : undefined }, 'ok')}>
                {idea.icono} {tr(idea.nombre)}
              </button>
            ))}
          </div>
          <button className="primario" data-sfx="abrir" onClick={() => setForm({})}>
            + {tr('Crear mi propio hábito')}
          </button>
        </div>
      )}
    </section>
  )
}

// Constancia de todos tus hábitos juntos: cada día, qué parte de lo que tocaba hiciste.
export function constancia(datos) {
  const porDia = new Map()
  for (const h of datos.habitos) {
    const semanal = h.frecuencia === 'semana' // "3 veces por semana": ningún día en concreto le toca
    for (const d of h.historial) {
      const toca = d.toca && !semanal
      const x = porDia.get(d.fecha) || { fecha: d.fecha, suma: 0, n: 0, fuera: true, futuro: d.fecha > datos.hoy }
      if (!d.fuera) x.fuera = false
      if (!d.fuera && toca && !d.descanso) {
        x.suma += Math.min(1, d.avance)
        x.n += 1
      } else if (!d.fuera && d.avance > 0) {
        x.extra = Math.max(x.extra || 0, Math.min(1, d.avance)) // lo que hiciste sin que tocara también se ve
      }
      porDia.set(d.fecha, x)
    }
  }
  const dias = [...porDia.values()]
    .sort((a, b) => (a.fecha < b.fecha ? -1 : 1))
    .map((x) => ({ fecha: x.fecha, fuera: x.fuera || x.futuro, toca: x.n > 0, descanso: false, avance: x.n ? Math.min(1, x.suma / x.n) : x.extra || 0 }))
  const ultimos = dias.filter((d) => !d.fuera && d.toca && d.fecha <= datos.hoy).slice(-30)
  const porcentaje = ultimos.length ? Math.round((100 * ultimos.reduce((a, d) => a + d.avance, 0)) / ultimos.length) : 0
  // Días seguidos con todo lo que tocaba hecho (hoy cuenta si ya lo completaste; si no, no rompe).
  let seguidos = 0
  for (let i = dias.length - 1; i >= 0; i--) {
    const d = dias[i]
    if (d.fuera || d.fecha > datos.hoy) continue
    if (!d.toca) continue
    if (d.avance >= 1) seguidos += 1
    else if (d.fecha === datos.hoy) continue
    else break
  }
  return { dias, porcentaje, seguidos }
}

// Lo que pasó un día con cada hábito, para la mini ventana del mapa.
function habitosDelDia(datos, fecha) {
  const fila = []
  for (const h of datos.habitos) {
    const d = h.historial.find((x) => x.fecha === fecha)
    if (!d || d.fuera) continue
    const toca = d.toca && h.frecuencia !== 'semana'
    if (!toca && !(d.avance > 0)) continue
    const estado = d.descanso ? 'descanso' : d.avance >= 1 ? 'hecho' : d.avance > 0 ? 'parcial' : 'falta'
    fila.push({ id: h.id, icono: h.icono, nombre: h.nombre, estado, avance: d.avance })
  }
  return fila
}

const MARCAS = { hecho: '✓', parcial: '◐', falta: '✗', descanso: '💤' }

function DetalleDia({ datos, d }) {
  const fila = habitosDelDia(datos, d.fecha)
  if (!fila.length) return <p className="mini-dia-nada">{tr('Ese día no tocaba ningún hábito.')}</p>
  const hechos = fila.filter((x) => x.estado === 'hecho').length
  return (
    <>
      <p className="mini-dia-resumen">{tr('{n} de {total} hechos', { n: hechos, total: fila.length })}</p>
      <ul className="mini-dia-lista">
        {fila.slice(0, 8).map((x) => (
          <li key={x.id} className={x.estado}>
            <span className="mini-dia-icono">{x.icono}</span>
            <span className="mini-dia-nombre">{x.nombre}</span>
            <span className="mini-dia-marca">{x.estado === 'parcial' ? `${Math.round(x.avance * 100)}%` : MARCAS[x.estado]}</span>
          </li>
        ))}
        {fila.length > 8 && <li className="mini-dia-mas">{tr('y {n} más', { n: fila.length - 8 })}</li>}
      </ul>
    </>
  )
}

export function MapaConstancia({ datos, maximo = 20, sinDatos, ancho }) {
  if (!datos?.habitos.length) return null
  const c = constancia(datos)
  return (
    <div className="constancia">
      {!sinDatos && (
        <div className="constancia-datos">
          <span>
            <b>{c.porcentaje}%</b> {tr('de tus hábitos en 30 días')}
          </span>
          {c.seguidos > 0 && (
            <span className="chip-tarea racha-semanas" title={tr('Días seguidos cumpliendo todos tus hábitos')}>
              🔥 {tr('{n} días', { n: c.seguidos })}
            </span>
          )}
        </div>
      )}
      <Mapa dias={c.dias} maximo={maximo} lleno meses ancho={ancho} hoy={datos.hoy} detalle={(d) => <DetalleDia datos={datos} d={d} />} />
      <div className="constancia-leyenda nota">
        {tr('Menos')}
        {[0, 0.34, 0.67, 1].map((a) => (
          <span key={a} className="mapa-dia" style={{ '--avance': a }} />
        ))}
        {tr('Más')}
      </div>
    </div>
  )
}

// Resumen de una línea para Estudiar: cuántos van hoy, la constancia y cada hábito de hoy
// como un botoncito para marcarlo sin abrir nada.
export function ResumenHabitos({ datos, cambiar }) {
  if (!datos) return null
  const c = constancia(datos)
  const deHoy = datos.habitos.filter((h) => h.toca_hoy && !h.hoy.descanso)
  const listo = datos.tocan_hoy > 0 && datos.hechos_hoy >= datos.tocan_hoy
  const marcar = (e, h) => {
    e.stopPropagation()
    if (h.auto || h.tipo === 'cantidad') return
    cambiar(`/api/habitos/${h.id}/marcar`, { fecha: datos.hoy, valor: h.hoy.hecho ? 0 : 1 }, h.hoy.hecho ? 'click' : 'tarea')
  }
  return (
    <span className="resumen-plegable">
      <span className="resumen-icono">🌱</span>
      <span className="resumen-titulo">{tr('Hábitos')}</span>
      {datos.tocan_hoy > 0 && (
        <span className={`pastilla ${listo ? 'bien' : ''}`}>
          {listo ? '✓ ' : ''}
          {datos.hechos_hoy}/{datos.tocan_hoy}
        </span>
      )}
      {datos.habitos.length > 0 && (
        <span className="resumen-dato" title={tr('de tus hábitos en 30 días')}>
          {c.porcentaje}%
        </span>
      )}
      <span className="habitos-rapidos">
        {deHoy.slice(0, 6).map((h) => (
          <button
            key={h.id}
            type="button"
            className={`habito-rapido ${h.hoy.hecho ? 'hecho' : ''}`}
            data-sfx="ninguno"
            title={`${h.nombre}${h.auto ? ` · ${tr('Se marca solo con tus sesiones de Enfócate')}` : h.tipo === 'cantidad' ? ` · ${h.hoy.valor}/${textoMeta(h)}` : ''}`}
            onClick={(e) => marcar(e, h)}
          >
            {h.icono}
          </button>
        ))}
      </span>
    </span>
  )
}

// Tira de hábitos de hoy dentro de "Hoy": marcar sin cambiar de pantalla.
export function HabitosDeHoy({ datos, cambiar, verTodos, conMapa, compacto, sinCabeza }) {
  const refs = useRef({})
  if (!datos) return null
  const deHoy = datos.habitos.filter((h) => h.toca_hoy && !h.hoy.descanso)
  if (!deHoy.length && !conMapa) return null
  const marcar = async (h, valor) => {
    const r = await cambiar(`/api/habitos/${h.id}/marcar`, { fecha: datos.hoy, valor }, valor >= h.meta ? 'tarea' : 'click')
    const ahora = r?.habitos.find((x) => x.id === h.id)
    if (ahora?.hoy.hecho && !h.hoy.hecho && refs.current[h.id]) celebrarTarea(refs.current[h.id])
  }
  return (
    <div className={`habitos-hoy ${compacto ? 'compacto' : ''} ${compacto && !sinCabeza ? 'tarjeta' : ''} ${sinCabeza ? 'sin-cabeza' : ''}`}>
      {!sinCabeza && (
        <div className="habitos-hoy-cabeza">
          <h3>🔥 {tr('Hábitos de hoy')}</h3>
          <span className="pastilla">{tr('{n} de {total}', { n: datos.hechos_hoy, total: datos.tocan_hoy })}</span>
          <button className="chico enlace" data-sfx="tab" onClick={verTodos}>
            {tr('Ver todos')}
          </button>
        </div>
      )}
      {conMapa && <MapaConstancia datos={datos} maximo={compacto ? 17 : 26} />}
      {conMapa && !datos.habitos.length && <p className="nota">{tr('Aún no tienes hábitos. Crea uno pequeño en Planear → Hábitos.')}</p>}
      <div className="habitos-hoy-lista">
        {deHoy.map((h) => (
          <div key={h.id} ref={(el) => (refs.current[h.id] = el)} className={`habito-hoy ${h.hoy.hecho ? 'hecho' : ''}`}>
            <span className="habito-icono">{h.icono}</span>
            <span className="habito-texto">
              <b>{h.nombre}</b>
              {h.tipo === 'cantidad' && (
                <small>
                  {h.hoy.valor} / {textoMeta(h)}
                </small>
              )}
            </span>
            {h.auto ? (
              <span className="chip-tarea" title={tr('Se marca solo con tus sesiones de Enfócate')}>
                ⚡
              </span>
            ) : h.tipo === 'cantidad' ? (
              <span className="mas-menos">
                <button className="chico" disabled={!h.hoy.valor} onClick={() => marcar(h, Math.max(0, h.hoy.valor - 1))}>
                  −
                </button>
                <button className="chico" onClick={() => marcar(h, h.hoy.valor + 1)}>
                  +
                </button>
              </span>
            ) : (
              <button className="casilla" data-sfx="ninguno" title={h.hoy.hecho ? tr('Desmarcar') : tr('Marcar como hecho')} onClick={() => marcar(h, h.hoy.hecho ? 0 : 1)}>
                {h.hoy.hecho ? '✓' : ''}
              </button>
            )}
          </div>
        ))}
      </div>
      {sinCabeza && (
        <button className="chico enlace ver-todos-pie" data-sfx="tab" onClick={verTodos}>
          {tr('Ver todos')} →
        </button>
      )}
    </div>
  )
}
