import { DESGLOSE, reloj } from '../api.js'

const RESULTADOS = { completa: 'Completa', antes: 'Terminada antes', abandonada: 'Abandonada' }

export default function Resumen({ resumen, alCerrar }) {
  return (
    <div className="tarjeta resumen">
      <h1>Resumen de la sesión</h1>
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
            {resumen.desglose.map((d) => (
              <tr key={d.motivo}>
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
      <button className="primario" onClick={alCerrar}>
        Volver al inicio
      </button>
    </div>
  )
}
