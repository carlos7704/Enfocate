import { ARTICULOS } from '../api.js'
import { estallido } from '../efectos.js'
import { sfx } from '../sonido.js'
import Icono from '../Icono.jsx'
import TiendaPropia from './TiendaPropia.jsx'

export default function Tienda({ perfil, accion, avisar, recargarPerfil }) {
  if (!perfil) return null
  async function comprar(id, boton) {
    const r = await accion('/api/tienda/comprar', { articulo: id })
    if (r) {
      sfx('compra')
      estallido(boton, { simbolo: ARTICULOS[id]?.icono || '✨', cantidad: 10 })
      avisar(r.mensaje, 'bueno')
    }
  }
  return (
    <div>
      <h1>Tienda · <span className="saldo-grande"><Icono nombre="moneda" tamano={30} /> {perfil.saldo}</span></h1>
      <p className="nota">Los artículos de sesión (radar, escudo, potenciador, pausa extra) se compran durante una sesión.</p>
      <div className="rejilla">
        {perfil.tienda.map((a, i) => (
          <div key={a.id} className={`tarjeta articulo carta repartida ${a.desbloqueado ? '' : 'bloqueado'}`} style={{ '--i': i }}>
            <div className="icono">{a.desbloqueado ? ARTICULOS[a.id]?.icono : '🔒'}</div>
            <h3>{ARTICULOS[a.id]?.nombre || a.id}</h3>
            <p>{a.efecto}</p>
            <p className="nivel">NIVEL {a.nivel}</p>
            <button className="primario" data-sfx="ninguno" disabled={!a.disponible} onClick={(e) => comprar(a.id, e.currentTarget)}>
              {a.precio} 🪙
            </button>
            {a.motivo && <small className="motivo">{a.motivo}</small>}
          </div>
        ))}
      </div>
      <TiendaPropia perfil={perfil} avisar={avisar} recargarPerfil={recargarPerfil} />
    </div>
  )
}
