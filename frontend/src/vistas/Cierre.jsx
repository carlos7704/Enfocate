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
  return (
    <div className="tarjeta cierre">
      <h1 className={completa ? 'titulo-victoria' : ''}>{completa ? t('¡Tiempo cumplido!') : t('Sesión terminada')}</h1>
      {!completa && <p className="nota">{t('Terminaste antes: conservas las monedas por tiempo, sin bonos.')}</p>}
      <p>{t('¿Cumpliste tu misión?')}</p>
      <p className="mision grande">🎯 {t(estado.mision)}</p>
      <div className="acciones">
        <button className="primario grande" data-sfx="ok" disabled={ocupado} onClick={() => cerrar(true)}>
          {t('Sí, la cumplí')}
        </button>
        <button className="grande" disabled={ocupado} onClick={() => cerrar(false)}>
          {t('No')}
        </button>
      </div>
    </div>
  )
}
