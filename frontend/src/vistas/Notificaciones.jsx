import { useEffect, useState } from 'react'
import { alCambiarAvisos, preferenciasAvisos, quitarAviso } from '../notificaciones.js'
import { t } from '../idioma.js'

// Los avisos grandes de los momentos importantes, en una esquina de la pantalla.
export default function Notificaciones() {
  const [cola, setCola] = useState([])
  const [lugar, setLugar] = useState(() => preferenciasAvisos().lugar)
  useEffect(
    () =>
      alCambiarAvisos((c) => {
        setCola(c)
        setLugar(preferenciasAvisos().lugar)
      }),
    [],
  )
  if (!cola.length) return null
  return (
    <div className={`notificaciones notificaciones-${lugar}`} role="status" aria-live="polite">
      {cola.map((n) => (
        <button
          key={n.id}
          className={`notificacion notificacion-${n.tipo} ${n.medalla ? `notificacion-${n.medalla}` : ''} ${n.saliendo ? 'saliendo' : ''}`}
          onClick={() => quitarAviso(n.id)}
          title={t('Clic para cerrar')}
        >
          <span className="notificacion-icono" aria-hidden="true">{n.icono}</span>
          <span className="notificacion-texto">
            <small>{n.titulo}</small>
            <b>{n.texto}</b>
          </span>
          {n.monedas ? <span className="notificacion-monedas">+{n.monedas} 🪙</span> : null}
          <i className="notificacion-tiempo" style={{ animationDuration: `${Math.max(2, preferenciasAvisos().segundos)}s` }} />
        </button>
      ))}
    </div>
  )
}
