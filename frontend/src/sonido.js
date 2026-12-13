// Audio del navegador. Todo se genera con el sintetizador del navegador (no hay
// archivos de sonido): tonos suaves tipo cristal y soplidos cortos.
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

// Todos los efectos pasan por un "bus" con filtro y compresor suave: así suenan
// redondos y a un volumen parejo, sin chillidos.
let bus = null
function salida() {
  if (bus) return bus
  const filtro = contexto.createBiquadFilter()
  filtro.type = 'lowpass'
  filtro.frequency.value = 5200
  const compresor = contexto.createDynamicsCompressor()
  compresor.threshold.value = -24
  compresor.ratio.value = 3
  filtro.connect(compresor).connect(contexto.destination)
  bus = filtro
  return bus
}

// Una nota suave: ataque corto (sin "clic") y caída exponencial.
// "brillo" agrega una octava arriba muy bajita para que suene como cristal.
function nota({ tipo = 'sine', de, a = de, dur = 0.08, vol = 0.05, retraso = 0, brillo = 0 }) {
  if (!contexto || volumen <= 0) return
  vol *= volumen
  const t = contexto.currentTime + retraso
  const ganancia = contexto.createGain()
  ganancia.gain.setValueAtTime(0.0001, t)
  ganancia.gain.exponentialRampToValueAtTime(vol, t + 0.006)
  ganancia.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  ganancia.connect(salida())
  const voces = brillo ? [[1, 1], [2, brillo]] : [[1, 1]]
  for (const [mult, nivel] of voces) {
    const osc = contexto.createOscillator()
    const g = contexto.createGain()
    g.gain.value = nivel
    osc.type = tipo
    osc.frequency.setValueAtTime(de * mult, t)
    if (a !== de) osc.frequency.exponentialRampToValueAtTime(a * mult, t + dur)
    osc.connect(g).connect(ganancia)
    osc.start(t)
    osc.stop(t + dur + 0.03)
  }
}

// Un soplido corto de ruido filtrado (para pasar de pantalla o deslizar).
function soplo({ dur = 0.18, vol = 0.03, de = 600, a = 2400, retraso = 0 }) {
  if (!contexto || volumen <= 0) return
  vol *= volumen
  const t = contexto.currentTime + retraso
  const muestras = Math.floor(contexto.sampleRate * dur)
  const buffer = contexto.createBuffer(1, muestras, contexto.sampleRate)
  const datos = buffer.getChannelData(0)
  for (let i = 0; i < muestras; i++) datos[i] = Math.random() * 2 - 1
  const fuente = contexto.createBufferSource()
  fuente.buffer = buffer
  const filtro = contexto.createBiquadFilter()
  filtro.type = 'bandpass'
  filtro.Q.value = 1.2
  filtro.frequency.setValueAtTime(de, t)
  filtro.frequency.exponentialRampToValueAtTime(a, t + dur)
  const ganancia = contexto.createGain()
  ganancia.gain.setValueAtTime(0.0001, t)
  ganancia.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35)
  ganancia.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  fuente.connect(filtro).connect(ganancia).connect(salida())
  fuente.start(t)
  fuente.stop(t + dur + 0.02)
}

function arpegio(frecuencias, { paso = 0.07, retraso = 0, ...resto } = {}) {
  frecuencias.forEach((f, i) => nota({ de: f, retraso: retraso + i * paso, ...resto }))
}

