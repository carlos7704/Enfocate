import { useEffect, useState } from 'react'
import { enviar, MOTIVOS, obtener } from '../api.js'
import { t } from '../idioma.js'

// Solo aparece con "python -m enfocate.app --simulado": prende y apaga distracciones falsas.
export default function Simulador() {
  const [info, setInfo] = useState(null)
  const [activas, setActivas] = useState([])
  useEffect(() => {
    obtener('/api/simulador').then(setInfo).catch(() => {})
  }, [])
  if (!info?.activo) return null

  async function alternar(motivo) {
    const r = await enviar('/api/simulador', { motivo, activo: !activas.includes(motivo) })
    setActivas(r.activas)
  }
  return (
    <div className="simulador">
      <b>{t('Simulador (modo prueba):')}</b>
      {info.motivos.map((m) => (
        <button key={m} className={activas.includes(m) ? 'activo' : ''} onClick={() => alternar(m)}>
          {t(MOTIVOS[m]) || m}
        </button>
      ))}
    </div>
  )
}
