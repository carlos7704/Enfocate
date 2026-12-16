import { useEffect, useRef, useState } from 'react'
import { obtener } from '../api.js'
import { CabeceraGrafica, Columnas, diaCorto } from './Graficas.jsx'
import { t } from '../idioma.js'
import { RodilloEntrada } from '../Rodillo.jsx'
import { useVisto } from '../visto.js'

// "Tus patrones": cuándo y cómo te enfocas mejor. Son datos para decidir
// (a qué hora estudiar, cuánto debe durar una sesión, qué te distrae más).
const NOMBRES_DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
const dia = (i) => t(NOMBRES_DIAS[i])
const COLOR = '#43c28e'
const COLOR_MEJOR = '#fdb53a'

function minutos(m) {
  return m >= 60 ? t('{h} h {m} min', { h: Math.floor(m / 60), m: String(m % 60).padStart(2, '0') }) : t('{n} min', { n: m })
}

export function Dato({ etiqueta, valor, detalle, clase = '' }) {
  return (
    <div className={`tarjeta kpi carta ${clase}`}>
      <div className="kpi-etiqueta">{t(etiqueta)}</div>
      <div className="kpi-valor">{typeof valor === 'string' || typeof valor === 'number' ? <RodilloEntrada texto={String(valor)} /> : valor}</div>
      {detalle && <div className="kpi-detalle">{detalle}</div>}
    </div>
  )
}

// Las barras crecen (una tras otra) cuando llegas a ellas con el scroll.
export function Barras({ filas, valor, texto, maximo }) {
  const tope = maximo || Math.max(1, ...filas.map(valor))
  const ref = useRef(null)
  const vista = useVisto(ref)
  return (
    <div ref={ref} className={`barras-patron ${vista ? 'vista' : 'sin-ver'}`}>
      {filas.map((f, i) => (
        <div key={i} className={`barra-patron ${f.mejor ? 'mejor' : ''}`}>
          <span className="barra-patron-nombre">{t(f.nombre)}</span>
          <span className="barra-patron-pista">
            <span style={{ width: `${(100 * valor(f)) / tope}%`, animationDelay: `${i * 120}ms` }} />
          </span>
          <b>{typeof texto(f) === 'string' || typeof texto(f) === 'number' ? <RodilloEntrada texto={String(texto(f))} retraso={i * 120} /> : texto(f)}</b>
        </div>
      ))}
    </div>
  )
}

// "parte": 'datos' = tu semana y récords (lo que se revisa seguido);
// 'graficas' = mejor hora, día, duración y distractores (se revisa de vez en cuando).
export function usePatrones() {
  const [p, setP] = useState(null)
  useEffect(() => {
    obtener('/api/metricas/patrones').then(setP).catch(() => setP(null))
  }, [])
  return p
}

