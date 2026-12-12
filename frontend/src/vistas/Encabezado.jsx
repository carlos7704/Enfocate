export default function Encabezado({ perfil, vista, setVista, enSesion, conectado, tema, setTema }) {
  const progreso = perfil
    ? (100 * (perfil.xp - perfil.xp_nivel_actual)) / (perfil.xp_siguiente_nivel - perfil.xp_nivel_actual)
    : 0
  return (
    <header className="encabezado">
      <div className="marca">Enfócate</div>
      {!enSesion && (
        <nav>
          {[
            ['inicio', 'Inicio'],
            ['tienda', 'Tienda'],
            ['historial', 'Historial'],
            ['metricas', 'Métricas'],
            ['bloqueos', 'Prohibidos'],
          ].map(([id, nombre]) => (
            <button key={id} className={vista === id ? 'activo' : ''} onClick={() => setVista(id)}>
              {nombre}
            </button>
          ))}
        </nav>
      )}
      {perfil && (
        <div className="stats">
          <span title="Monedas">🪙 {perfil.saldo}</span>
          <span title={`${perfil.xp} XP`}>
            Nivel {perfil.nivel}
            <span className="barra-xp">
              <span style={{ width: `${progreso}%` }} />
            </span>
          </span>
          <span title={`Bono de racha: +${Math.round(perfil.bono_racha * 100)}%`}>🔥 {perfil.racha}</span>
          {perfil.skin && (
            <button className="chico" onClick={() => setTema(tema === 'neon' ? 'normal' : 'neon')}>
              🎨 {tema === 'neon' ? 'Normal' : 'Neón'}
            </button>
          )}
        </div>
      )}
      {!conectado && <span className="desconectado">Sin conexión</span>}
    </header>
  )
}
