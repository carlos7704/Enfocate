// Iconos vectoriales planos, al estilo de los juegos móviles modernos:
// un color base, una sombra más oscura abajo y un brillo arriba.
// Uso: <Icono nombre="moneda" tamano={24} />
const ICONOS = {
  moneda: (
    <>
      <circle cx="12" cy="13" r="9" fill="#e0a800" />
      <circle cx="12" cy="12" r="9" fill="#ffc800" />
      <circle cx="12" cy="12" r="6" fill="#ffde59" />
      <rect x="10.5" y="8" width="3" height="8" rx="1.5" fill="#e0a800" />
      <path d="M6.5 9.5a6 6 0 0 1 3-3.5" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" fill="none" opacity=".8" />
    </>
  ),
  llama: (
    <>
      <path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 1.5-5 3-6 0 2 1 3 2 3-1-3 0-7 1-9z" fill="#ff9600" />
      <path d="M12 11c.6 2 3 3 3 5.5a3 3 0 0 1-6 0c0-1.4.7-2.4 1.5-3 0 1 .5 1.5 1 1.5-.4-1.5 0-3 .5-4z" fill="#ffc800" />
    </>
  ),
  llama_gris: (
    <>
      <path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 1.5-5 3-6 0 2 1 3 2 3-1-3 0-7 1-9z" fill="#52656d" />
      <path d="M12 11c.6 2 3 3 3 5.5a3 3 0 0 1-6 0c0-1.4.7-2.4 1.5-3 0 1 .5 1.5 1 1.5-.4-1.5 0-3 .5-4z" fill="#6f8790" />
    </>
  ),
  rayo: (
    <>
      <path d="M14 2 5 13.5h6L9.5 22 19 10h-6.2z" fill="#ffc800" />
      <path d="M14 2 5 13.5h3L14 4z" fill="#fff" opacity=".45" />
    </>
  ),
  escudo: (
    <>
      <path d="M12 2 4 5v6c0 5 3.4 9 8 11 4.6-2 8-6 8-11V5z" fill="#1899d6" />
      <path d="M12 2 4 5v6c0 5 3.4 9 8 11V2z" fill="#1cb0f6" />
      <path d="M8.5 12l2.5 2.5 4.5-5" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  trofeo: (
    <>
      <path d="M7 3h10v6a5 5 0 0 1-10 0z" fill="#ffc800" />
      <path d="M7 5H4v2a4 4 0 0 0 4 4M17 5h3v2a4 4 0 0 1-4 4" stroke="#e0a800" strokeWidth="2" fill="none" />
      <rect x="10.5" y="13" width="3" height="4" fill="#e0a800" />
      <rect x="7" y="17" width="10" height="4" rx="1.5" fill="#cc7700" />
      <path d="M9.5 5v3.5" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity=".7" />
    </>
  ),
  objetivo: (
    <>
      <circle cx="12" cy="12" r="9.5" fill="#ff4b4b" />
      <circle cx="12" cy="12" r="6.5" fill="#fff" />
      <circle cx="12" cy="12" r="3.5" fill="#ff4b4b" />
    </>
  ),
  reloj: (
    <>
      <circle cx="12" cy="13" r="9" fill="#1899d6" />
      <circle cx="12" cy="12" r="9" fill="#1cb0f6" />
      <circle cx="12" cy="12" r="6.5" fill="#fff" />
      <path d="M12 8v4l2.5 2" stroke="#3c3c3c" strokeWidth="2" strokeLinecap="round" fill="none" />
    </>
  ),
  inicio: (
    <>
      <path d="M3 11 12 3l9 8v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 20z" fill="#ff9600" />
      <path d="M1.8 11.5 12 2.5l10.2 9" stroke="#ff4b4b" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <rect x="9.5" y="14" width="5" height="7.5" rx="1" fill="#cc7700" />
    </>
  ),
  lista: (
    <>
      <rect x="4" y="3" width="16" height="19" rx="3" fill="#d4d4d4" />
      <rect x="4" y="2" width="16" height="19" rx="3" fill="#fff" />
      <rect x="8.5" y="1" width="7" height="4" rx="1.5" fill="#ce82ff" />
      <path d="M7.5 9.5l1.3 1.3 2.2-2.4M7.5 15l1.3 1.3 2.2-2.4" stroke="#58cc02" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="12.5" y="9" width="4.5" height="2" rx="1" fill="#afafaf" />
      <rect x="12.5" y="14.5" width="4.5" height="2" rx="1" fill="#afafaf" />
    </>
  ),
  tienda: (
    <>
      <path d="M5 8h14l-1 12.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 20.5z" fill="#ce82ff" />
      <path d="M5 8h7v14H7.5A1.5 1.5 0 0 1 6 20.5z" fill="#a560d4" />
      <path d="M8.5 10V6.5a3.5 3.5 0 0 1 7 0V10" stroke="#3c3c3c" strokeWidth="2" fill="none" strokeLinecap="round" />
    </>
  ),
  historial: (
    <>
      <rect x="3" y="4" width="18" height="17" rx="3" fill="#1899d6" />
      <rect x="3" y="3" width="18" height="17" rx="3" fill="#1cb0f6" />
      <rect x="3" y="3" width="18" height="5" rx="2.5" fill="#ff4b4b" />
      <rect x="6" y="11" width="4" height="3" rx="1" fill="#fff" />
      <rect x="11" y="11" width="4" height="3" rx="1" fill="#fff" />
      <rect x="6" y="15.5" width="4" height="3" rx="1" fill="#fff" />
    </>
  ),
  grafica: (
    <>
      <rect x="3" y="13" width="5" height="8" rx="1.5" fill="#58cc02" />
      <rect x="9.5" y="8" width="5" height="13" rx="1.5" fill="#1cb0f6" />
      <rect x="16" y="3" width="5" height="18" rx="1.5" fill="#ff9600" />
    </>
  ),
  prohibido: (
    <>
      <circle cx="12" cy="12" r="9.5" fill="#ff4b4b" />
      <circle cx="12" cy="12" r="6" fill="#131f24" />
      <path d="M7.5 16.5l9-9" stroke="#ff4b4b" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  engrane: (
    <>
      <path d="M10.3 2h3.4l.5 2.6 2 .9 2.3-1.5 2.4 2.4-1.5 2.3.9 2 2.7.5v3.4l-2.7.5-.9 2 1.5 2.3-2.4 2.4-2.3-1.5-2 .9-.5 2.6h-3.4l-.5-2.6-2-.9-2.3 1.5-2.4-2.4 1.5-2.3-.9-2-2.6-.5v-3.4l2.6-.5.9-2-1.5-2.3 2.4-2.4 2.3 1.5 2-.9z" fill="#afafaf" />
      <circle cx="12" cy="12" r="3.5" fill="#131f24" />
    </>
  ),
  logros: (
    <>
      <path d="M8 2h8l-2 7h-4z" fill="#ff4b4b" />
      <path d="M8 2h4l-1 7h-1z" fill="#ff7b7b" />
      <circle cx="12" cy="15" r="7" fill="#e0a800" />
      <circle cx="12" cy="14.5" r="6.5" fill="#ffc800" />
      <path d="M12 10.5l1.2 2.5 2.7.3-2 1.8.6 2.7-2.5-1.4-2.5 1.4.6-2.7-2-1.8 2.7-.3z" fill="#fff" />
    </>
  ),
  play: <path d="M7 4.5v15a1.5 1.5 0 0 0 2.3 1.2l11-7.5a1.5 1.5 0 0 0 0-2.4l-11-7.5A1.5 1.5 0 0 0 7 4.5z" fill="currentColor" />,
  pausa: (
    <>
      <rect x="5.5" y="4" width="4.5" height="16" rx="1.5" fill="currentColor" />
      <rect x="14" y="4" width="4.5" height="16" rx="1.5" fill="currentColor" />
    </>
  ),
  candado: (
    <>
      <path d="M7.5 10V7.5a4.5 4.5 0 0 1 9 0V10" stroke="#afafaf" strokeWidth="2.4" fill="none" />
      <rect x="4.5" y="10" width="15" height="12" rx="3" fill="#ffc800" />
      <rect x="4.5" y="10" width="15" height="4" rx="2" fill="#ffde59" />
      <circle cx="12" cy="16.5" r="1.8" fill="#cc7700" />
    </>
  ),
  hielo: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="4" fill="#84d8ff" />
      <rect x="4" y="4" width="16" height="9" rx="4" fill="#c4ecff" />
      <path d="M7.5 8.5l2-2" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  estrella: <path d="M12 2.5l2.8 6 6.5.7-4.9 4.4 1.4 6.4L12 16.8l-5.8 3.2 1.4-6.4L2.7 9.2l6.5-.7z" fill="#ffc800" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  salir: (
    <>
      <circle cx="12" cy="13" r="9" fill="#a6342b" />
      <circle cx="12" cy="12" r="9" fill="#f2574b" />
      <path d="M12 6.5v5.5M8.6 8.8a4.6 4.6 0 1 0 6.8 0" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" />
    </>
  ),
  cruz: <path d="M6.5 6.5l11 11m0-11-11 11" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />,
  sonido: (
    <>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />
    </>
  ),
  silencio: (
    <>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
      <path d="M15.5 9.5l5 5m0-5-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  arriba: <path d="M6 15l6-6 6 6" stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  abajo: <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />,
  mas: <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />,
  radar: (
    <>
      <circle cx="12" cy="12.6" r="9.5" fill="#1a7a4c" />
      <circle cx="12" cy="12" r="9.5" fill="#2bb673" />
      <circle cx="12" cy="12" r="6" fill="none" stroke="#7ee2a8" strokeWidth="1.3" />
      <circle cx="12" cy="12" r="2.5" fill="none" stroke="#7ee2a8" strokeWidth="1.3" />
      <path d="M12 12 18.6 5.2A9.5 9.5 0 0 1 21.5 12z" fill="#c9ffe0" opacity=".55" />
      <circle cx="16" cy="9" r="1.4" fill="#fff" />
    </>
  ),
  taza: (
    <>
      <path d="M16.5 10h1.5a3 3 0 0 1 0 6h-1.5" stroke="#e8e8e8" strokeWidth="2" fill="none" />
      <path d="M4 9h13v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" fill="#d6d6d6" />
      <path d="M4 9h6.5v12H9a5 5 0 0 1-5-5z" fill="#f4f4f4" />
      <rect x="4" y="9" width="13" height="2.5" rx="1" fill="#8a5a3b" />
      <path d="M8 2.5c-1 1.2 1 2 0 3.5M12.5 2.5c-1 1.2 1 2 0 3.5" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" fill="none" opacity=".7" />
    </>
  ),
  paleta: (
    <>
      <path d="M12 3a9 9 0 0 0 0 18c1.6 0 2-1 1.4-2.2-.7-1.4.2-2.8 1.8-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10z" fill="#c8915a" />
      <path d="M12 2.4a9 9 0 0 0-8.7 11.3A9 9 0 0 1 12 4.2c4.6 0 8.4 3.8 8.9 8.3l.1-.5c0-5.5-4-9.6-9-9.6z" fill="#e3b27c" />
      <circle cx="7.5" cy="11" r="1.7" fill="#f2574b" />
      <circle cx="10" cy="7" r="1.7" fill="#fdb53a" />
      <circle cx="14.5" cy="7" r="1.7" fill="#43c28e" />
      <circle cx="17.5" cy="10.5" r="1.7" fill="#2c9df0" />
      <circle cx="8.5" cy="15.5" r="1.7" fill="#b77cf2" />
    </>
  ),
  nota: (
    <>
      <path d="M9 17.5V6.2l11-2.7v11.3" stroke="#2b2b2b" strokeWidth="2.2" fill="none" strokeLinejoin="round" />
      <path d="M9 6.2l11-2.7v3.2L9 9.4z" fill="#2b2b2b" />
      <ellipse cx="6.3" cy="17.8" rx="3.3" ry="2.6" fill="#b77cf2" />
      <ellipse cx="17.3" cy="15" rx="3.3" ry="2.6" fill="#2c9df0" />
      <ellipse cx="5.4" cy="17" rx="1.2" ry=".8" fill="#fff" opacity=".6" />
      <ellipse cx="16.4" cy="14.2" rx="1.2" ry=".8" fill="#fff" opacity=".6" />
    </>
  ),
  fantasma: (
    <>
      <path d="M5 11a7 7 0 0 1 14 0v9.5l-2.3-1.6-2.4 1.6-2.3-1.6-2.3 1.6-2.4-1.6L5 20.5z" fill="#f4f4f4" />
      <path d="M5 11a7 7 0 0 1 7-7v15l-2.3 1.5-2.4-1.6L5 20.5z" fill="#fff" />
      <ellipse cx="9.3" cy="11" rx="1.5" ry="2.1" fill="#e2382f" />
      <ellipse cx="14.7" cy="11" rx="1.5" ry="2.1" fill="#e2382f" />
      <ellipse cx="12" cy="15.5" rx="1.6" ry="1.9" fill="#2b2b2b" />
    </>
  ),
}

export default function Icono({ nombre, tamano = 24, className = '', titulo }) {
  const dibujo = ICONOS[nombre]
  if (!dibujo) return null
  return (
    <svg
      className={`icono-svg ${className}`}
      width={tamano}
      height={tamano}
      viewBox="0 0 24 24"
      aria-hidden={titulo ? undefined : true}
      role={titulo ? 'img' : undefined}
    >
      {titulo && <title>{titulo}</title>}
      {dibujo}
    </svg>
  )
}
