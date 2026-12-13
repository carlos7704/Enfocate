import { useEffect, useState } from 'react'
import { obtener, RESULTADOS, reloj } from '../api.js'
import { t } from '../idioma.js'

export default function Historial() {
  const [sesiones, setSesiones] = useState(null)
  useEffect(() => {
    obtener('/api/historial').then(setSesiones).catch(() => setSesiones([]))
  }, [])
  if (!sesiones) return <p className="cargando">{t('Cargando…')}</p>
  if (!sesiones.length) return <p className="nota">{t('Todavía no hay sesiones. ¡Empieza la primera!')}</p>
  return (
    <div>
      <h1>{t('Historial')}</h1>
      <div className="tabla-marco">
      <table className="tabla">
        <thead>
          <tr>
            <th>{t('Fecha')}</th>
            <th>{t('Misión')}</th>
            <th>{t('Activo')}</th>
            <th>{t('Enfocado')}</th>
            <th>{t('Strikes')}</th>
            <th>{t('Screamers')}</th>
            <th>{t('Resultado')}</th>
            <th>{t('Monedas')}</th>
          </tr>
        </thead>
        <tbody>
          {sesiones.map((s) => (
            <tr key={s.id}>
              <td>{s.inicio.replace('T', ' ').slice(0, 16)}</td>
              <td>
                {t(s.mision)} {s.mision_cumplida ? '✅' : ''}
              </td>
              <td>{reloj(s.segundos_activos)}</td>
              <td>{s.segundos_activos ? Math.round((100 * s.segundos_enfocados) / s.segundos_activos) : 0}%</td>
              <td>{s.strikes}</td>
              <td>{s.screamers}</td>
              <td>{t(RESULTADOS[s.resultado]) || s.resultado}</td>
              <td>{s.monedas}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  )
}
