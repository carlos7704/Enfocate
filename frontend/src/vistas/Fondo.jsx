// Fondo animado: estrellas, un sol en el horizonte y un suelo de cuadrícula que avanza.
// Cambia según la escena: menú (atardecer), juego (azul), sesión (avanza más rápido),
// distraído (rojo) y pausa (ámbar, quieto).
export default function Fondo({ escena, warp }) {
  return (
    <div className={`fondo fondo-${escena} ${warp ? 'warp' : ''}`} aria-hidden="true">
      <div className="fondo-cielo" />
      <div className="fondo-estrellas capa-1" />
      <div className="fondo-estrellas capa-2" />
      <div className="fondo-sol" />
      <div className="fondo-horizonte" />
      <div className="fondo-suelo">
        <div className="fondo-rejilla" />
      </div>
      <div className="fondo-viñeta" />
    </div>
  )
}
