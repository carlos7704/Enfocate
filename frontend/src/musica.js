// Música chiptune opcional, generada en vivo con el sintetizador del navegador
// (no hay archivos de audio). Dos canciones cortas en bucle: una tranquila para
// estudiar y otra para el menú.
import { alCambiarSilencio, contextoAudio, estaSilenciado } from './sonido.js'

const NOTA = (n) => 440 * Math.pow(2, (n - 69) / 12) // número MIDI -> Hz

// Cada canción: tempo, acordes (uno por compás) y un patrón de 8 pasos por compás.
const CANCIONES = {
  sesion: {
    bpm: 84,
    acordes: [
      [57, 60, 64], // La menor
      [53, 57, 60], // Fa
      [48, 52, 55], // Do
      [55, 59, 62], // Sol
    ],
    arpegio: [0, 1, 2, 1, 0, 1, 2, 1],
    bajo: [0, null, null, null, 0, null, 0, null],
    melodia: null,
  },
  menu: {
    bpm: 112,
    acordes: [
      [60, 64, 67],
      [57, 60, 64],
      [53, 57, 60],
      [55, 59, 62],
    ],
    arpegio: [0, 1, 2, 3, 2, 1, 0, 1],
    bajo: [0, null, 0, null, 0, null, 0, 0],
    melodia: [76, null, 79, null, 76, 74, 72, null, 69, null, 72, null, 74, null, 76, null,
      72, null, 76, null, 79, 81, 79, null, 74, null, 71, null, 74, 76, 74, null],
  },
}

let modo = localStorage.getItem('musica_modo') || 'apagada' // apagada | sesion | siempre
let volumen = Number(localStorage.getItem('musica_volumen') ?? 0.5)
let escenaActual = 'menu'
let sonando = null // nombre de la canción que suena
let salida = null
let temporizador = null
let paso = 0
let siguienteTiempo = 0

function tocar(frecuencia, cuando, dur, tipo, vol) {
  const ctx = contextoAudio()
  const osc = ctx.createOscillator()
  const g = ctx.createGain()
  osc.type = tipo
  osc.frequency.setValueAtTime(frecuencia, cuando)
  g.gain.setValueAtTime(0.0001, cuando)
  g.gain.exponentialRampToValueAtTime(vol, cuando + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, cuando + dur)
  osc.connect(g).connect(salida)
  osc.start(cuando)
  osc.stop(cuando + dur + 0.05)
}

function programar() {
  const ctx = contextoAudio()
  const c = CANCIONES[sonando]
  const duracionPaso = 60 / c.bpm / 2 // corcheas
  while (siguienteTiempo < ctx.currentTime + 0.25) {
    const compas = Math.floor(paso / 8) % c.acordes.length
    const i = paso % 8
    const acorde = c.acordes[compas]
    const notaArp = acorde[c.arpegio[i] % acorde.length] + (c.arpegio[i] >= acorde.length ? 12 : 0)
    tocar(NOTA(notaArp + 12), siguienteTiempo, duracionPaso * 0.9, 'square', 0.035)
    if (c.bajo[i] !== null) tocar(NOTA(acorde[0] - 12), siguienteTiempo, duracionPaso * 1.6, 'triangle', 0.12)
    if (c.melodia) {
      const m = c.melodia[paso % c.melodia.length]
      if (m) tocar(NOTA(m), siguienteTiempo, duracionPaso * 1.4, 'square', 0.03)
    }
    siguienteTiempo += duracionPaso
    paso++
  }
}

function detener() {
  clearInterval(temporizador)
  temporizador = null
  if (salida) {
    const ctx = contextoAudio()
    const s = salida
    s.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15)
    setTimeout(() => s.disconnect(), 800)
  }
  salida = null
  sonando = null
}

function empezar(cancion) {
  const ctx = contextoAudio()
  if (!ctx) return
  detener()
  salida = ctx.createGain()
  salida.gain.value = volumen
  salida.connect(ctx.destination)
  sonando = cancion
  paso = 0
  siguienteTiempo = ctx.currentTime + 0.1
  programar()
  temporizador = setInterval(programar, 100)
}

// Qué canción toca según la pantalla en la que estás.
function cancionPara(escena) {
  if (modo === 'apagada' || estaSilenciado()) return null
  if (escena === 'sesion') return 'sesion'
  if (escena === 'distraido' || escena === 'pausa' || escena === 'susto') return null
  return modo === 'siempre' ? 'menu' : null
}

function actualizar() {
  const quiero = cancionPara(escenaActual)
  if (quiero === sonando) return
  if (quiero) empezar(quiero)
  else detener()
}

export function musicaEscena(escena) {
  escenaActual = escena
  actualizar()
}

export function modoMusica() {
  return modo
}

export function fijarModoMusica(nuevo) {
  modo = nuevo
  localStorage.setItem('musica_modo', nuevo)
  actualizar()
}

export function volumenMusica() {
  return volumen
}

export function fijarVolumenMusica(valor) {
  volumen = Math.min(1, Math.max(0, valor))
  localStorage.setItem('musica_volumen', String(volumen))
  if (salida) salida.gain.setTargetAtTime(volumen, contextoAudio().currentTime, 0.05)
}

alCambiarSilencio(() => actualizar())
