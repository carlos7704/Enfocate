import { useEffect, useRef } from 'react'

// Fondo de luces: manchas de luz difuminadas con la paleta de la app que flotan
// cada una por su lado, hacia puntos al azar y a ritmos distintos. Los colores
// cambian según la escena (menú, juego, sesión, distraído y pausa).

const PALETAS = {
  menu: ['#f2574b', '#2c9df0', '#fdb53a', '#b77cf2', '#43c28e', '#f2574b'],
  juego: ['#43c28e', '#2c9df0', '#b77cf2', '#fdb53a', '#2c9df0', '#43c28e'],
  sesion: ['#2c9df0', '#43c28e', '#2c9df0', '#b77cf2', '#43c28e', '#2c9df0'],
  distraido: ['#f2574b', '#a6342b', '#f08a2c', '#f2574b', '#a6342b', '#f2574b'],
  pausa: ['#fdb53a', '#f08a2c', '#b5780f', '#fdb53a', '#f08a2c', '#fdb53a'],
}
const LUCES = 6

const azar = (min, max) => min + Math.random() * (max - min)

export default function Fondo({ escena, warp }) {
  const luces = useRef([])
  const velocidad = useRef(1)
  const paleta = PALETAS[escena] || PALETAS.juego

  useEffect(() => {
    const quieto = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const relojes = []

    // Manda una luz a un punto al azar; al llegar, elige otro.
    function mover(luz, i, primera = false) {
      if (!luz) return
      const duracion = primera ? 0 : azar(7, 14) / velocidad.current
      const x = azar(-15, 85)
      const y = azar(-15, 80)
      const tam = azar(0.8, 1.35)
      luz.style.transitionDuration = `${duracion}s, 1.2s, 1.2s`
      luz.style.transform = `translate(${x}vw, ${y}vh) scale(${tam})`
      if (quieto) return
      relojes[i] = setTimeout(() => mover(luz, i), (primera ? 50 : duracion * 1000) + azar(0, 1500))
    }
    luces.current.forEach((l, i) => mover(l, i, true))

    function visibilidad() {
      if (document.hidden) relojes.forEach(clearTimeout)
      else luces.current.forEach((l, i) => mover(l, i))
    }
    document.addEventListener('visibilitychange', visibilidad)
    return () => {
      relojes.forEach(clearTimeout)
      document.removeEventListener('visibilitychange', visibilidad)
    }
  }, [])

  // El "salto" al empezar una sesión: las luces se mueven rápido un momento.
  useEffect(() => {
    if (!warp) return
    velocidad.current = 6
    luces.current.forEach((luz) => {
      if (!luz) return
      luz.style.transitionDuration = '1.2s, 1.2s, 1.2s'
      luz.style.transform = `translate(${azar(-15, 85)}vw, ${azar(-15, 80)}vh) scale(${azar(0.8, 1.35)})`
    })
    const t = setTimeout(() => (velocidad.current = 1), 1500)
    return () => clearTimeout(t)
  }, [warp])

  return (
    <div className={`fondo fondo-${escena} ${warp ? 'warp' : ''}`} aria-hidden="true">
      {Array.from({ length: LUCES }, (_, i) => (
        <div key={i} ref={(el) => (luces.current[i] = el)} className="luz" style={{ '--c': paleta[i % paleta.length] }} />
      ))}
      <div className="chispas" />
      <div className="chispas lentas" />
      <div className="fondo-viñeta" />
    </div>
  )
}
