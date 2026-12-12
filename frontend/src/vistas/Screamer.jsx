import { useEffect, useRef, useState } from 'react'
import { enviar } from '../api.js'
import { grito } from '../sonido.js'

// Ocupa toda la ventana. Python además la pone a pantalla completa y encima de todo.
export default function Screamer({ video, volumen, alTerminar }) {
  const ref = useRef(null)
  const [puedeCerrar, setPuedeCerrar] = useState(false)

  function terminar() {
    enviar('/api/screamer/terminado').catch(() => {})
    alTerminar()
  }

  useEffect(() => {
    const t = setTimeout(() => setPuedeCerrar(true), 3000)
    if (video && ref.current) {
      ref.current.volume = Math.min(1, Math.max(0, volumen)) // tope de volumen
      ref.current.play().catch(() => grito(volumen))
    } else {
      grito(volumen)
      const fin = setTimeout(terminar, 3500)
      return () => {
        clearTimeout(t)
        clearTimeout(fin)
      }
    }
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className={`screamer ${video ? '' : 'sin-video'}`} data-testid="screamer">
      {video ? <video ref={ref} src={video} playsInline onEnded={terminar} /> : <div className="susto">!!!</div>}
      {puedeCerrar && (
        <button className="cerrar-screamer" onClick={terminar}>
          Cerrar
        </button>
      )}
    </div>
  )
}
