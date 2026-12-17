import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { sfx } from '../sonido.js'
import { celebrarTarea } from '../efectos.js'
import { modoSesion } from '../arranque.js'
import { useArrastreFisico } from '../arrastre.js'
import Icono from '../Icono.jsx'
import { Etiquetas, CampoQueGuarda } from './Pendientes.jsx'
// En este archivo "t" es un pendiente (tarea), así que el traductor se llama "tr".
import { t as tr } from '../idioma.js'

const LIMITES = [null, 1, 2, 3, 5]
const HECHAS_A_LA_VISTA = 8
const MIN_ALTO = 420

// Como en Trello: el tablero ocupa hasta el fondo de la ventana, cada columna se desplaza
// por dentro y la rueda del mouse sobre el fondo del tablero lo mueve de lado.
function useTableroAlto(deps) {
  const caja = useRef(null)
  const [alto, setAlto] = useState(null)
  useLayoutEffect(() => {
    const medir = () => {
      const el = caja.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const seccion = el.closest('.pendientes')
      const debajo = seccion ? Math.max(0, seccion.getBoundingClientRect().bottom - r.bottom) : 0
      const arriba = r.top + window.scrollY
      setAlto(Math.max(MIN_ALTO, Math.floor(window.innerHeight - arriba - debajo - 22)))
    }
    medir()
    // La vista entra con una animación que la mueve un poco: se mide otra vez al terminar.
    const otra = setTimeout(medir, 600)
    window.addEventListener('resize', medir)
    // Si lo de arriba o abajo cambia de alto (se abre el panel, se edita la meta), se mide otra vez.
    const vigia = new ResizeObserver(() => medir())
    for (const hermano of caja.current?.parentElement?.children || []) if (hermano !== caja.current) vigia.observe(hermano)
    return () => {
      clearTimeout(otra)
      window.removeEventListener('resize', medir)
      vigia.disconnect()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => {
    const el = caja.current
    if (!el) return
    const rueda = (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
      if (el.scrollWidth <= el.clientWidth) return
      // Dentro de una columna que se puede desplazar, la rueda la mueve a ella.
      const ul = e.target.closest('.columna-tablero ul')
      if (ul && ul.scrollHeight > ul.clientHeight + 1) return
      e.preventDefault()
      el.scrollLeft += e.deltaY
    }
    el.addEventListener('wheel', rueda, { passive: false })
    return () => el.removeEventListener('wheel', rueda)
  }, [])
  return [caja, alto]
}

// Tablero de una lista: los mismos pendientes, como cartas que avanzan por columnas.
// Soltar en Hecho la tacha; ▶ empieza la sesión y la pasa a Haciendo.
export default function Tablero({ lista, cambiar, empezar, elegidaId, alElegir }) {
  const [nuevaColumna, setNuevaColumna] = useState(null)
  const [verTodasHechas, setVerTodasHechas] = useState(false)
  const pomodoro = modoSesion() === 'pomodoro'
  const deColumna = (colId) => lista.tareas.filter((t) => t.columna === colId)

  // Dónde caería la carta: { columna, antes } (antes = id de la carta o null = al final).
  function destinoDe(lugar) {
    if (!lugar) return null
    if (lugar.tipo === 'columna') return { columna: Number(lugar.valor), antes: null }
    const otra = lista.tareas.find((x) => x.id === Number(lugar.valor))
    if (!otra) return null
    const cartas = deColumna(otra.columna)
    const i = cartas.findIndex((x) => x.id === otra.id)
    return { columna: otra.columna, antes: lugar.lado === 'antes' ? otra.id : cartas[i + 1]?.id ?? null }
  }

  const arrastre = useArrastreFisico({
    async alSoltar(t, lugar) {
      const d = destinoDe(lugar)
      const col = d && lista.columnas.find((c) => c.id === d.columna)
      if (!col || (t.columna === col.id && (d.antes === null || d.antes === t.id))) return
      if (col.tipo === 'hecho' && !t.hecha) {
        const carta = document.querySelector(`[data-carta="${t.id}"]`)
        sfx('tarea')
        if (carta) celebrarTarea(carta, { listaCompleta: lista.tareas.filter((x) => !x.hecha).length === 1 })
      }
      await cambiar(`/api/tareas/${t.id}/columna`, { columna_id: col.id, antes_de: d.antes }, col.tipo === 'hecho' ? null : 'mover')
    },
  })
  const marca = destinoDe(arrastre.sobre)
  const [caja, alto] = useTableroAlto([lista.id, Boolean(lista.meta_info)])

  return (
    <div className="tablero" ref={caja} style={alto ? { height: alto } : undefined}>
      {lista.columnas.map((col) => {
        const todas = lista.tareas.filter((t) => t.columna === col.id)
        const esHecho = col.tipo === 'hecho'
        const cartas = esHecho && !verTodasHechas ? todas.slice(-HECHAS_A_LA_VISTA) : todas
        const lleno = col.limite && todas.length >= col.limite
        const aqui = marca?.columna === col.id
        return (
          <section
            key={col.id}
            className={`columna-tablero ${esHecho ? 'hecho' : ''} ${aqui ? 'destino' : ''} ${lleno ? 'llena' : ''}`}
            data-soltar="columna"
            data-valor={col.id}
          >
            <CabezaColumna col={col} n={todas.length} lleno={lleno} cambiar={cambiar} puedeBorrar={!esHecho && lista.columnas.filter((c) => c.tipo !== 'hecho').length > 1} />
            <ul>
              {cartas.map((t) => (
                <li
                  key={t.id}
                  data-carta={t.id}
                  className={`tarjeta-tablero ${t.hecha ? 'hecha' : ''} ${t.en_curso ? 'en-curso' : ''} ${t.id === elegidaId ? 'elegida' : ''} ${
                    arrastre.id === t.id ? 'arrastrando' : ''
                  } ${aqui && marca.antes === t.id ? 'soltar-antes' : ''}`}
                  onPointerDown={(e) => arrastre.agarrar(e, t)}
                  data-soltar="carta"
                  data-valor={t.id}
                  onClick={(e) => {
                    e.stopPropagation()
                    alElegir(t.id)
                  }}
                  title={tr('Clic para ver y editar todo')}
                >
                  <span className="tarjeta-texto">{t.texto}</span>
                  {t.pasos.length > 0 && (
                    <div className="barra mini" title={tr('Pasos hechos')}>
                      <span style={{ width: `${(100 * t.pasos.filter((p) => p.hecho).length) / t.pasos.length}%` }} />
                    </div>
                  )}
                  <div className="tarjeta-pie">
                    <Etiquetas t={t} pomodoro={pomodoro} conHoy conNotas />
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
                        <Icono nombre="play" tamano={14} />
                      </button>
                    )}
                  </div>
                </li>
              ))}
              {aqui && marca.antes === null && <li className="hueco-tablero" aria-hidden="true" />}
            </ul>
            {esHecho && todas.length > HECHAS_A_LA_VISTA && (
              <button className="chico" onClick={() => setVerTodasHechas(!verTodasHechas)}>
                {verTodasHechas ? tr('Ver menos') : tr('Ver las {n} anteriores', { n: todas.length - HECHAS_A_LA_VISTA })}
              </button>
            )}
            {!esHecho && <AgregarCarta lista={lista} col={col} cambiar={cambiar} />}
          </section>
        )
      })}
      <div className="columna-nueva">
        {nuevaColumna === null ? (
          <button className="chico" data-sfx="abrir" onClick={() => setNuevaColumna('')}>
            + {tr('Columna')}
          </button>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (nuevaColumna.trim() && (await cambiar(`/api/tareas/listas/${lista.id}/columnas`, { nombre: nuevaColumna }, 'ok'))) setNuevaColumna(null)
            }}
          >
            <input
              autoFocus
              value={nuevaColumna}
              maxLength={30}
              placeholder={tr('Ej: Repasar, Esperando…')}
              onChange={(e) => setNuevaColumna(e.target.value)}
              onBlur={() => !nuevaColumna.trim() && setNuevaColumna(null)}
              onKeyDown={(e) => e.key === 'Escape' && setNuevaColumna(null)}
            />
          </form>
        )}
      </div>
    </div>
  )
}

