import Icono from '../Icono.jsx'
import LlamaViva from './LlamaViva.jsx'
import { t } from '../idioma.js'

// Iniciales de los días (lunes a domingo). Se traducen juntas como un solo texto.
const letras = () => t('L M M J V S D').split(' ')

const mensaje = (perfil) =>
  perfil.racha_en_peligro
    ? t('¡Tu racha está en peligro! Estudia {n} min hoy para no perderla.', { n: perfil.minutos_para_racha })
    : perfil.semana.at(-1)?.estudiado
      ? t('Hoy ya cuenta. ¡Bien!')
      : t('Estudia {n} min enfocado para que hoy cuente.', { n: perfil.minutos_para_racha })

// Resumen de una línea (Estudiar): flama, días y si hoy ya cuenta.
export function ResumenRacha({ perfil }) {
  const hoy = perfil.semana.at(-1)?.estudiado
  return (
    <span className="resumen-plegable">
      <span className={`racha-flama ${perfil.racha > 0 ? 'viva' : ''}`}>
        {perfil.racha > 0 ? <LlamaViva dias={perfil.racha} peligro={perfil.racha_en_peligro} tamano={36} /> : <Icono nombre="llama_gris" tamano={30} />}
      </span>
      <span className="resumen-titulo">{t('Racha de {n} día(s)', { n: perfil.racha })}</span>
      {hoy ? (
        <span className="pastilla bien">✓ {t('Hoy')}</span>
      ) : (
        <span className={`pastilla ${perfil.racha_en_peligro ? 'peligro' : ''}`} title={mensaje(perfil)}>
          {perfil.racha_en_peligro ? '⚠ ' : ''}
          {t('{n} min', { n: perfil.minutos_para_racha })}
        </span>
      )}
    </span>
  )
}

// Calendario de los últimos 7 días con una flama por cada día que estudiaste.
// "dentro" = sin tarjeta ni cabeza (va dentro de un Plegable).
export default function Racha({ perfil, dentro }) {
  const inventario = (perfil.congeladores > 0 || perfil.radares_gratis > 0) && (
    <div className="racha-inventario">
      {perfil.congeladores > 0 && <span title={t('Salvan tu racha un día que no estudies')}>🧊 {perfil.congeladores}</span>}
      {perfil.radares_gratis > 0 && <span title={t('Radares que te dio el cofre')}>📡 {perfil.radares_gratis}</span>}
    </div>
  )
  const semana = (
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
  )
  if (dentro)
    return (
      <div className="racha-dentro">
        <div className="racha-mensaje">
          <p className="nota">{mensaje(perfil)}</p>
          {inventario}
        </div>
        {semana}
      </div>
    )
  return (
    <div className={`tarjeta racha-tarjeta ${perfil.racha_en_peligro ? 'en-peligro' : ''}`}>
      <div className="racha-cabeza">
        <span className={`racha-flama ${perfil.racha > 0 ? 'viva' : ''}`}>
          {perfil.racha > 0 ? <LlamaViva dias={perfil.racha} peligro={perfil.racha_en_peligro} tamano={54} /> : <Icono nombre="llama_gris" tamano={46} />}
        </span>
        <div>
          <h2 style={{ margin: 0 }}>{t('Racha de {n} día(s)', { n: perfil.racha })}</h2>
          <p className="nota" style={{ margin: '4px 0 0' }}>
            {mensaje(perfil)}
          </p>
        </div>
        {inventario}
      </div>
      {semana}
    </div>
  )
}
