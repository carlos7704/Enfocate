import { useEffect, useState } from 'react'
import { obtener } from '../api.js'
import { CabeceraGrafica, Columnas, diaCorto } from './Graficas.jsx'

// "Tus patrones": cuándo y cómo te enfocas mejor. Son datos para decidir
// (a qué hora estudiar, cuánto debe durar una sesión, qué te distrae más).
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
const COLOR = '#43c28e'
const COLOR_MEJOR = '#fdb53a'

function minutos(m) {
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`
}

function Dato({ etiqueta, valor, detalle, clase = '' }) {
  return (
    <div className={`tarjeta kpi carta ${clase}`}>
      <div className="kpi-etiqueta">{etiqueta}</div>
      <div className="kpi-valor">{valor}</div>
      {detalle && <div className="kpi-detalle">{detalle}</div>}
    </div>
  )
}

function Barras({ filas, valor, texto, maximo }) {
  const tope = maximo || Math.max(1, ...filas.map(valor))
  return (
    <div className="barras-patron">
      {filas.map((f, i) => (
        <div key={i} className={`barra-patron ${f.mejor ? 'mejor' : ''}`}>
          <span className="barra-patron-nombre">{f.nombre}</span>
          <span className="barra-patron-pista">
            <span style={{ width: `${(100 * valor(f)) / tope}%` }} />
          </span>
          <b>{texto(f)}</b>
        </div>
      ))}
    </div>
  )
}

export default function Patrones() {
  const [p, setP] = useState(null)
  useEffect(() => {
    obtener('/api/metricas/patrones').then(setP).catch(() => setP(null))
  }, [])
  if (!p || !p.por_hora.length) return null

  const { semana, records, tomates } = p
  const cambio = semana.pasada ? Math.round((100 * (semana.esta - semana.pasada)) / semana.pasada) : null
  const mejorHora = p.mejor_hora?.hora
  const mejorDia = p.mejor_dia_semana?.dia_semana
  const totalDistracciones = p.distractores.reduce((a, d) => a + d.veces, 0)

  return (
    <section className="patrones">
      <h2>Tus patrones</h2>
      <div className="kpis">
        <Dato
          etiqueta="Esta semana"
          valor={minutos(semana.esta)}
          detalle={
            cambio === null
              ? 'enfocado desde el lunes'
              : `${cambio >= 0 ? '▲ +' : '▼ '}${cambio}% vs. la semana pasada a esta altura`
          }
          clase={cambio > 0 ? 'kpi-sube' : ''}
        />
        <Dato etiqueta="Mejor racha" valor={`${records.mejor_racha} ${records.mejor_racha === 1 ? 'día' : 'días'}`} detalle="seguidos estudiando" />
        {records.mejor_dia && (
          <Dato etiqueta="Tu mejor día" valor={minutos(records.mejor_dia.minutos)} detalle={`enfocado el ${diaCorto(records.mejor_dia.dia)}`} />
        )}
        {records.sesion_mas_larga && (
          <Dato
            etiqueta="Sesión más larga"
            valor={minutos(records.sesion_mas_larga.minutos)}
            detalle={records.sesion_mas_larga.mision || diaCorto(records.sesion_mas_larga.dia)}
          />
        )}
        {tomates.total > 0 && (
          <Dato
            etiqueta="Pomodoros limpios"
            valor={`${Math.round((100 * tomates.limpios) / tomates.total)}%`}
            detalle={`${tomates.limpios} de ${tomates.total} sin strikes`}
          />
        )}
      </div>

      <div className="rejilla-graficas">
        <div className="tarjeta grafica-panel">
          <CabeceraGrafica
            titulo="Tu mejor hora"
            series={[[COLOR_MEJOR, 'Mejor'], [COLOR, 'Otras']]}
            total={mejorHora != null ? `${mejorHora}:00` : '—'}
            detalle={p.mejor_hora ? `${p.mejor_hora.porcentaje}% enfocado` : ''}
          />
          <Columnas
            datos={p.por_hora}
            valor={(d) => d.porcentaje}
            color={(d) => (d.hora === mejorHora ? COLOR_MEJOR : COLOR)}
            formato={(v) => `${v}%`}
            rotulo={(d) => `${d.hora}:00`}
            etiqueta="Porcentaje enfocado según la hora en que empiezas"
            globo={(d) => ({ titulo: `Empezando a las ${d.hora}:00`, filas: [[null, `${d.porcentaje}% enfocado · ${d.sesiones} sesión(es)`]] })}
          />
          <p className="nota">Qué tanto te enfocas según la hora en que empiezas a estudiar.</p>
        </div>

        <div className="tarjeta grafica-panel">
          <CabeceraGrafica
            titulo="Tu mejor día de la semana"
            series={[[COLOR_MEJOR, 'Mejor'], [COLOR, 'Otros']]}
            total={mejorDia != null ? DIAS[mejorDia] : '—'}
            detalle={p.mejor_dia_semana ? `${p.mejor_dia_semana.minutos_por_dia} min por día` : ''}
          />
          <Columnas
            datos={p.por_dia_semana}
            valor={(d) => d.minutos_por_dia}
            color={(d) => (d.dia_semana === mejorDia ? COLOR_MEJOR : COLOR)}
            formato={(v) => `${v}`}
            rotulo={(d) => DIAS[d.dia_semana].slice(0, 3)}
            etiqueta="Minutos enfocados en promedio por día de la semana"
            globo={(d) => ({ titulo: DIAS[d.dia_semana], filas: [[null, `${d.minutos_por_dia} min enfocados en promedio`]] })}
          />
          <p className="nota">Minutos enfocados en promedio los días que estudias.</p>
        </div>

        <div className="tarjeta grafica-panel">
          <h3>Duración que mejor te funciona</h3>
          <Barras
            filas={p.por_duracion.map((d) => ({ ...d, mejor: d.nombre === p.mejor_duracion?.nombre }))}
            valor={(d) => d.porcentaje}
            maximo={100}
            texto={(d) => `${d.porcentaje}%`}
          />
          <p className="nota">
            {p.mejor_duracion
              ? `En sesiones de ${p.mejor_duracion.nombre.toLowerCase()} es cuando más te enfocas.`
              : 'Haz sesiones de varias duraciones para compararlas.'}
          </p>
        </div>

        <div className="tarjeta grafica-panel">
          <h3>Lo que más te distrae</h3>
          {p.distractores.length ? (
            <>
              <Barras
                filas={p.distractores.slice(0, 5).map((d, i) => ({ ...d, mejor: i === 0 }))}
                valor={(d) => d.veces}
                texto={(d) => `${Math.round((100 * d.veces) / totalDistracciones)}%`}
              />
              <p className="nota">Quitar de tu vista lo primero de la lista es lo que más te ayudaría.</p>
            </>
          ) : (
            <p className="nota">Todavía no hay distracciones registradas. ¡Bien!</p>
          )}
        </div>
      </div>
    </section>
  )
}
