// Alarma del Pomodoro: suena al terminar un bloque de enfoque y al terminar un descanso.
// Se elige en Ajustes → Pomodoro (sonido, volumen y cuántas veces se repite) y se
// guarda en localStorage. Igual que los demás sonidos, se genera con el sintetizador.
import { contextoAudio, estaSilenciado } from './sonido.js'

export const SONIDOS_ALARMA = {
  digital: 'Digital',
  campana: 'Campana',
  madera: 'Madera',
  pajaro: 'Pájaro',
  ninguna: 'Sin alarma',
}

const DE_FABRICA = { sonido: 'digital', volumen: 50, repetir: 2 }

export function leerAlarma() {
  try {
    return { ...DE_FABRICA, ...JSON.parse(localStorage.getItem('alarma') || '{}') }
  } catch {
    return { ...DE_FABRICA }
  }
}

export function guardarAlarma(cambios) {
  const nueva = { ...leerAlarma(), ...cambios }
  localStorage.setItem('alarma', JSON.stringify(nueva))
  return nueva
}

// Un tono con ataque suave y caída; "armonicos" da el color (campana, madera...).
function tono(ctx, destino, { frec, a = frec, inicio, dur, tipo = 'sine', vol = 0.3, armonicos = [[1, 1]] }) {
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, inicio)
  g.gain.exponentialRampToValueAtTime(vol, inicio + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, inicio + dur)
  g.connect(destino)
  for (const [mult, nivel] of armonicos) {
    const osc = ctx.createOscillator()
    const gg = ctx.createGain()
    gg.gain.value = nivel
    osc.type = tipo
    osc.frequency.setValueAtTime(frec * mult, inicio)
    if (a !== frec) osc.frequency.exponentialRampToValueAtTime(a * mult, inicio + dur * 0.8)
    osc.connect(gg).connect(g)
    osc.start(inicio)
    osc.stop(inicio + dur + 0.05)
  }
}

// Cada sonido dibuja una "vuelta" a partir de t y dice cuánto dura.
const VUELTAS = {
  digital(ctx, d, t) {
    for (let i = 0; i < 4; i++) tono(ctx, d, { frec: 1760, inicio: t + i * 0.16, dur: 0.09, tipo: 'square', vol: 0.08 })
    return 0.9
  },
  campana(ctx, d, t) {
    tono(ctx, d, { frec: 880, inicio: t, dur: 1.6, vol: 0.3, armonicos: [[1, 1], [2.76, 0.3], [5.4, 0.12]] })
    tono(ctx, d, { frec: 1320, inicio: t + 0.35, dur: 1.4, vol: 0.2, armonicos: [[1, 1], [2.76, 0.25]] })
    return 1.8
  },
  madera(ctx, d, t) {
    ;[0, 0.14, 0.42, 0.56].forEach((r, i) =>
      tono(ctx, d, { frec: i % 2 ? 660 : 520, inicio: t + r, dur: 0.12, tipo: 'triangle', vol: 0.35, armonicos: [[1, 1], [3.1, 0.2]] }),
    )
    return 0.95
  },
  pajaro(ctx, d, t) {
    ;[0, 0.18, 0.5].forEach((r) => tono(ctx, d, { frec: 2200, a: 3400, inicio: t + r, dur: 0.12, vol: 0.12 }))
    return 0.9
  },
}

// Suena la alarma (o la de prueba en Ajustes, con valores sin guardar).
export function sonarAlarma(config = leerAlarma()) {
  const vuelta = VUELTAS[config.sonido]
  if (!vuelta || estaSilenciado() || config.volumen <= 0) return
  let ctx
  try {
    ctx = contextoAudio()
  } catch {
    return
  }
  if (!ctx) return
  const volumen = ctx.createGain()
  volumen.gain.value = Math.min(1, Math.max(0, config.volumen / 100))
  volumen.connect(ctx.destination)
  let t = ctx.currentTime + 0.05
  for (let i = 0; i < Math.max(1, Math.min(5, config.repetir)); i++) t += vuelta(ctx, volumen, t) + 0.25
}
