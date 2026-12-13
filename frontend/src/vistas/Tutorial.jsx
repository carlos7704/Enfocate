import { useEffect, useState } from 'react'
import { Pixel } from '../pixel.jsx'
import { sfx } from '../sonido.js'
import Mascota from './Mascota.jsx'
import { t } from '../idioma.js'

export const CLAVE_TUTORIAL = 'enfocate_tutorial_visto'

const PAGINAS = [
  {
    animo: 'feliz',
    titulo: '¡Hola! Soy Foco',
    texto:
      'Te acompaño mientras estudias. Escribe una misión pequeña, elige los minutos y dale a Empezar. Mientras estés enfocado ganas monedas y XP.',
    extra: ['🎯 Misión concreta', '⏱️ Minutos', '🪙 Monedas + ⭐ XP'],
  },
  {
    animo: 'asustado',
    titulo: 'Cuidado con distraerte',
    texto:
      'La cámara y la compu vigilan: celular en la mano, páginas prohibidas, mirar a otro lado o irte. Cada distracción suma un strike secreto. Nunca sabrás cuántos faltan para el screamer.',
    extra: ['📱 Celular', '🚫 Páginas prohibidas', '😱 Screamer'],
  },
  {
    animo: 'celebrando',
    titulo: 'Sube de nivel',
    texto:
      'Mantén el combo para ganar más, cumple las misiones del día, cuida tu racha y desbloquea logros. En la tienda puedes comprar escudos, radares y más.',
    extra: ['⚡ Combo', '🔥 Racha', '🏆 Logros'],
  },
]

// Tutorial de 3 pantallas que aparece la primera vez que abres la app.
export default function Tutorial({ alCerrar }) {
  const [pagina, setPagina] = useState(0)
  const ultima = pagina === PAGINAS.length - 1
  const p = PAGINAS[pagina]

  function siguiente() {
    if (ultima) {
      sfx('victoria')
      localStorage.setItem(CLAVE_TUTORIAL, '1')
      alCerrar()
    } else {
      sfx('pagina')
      setPagina(pagina + 1)
    }
  }

  function saltar() {
    localStorage.setItem(CLAVE_TUTORIAL, '1')
    alCerrar()
  }

  useEffect(() => {
    function tecla(e) {
      if (e.key === 'Enter' || e.key === 'ArrowRight') {
        e.preventDefault()
        e.stopPropagation()
        siguiente()
      } else if (e.key === 'ArrowLeft' && pagina > 0) {
        sfx('pagina')
        setPagina(pagina - 1)
      } else if (e.key === 'Escape') saltar()
    }
    window.addEventListener('keydown', tecla, true)
    return () => window.removeEventListener('keydown', tecla, true)
  })

  return (
    <div className="modal-fondo tutorial-fondo">
      <div className="tarjeta modal tutorial" key={pagina}>
        <div className="tutorial-mascota">
          <Mascota animo={p.animo} tamano={96} sinGlobo />
        </div>
        <h2>
          <Pixel>{t(p.titulo)}</Pixel>
        </h2>
        <p>{t(p.texto)}</p>
        <div className="tutorial-extras">
          {p.extra.map((x, i) => (
            <span key={x} style={{ animationDelay: `${0.15 + i * 0.12}s` }}>
              {t(x)}
            </span>
          ))}
        </div>
        <div className="tutorial-puntos">
          {PAGINAS.map((_, i) => (
            <span key={i} className={i === pagina ? 'activo' : i < pagina ? 'visto' : ''} />
          ))}
        </div>
        <div className="acciones">
          <button className="chico" data-sfx="ninguno" onClick={saltar}>
            {t('Saltar')}
          </button>
          <button className="primario" data-sfx="ninguno" onClick={siguiente}>
            {ultima ? t('¡A jugar!') : t('Siguiente') + ' ▸'}
          </button>
        </div>
      </div>
    </div>
  )
}
