import Icono from '../Icono.jsx'
import { t } from '../idioma.js'

// Iniciales de los días (lunes a domingo). Se traducen juntas como un solo texto.
const letras = () => t('L M M J V S D').split(' ')

// Calendario de los últimos 7 días con una flama por cada día que estudiaste.
export default function Racha({ perfil }) {
  return (
    <div className={`tarjeta racha-tarjeta ${perfil.racha_en_peligro ? 'en-peligro' : ''}`}>
      <div className="racha-cabeza">
        <span className={`racha-flama ${perfil.racha > 0 ? 'viva' : ''}`}>
          <Icono nombre={perfil.racha > 0 ? 'llama' : 'llama_gris'} tamano={46} />
        </span>
        <div>
          <h2 style={{ margin: 0 }}>{t('Racha de {n} día(s)', { n: perfil.racha })}</h2>
          <p className="nota" style={{ margin: '4px 0 0' }}>
            {perfil.racha_en_peligro
              ? t('¡Tu racha está en peligro! Estudia {n} min hoy para no perderla.', { n: perfil.minutos_para_racha })
              : perfil.semana.at(-1)?.estudiado
                ? t('Hoy ya cuenta. ¡Bien!')
                : t('Estudia {n} min enfocado para que hoy cuente.', { n: perfil.minutos_para_racha })}
          </p>
        </div>
        {(perfil.congeladores > 0 || perfil.radares_gratis > 0) && (
          <div className="racha-inventario">
            {perfil.congeladores > 0 && <span title={t('Salvan tu racha un día que no estudies')}>🧊 {perfil.congeladores}</span>}
            {perfil.radares_gratis > 0 && <span title={t('Radares que te dio el cofre')}>📡 {perfil.radares_gratis}</span>}
          </div>
        )}
      </div>
      <div className="semana">
        {perfil.semana.map((d) => (
          <div
            key={d.dia}
            className={`dia ${d.estudiado ? 'estudiado' : ''} ${d.congelado ? 'congelado' : ''} ${d.hoy ? 'hoy' : ''}`}
            title={t('{dia}: {n} min enfocado', { dia: d.dia, n: d.minutos })}
          >
            <span className="dia-icono">
              {d.estudiado ? <Icono nombre="llama" tamano={22} /> : d.congelado ? <Icono nombre="hielo" tamano={20} /> : null}
            </span>
            <span className="dia-letra">{letras()[d.semana]}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
