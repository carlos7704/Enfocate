import { useEffect, useRef, useState } from 'react'
import { enviar } from '../api.js'
import { sonarEstilo } from '../screamerSonidos.js'
import { t } from '../idioma.js'

// Lo que se ve en cada estilo. Se usa a pantalla completa y en miniatura (en la tienda).
// Los tamaños van en cqh/cqw (relativos a su caja), así sirve en los dos tamaños.
function Estatica({ quieta }) {
  const ref = useRef(null)
  useEffect(() => {
    const lienzo = ref.current
    const ctx = lienzo.getContext('2d')
    const img = ctx.createImageData(lienzo.width, lienzo.height)
    let cuadro = 0
    function pintar() {
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() * 255
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v
        img.data[i + 3] = 255
      }
      ctx.putImageData(img, 0, 0)
      if (!quieta) cuadro = requestAnimationFrame(pintar)
    }
    pintar()
    return () => cancelAnimationFrame(cuadro)
  }, [quieta])
  return <canvas ref={ref} width={160} height={90} className="estatica-lienzo" />
}

export function VistaEstilo({ estilo, quieta = false }) {
  switch (estilo) {
    case 'estatica':
      return (
        <>
          <Estatica quieta={quieta} />
          <div className="screamer-texto estatica-texto">{t('SIN SEÑAL')}</div>
        </>
      )
    case 'ojos':
      return (
        <div className="ojos">
          <i />
          <i />
          <span>te vi.</span>
        </div>
      )
    case 'alarma':
      return (
        <>
          <div className="franjas" />
          <div className="screamer-texto alarma-texto">{t('¡DESPIERTA!')}</div>
        </>
      )
    case 'glitch':
      return (
        <div className="screamer-texto glitch-texto" data-texto={t('VUELVE A ESTUDIAR')}>
          {t('VUELVE A ESTUDIAR')}
        </div>
      )
    default:
      return <div className="susto">!!!</div>
  }
}

// Ocupa toda la ventana. Python además la pone a pantalla completa y encima de todo.
// - estilo: cómo se ve y su sonido de fábrica.
// - sonido: tu audio (si lo subiste); suena en lugar del sonido del estilo.
// - video: un video; si trae sonido (video_con_audio), se calla todo lo demás.
// - prueba: vista previa desde la tienda (se cierra cuando quieras y no avisa a Python).
export default function Screamer({ estilo = 'clasico', video, sonido, video_con_audio = true, volumen = 0.8, prueba = false, alTerminar }) {
  const ref = useRef(null)
  const [puedeCerrar, setPuedeCerrar] = useState(prueba)
  const [falloVideo, setFalloVideo] = useState(false)
  const conVideo = video && !falloVideo
  const vol = Math.min(1, Math.max(0, volumen))
  const callar = useRef([])
  const terminado = useRef(false)

  function terminar() {
    if (terminado.current) return
    terminado.current = true
    callar.current.forEach((f) => f())
    if (!prueba) enviar('/api/screamer/terminado').catch(() => {})
    alTerminar()
  }

  // Suena tu audio o, si no hay (o no se puede), el sonido del estilo.
  function sonarAudio() {
    if (sonido) {
      const audio = new Audio(sonido)
      audio.volume = vol
      audio.onended = () => !video && terminar()
      audio.play().catch(() => callar.current.push(sonarEstilo(estilo, vol)))
      callar.current.push(() => audio.pause())
    } else {
      callar.current.push(sonarEstilo(estilo, vol))
    }
  }

  useEffect(() => {
    const relojes = [setTimeout(() => setPuedeCerrar(true), 3000)]
    if (video && ref.current) {
      ref.current.volume = vol
      ref.current.muted = !video_con_audio // sin sonido propio, el video va callado
      ref.current.play().catch(() => setFalloVideo(true))
      if (!video_con_audio) sonarAudio()
    } else {
      sonarAudio()
      // Sin video: dura lo que tu audio (hasta 15 s) o 3.5 s con el sonido del estilo.
      relojes.push(setTimeout(terminar, sonido ? 15000 : 3500))
    }
    const tecla = (e) => prueba && e.key === 'Escape' && terminar()
    window.addEventListener('keydown', tecla)
    return () => {
      relojes.forEach(clearTimeout)
      window.removeEventListener('keydown', tecla)
      callar.current.forEach((f) => f())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Si el video no se pudo reproducir, sale el estilo con su sonido.
  useEffect(() => {
    if (!falloVideo) return
    if (video_con_audio) sonarAudio()
    const t = setTimeout(terminar, 3500)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [falloVideo])

  return (
    <div className={`screamer estilo-${conVideo ? 'video' : estilo}`} data-testid="screamer">
      {conVideo ? (
        <video ref={ref} src={video} playsInline onEnded={terminar} onError={() => setFalloVideo(true)} />
      ) : (
        <VistaEstilo estilo={estilo} />
      )}
      {prueba && <span className="screamer-prueba">{t('Vista previa')}</span>}
      {puedeCerrar && (
        <button className="cerrar-screamer" onClick={terminar}>
          {t('Cerrar')}
        </button>
      )}
    </div>
  )
}
