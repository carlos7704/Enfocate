import { useEffect, useState } from 'react'
import { obtener, reloj } from '../api.js'

export default function Historial() {
  const [sesiones, setSesiones] = useState(null)
  useEffect(() => {
    obtener('/api/historial').then(setSesiones).catch(() => setSesiones([]))
  }, [])
  if (!sesiones) return <p className="cargando">Cargando…</p>
  if (!sesiones.length) return <p className="nota">Todavía no hay sesiones. ¡Empieza la primera!</p>
  return (
    <div>
      <h1>Historial</h1>
      <div className="tabla-marco">
      <table className="tabla">
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Misión</th>
            <th>Activo</th>
            <th>Enfocado</th>
            <th>Strikes</th>
            <th>Screamers</th>
            <th>Resultado</th>
            <th>Monedas</th>
          </tr>
        </thead>
        <tbody>
          {sesiones.map((s) => (
            <tr key={s.id}>
              <td>{s.inicio.replace('T', ' ').slice(0, 16)}</td>
              <td>
                {s.mision} {s.mision_cumplida ? '✅' : ''}
              </td>
              <td>{reloj(s.segundos_activos)}</td>
              <td>{s.segundos_activos ? Math.round((100 * s.segundos_enfocados) / s.segundos_activos) : 0}%</td>
              <td>{s.strikes}</td>
              <td>{s.screamers}</td>
              <td>{s.resultado}</td>
              <td>{s.monedas}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  )
}
