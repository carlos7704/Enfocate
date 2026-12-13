import { useEffect, useState } from 'react'
import { obtener, reloj } from '../api.js'
import Contador from '../Contador.jsx'
import Patrones from './Patrones.jsx'
import { CabeceraGrafica, COLOR_COMPLETO, COLOR_LINEA_BASE, diaCorto, Linea } from './Graficas.jsx'

const NOMBRE_MODO = { linea_base: 'Línea base', completo: 'Sistema completo' }
const colorModo = (d) => (d.modo === 'linea_base' ? COLOR_LINEA_BASE : COLOR_COMPLETO)

function horas(segundos) {
  const h = segundos / 3600
  return h >= 1 ? `${h.toFixed(1)} h` : `${Math.round(segundos / 60)} min`
}

// Junta varios días en un total (para las tarjetas y la comparación).
function totales(dias) {
  const t = dias.reduce(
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
  t.porcentaje = t.activos ? Math.round((100 * t.enfocados) / t.activos) : 0
  t.strikesHora = t.activos ? Math.round((10 * t.strikes) / (t.activos / 3600)) / 10 : 0
  return t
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
      <div className="kpi-etiqueta">{etiqueta}</div>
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
        <h2>Línea base vs sistema completo</h2>
        <p className="nota">
          La comparación aparece cuando tengas días de los dos modos (días 1 a 3 en línea base y del 4 al 10 con el
          sistema completo).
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
      <h2>Línea base vs sistema completo</h2>
      <table className="tabla tabla-comparacion">
        <thead>
          <tr>
            <th />
            <th>
              <i className="muestra" style={{ background: COLOR_LINEA_BASE }} /> Línea base
            </th>
            <th>
              <i className="muestra" style={{ background: COLOR_COMPLETO }} /> Completo
            </th>
            <th>Cambio</th>
          </tr>
        </thead>
        <tbody>
          {filas.map(([nombre, va, vb, cambio, subirEsBueno, unidad]) => {
            const bueno = cambio === 0 ? null : (cambio > 0) === subirEsBueno
            return (
              <tr key={nombre}>
                <td>{nombre}</td>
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

export default function Metricas() {
  const [dias, setDias] = useState(null)
  const [verTabla, setVerTabla] = useState(false)
  useEffect(() => {
    obtener('/api/metricas').then(setDias).catch(() => setDias([]))
  }, [])
  if (!dias) return <p className="cargando">Cargando…</p>

  const t = totales(dias)
  const hayDosModos = new Set(dias.map((d) => d.modo === 'linea_base')).size > 1
  const seriesModo = hayDosModos
    ? [
        [COLOR_LINEA_BASE, 'Línea base'],
        [COLOR_COMPLETO, 'Sistema completo'],
      ]
    : [[dias[0]?.modo === 'linea_base' ? COLOR_LINEA_BASE : COLOR_COMPLETO, 'Tú']]

  return (
    <div className="metricas">
      <div className="titulo-con-accion">
        <h1>Métricas del experimento</h1>
        {dias.length > 0 && (
          <button className="chico" onClick={() => setVerTabla(!verTabla)}>
            {verTabla ? '📊 Ver gráficas' : '📋 Ver tabla'}
          </button>
        )}
      </div>
      {!dias.length ? (
        <p className="nota">Sin datos todavía. Termina tu primera sesión y aquí aparecerán tus estadísticas.</p>
      ) : (
        <>
          <div className="kpis">
            <Tarjeta etiqueta="Tiempo estudiado" valor={horas(t.activos)} detalle={`${dias.length} día(s)`} />
            <Tarjeta etiqueta="Tiempo enfocado" valor={`${t.porcentaje}%`} detalle={`${horas(t.enfocados)} sin distraerte`} />
            <Tarjeta etiqueta="Sesiones" valor={t.sesiones} detalle={`${t.misiones} misiones cumplidas`} />
            <Tarjeta etiqueta="Strikes por hora" valor={t.strikesHora} detalle={`${t.strikes} strikes en total`} />
            <Tarjeta etiqueta="Screamers" valor={t.screamers} />
          </div>

          {verTabla ? (
            <div className="tarjeta tabla-marco">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Día</th>
                    <th>Modo</th>
                    <th>Sesiones</th>
                    <th>Activo</th>
                    <th>% enfocado</th>
                    <th>Strikes/hora</th>
                    <th>Screamers</th>
                    <th>Misiones</th>
                    <th>Falsos positivos</th>
                  </tr>
                </thead>
                <tbody>
                  {dias.map((d) => (
                    <tr key={d.dia}>
                      <td>{d.dia}</td>
                      <td>{NOMBRE_MODO[d.modo] || d.modo}</td>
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
                  titulo="Minutos estudiados"
                  series={seriesModo}
                  total={`${Math.round(t.activos / 60)} min`}
                  detalle="en total"
                />
                <Linea
                  datos={dias}
                  valor={(d) => Math.round(d.segundos_activos / 60)}
                  color={colorModo}
                  etiqueta="Minutos estudiados por día"
                  globo={(d) => ({
                    titulo: diaCorto(d.dia),
                    filas: [
                      [colorModo(d), NOMBRE_MODO[d.modo] || d.modo],
                      [null, `${Math.round(d.segundos_activos / 60)} min · ${d.sesiones} sesión(es)`],
                    ],
                  })}
                />
              </div>
              <div className="tarjeta grafica-panel">
                <CabeceraGrafica titulo="Tiempo enfocado" series={seriesModo} total={`${t.porcentaje}%`} detalle="promedio" />
                <Linea
                  datos={dias}
                  valor={(d) => d.porcentaje_enfocado}
                  color={colorModo}
                  maximo={100}
                  formato={(v) => `${v}%`}
                  etiqueta="Porcentaje del tiempo enfocado por día"
                  globo={(d) => ({
                    titulo: diaCorto(d.dia),
                    filas: [
                      [colorModo(d), NOMBRE_MODO[d.modo] || d.modo],
                      [null, `${d.porcentaje_enfocado}% enfocado`],
                    ],
                  })}
                />
              </div>
              <div className="tarjeta grafica-panel">
                <CabeceraGrafica titulo="Strikes por hora" series={seriesModo} total={t.strikesHora} detalle="promedio" />
                <Linea
                  datos={dias}
                  valor={(d) => d.strikes_por_hora}
                  color={colorModo}
                  etiqueta="Strikes por hora cada día"
                  globo={(d) => ({
                    titulo: diaCorto(d.dia),
                    filas: [
                      [colorModo(d), NOMBRE_MODO[d.modo] || d.modo],
                      [null, `${d.strikes_por_hora} por hora · ${d.strikes} strikes`],
                    ],
                  })}
                />
                <p className="nota">Menos es mejor.</p>
              </div>
            </div>
          )}
          <Patrones />
          <Comparacion dias={dias} />
        </>
      )}
    </div>
  )
}