export default function Patrones({ p, parte }) {
  if (!p || !p.por_hora.length) return null

  const { semana, records, tomates } = p
  const cambio = semana.pasada ? Math.round((100 * (semana.esta - semana.pasada)) / semana.pasada) : null
  const mejorHora = p.mejor_hora?.hora
  const mejorDia = p.mejor_dia_semana?.dia_semana
  const totalDistracciones = p.distractores.reduce((a, d) => a + d.veces, 0)

  return (
    <section className="patrones">
      {parte === 'datos' ? <h2>{t('Tu semana')}</h2> : <h2>{t('Tus patrones')}</h2>}
      {parte === 'datos' && <div className="kpis">
        <Dato
          etiqueta={t('Esta semana')}
          valor={minutos(semana.esta)}
          detalle={
            cambio === null
              ? t('enfocado desde el lunes')
              : `${cambio >= 0 ? '▲ +' : '▼ '}` + t('{n}% vs. la semana pasada a esta altura', { n: cambio })
          }
          clase={cambio > 0 ? 'kpi-sube' : ''}
        />
        <Dato etiqueta={t('Mejor racha')} valor={`${records.mejor_racha} ${records.mejor_racha === 1 ? t('día') : t('días')}`} detalle={t('seguidos estudiando')} />
        {records.mejor_dia && (
          <Dato etiqueta={t('Tu mejor día')} valor={minutos(records.mejor_dia.minutos)} detalle={t('enfocado el {dia}', { dia: diaCorto(records.mejor_dia.dia) })} />
        )}
        {records.sesion_mas_larga && (
          <Dato
            etiqueta={t('Sesión más larga')}
            valor={minutos(records.sesion_mas_larga.minutos)}
            detalle={t(records.sesion_mas_larga.mision) || diaCorto(records.sesion_mas_larga.dia)}
          />
        )}
        {tomates.total > 0 && (
          <Dato
            etiqueta={t('Pomodoros limpios')}
            valor={`${Math.round((100 * tomates.limpios) / tomates.total)}%`}
            detalle={t('{n} de {total} sin strikes', { n: tomates.limpios, total: tomates.total })}
          />
        )}
      </div>}

      {parte === 'graficas' && <div className="rejilla-graficas">
        <div className="tarjeta grafica-panel">
          <CabeceraGrafica
            titulo={t('Tu mejor hora')}
            series={[[COLOR_MEJOR, t('Mejor')], [COLOR, t('Otras')]]}
            total={mejorHora != null ? `${mejorHora}:00` : '—'}
            detalle={p.mejor_hora ? t('{n}% enfocado', { n: p.mejor_hora.porcentaje }) : ''}
          />
          <Columnas
            datos={p.por_hora}
            valor={(d) => d.porcentaje}
            color={(d) => (d.hora === mejorHora ? COLOR_MEJOR : COLOR)}
            formato={(v) => `${v}%`}
            rotulo={(d) => `${d.hora}:00`}
            etiqueta={t('Porcentaje enfocado según la hora en que empiezas')}
            globo={(d) => ({ titulo: t('Empezando a las {h}:00', { h: d.hora }), filas: [[null, t('{n}% enfocado · {s} sesión(es)', { n: d.porcentaje, s: d.sesiones })]] })}
          />
          <p className="nota">{t('Qué tanto te enfocas según la hora en que empiezas a estudiar.')}</p>
        </div>

        <div className="tarjeta grafica-panel">
          <CabeceraGrafica
            titulo={t('Tu mejor día de la semana')}
            series={[[COLOR_MEJOR, t('Mejor')], [COLOR, t('Otros')]]}
            total={mejorDia != null ? dia(mejorDia) : '—'}
            detalle={p.mejor_dia_semana ? t('{n} min por día', { n: p.mejor_dia_semana.minutos_por_dia }) : ''}
          />
          <Columnas
            datos={p.por_dia_semana}
            valor={(d) => d.minutos_por_dia}
            color={(d) => (d.dia_semana === mejorDia ? COLOR_MEJOR : COLOR)}
            formato={(v) => `${v}`}
            rotulo={(d) => Array.from(dia(d.dia_semana)).slice(0, 3).join('')}
            etiqueta={t('Minutos enfocados en promedio por día de la semana')}
            globo={(d) => ({ titulo: dia(d.dia_semana), filas: [[null, t('{n} min enfocados en promedio', { n: d.minutos_por_dia })]] })}
          />
          <p className="nota">{t('Minutos enfocados en promedio los días que estudias.')}</p>
        </div>

        <div className="tarjeta grafica-panel">
          <h3>{t('Duración que mejor te funciona')}</h3>
          <Barras
            filas={p.por_duracion.map((d) => ({ ...d, mejor: d.nombre === p.mejor_duracion?.nombre }))}
            valor={(d) => d.porcentaje}
            maximo={100}
            texto={(d) => `${d.porcentaje}%`}
          />
          <p className="nota">
            {p.mejor_duracion
              ? t('En sesiones de {duracion} es cuando más te enfocas.', { duracion: t(p.mejor_duracion.nombre).toLowerCase() })
              : t('Haz sesiones de varias duraciones para compararlas.')}
          </p>
        </div>

        <div className="tarjeta grafica-panel">
          <h3>{t('Lo que más te distrae')}</h3>
          {p.distractores.length ? (
            <>
              <Barras
                filas={p.distractores.slice(0, 5).map((d, i) => ({ ...d, mejor: i === 0 }))}
                valor={(d) => d.veces}
                texto={(d) => `${Math.round((100 * d.veces) / totalDistracciones)}%`}
              />
              <p className="nota">{t('Quitar de tu vista lo primero de la lista es lo que más te ayudaría.')}</p>
            </>
          ) : (
            <p className="nota">{t('Todavía no hay distracciones registradas. ¡Bien!')}</p>
          )}
        </div>
      </div>}
    </section>
  )
}
