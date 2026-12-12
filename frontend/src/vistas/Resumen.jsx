import { useEffect, useState } from 'react'
import { DESGLOSE, reloj } from '../api.js'
import { sfx } from '../sonido.js'

// Cuenta de 0 al total, como el marcador al final de un nivel.
function useContador(total) {
  const [valor, setValor] = useState(0)
  useEffect(() => {
    if (!total) return
    let actual = 0
    const paso = Math.max(1, Math.ceil(total / 30))
    const t = setInterval(() => {
      actual = Math.min(total, actual + paso)
      setValor(actual)
      if (actual % (paso * 3) === 0) sfx('hover')
      if (actual >= total) clearInterval(t)
    }, 40)
    return () => clearInterval(t)
  }, [total])
  return valor
}

const RESULTADOS = { completa: 'Completa', antes: 'Terminada antes', abandonada: 'Abandonada' }

export default function Resumen({ resumen, alCerrar }) {
  const contador = useContador(resumen.modo === 'linea_base' ? 0 : resumen.monedas)
  const gano = resumen.monedas > 0
  return (
    <div className="tarjeta resumen">
      <h1 className={gano ? 'titulo-victoria' : ''}>{gano ? '¡Sesión superada!' : 'Fin de la partida'}</h1>
      {resumen.modo !== 'linea_base' && <div className="total-monedas">+{contador} 🪙</div>}
      <p className="mision">🎯 {resumen.mision} {resumen.mision_cumplida ? '✅' : ''}</p>
      <div className="cifras">
        <div>
          <b>{reloj(resumen.segundos_activos)}</b>
          <span>tiempo activo</span>
        </div>
        <div>
          <b>{resumen.porcentaje_enfocado}%</b>
          <span>enfocado</span>
        </div>
        <div>
          <b>{resumen.strikes}</b>
          <span>strikes</span>
        </div>
        <div>
          <b>{resumen.screamers}</b>
          <span>screamers</span>
        </div>
        <div>
          <b>{resumen.pausas}</b>
          <span>pausas</span>
        </div>
        <div>
          <b>🔥 {resumen.racha}</b>
          <span>racha</span>
        </div>
      </div>
      <p className="nota">Resultado: {RESULTADOS[resumen.resultado] || resumen.resultado}</p>
      {resumen.modo === 'linea_base' ? (
        <p>Modo línea base: esta sesión solo se registró.</p>
      ) : (
        <table className="desglose">
          <tbody>
            {resumen.desglose.map((d, i) => (
              <tr key={d.motivo} style={{ animationDelay: `${0.4 + i * 0.12}s` }}>
                <td>{DESGLOSE[d.motivo] || d.motivo}</td>
                <td>+{d.monedas} 🪙</td>
              </tr>
            ))}
            <tr className="total">
              <td>Total</td>
              <td>+{resumen.monedas} 🪙</td>
            </tr>
          </tbody>
        </table>
      )}
      {resumen.modo !== 'linea_base' && resumen.resultado === 'completa' && resumen.minutos_planeados < 20 && (
        <p className="nota">Las sesiones de menos de 20 minutos no dan bonos.</p>
      )}
      {resumen.resultado === 'abandonada' && <p className="nota">Saliste antes de 10 minutos enfocados: la sesión no da monedas.</p>}
      {resumen.radar_del_cofre && <p>📡 ¡El cofre te dio un radar gratis!</p>}
      {resumen.dias_congelados.length > 0 && <p>🧊 Un congelador salvó tu racha ({resumen.dias_congelados.join(', ')}).</p>}
      <button className="primario" data-sfx="ok" onClick={alCerrar}>
        Volver al inicio
      </button>
    </div>
  )
}
