import { useEffect, useRef, useState } from 'react'
import { obtener } from '../api.js'
import { t } from '../idioma.js'
import { crearHistorias, fijarMusicaHistorias, musicaHistoriasEncendida } from '../historias/motor.js'
import { armarLaminas } from '../historias/laminas.js'

export { horasMin } from '../historias/laminas.js'

// «Tu semana en historias»: un resumen de la semana en láminas que pasan solas,
// con su propia música. React solo pone el marco; el motor (historias/motor.js)
// dibuja cada cuadro y hace sonar todo con el mismo reloj.
export default function SemanaHistorias({ hace = 0, alCerrar }) {
  const raiz = useRef(null)
  const motor = useRef(null)
  const [semana, setSemana] = useState(null)
  const [esperaClic, setEsperaClic] = useState(false)
  const [conMusica, setConMusica] = useState(musicaHistoriasEncendida)
  const cerrar = useRef(alCerrar)
  cerrar.current = alCerrar

  useEffect(() => {
    obtener(`/api/semana?hace=${hace}`)
      .then(setSemana)
      .catch(() => cerrar.current())
  }, [hace])

  useEffect(() => {
    if (!semana || !raiz.current) return
    const m = crearHistorias({ raiz: raiz.current, laminas: armarLaminas(semana), alCerrar: () => cerrar.current() })
    motor.current = m
    // Si se abrió sola (sin un clic antes), el navegador no deja sonar nada todavía.
    m.empezar().then((ok) => !ok && motor.current === m && setEsperaClic(true))
    return () => {
      m.destruir()
      motor.current = null
    }
  }, [semana])

  useEffect(() => {
    const tecla = (e) => {
      if (e.key === 'Escape') cerrar.current()
      else if (e.key === 'ArrowRight') motor.current?.saltar(1)
      else if (e.key === 'ArrowLeft') motor.current?.saltar(-1)
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])

  // Tocar a la izquierda/derecha cambia de lámina; mantener presionado pausa todo.
  const presion = useRef(null)
  const pausado = useRef(false)
  const abajo = (e) => {
    if (e.target.closest('button')) return
    presion.current = setTimeout(() => {
      pausado.current = true
      motor.current?.pausar(true)
    }, 200)
  }
  const arriba = (e) => {
    clearTimeout(presion.current)
    const boton = e.target.closest('button')
    if (boton) return
    if (pausado.current) {
      pausado.current = false
      motor.current?.pausar(false)
      return
    }
    const r = e.currentTarget.getBoundingClientRect()
    motor.current?.saltar(e.clientX - r.left < r.width / 3 ? -1 : 1)
  }
  const fuera = () => {
    clearTimeout(presion.current)
    if (pausado.current) {
      pausado.current = false
      motor.current?.pausar(false)
    }
  }
  // Botones del final (los dibuja el motor dentro de la lámina).
  const clic = (e) => {
    const a = e.target.closest('[data-accion]')?.dataset.accion
    if (a === 'cerrar') cerrar.current()
    if (a === 'otra') motor.current?.irA(0)
  }

  if (!semana) return null
  return (
    <div className="modal-fondo historias-fondo" onClick={() => cerrar.current()}>
      <div className="historias-marco" ref={raiz} onClick={(e) => e.stopPropagation()}>
        <div className="historia-caja">
          <div className="historia" onPointerDown={abajo} onPointerUp={arriba} onPointerLeave={fuera} onClick={clic}>
            <canvas className="historia-fondo" width="100" height="178" />
            <div className="historia-segmentos" />
            <button
              className="historia-boton historia-sonido"
              onClick={() => {
                fijarMusicaHistorias(!conMusica)
                setConMusica(!conMusica)
              }}
              aria-label={conMusica ? t('Silenciar música') : t('Activar música')}
              title={conMusica ? t('Silenciar música') : t('Activar música')}
            >
              {conMusica ? '♪' : '×'}
            </button>
            <button className="historia-boton historia-cerrar" onClick={() => cerrar.current()} aria-label={t('Cerrar')}>
              ✕
            </button>
            <div className="historia-lienzo" />
            <div className="historia-confeti" />
            {esperaClic && (
              <div className="historia-empezar">
                <button
                  className="h-boton"
                  onClick={() => {
                    setEsperaClic(false)
                    motor.current?.empezar()
                  }}
                >
                  ▶ {t('Ver mi semana')}
                </button>
              </div>
            )}
          </div>
        </div>
        <p className="historia-ayuda">{t('Toca a la derecha para seguir, a la izquierda para volver. Mantén presionado para pausar.')}</p>
      </div>
    </div>
  )
}
