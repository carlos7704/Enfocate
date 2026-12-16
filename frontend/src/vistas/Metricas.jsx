import MetricasPlanear from './MetricasPlanear.jsx'
import { useEffect, useState } from 'react'
import { obtener, reloj } from '../api.js'
import Contador from '../Contador.jsx'
import Patrones, { usePatrones } from './Patrones.jsx'
import { MapaConstancia, useHabitos } from './Habitos.jsx'
import { CabeceraGrafica, COLOR_COMPLETO, COLOR_LINEA_BASE, diaCorto, Linea } from './Graficas.jsx'
import { t } from '../idioma.js'

const NOMBRES_MODO = { linea_base: 'Línea base', completo: 'Sistema completo' }
const nombreModo = (modo) => t(NOMBRES_MODO[modo]) || modo
const colorModo = (d) => (d.modo === 'linea_base' ? COLOR_LINEA_BASE : COLOR_COMPLETO)

function horas(segundos) {
  const h = segundos / 3600
  return h >= 1 ? `${h.toFixed(1)} h` : t('{n} min', { n: Math.round(segundos / 60) })
}

// Junta varios días en un total (para las tarjetas y la comparación).
function totales(dias) {
  const tot = dias.reduce(
    (a, d) => ({
      sesiones: a.sesiones + d.sesiones,
      activos: a.activos + d.segundos_activos,
      enfocados: a.enfocados + d.segundos_enfocados,
      strikes: a.strikes + d.strikes,
      screamers: a.screamers + d.screamers,
      misiones: a.misiones + d.misiones_cumplidas,
    }),
    { sesiones: 0, activos: 0, enfocados: 0, strikes: 0, screamers: 0, misiones: 0 },
  )
  tot.porcentaje = tot.activos ? Math.round((100 * tot.enfocados) / tot.activos) : 0
  tot.strikesHora = tot.activos ? Math.round((10 * tot.strikes) / (tot.activos / 3600)) / 10 : 0
  return tot
}

// Anima el número del principio de un texto como "2.1 h" o "85%".
function ValorAnimado({ texto }) {
  const partes = /^(\d+(?:\.\d+)?)(.*)$/.exec(String(texto))
  if (!partes) return texto
  const decimales = partes[1].includes('.') ? partes[1].split('.')[1].length : 0
  return (
    <>
      <Contador valor={Number(partes[1])} duracion={900} desdeCero decimales={decimales} formato={(n) => n.toFixed(decimales)} />
      {partes[2]}
    </>
  )
}

function Tarjeta({ etiqueta, valor, detalle }) {
  return (
    <div className="tarjeta kpi carta">
      <div className="kpi-etiqueta">{t(etiqueta)}</div>
      <div className="kpi-valor">{typeof valor === 'number' ? <Contador valor={valor} duracion={900} desdeCero decimales={Number.isInteger(valor) ? 0 : 1} /> : <ValorAnimado texto={valor} />}</div>
      {detalle && <div className="kpi-detalle">{detalle}</div>}
    </div>
  )
}