function CabezaColumna({ col, n, lleno, cambiar, puedeBorrar }) {
  const [renombrando, setRenombrando] = useState(false)
  const siguiente = LIMITES[(LIMITES.indexOf(col.limite ?? null) + 1) % LIMITES.length]
  return (
    <header className="cabeza-columna">
      {renombrando ? (
        <CampoQueGuarda
          autoFocus
          valor={tr(col.nombre)}
          maxLength={30}
          guardar={(nombre) => cambiar(`/api/columnas/${col.id}`, { nombre })}
          onBlurCapture={() => setTimeout(() => setRenombrando(false), 0)}
        />
      ) : (
        <h3 onClick={() => setRenombrando(true)} title={tr('Clic para cambiar el nombre')}>
          {tr(col.nombre)}
        </h3>
      )}
      {col.tipo === 'hecho' ? (
        <small>{n}</small>
      ) : (
        <button
          className={`chico limite-columna ${lleno ? 'lleno' : ''}`}
          data-sfx="tab"
          onClick={() => cambiar(`/api/columnas/${col.id}`, { limite: siguiente ?? 0 })}
          title={tr('Cuántas cosas caben aquí. Clic para cambiarlo.')}
        >
          {col.limite ? tr('{n} de {max}', { n, max: col.limite }) : n}
        </button>
      )}
      {puedeBorrar && (
        <button className="chico icono peligro-suave" data-sfx="borrar" onClick={() => cambiar(`/api/columnas/${col.id}/borrar`)} title={tr('Quitar la columna (sus cartas van a la primera)')}>
          <Icono nombre="cruz" tamano={12} />
        </button>
      )}
    </header>
  )
}

// "+ Agregar" al pie de cada columna: crea el pendiente y lo deja en esa columna.
function AgregarCarta({ lista, col, cambiar }) {
  const [texto, setTexto] = useState(null)
  if (texto === null)
    return (
      <button className="agregar-carta" data-sfx="abrir" onClick={() => setTexto('')}>
        + {tr('Agregar')}
      </button>
    )
  return (
    <form
      className="agregar-carta-form"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!texto.trim()) return
        const listas = await cambiar('/api/tareas', { lista_id: lista.id, texto, minutos: 25 }, 'ok')
        if (!listas) return
        const nueva = listas.find((l) => l.id === lista.id)?.tareas.reduce((a, t) => (t.id > a.id ? t : a))
        if (nueva && nueva.columna !== col.id) await cambiar(`/api/tareas/${nueva.id}/columna`, { columna_id: col.id }, null)
        setTexto('')
      }}
    >
      <input
        autoFocus
        value={texto}
        maxLength={200}
        placeholder={tr('Nombre y Enter…')}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={() => !texto.trim() && setTexto(null)}
        onKeyDown={(e) => e.key === 'Escape' && setTexto(null)}
      />
    </form>
  )
}
