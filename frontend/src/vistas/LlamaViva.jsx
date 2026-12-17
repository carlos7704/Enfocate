import { useEffect, useRef } from 'react'
import { nivel, sinMovimiento } from '../apariencia.js'

// Racha viva: una llama de pixel art dibujada en vivo. Entre más días llevas,
// más grande es y más se agita. Si la racha está en peligro, se pone opaca y
// tiembla. Se dibuja a ~20 cuadros por segundo (se ve pixel y cuesta poco).
const W = 16
const H = 20
const CONTORNO = '#0a1215'
const COLORES = { centro: '#fff2b0', medio: '#fdb53a', fuera: '#f08a2c', punta: '#f2574b' }
const APAGADOS = { centro: '#efdcae', medio: '#cf9a55', fuera: '#a8714a', punta: '#8a554c' }

// `centrada`: la llama crece desde el centro del lienzo (para la barra de arriba), no desde abajo.
export default function LlamaViva({ dias = 1, peligro = false, tamano = 30, centrada = false }) {
  const lienzo = useRef(null)
  const datos = useRef({ dias, peligro })
  datos.current = { dias, peligro }

  useEffect(() => {
    const c = lienzo.current
    const ctx = c?.getContext('2d')
    if (!ctx) return
    const quieto = sinMovimiento()
    let tam = null
    let apagado = datos.current.peligro ? 1 : 0
    let marco
    let ultimo = 0
    const px = new Array(W * H)

    function dibuja(ahora) {
      marco = requestAnimationFrame(dibuja)
      if (ahora - ultimo < (quieto ? 400 : 50)) return
      ultimo = ahora
      const { dias: d, peligro: p } = datos.current
      const meta = 0.72 + 0.28 * Math.min(d, 30) / 30
      tam = tam === null ? meta : tam + (meta - tam) * 0.12
      apagado += ((p ? 1 : 0) - apagado) * 0.12
      const mov = quieto ? 0 : nivel('cartas')
      const t = ahora / 1000
      const vel = 3 + Math.min(d, 30) / 6
      const alto = (H - 1) * tam * (1 - apagado * 0.12)
      const ancho = 7.2 * tam
      const sube = centrada ? Math.floor((H - 1 - alto) / 2) : 0
      px.fill(0)
      for (let y = 0; y < H; y++) {
        const fy = (H - 1 - sube - y) / alto
        if (fy < 0 || fy > 1) continue
        const w = ancho * Math.sin(Math.PI * (0.2 + 0.8 * fy)) * (1 + 0.13 * mov * Math.sin(t * vel * 2.3 + y * 0.9))
        const ladeo = Math.sin(t * vel + y * 0.4) * fy * 1.6 * tam * mov
        for (let x = 0; x < W; x++) {
          const dist = Math.abs(x + 0.5 - W / 2 - ladeo) / Math.max(w, 0.6)
          if (dist > 1) continue
          const tono = apagado > 0.5 ? APAGADOS : COLORES
          px[y * W + x] = dist < 0.4 && fy < 0.6 ? tono.centro : dist < 0.72 && fy < 0.85 ? tono.medio : fy > 0.8 ? tono.punta : tono.fuera
        }
      }
      ctx.clearRect(0, 0, W, H)
      for (let i = 0; i < px.length; i++) {
        if (px[i]) continue
        const x = i % W
        const y = (i / W) | 0
        const lleno = (a, b) => a >= 0 && b >= 0 && a < W && b < H && px[b * W + a] && px[b * W + a] !== CONTORNO
        if (lleno(x + 1, y) || lleno(x - 1, y) || lleno(x, y + 1) || lleno(x, y - 1)) {
          ctx.fillStyle = CONTORNO
          ctx.fillRect(x, y, 1, 1)
        }
      }
      for (let i = 0; i < px.length; i++) {
        if (!px[i]) continue
        ctx.fillStyle = px[i]
        ctx.fillRect(i % W, (i / W) | 0, 1, 1)
      }
      c.style.transform = apagado > 0.3 && mov > 0 ? `translate(${((Math.random() - 0.5) * 2 * apagado).toFixed(2)}px, 0)` : ''
    }
    marco = requestAnimationFrame(dibuja)
    return () => cancelAnimationFrame(marco)
  }, [centrada])

  return (
    <canvas
      ref={lienzo}
      className={`llama-viva ${peligro ? 'en-peligro' : ''}`}
      width={W}
      height={H}
      style={{ width: (tamano * W) / H, height: tamano }}
      aria-hidden="true"
    />
  )
}
