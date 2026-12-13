// Audio del navegador. Todo se genera con el sintetizador del navegador (no hay
// archivos de sonido), al estilo de las consolas viejas.
// Se "desbloquea" con el primer clic para que el screamer pueda sonar después.
let contexto = null
let silencio = localStorage.getItem('silencio') === '1'
let volumen = Number(localStorage.getItem('volumen_efectos') ?? 1)
const oyentes = new Set()

// Para que la música se entere cuando silencias todo.
export function alCambiarSilencio(funcion) {
  oyentes.add(funcion)
  return () => oyentes.delete(funcion)
}

export function contextoAudio() {
  if (!contexto) desbloquearAudio()
  return contexto
}

export function volumenEfectos() {
  return volumen
}

export function fijarVolumenEfectos(valor) {
  volumen = Math.min(1, Math.max(0, valor))
  localStorage.setItem('volumen_efectos', String(volumen))
}

export function desbloquearAudio() {
  try {
    contexto = contexto || new (window.AudioContext || window.webkitAudioContext)()
    if (contexto.state === 'suspended') contexto.resume()
  } catch {
    /* sin audio */
  }
}

export function estaSilenciado() {
  return silencio
}

export function fijarSilencio(valor) {
  silencio = valor
  localStorage.setItem('silencio', valor ? '1' : '0')
  oyentes.forEach((f) => f(valor))
}

// Una nota: forma de onda, frecuencia inicial y final, duración y volumen.
function nota({ tipo = 'square', de, a = de, dur = 0.08, vol = 0.08, retraso = 0 }) {
  if (!contexto || volumen <= 0) return
  vol *= volumen
  const t = contexto.currentTime + retraso
  const osc = contexto.createOscillator()
  const ganancia = contexto.createGain()
  osc.type = tipo
  osc.frequency.setValueAtTime(de, t)
  if (a !== de) osc.frequency.exponentialRampToValueAtTime(a, t + dur)
  ganancia.gain.setValueAtTime(vol, t)
  ganancia.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(ganancia).connect(contexto.destination)
  osc.start(t)
  osc.stop(t + dur + 0.02)
}

function arpegio(frecuencias, { paso = 0.07, ...resto } = {}) {
  frecuencias.forEach((f, i) => nota({ de: f, retraso: i * paso, ...resto }))
}

// Catálogo de efectos. Cada uno es corto para no cansar.
const EFECTOS = {
  hover: () => nota({ de: 1200, dur: 0.025, vol: 0.02 }),
  click: () => nota({ de: 520, a: 760, dur: 0.06, vol: 0.06 }),
  tab: () => arpegio([660, 990], { dur: 0.05, vol: 0.05, paso: 0.04 }),
  escribir: () => nota({ tipo: 'triangle', de: 1500, dur: 0.02, vol: 0.025 }),
  ok: () => arpegio([660, 880], { dur: 0.07, vol: 0.06, paso: 0.06 }),
  error: () => arpegio([220, 165], { tipo: 'sawtooth', dur: 0.1, vol: 0.06, paso: 0.09 }),
  moneda: () => arpegio([988, 1319], { dur: 0.08, vol: 0.06, paso: 0.07 }),
  compra: () => arpegio([523, 659, 784, 1047], { dur: 0.07, vol: 0.06, paso: 0.05 }),
  inicio: () => arpegio([392, 523, 659, 784, 1047], { dur: 0.09, vol: 0.07, paso: 0.07 }),
  pausa: () => arpegio([784, 523], { tipo: 'triangle', dur: 0.12, vol: 0.08, paso: 0.1 }),
  reanudar: () => arpegio([523, 784], { tipo: 'triangle', dur: 0.12, vol: 0.08, paso: 0.1 }),
  alerta: () => arpegio([880, 880], { tipo: 'square', dur: 0.06, vol: 0.05, paso: 0.12 }),
  strike: () => {
    nota({ tipo: 'sawtooth', de: 300, a: 60, dur: 0.45, vol: 0.12 })
    nota({ tipo: 'square', de: 150, a: 40, dur: 0.45, vol: 0.06 })
  },
  escudo: () => {
    nota({ tipo: 'triangle', de: 400, a: 1600, dur: 0.3, vol: 0.1 })
    arpegio([1319, 1568], { dur: 0.1, vol: 0.05, paso: 0.08, retraso: 0.25 })
  },
  combo: () => arpegio([659, 784, 988, 1319], { dur: 0.06, vol: 0.06, paso: 0.045 }),
  nivel: () => {
    arpegio([523, 659, 784, 1047, 784, 1047, 1319], { dur: 0.1, vol: 0.07, paso: 0.09 })
    nota({ tipo: 'triangle', de: 262, dur: 0.7, vol: 0.06, retraso: 0.1 })
  },
  victoria: () => {
    arpegio([523, 523, 523, 659, 784, 659, 784, 1047], { dur: 0.11, vol: 0.07, paso: 0.1 })
    nota({ tipo: 'triangle', de: 131, dur: 0.9, vol: 0.07, retraso: 0.4 })
  },
  logro: () => {
    arpegio([784, 988, 1175, 1568], { tipo: 'triangle', dur: 0.12, vol: 0.07, paso: 0.08 })
    arpegio([1568, 1976], { tipo: 'square', dur: 0.06, vol: 0.03, paso: 0.05, retraso: 0.35 })
  },
  hito: () => arpegio([523, 659, 784, 1047, 784, 1047], { dur: 0.07, vol: 0.06, paso: 0.06 }),
  pagina: () => arpegio([440, 660], { tipo: 'triangle', dur: 0.06, vol: 0.05, paso: 0.05 }),
  xp: () => nota({ tipo: 'triangle', de: 600, a: 1200, dur: 0.05, vol: 0.03 }),
  racha: () => {
    nota({ tipo: 'sawtooth', de: 120, a: 900, dur: 0.35, vol: 0.05 })
    arpegio([1047, 1319], { dur: 0.1, vol: 0.05, paso: 0.08, retraso: 0.3 })
  },
  derrota: () => arpegio([392, 370, 349, 330], { tipo: 'triangle', dur: 0.2, vol: 0.08, paso: 0.18 }),
}

export function sfx(nombre) {
  if (silencio) return
  if (!contexto) desbloquearAudio()
  try {
    EFECTOS[nombre]?.()
  } catch {
    /* sin audio */
  }
}

// Sonido de reserva cuando no hay videos de screamer. Suena aunque esté en silencio.
export function grito(volumen = 0.8) {
  if (!contexto) desbloquearAudio()
  if (!contexto) return
  const osc = contexto.createOscillator()
  const ganancia = contexto.createGain()
  osc.type = 'sawtooth'
  osc.frequency.setValueAtTime(220, contexto.currentTime)
  osc.frequency.exponentialRampToValueAtTime(1400, contexto.currentTime + 0.4)
  ganancia.gain.value = Math.min(1, Math.max(0, volumen)) * 0.6
  osc.connect(ganancia).connect(contexto.destination)
  osc.start()
  osc.stop(contexto.currentTime + 1.2)
}
