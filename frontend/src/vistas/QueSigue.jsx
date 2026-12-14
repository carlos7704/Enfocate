import { useEffect, useState } from 'react'
import { obtener } from '../api.js'
import { ordenarPorUrgencia } from '../arranque.js'
import { sfx } from '../sonido.js'
import Icono from '../Icono.jsx'
import { t } from '../idioma.js'

// Después de «Terminé la tarea»: el reloj sigue corriendo y eliges qué sigue.
// Otro pendiente (misma sesión, mismo combo), estudio libre o terminar aquí.
export default function QueSigue({ texto, accion, terminarAqui, cerrar }) {
  const [tareas, setTareas] = useState(null)
  useEffect(() => {
    obtener('/api/tareas')
      .then((listas) => {
        const pendientes = []
        for (const l of listas) for (const x of l.tareas) if (!x.hecha) pendientes.push({ ...x, lista: x.en_hoy ? `☀ ${t('Hoy')} · ${t(l.nombre)}` : t(l.nombre) })
        setTareas(ordenarPorUrgencia(pendientes).slice(0, 5))
      })
      .catch(() => setTareas([]))
  }, [])

  async function elegir(tarea) {
    if (await accion('/api/sesion/cambiar-tarea', { tarea_id: tarea.id })) {
      sfx('ok')
      cerrar()
    }
  }

  return (
    <div className="modal-fondo" onKeyDown={(e) => e.key === 'Escape' && cerrar()}>
      <div className="tarjeta modal que-sigue">
        <h2>✓ {t('¡Tachada!')}</h2>
        <p className="nota">{texto}</p>
        <h3>{t('¿Qué sigue?')}</h3>
        {tareas === null ? (
          <p className="nota">{t('Cargando tus pendientes…')}</p>
        ) : tareas.length ? (
          <ul className="arranque-lista">
            {tareas.map((x) => (
              <li key={x.id}>
                <button data-sfx="ninguno" onClick={() => elegir(x)}>
                  <span className="arranque-play">
                    <Icono nombre="play" tamano={14} />
                  </span>
                  <span className="arranque-texto">
                    {x.texto}
                    <small>{x.lista}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="nota">{t('No te quedan pendientes. ¡Bien!')}</p>
        )}
        <p className="nota">{t('El reloj, tu combo y tus monedas siguen igual.')}</p>
        <div className="acciones">
          <button className="primario" onClick={cerrar}>
            {t('Seguir sin tarea')}
          </button>
          <button onClick={terminarAqui}>{t('Terminar aquí')}</button>
        </div>
      </div>
    </div>
  )
}
