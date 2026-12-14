import { useState } from 'react'
import { t } from '../idioma.js'

export default function Cierre({ estado, accion, enviando = false }) {
  const [eligio, setEligio] = useState(false)
  const ocupado = enviando || eligio
  async function cerrar(cumplida) {
    setEligio(true)
    const r = await accion('/api/sesion/cerrar', { mision_cumplida: cumplida })
    if (!r) setEligio(false)
  }
  const completa = estado.resultado === 'completa'
  const tarea = Boolean(estado.tarea) // la sesión viene de un pendiente
  return (
    <div className="tarjeta cierre">
      <h1 className={completa ? 'titulo-victoria' : ''}>{completa ? t('¡Tiempo cumplido!') : t('Sesión terminada')}</h1>
      {!completa && <p className="nota">{t('Terminaste antes: conservas las monedas por tiempo, sin bonos.')}</p>}
      <p>{tarea ? t('¿Terminaste la tarea?') : t('¿Cumpliste tu misión?')}</p>
      <p className="mision grande">{tarea ? '📋' : '🎯'} {t(estado.mision)}</p>
      <div className="acciones">
        <button className="primario grande" data-sfx="ok" disabled={ocupado} onClick={() => cerrar(true)}>
          {tarea ? t('Sí, terminé') : t('Sí, la cumplí')}
        </button>
        <button className="grande" disabled={ocupado} onClick={() => cerrar(false)}>
          {tarea ? t('Me falta') : t('No')}
        </button>
      </div>
      {tarea && <p className="nota">{t('Si te falta, se queda en tus pendientes con lo que avanzaste y la próxima vez empiezas con lo que falta.')}</p>}
    </div>
  )
}
