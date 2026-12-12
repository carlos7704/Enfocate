import { useEffect, useState } from 'react'
import { ARTICULOS, MOTIVOS, reloj } from '../api.js'

const DE_SESION = ['radar', 'escudo', 'potenciador', 'pausa_extra']

export default function Sesion({ estado, perfil, accion, avisar, ultimoStrike }) {
  const [confirmarSalida, setConfirmarSalida] = useState(false)
  const [ahora, setAhora] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const pausada = estado.fase === 'pausada'
  const total = estado.minutos_planeados * 60
  const progreso = (100 * (total - estado.segundos_restantes)) / total
  const distraido = estado.distracciones.length > 0
  const strikeReciente = ahora - ultimoStrike < 30000

  async function comprar(id) {
    const r = await accion('/api/tienda/comprar', { articulo: id })
    if (r) avisar(r.strikes !== undefined ? `📡 Llevas ${r.strikes} strike(s) en el contador secreto` : r.mensaje, 'bueno')
  }

  async function terminar(forzar = false) {
    const r = await accion('/api/sesion/terminar', { forzar })
    if (r) setConfirmarSalida(false)
  }

  return (
    <div className={`sesion ${distraido ? 'distraido' : ''} ${pausada ? 'pausada' : ''}`}>
      <div className="tarjeta reloj-tarjeta">
        <div className="mision">🎯 {estado.mision}</div>
        <div className="reloj">{reloj(estado.segundos_restantes)}</div>
        <div className="barra">
          <span style={{ width: `${progreso}%` }} />
        </div>
        <div className="estado-texto">
          {pausada ? `En pausa · se reanuda sola en ${reloj(estado.pausa_restante_s)}` : distraido ? 'Distracción detectada' : 'Enfocado'}
        </div>
        {distraido && !pausada && (
          <div className="distracciones">{estado.distracciones.map((m) => MOTIVOS[m] || m).join(' · ')}</div>
        )}
      </div>

      <div className="indicadores">
        {estado.modo !== 'linea_base' && (
          <>
            <div className="tarjeta indicador">
              <div className="valor">x{estado.multiplicador}</div>
              <div className="etiqueta">
                Combo
                {estado.minutos_para_siguiente_combo != null &&
                  ` · ${Math.ceil(estado.minutos_para_siguiente_combo)} min para subir`}
              </div>
            </div>
            <div className="tarjeta indicador">
              <div className="valor">🪙 {estado.monedas_sesion}</div>
              <div className="etiqueta">Monedas de esta sesión</div>
            </div>
          </>
        )}
        <div className="tarjeta indicador">
          <div className="valor">{estado.porcentaje_enfocado}%</div>
          <div className="etiqueta">Tiempo enfocado</div>
        </div>
        {estado.escudo_activo && (
          <div className="tarjeta indicador bueno">
            <div className="valor">🛡️</div>
            <div className="etiqueta">Escudo listo</div>
          </div>
        )}
        {estado.potenciador_restante_s > 0 && (
          <div className="tarjeta indicador bueno">
            <div className="valor">⚡ {reloj(estado.potenciador_restante_s)}</div>
            <div className="etiqueta">Potenciador x2</div>
          </div>
        )}
      </div>

      <div className="acciones">
        {pausada ? (
          <button className="primario" onClick={() => accion('/api/sesion/reanudar')}>
            Reanudar
          </button>
        ) : (
          <button onClick={() => accion('/api/sesion/pausar')} disabled={estado.pausas_restantes <= 0}>
            Pausa ({estado.pausas_restantes} restantes)
          </button>
        )}
        <button onClick={() => (estado.puede_terminar_antes ? terminar() : setConfirmarSalida(true))}>Terminar antes</button>
        {strikeReciente && estado.modo !== 'linea_base' && (
          <button
            className="chico"
            onClick={async () => {
              if (await accion('/api/sesion/falso-positivo')) avisar('Anotado como falso positivo. ¡Gracias!', 'bueno')
            }}
          >
            Ese strike fue un error
          </button>
        )}
      </div>

      {estado.modo !== 'linea_base' && perfil && (
        <div className="tarjeta tienda-sesion">
          <h3>Tienda de sesión · 🪙 {perfil.saldo}</h3>
          <div className="articulos-sesion">
            {perfil.tienda
              .filter((a) => DE_SESION.includes(a.id))
              .map((a) => (
                <button key={a.id} disabled={!a.disponible} title={a.motivo || a.efecto} onClick={() => comprar(a.id)}>
                  <span>
                    {ARTICULOS[a.id]?.icono} {ARTICULOS[a.id]?.nombre}
                  </span>
                  <small>{a.disponible ? `${a.precio} 🪙` : a.motivo}</small>
                </button>
              ))}
          </div>
        </div>
      )}

      {confirmarSalida && (
        <div className="modal-fondo">
          <div className="tarjeta modal">
            <h2>¿Salir ya?</h2>
            <p>Llevas menos de 10 minutos enfocado. Si terminas ahora pierdes todas las monedas de esta sesión.</p>
            <div className="acciones">
              <button className="primario" onClick={() => setConfirmarSalida(false)}>
                Seguir estudiando
              </button>
              <button className="peligro" onClick={() => terminar(true)}>
                Salir y perder monedas
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
