import { ARTICULOS } from '../api.js'

export default function Tienda({ perfil, accion, avisar }) {
  if (!perfil) return null
  async function comprar(id) {
    const r = await accion('/api/tienda/comprar', { articulo: id })
    if (r) avisar(r.mensaje, 'bueno')
  }
  return (
    <div>
      <h1>Tienda · 🪙 {perfil.saldo}</h1>
      <p className="nota">Los artículos de sesión (radar, escudo, potenciador, pausa extra) se compran durante una sesión.</p>
      <div className="rejilla">
        {perfil.tienda.map((a) => (
          <div key={a.id} className={`tarjeta articulo ${a.desbloqueado ? '' : 'bloqueado'}`}>
            <div className="icono">{a.desbloqueado ? ARTICULOS[a.id]?.icono : '🔒'}</div>
            <h3>{ARTICULOS[a.id]?.nombre || a.id}</h3>
            <p>{a.efecto}</p>
            <p className="nota">Nivel {a.nivel}</p>
            <button className="primario" disabled={!a.disponible} onClick={() => comprar(a.id)}>
              {a.precio} 🪙
            </button>
            {a.motivo && <small className="motivo">{a.motivo}</small>}
          </div>
        ))}
      </div>
    </div>
  )
}