// Catálogo de efectos: suaves y cortos (tonos de seno y triángulo, nada de
// ondas cuadradas chillonas). Los importantes (strike, nivel, victoria) siguen
// notándose, pero sin lastimar el oído.
const EFECTOS = {
  hover: () => nota({ de: 1800, dur: 0.03, vol: 0.008 }),
  click: () => nota({ de: 700, a: 420, dur: 0.07, vol: 0.04, brillo: 0.15 }),
  tab: () => nota({ tipo: 'triangle', de: 880, a: 1100, dur: 0.07, vol: 0.025 }),
  escribir: () => nota({ de: 2400, dur: 0.015, vol: 0.006 }),
  ok: () => arpegio([784, 1175], { dur: 0.12, vol: 0.035, paso: 0.07, brillo: 0.2 }),
  error: () => arpegio([330, 247], { tipo: 'triangle', dur: 0.12, vol: 0.04, paso: 0.08 }),
  moneda: () => arpegio([1319, 1760], { dur: 0.09, vol: 0.025, paso: 0.05, brillo: 0.3 }),
  compra: () => arpegio([659, 880, 1109, 1319], { dur: 0.12, vol: 0.035, paso: 0.05, brillo: 0.25 }),
  inicio: () => {
    soplo({ dur: 0.35, vol: 0.025, de: 300, a: 3000 })
    arpegio([523, 659, 784, 1047], { dur: 0.16, vol: 0.035, paso: 0.07, retraso: 0.1, brillo: 0.2 })
  },
  pausa: () => arpegio([784, 587], { tipo: 'triangle', dur: 0.16, vol: 0.04, paso: 0.09 }),
  reanudar: () => arpegio([587, 784], { tipo: 'triangle', dur: 0.16, vol: 0.04, paso: 0.09 }),
  alerta: () => arpegio([988, 988], { dur: 0.08, vol: 0.03, paso: 0.13 }),
  strike: () => {
    nota({ de: 180, a: 55, dur: 0.45, vol: 0.12 })
    nota({ tipo: 'triangle', de: 420, a: 140, dur: 0.3, vol: 0.04 })
  },
  escudo: () => {
    nota({ tipo: 'triangle', de: 500, a: 1500, dur: 0.28, vol: 0.05 })
    arpegio([1568, 2093], { dur: 0.14, vol: 0.025, paso: 0.07, retraso: 0.22, brillo: 0.3 })
  },
  combo: () => arpegio([784, 988, 1175, 1568], { dur: 0.1, vol: 0.03, paso: 0.05, brillo: 0.2 }),
  nivel: () => {
    arpegio([523, 659, 784, 1047, 1319], { dur: 0.22, vol: 0.04, paso: 0.08, brillo: 0.25 })
    nota({ tipo: 'triangle', de: 262, dur: 0.9, vol: 0.035, retraso: 0.1 })
  },
  victoria: () => {
    arpegio([523, 659, 784, 1047, 1319], { dur: 0.25, vol: 0.04, paso: 0.09, brillo: 0.25 })
    nota({ tipo: 'triangle', de: 131, dur: 1, vol: 0.04, retraso: 0.3 })
  },
  logro: () => {
    arpegio([988, 1319, 1568, 1976], { dur: 0.2, vol: 0.03, paso: 0.07, brillo: 0.3 })
  },
  hito: () => arpegio([659, 880, 1319], { dur: 0.16, vol: 0.03, paso: 0.06, brillo: 0.25 }),
  pagina: () => soplo({ dur: 0.16, vol: 0.018, de: 900, a: 2600 }),
  xp: () => nota({ tipo: 'triangle', de: 700, a: 1400, dur: 0.08, vol: 0.02 }),
  racha: () => {
    soplo({ dur: 0.3, vol: 0.025, de: 200, a: 1800 })
    arpegio([1047, 1319], { dur: 0.16, vol: 0.03, paso: 0.08, retraso: 0.22, brillo: 0.25 })
  },
  derrota: () => arpegio([440, 392, 349], { tipo: 'triangle', dur: 0.3, vol: 0.04, paso: 0.2 }),
  // Nuevos: para lo que antes no sonaba.
  pantalla: () => soplo({ dur: 0.2, vol: 0.014, de: 500, a: 1800 }),
  carta: () => nota({ tipo: 'triangle', de: 1250, a: 1500, dur: 0.05, vol: 0.01 }),
  marcar: () => arpegio([1047, 1568], { dur: 0.1, vol: 0.035, paso: 0.05, brillo: 0.3 }),
  // Terminar un pendiente: "pop" grave + arpegio brillante que sube de tono con cada tarea seguida.
  tarea: (combo = 1) => {
    const sube = Math.pow(2, Math.min(combo - 1, 6) * 2 / 12) // +2 semitonos por tarea seguida
    nota({ tipo: 'triangle', de: 220, a: 440, dur: 0.09, vol: 0.05 })
    arpegio([523, 659, 784, 1047].map((f) => f * sube), { dur: 0.16, vol: 0.035, paso: 0.045, brillo: 0.3, retraso: 0.03 })
    nota({ de: 2093 * sube, dur: 0.35, vol: 0.012, retraso: 0.2, brillo: 0.4 })
    soplo({ dur: 0.22, vol: 0.012, de: 1500, a: 5000, retraso: 0.05 })
  },
  listaCompleta: () => {
    arpegio([523, 659, 784, 1047, 1319, 1568, 2093], { dur: 0.22, vol: 0.035, paso: 0.06, brillo: 0.3 })
    soplo({ dur: 0.5, vol: 0.016, de: 800, a: 4000, retraso: 0.1 })
  },
  desmarcar: () => nota({ tipo: 'triangle', de: 700, a: 500, dur: 0.08, vol: 0.025 }),
  deslizar: (tono = 0.5) => nota({ de: 500 + tono * 900, dur: 0.025, vol: 0.012 }),
  abrir: () => {
    soplo({ dur: 0.18, vol: 0.016, de: 400, a: 1600 })
    nota({ de: 660, a: 990, dur: 0.12, vol: 0.02, retraso: 0.05 })
  },
  cerrar: () => nota({ de: 880, a: 520, dur: 0.1, vol: 0.02 }),
  aviso: () => nota({ de: 1175, dur: 0.12, vol: 0.02, brillo: 0.3 }),
  golpe: () => nota({ tipo: 'triangle', de: 1400, a: 1800, dur: 0.04, vol: 0.012 }),
  borrar: () => nota({ tipo: 'triangle', de: 420, a: 260, dur: 0.1, vol: 0.03 }),
  mover: () => nota({ tipo: 'triangle', de: 900, dur: 0.04, vol: 0.015 }),
  enfoque: () => nota({ de: 1400, dur: 0.03, vol: 0.01 }),
  // Pantalla final: cada cosa que aparece suena.
  tic: (tono = 0) => nota({ tipo: 'triangle', de: 900 + tono * 700, dur: 0.03, vol: 0.014 }),
  repartir: (i = 0) => nota({ tipo: 'triangle', de: 1050 + i * 160, a: 1350 + i * 160, dur: 0.06, vol: 0.03 }),
  comparar: () => arpegio([880, 1175], { dur: 0.1, vol: 0.025, paso: 0.06, brillo: 0.2 }),
  distraccion: () => arpegio([587, 523], { tipo: 'triangle', dur: 0.12, vol: 0.025, paso: 0.09 }),
}

export function sfx(nombre, dato) {
  if (silencio) return
  if (!contexto) desbloquearAudio()
  try {
    EFECTOS[nombre]?.(dato)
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

// El navegador no deja sonar nada hasta que tocas algo: al primer clic o tecla
// se desbloquea el audio y la música (encendida por defecto) empieza sola.
for (const evento of ['pointerdown', 'keydown']) {
  window.addEventListener(evento, () => desbloquearAudio(), { capture: true })
}
