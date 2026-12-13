import { useEffect, useState } from 'react'
import { obtener } from '../api.js'
import { t } from '../idioma.js'

const MEDALLAS = ['bronce', 'plata', 'oro', 'diamante']

// Vitrina de medallas. Cada logro sube de nivel: bronce, plata, oro y diamante.
// La tarjeta toma el color de tu medalla actual y la barra muestra cuánto falta para la siguiente.
export default function Logros() {
  const [logros, setLogros] = useState(null)
  useEffect(() => {
    obtener('/api/logros').then(setLogros).catch(() => setLogros([]))
  }, [])
  if (!logros) return <p className="cargando">{t('Cargando…')}</p>
  const ganadas = logros.reduce((s, l) => s + (l.nivel || 0), 0)
  const posibles = logros.reduce((s, l) => s + (l.niveles || 1), 0)
  return (
    <div className="logros">
      <h1>
        {t('Logros')} · {t('{n} de {total} medallas', { n: ganadas, total: posibles })}
      </h1>
      <div className="barra">
        <span style={{ width: `${(100 * ganadas) / Math.max(1, posibles)}%` }} />
      </div>
      <div className="rejilla-logros">
        {logros.map((l, i) => (
          <div
            key={l.id}
            className={`tarjeta medalla carta repartida ${l.cumplido ? 'obtenida' : 'pendiente'} medalla-${l.medalla || 'ninguna'}`}
            style={{ '--i': Math.min(i, 16) }}
          >
            <div className="medalla-icono">{l.cumplido ? l.icono : '🔒'}</div>
            <h3>{t(l.nombre)}</h3>
            <p>{t(l.descripcion)}</p>
            {l.niveles > 1 && (
              <div className="medalla-niveles" title={l.nombre_nivel ? t(l.nombre_nivel) : t('Sin medalla')}>
                {Array.from({ length: l.niveles }, (_, k) => (
                  <span key={k} className={`punto punto-${MEDALLAS[k] || 'diamante'} ${k < l.nivel ? 'lleno' : ''}`} />
                ))}
              </div>
            )}
            {l.niveles > 1 && l.nombre_nivel && <b className="medalla-nombre-nivel">{t(l.nombre_nivel)}</b>}
            {l.completo ? (
              <small className="medalla-fecha">
                {l.niveles > 1 ? t('¡Nivel máximo!') : ''}
                {l.niveles > 1 && l.fecha ? ' · ' : ''}
                {l.fecha ? t('Obtenido {fecha}', { fecha: l.fecha }) : l.niveles > 1 ? '' : t('¡Logro desbloqueado!')}
              </small>
            ) : (
              <>
                <div className="barra mini">
                  <span style={{ width: `${l.porcentaje}%` }} />
                </div>
                <small>
                  {l.valor} / {l.meta}
                </small>
                {l.siguiente && l.niveles > 1 && (
                  <small className="medalla-siguiente">
                    {t('Siguiente: {medalla}', { medalla: t(l.siguiente.nombre) })}
                    {l.siguiente.monedas ? <span className="sin-corte"> · +{l.siguiente.monedas} 🪙</span> : ''}
                  </small>
                )}
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
