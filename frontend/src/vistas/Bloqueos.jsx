import { useEffect, useState } from 'react'
import { enviar, obtener } from '../api.js'
import { sfx } from '../sonido.js'
import { t, tServidor } from '../idioma.js'

// Las tres listas que decide la computadora. Se editan solo fuera de una sesión.
const LISTAS = [
  {
    id: 'sitios_prohibidos',
    titulo: '🚫 Páginas prohibidas',
    ayuda: 'Si una palabra aparece en el título de la pestaña del navegador, cuenta como distracción.',
    ejemplo: 'youtube',
    clase: 'lista-prohibida',
  },
  {
    id: 'sitios_permitidos',
    titulo: '✅ Excepciones permitidas',
    ayuda: 'Si el título también tiene una de estas palabras, no cuenta (por ejemplo, un tutorial en YouTube).',
    ejemplo: 'tutorial',
    clase: 'lista-permitida',
  },
  {
    id: 'lista_negra_procesos',
    titulo: '🎮 Programas y juegos prohibidos',
    ayuda: 'Basta con que estén abiertos. Usa el nombre del programa sin ".exe" (como sale en el Administrador de tareas).',
    ejemplo: 'discord',
    clase: 'lista-prohibida',
  },
]

function Lista({ lista, valores, cambiar }) {
  const [texto, setTexto] = useState('')
  const agregar = (e) => {
    e.preventDefault()
    const nuevo = texto.trim().toLowerCase().replace(/\.exe$/, '')
    if (nuevo && !valores.includes(nuevo)) cambiar([...valores, nuevo])
    setTexto('')
  }
  return (
    <div className={`tarjeta lista-bloqueo ${lista.clase}`}>
      <h3>{t(lista.titulo)}</h3>
      <p className="nota">{t(lista.ayuda)}</p>
      <div className="chips">
        {valores.length === 0 && <span className="nota">{t('Vacía')}</span>}
        {valores.map((v) => (
          <span key={v} className="chip">
            {v}
            <button title={t('Quitar')} data-sfx="borrar" onClick={() => cambiar(valores.filter((x) => x !== v))}>
              ×
            </button>
          </span>
        ))}
      </div>
      <form className="fila" onSubmit={agregar}>
        <input
          value={texto}
          maxLength={100}
          placeholder={t('ej. {x}', { x: lista.ejemplo })}
          onChange={(e) => setTexto(e.target.value)}
        />
        <button type="submit">{t('Agregar')}</button>
      </form>
    </div>
  )
}

export default function Bloqueos({ avisar }) {
  const [listas, setListas] = useState(null)
  const [guardadas, setGuardadas] = useState(null)

  useEffect(() => {
    obtener('/api/listas')
      .then((l) => {
        setListas(l)
        setGuardadas(l)
      })
      .catch(() => avisar(t('No pude cargar las listas'), 'malo'))
  }, [avisar])

  if (!listas) return <p className="cargando">{t('Cargando…')}</p>
  const hayCambios = JSON.stringify(listas) !== JSON.stringify(guardadas)

  const guardar = async (ruta, cuerpo) => {
    try {
      const l = await enviar(ruta, cuerpo)
      setListas(l)
      setGuardadas(l)
      sfx('ok')
      avisar(t('Listas guardadas. Se usan desde la próxima sesión.'), 'bueno')
    } catch (error) {
      avisar(tServidor(error.message), 'malo')
    }
  }

  return (
    <div className="bloqueos">
      <h1>{t('Páginas y juegos prohibidos')}</h1>
      <p className="nota">
        {t('Aquí decides qué cuenta como distracción en la computadora. Solo se puede cambiar fuera de una sesión.')}
      </p>
      <div className="rejilla-listas">
        {LISTAS.map((l) => (
          <Lista key={l.id} lista={l} valores={listas[l.id]} cambiar={(v) => setListas({ ...listas, [l.id]: v })} />
        ))}
      </div>
      <div className="acciones">
        <button className="primario" disabled={!hayCambios} onClick={() => guardar('/api/listas', listas)}>
          {t('Guardar cambios')}
        </button>
        <button disabled={!hayCambios} onClick={() => setListas(guardadas)}>
          {t('Deshacer')}
        </button>
        <button onClick={() => guardar('/api/listas/restablecer')}>{t('Volver a las de fábrica')}</button>
      </div>
    </div>
  )
}
