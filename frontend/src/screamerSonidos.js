// Sonidos de los estilos de screamer, hechos con el sintetizador del navegador
// (no hay archivos). Cada función devuelve otra para callarlo antes de tiempo.
// Van directo a los parlantes (sin el filtro suave de los efectos) y no hacen caso
// del botón de silencio: el screamer siempre suena, al volumen que elegiste.
import { contextoAudio } from './sonido.js'

const DURACION = 2.6 // segundos

function ruidoBlanco(ctx, segundos) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * segundos), ctx.sampleRate)
  const datos = buffer.getChannelData(0)
  for (let i = 0; i < datos.length; i++) datos[i] = Math.random() * 2 - 1
  const fuente = ctx.createBufferSource()
  fuente.buffer = buffer
  return fuente
}

function salidaCon(ctx, volumen, multiplicador) {
  const g = ctx.createGain()
  g.gain.value = Math.min(1, Math.max(0, volumen)) * multiplicador
  g.connect(ctx.destination)
  return g
}

const SONIDOS = {
  // Chillido que sube (el de siempre).
  clasico(ctx, volumen, t) {
    const osc = ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(220, t)
    osc.frequency.exponentialRampToValueAtTime(1400, t + 0.4)
    osc.connect(salidaCon(ctx, volumen, 0.6))
    osc.start(t)
    osc.stop(t + 1.2)
    return [osc]
  },
  // Tele sin señal: ruido que se abre y se cierra.
  estatica(ctx, volumen, t) {
    const ruido = ruidoBlanco(ctx, DURACION)
    const filtro = ctx.createBiquadFilter()
    filtro.type = 'bandpass'
    filtro.Q.value = 0.7
    filtro.frequency.setValueAtTime(800, t)
    filtro.frequency.linearRampToValueAtTime(4000, t + DURACION)
    ruido.connect(filtro).connect(salidaCon(ctx, volumen, 0.9))
    ruido.start(t)
    return [ruido]
  },
  // Gruñido grave que tiembla y termina en un golpe.
  ojos(ctx, volumen, t) {
    const salida = salidaCon(ctx, volumen, 0.8)
    const filtro = ctx.createBiquadFilter()
    filtro.type = 'lowpass'
    filtro.frequency.value = 500
    const temblor = ctx.createGain()
    const lfo = ctx.createOscillator()
    const lfoGanancia = ctx.createGain()
    lfo.frequency.value = 9
    lfoGanancia.gain.value = 0.5
    lfo.connect(lfoGanancia).connect(temblor.gain)
    filtro.connect(temblor).connect(salida)
    const oscs = [55, 58.5].map((f) => {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(f, t)
      o.frequency.linearRampToValueAtTime(f * 0.8, t + DURACION)
      o.connect(filtro)
      o.start(t)
      o.stop(t + DURACION)
      return o
    })
    lfo.start(t)
    lfo.stop(t + DURACION)
    const golpe = ruidoBlanco(ctx, 0.5)
    const gGolpe = ctx.createGain()
    gGolpe.gain.setValueAtTime(1, t + 1.6)
    gGolpe.gain.exponentialRampToValueAtTime(0.001, t + 2.1)
    golpe.connect(gGolpe).connect(salida)
    golpe.start(t + 1.6)
    return [...oscs, lfo, golpe]
  },
  // Sirena de dos tonos.
  alarma(ctx, volumen, t) {
    const osc = ctx.createOscillator()
    osc.type = 'square'
    for (let k = 0; k < DURACION / 0.25; k++) osc.frequency.setValueAtTime(k % 2 ? 660 : 920, t + k * 0.25)
    osc.connect(salidaCon(ctx, volumen, 0.35))
    osc.start(t)
    osc.stop(t + DURACION)
    return [osc]
  },
  // Pitidos rotos al azar.
  glitch(ctx, volumen, t) {
    const osc = ctx.createOscillator()
    osc.type = 'square'
    const g = ctx.createGain()
    for (let k = 0; k < DURACION / 0.06; k++) {
      const momento = t + k * 0.06
      osc.frequency.setValueAtTime(150 + Math.random() * 2200, momento)
      g.gain.setValueAtTime(Math.random() < 0.25 ? 0 : 1, momento)
    }
    osc.connect(g).connect(salidaCon(ctx, volumen, 0.35))
    osc.start(t)
    osc.stop(t + DURACION)
    return [osc]
  },
}

export function sonarEstilo(estilo, volumen = 0.8) {
  const ctx = contextoAudio()
  if (!ctx) return () => {}
  const crear = SONIDOS[estilo] || SONIDOS.clasico
  let nodos = []
  try {
    nodos = crear(ctx, volumen, ctx.currentTime + 0.02)
  } catch {
    /* sin audio */
  }
  return () =>
    nodos.forEach((n) => {
      try {
        n.stop()
      } catch {
        /* ya había parado */
      }
    })
}
