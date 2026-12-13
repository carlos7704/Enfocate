import { t } from '../idioma.js'

// Los retos de hoy, con barra de progreso.
export default function Misiones({ misiones }) {
  const hechas = misiones.filter((m) => m.cumplido).length
  return (
    <div className="tarjeta misiones-tarjeta">
      <h2>
        {t('Misiones de hoy')} <span className="contador-misiones">{hechas}/{misiones.length}</span>
      </h2>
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
    </div>
  )
}
