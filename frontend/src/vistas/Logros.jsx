import { useEffect, useState } from 'react'
import { obtener } from '../api.js'
import { t } from '../idioma.js'

// Vitrina de medallas: las conseguidas brillan, las demás muestran cuánto falta.
export default function Logros() {
  const [logros, setLogros] = useState(null)
  useEffect(() => {
    obtener('/api/logros').then(setLogros).catch(() => setLogros([]))
  }, [])
  if (!logros) return <p className="cargando">{t('Cargando…')}</p>
  const obtenidos = logros.filter((l) => l.cumplido).length
  return (
    <div className="logros">
      <h1>
        {t('Logros')} · {obtenidos}/{logros.length}
      </h1>
      <div className="barra">
        <span style={{ width: `${(100 * obtenidos) / Math.max(1, logros.length)}%` }} />
      </div>
      <div className="rejilla-logros">
        {logros.map((l, i) => (
          <div
            key={l.id}
            className={`tarjeta medalla carta repartida ${l.cumplido ? 'obtenida' : 'pendiente'}`}
            style={{ '--i': Math.min(i, 16) }}
          >
            <div className="medalla-icono">{l.cumplido ? l.icono : '🔒'}</div>
            <h3>{t(l.nombre)}</h3>
            <p>{t(l.descripcion)}</p>
            {l.cumplido ? (
              <small className="medalla-fecha">{t('Obtenido {fecha}', { fecha: l.fecha || '' })}</small>
            ) : (
              <>
                <div className="barra mini">
                  <span style={{ width: `${l.porcentaje}%` }} />
                </div>
                <small>
                  {l.valor} / {l.meta}
                </small>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
