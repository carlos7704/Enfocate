// Fondo limpio: azul noche con manchas de color suaves que se mueven despacio y
// chispas de pixel (el toque retro). El color cambia según la escena: menú,
// juego, sesión, distraído (rojo) y pausa (naranja).
export default function Fondo({ escena, warp }) {
  return (
    <div className={`fondo fondo-${escena} ${warp ? 'warp' : ''}`} aria-hidden="true">
      <div className="mancha m1" />
      <div className="mancha m2" />
      <div className="mancha m3" />
      <div className="chispas" />
      <div className="chispas lentas" />
    </div>
  )
}