function Comparacion({ dias }) {
  const base = dias.filter((d) => d.modo === 'linea_base')
  const completo = dias.filter((d) => d.modo !== 'linea_base')
  if (!base.length || !completo.length) {
    return (
      <div className="tarjeta comparacion">
        <h2>{t('Línea base vs sistema completo')}</h2>
        <p className="nota">
          {t('La comparación aparece cuando tengas días de los dos modos (días 1 a 3 en línea base y del 4 al 10 con el sistema completo).')}
        </p>
      </div>
    )
  }
  const a = totales(base)
  const b = totales(completo)
  const filas = [
    ['Tiempo enfocado', `${a.porcentaje}%`, `${b.porcentaje}%`, b.porcentaje - a.porcentaje, true, ' pts'],
    ['Strikes por hora', a.strikesHora, b.strikesHora, Math.round((b.strikesHora - a.strikesHora) * 10) / 10, false, ''],
    ['Horas por día', (a.activos / 3600 / base.length).toFixed(1), (b.activos / 3600 / completo.length).toFixed(1),
      Math.round(((b.activos / completo.length - a.activos / base.length) / 3600) * 10) / 10, true, ' h'],
  ]
  return (
    <div className="tarjeta comparacion">
      <h2>{t('Línea base vs sistema completo')}</h2>
      <table className="tabla tabla-comparacion">
        <thead>
          <tr>
            <th />
            <th>
              <i className="muestra" style={{ background: COLOR_LINEA_BASE }} /> {t('Línea base')}
            </th>
            <th>
              <i className="muestra" style={{ background: COLOR_COMPLETO }} /> {t('Completo')}
            </th>
            <th>{t('Cambio')}</th>
          </tr>
        </thead>
        <tbody>
          {filas.map(([nombre, va, vb, cambio, subirEsBueno, unidad]) => {
            const bueno = cambio === 0 ? null : (cambio > 0) === subirEsBueno
            return (
              <tr key={nombre}>
                <td>{t(nombre)}</td>
                <td className="num">{va}</td>
                <td className="num">{vb}</td>
                <td className={`num cambio ${bueno === null ? '' : bueno ? 'mejor' : 'peor'}`}>
                  {cambio === 0 ? '= ' : cambio > 0 ? '▲ ' : '▼ '}
                  {cambio > 0 ? '+' : ''}
                  {cambio}
                  {unidad}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

const sinAviso = () => {}

// Ordenadas de lo que más se revisa a lo que menos: tu semana, la constancia de tus hábitos,
// tus metas y proyectos, la tendencia por día, tus patrones y, al final, el experimento.
export default function Metricas() {
  const [dias, setDias] = useState(null)
  const [verTabla, setVerTabla] = useState(false)
  const patrones = usePatrones()
  const [habitos] = useHabitos(sinAviso)
  useEffect(() => {
    obtener('/api/metricas').then(setDias).catch(() => setDias([]))
  }, [])
  if (!dias) return <p className="cargando">{t('Cargando…')}</p>

  const tot = totales(dias)
  const hayDosModos = new Set(dias.map((d) => d.modo === 'linea_base')).size > 1
  const seriesModo = hayDosModos
    ? [
        [COLOR_LINEA_BASE, t('Línea base')],
        [COLOR_COMPLETO, t('Sistema completo')],
      ]
    : [[dias[0]?.modo === 'linea_base' ? COLOR_LINEA_BASE : COLOR_COMPLETO, t('Tú')]]

  return (
    <div className="metricas">
      <h1>{t('Métricas')}</h1>
      {!dias.length ? (
        <p className="nota">{t('Sin datos todavía. Termina tu primera sesión y aquí aparecerán tus estadísticas.')}</p>
      ) : (
        <>
          <Patrones p={patrones} parte="datos" />

          {habitos?.habitos.length > 0 && (
            <section className="patrones">
              <h2>{t('Tus hábitos')}</h2>
              <div className="tarjeta constancia-metricas">
                <MapaConstancia datos={habitos} maximo={53} ancho />
              </div>
            </section>
          )}

          <MetricasPlanear />

          <section className="patrones">
            <div className="titulo-con-accion">
              <h2>{t('Día a día')}</h2>
              <button className="chico" onClick={() => setVerTabla(!verTabla)}>
                {verTabla ? '📊 ' + t('Ver gráficas') : '📋 ' + t('Ver tabla')}
              </button>
            </div>
          {verTabla ? (
            <div className="tarjeta tabla-marco">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>{t('Día')}</th>
                    <th>{t('Modo')}</th>
                    <th>{t('Sesiones')}</th>
                    <th>{t('Activo')}</th>
                    <th>{t('% enfocado')}</th>
                    <th>{t('Strikes/hora')}</th>
                    <th>{t('Screamers')}</th>
                    <th>{t('Misiones')}</th>
                    <th>{t('Falsos positivos')}</th>
                  </tr>
                </thead>
                <tbody>
                  {dias.map((d) => (
                    <tr key={d.dia}>
                      <td>{d.dia}</td>
                      <td>{nombreModo(d.modo)}</td>
                      <td>{d.sesiones}</td>
                      <td>{reloj(d.segundos_activos)}</td>
                      <td>{d.porcentaje_enfocado}%</td>
                      <td>{d.strikes_por_hora}</td>
                      <td>{d.screamers}</td>
                      <td>{d.misiones_cumplidas}</td>
                      <td>{d.falsos_positivos}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rejilla-graficas">
              <div className="tarjeta grafica-panel ancha">
                <CabeceraGrafica
                  titulo={t('Minutos estudiados')}
                  series={seriesModo}
                  total={t('{n} min', { n: Math.round(tot.activos / 60) })}
                  detalle={t('en total')}
                />
                <Linea
                  datos={dias}
                  valor={(d) => Math.round(d.segundos_activos / 60)}
                  color={colorModo}
                  etiqueta={t('Minutos estudiados por día')}
                  globo={(d) => ({
                    titulo: diaCorto(d.dia),
                    filas: [
                      [colorModo(d), nombreModo(d.modo)],
                      [null, t('{n} min · {s} sesión(es)', { n: Math.round(d.segundos_activos / 60), s: d.sesiones })],
                    ],
                  })}
                />
              </div>
              <div className="tarjeta grafica-panel">
                <CabeceraGrafica titulo={t('Tiempo enfocado')} series={seriesModo} total={`${tot.porcentaje}%`} detalle={t('promedio')} />
                <Linea
                  datos={dias}
                  valor={(d) => d.porcentaje_enfocado}
                  color={colorModo}
                  maximo={100}
                  formato={(v) => `${v}%`}
                  etiqueta={t('Porcentaje del tiempo enfocado por día')}
                  globo={(d) => ({
                    titulo: diaCorto(d.dia),
                    filas: [
                      [colorModo(d), nombreModo(d.modo)],
                      [null, t('{n}% enfocado', { n: d.porcentaje_enfocado })],
                    ],
                  })}
                />
              </div>
              <div className="tarjeta grafica-panel">
                <CabeceraGrafica titulo={t('Strikes por hora')} series={seriesModo} total={tot.strikesHora} detalle={t('promedio')} />
                <Linea
                  datos={dias}
                  valor={(d) => d.strikes_por_hora}
                  color={colorModo}
                  etiqueta={t('Strikes por hora cada día')}
                  globo={(d) => ({
                    titulo: diaCorto(d.dia),
                    filas: [
                      [colorModo(d), nombreModo(d.modo)],
                      [null, t('{n} por hora · {s} strikes', { n: d.strikes_por_hora, s: d.strikes })],
                    ],
                  })}
                />
                <p className="nota">{t('Menos es mejor.')}</p>
              </div>
            </div>
          )}
          </section>

          <Patrones p={patrones} parte="graficas" />

          <section className="patrones">
            <h2>{t('Experimento')}</h2>
            <div className="kpis">
              <Tarjeta etiqueta={t('Tiempo estudiado')} valor={horas(tot.activos)} detalle={t('{n} día(s)', { n: dias.length })} />
              <Tarjeta etiqueta={t('Tiempo enfocado')} valor={`${tot.porcentaje}%`} detalle={t('{t} sin distraerte', { t: horas(tot.enfocados) })} />
              <Tarjeta etiqueta={t('Sesiones')} valor={tot.sesiones} detalle={t('{n} misiones cumplidas', { n: tot.misiones })} />
              <Tarjeta etiqueta={t('Strikes por hora')} valor={tot.strikesHora} detalle={t('{n} strikes en total', { n: tot.strikes })} />
              <Tarjeta etiqueta={t('Screamers')} valor={tot.screamers} />
            </div>
          </section>
          <Comparacion dias={dias} />
        </>
      )}
    </div>
  )
}
