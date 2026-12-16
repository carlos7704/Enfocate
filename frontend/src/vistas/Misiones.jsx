import { t } from '../idioma.js'

// Resumen de una línea (Estudiar): cuántas llevas y una barrita.
export function ResumenMisiones({ misiones }) {
  const hechas = misiones.filter((m) => m.cumplido).length
  const avance = misiones.length ? misiones.reduce((a, m) => a + Math.min(100, m.porcentaje), 0) / misiones.length : 0
  return (
    <span className="resumen-plegable">
      <span className="resumen-icono">🎯</span>
      <span className="resumen-titulo">{t('Misiones de hoy')}</span>
      <span className={`pastilla ${hechas === misiones.length && hechas ? 'bien' : ''}`}>
        {hechas}/{misiones.length}
      </span>
      <span className="barra mini resumen-barra">
        <span style={{ width: `${avance}%` }} />
      </span>
    </span>
  )
}

// Los retos de hoy, con barra de progreso. "dentro" = sin tarjeta ni título (va en un Plegable).
export default function Misiones({ misiones, dentro }) {
  const hechas = misiones.filter((m) => m.cumplido).length
  const lista = (
    <div className="lista-misiones">
      {misiones.map((m) => (
        <div key={m.id} className={`mision-diaria ${m.cumplido ? 'cumplida' : ''}`}>
          <span className="mision-icono">{m.cumplido ? '✔' : m.icono}</span>
          <div className="mision-cuerpo">
            <div className="mision-nombre">{t(m.nombre)}</div>
            <div className="barra mini">
              <span style={{ width: `${m.porcentaje}%` }} />
            </div>
          </div>
          <span className="mision-premio">{m.cumplido && m.cobrada ? '✓' : `+${m.monedas} 🪙`}</span>
        </div>
      ))}
    </div>
  )
  if (dentro) return lista
  return (
    <div className="tarjeta misiones-tarjeta">
      <h2>
        {t('Misiones de hoy')} <span className="contador-misiones">{hechas}/{misiones.length}</span>
      </h2>
      {lista}
    </div>
  )
}
