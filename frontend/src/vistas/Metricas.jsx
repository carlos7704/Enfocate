import { useEffect, useState } from 'react'
import { obtener, reloj } from '../api.js'

export default function Metricas() {
  const [dias, setDias] = useState(null)
  useEffect(() => {
    obtener('/api/metricas').then(setDias).catch(() => setDias([]))
  }, [])
  if (!dias) return <p className="cargando">Cargando…</p>
  return (
    <div>
      <h1>Métricas del experimento</h1>
      <p className="nota">Un renglón por día. Sirven para comparar la línea base (días 1 a 3) con el sistema completo.</p>
      {!dias.length ? (
        <p className="nota">Sin datos todavía.</p>
      ) : (
        <div className="tabla-marco">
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
                <td>{d.modo === 'linea_base' ? 'Línea base' : 'Completo'}</td>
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
      )}
    </div>
  )
}
