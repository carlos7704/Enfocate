import Icono from '../Icono.jsx'

const LETRAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

// Calendario de los últimos 7 días con una flama por cada día que estudiaste.
export default function Racha({ perfil }) {
  return (
    <div className={`tarjeta racha-tarjeta ${perfil.racha_en_peligro ? 'en-peligro' : ''}`}>
      <div className="racha-cabeza">
        <span className={`racha-flama ${perfil.racha > 0 ? 'viva' : ''}`}>
          <Icono nombre={perfil.racha > 0 ? 'llama' : 'llama_gris'} tamano={46} />
        </span>
        <div>
          <h2 style={{ margin: 0 }}>Racha de {perfil.racha} día(s)</h2>
          <p className="nota" style={{ margin: '4px 0 0' }}>
            {perfil.racha_en_peligro
              ? `¡Tu racha está en peligro! Estudia ${perfil.minutos_para_racha} min hoy para no perderla.`
              : perfil.semana.at(-1)?.estudiado
                ? 'Hoy ya cuenta. ¡Bien!'
                : `Estudia ${perfil.minutos_para_racha} min enfocado para que hoy cuente.`}
          </p>
        </div>
      </div>
      <div className="semana">
        {perfil.semana.map((d) => (
          <div
            key={d.dia}
            className={`dia ${d.estudiado ? 'estudiado' : ''} ${d.congelado ? 'congelado' : ''} ${d.hoy ? 'hoy' : ''}`}
            title={`${d.dia}: ${d.minutos} min enfocado`}
          >
            <span className="dia-icono">
              {d.estudiado ? <Icono nombre="llama" tamano={22} /> : d.congelado ? <Icono nombre="hielo" tamano={20} /> : null}
            </span>
            <span className="dia-letra">{LETRAS[d.semana]}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
