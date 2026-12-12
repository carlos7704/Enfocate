export default function Cierre({ estado, accion }) {
  const completa = estado.resultado === 'completa'
  return (
    <div className="tarjeta cierre">
      <h1 className={completa ? 'titulo-victoria' : ''}>{completa ? '¡Tiempo cumplido!' : 'Sesión terminada'}</h1>
      {!completa && <p className="nota">Terminaste antes: conservas las monedas por tiempo, sin bonos.</p>}
      <p>¿Cumpliste tu misión?</p>
      <p className="mision grande">🎯 {estado.mision}</p>
      <div className="acciones">
        <button className="primario grande" data-sfx="ok" onClick={() => accion('/api/sesion/cerrar', { mision_cumplida: true })}>
          Sí, la cumplí
        </button>
        <button className="grande" onClick={() => accion('/api/sesion/cerrar', { mision_cumplida: false })}>
          No
        </button>
      </div>
    </div>
  )
}
