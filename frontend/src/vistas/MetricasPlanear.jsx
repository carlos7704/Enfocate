import { useEffect, useState } from 'react'
import { obtener } from '../api.js'
import { CabeceraGrafica, Columnas, diaCorto } from './Graficas.jsx'
import { Barras, Dato } from './Patrones.jsx'
import { MetaBarra, estadoMeta, nombreMeta, textoHoras, textoRitmo } from './MetaLista.jsx'
import { t } from '../idioma.js'

// "Tus proyectos y hábitos": a qué le dedicas tu tiempo, cuánto fue libre,
// cómo van las metas de tus listas y qué tan constantes son tus hábitos.
const COLOR = '#43c28e'

export default function MetricasPlanear() {
  const [m, setM] = useState(null)
  useEffect(() => {
    obtener('/api/metricas/planear').then(setM).catch(() => setM(null))
  }, [])
  if (!m) return null
  const hayAlgo = m.minutos_total > 0 || m.habitos.length || m.metas.length
  if (!hayAlgo) return null
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0)
  const hechosSemana = m.pendientes_por_semana[m.pendientes_por_semana.length - 1]?.hechos || 0

  return (
    <section className="patrones">
      <h2>{t('Tus proyectos y hábitos')}</h2>
      <div className="kpis">
        <Dato
          etiqueta="Tiempo en pendientes"
          valor={`${pct(m.minutos_ligados, m.minutos_total)}%`}
          detalle={t('{ligado} de {total} fueron para un pendiente', { ligado: textoHoras(m.minutos_ligados), total: textoHoras(m.minutos_total) })}
        />
        <Dato
          etiqueta="Esta semana"
          valor={textoHoras(m.minutos_ligados_semana)}
          detalle={t('en pendientes · {libre} libre', { libre: textoHoras(Math.max(0, m.minutos_total_semana - m.minutos_ligados_semana)) })}
        />
        <Dato etiqueta="Pendientes terminados" valor={hechosSemana} detalle={t('esta semana')} />
        {m.promedio_por_pendiente != null && (
          <Dato etiqueta="Tiempo por pendiente" valor={textoHoras(m.promedio_por_pendiente)} detalle={t('en promedio, en los que terminaste')} />
        )}
      </div>

      <div className="rejilla-graficas">
        {m.metas.length > 0 && (
          <div className="tarjeta grafica-panel ancha">
            <h3>{t('Metas de tus listas')}</h3>
            <div className="metas-metricas">
              {m.metas.map((x) => (
                <div key={x.lista} className="meta-metrica">
                  <span>
                    <b>📋 {t(x.lista)}</b> · {nombreMeta(x)}
                    <em className={`chip-tarea estado-meta ${estadoMeta(x).clase}`}>{t(estadoMeta(x).texto)}</em>
                  </span>
                  <MetaBarra meta={x} />
                  <span className="nota">{textoRitmo(x)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {m.tiempo_por_lista.length > 0 && (
          <div className="tarjeta grafica-panel">
            <h3>{t('A qué le dedicas tu tiempo')}</h3>
            <Barras
              filas={m.tiempo_por_lista.slice(0, 6).map((l, i) => ({ ...l, mejor: i === 0 }))}
              valor={(l) => l.minutos}
              texto={(l) => textoHoras(l.minutos)}
            />
            <p className="nota">{t('Tiempo total por lista. Suma lo que estudias con un pendiente elegido.')}</p>
          </div>
        )}

        <div className="tarjeta grafica-panel">
          <CabeceraGrafica titulo={t('Pendientes terminados')} series={[[COLOR, t('Por semana')]]} total={hechosSemana} detalle={t('esta semana')} />
          <Columnas
            datos={m.pendientes_por_semana}
            valor={(d) => d.hechos}
            color={() => COLOR}
            rotulo={(d) => diaCorto(d.semana)}
            etiqueta={t('Pendientes terminados cada semana')}
            globo={(d) => ({ titulo: t('Semana del {dia}', { dia: diaCorto(d.semana) }), filas: [[null, t('{n} terminados', { n: d.hechos })]] })}
          />
        </div>

        {m.top_pendientes.length > 0 && (
          <div className="tarjeta grafica-panel">
            <h3>{t('Pendientes con más tiempo')}</h3>
            <Barras
              filas={m.top_pendientes.slice(0, 6).map((x) => ({ ...x, nombre: `${x.hecha ? '✓ ' : ''}${x.texto}` }))}
              valor={(x) => x.minutos}
              texto={(x) => textoHoras(x.minutos)}
            />
          </div>
        )}

        {m.habitos.length > 0 && (
          <div className="tarjeta grafica-panel">
            <h3>{t('Constancia en tus hábitos')}</h3>
            <Barras
              filas={m.habitos.map((h) => ({ ...h, nombre: `${h.icono} ${h.nombre}`, mejor: h.porcentaje >= 80 }))}
              valor={(h) => h.porcentaje}
              maximo={100}
              texto={(h) => `${h.porcentaje}%`}
            />
            <p className="nota">{t('Días cumplidos de los que tocaban, en los últimos 30 días.')}</p>
          </div>
        )}

      </div>
    </section>
  )
}
