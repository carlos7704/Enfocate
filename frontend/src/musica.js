// Música tranquila opcional, generada en vivo con el sintetizador del navegador
// (no hay archivos de audio). Una sola canción suave en bucle (estilo lo-fi):
// en el menú suena normal y, al ponerte a estudiar, se ralentiza poco a poco y
// pasa por un filtro pasa-bajos (Low-Pass Filter) que la deja más apagada y lejana.
import { alCambiarSilencio, contextoAudio, estaSilenciado } from './sonido.js'

const NOTA = (n) => 440 * Math.pow(2, (n - 69) / 12) // número MIDI -> Hz

// Acordes con séptima (uno por compás), un arpegio lento de 8 pasos y una melodía escasa.
const CANCION = {
  bpm: 76,
  acordes: [
    [53, 57, 60, 64], // Fa maj7
    [52, 55, 59, 62], // Mi m7
    [50, 53, 57, 60], // Re m7
    [48, 52, 55, 59], // Do maj7
  ],
  arpegio: [0, 2, 1, 3, null, 2, 1, null],
  bajo: [0, null, null, null, null, null, 0, null],
  melodia: [72, null, null, null, 69, null, null, null, 71, null, null, 67, null, null, null, null,
    69, null, null, null, 65, null, 67, null, 64, null, null, null, null, null, null, null],
}

// Cómo suena en cada lugar: tempo relativo y frecuencia de corte del filtro.
// Al estudiar el cambio es claro: más lenta, más baja y muy apagada.
const NORMAL = { ritmo: 1, corte: 6000, nivel: 1 }
const ESTUDIO = { ritmo: 0.6, corte: 550, nivel: 0.55 }
// Descanso del Pomodoro: el filtro se abre y la música suena clara y relajada.
const DESCANSO = { ritmo: 0.85, corte: 4000, nivel: 0.85 }

// La música viene encendida por defecto (una sola vez se enciende aunque antes estuviera apagada).
if (!localStorage.getItem('musica_v2')) {
  localStorage.setItem('musica_v2', '1')
  localStorage.setItem('musica_modo', 'siempre')
}
let modo = localStorage.getItem('musica_modo') || 'siempre' // apagada | sesion | siempre
let volumen = Number(localStorage.getItem('musica_volumen') ?? 0.5)
let escenaActual = 'menu'
let sonando = false
let salida = null
let filtro = null
let nivel = null // baja el volumen al estudiar
let ritmo = 1 // se acerca poco a poco a destino.ritmo
let destino = NORMAL
let temporizador = null
let paso = 0
let siguienteTiempo = 0

// Una nota con ataque y caída suaves (nada de golpes).
function tocar(frecuencia, cuando, dur, tipo, vol, ataque = 0.04) {
  const ctx = contextoAudio()
  const osc = ctx.createOscillator()
  const g = ctx.createGain()
  osc.type = tipo
  osc.frequency.setValueAtTime(frecuencia, cuando)
  g.gain.setValueAtTime(0.0001, cuando)
  g.gain.linearRampToValueAtTime(vol, cuando + ataque)
  g.gain.exponentialRampToValueAtTime(0.0001, cuando + dur)
  osc.connect(g).connect(filtro)
  osc.start(cuando)
  osc.stop(cuando + dur + 0.05)
}

function programar() {
  const ctx = contextoAudio()
  const c = CANCION
  while (siguienteTiempo < ctx.currentTime + 0.3) {
    ritmo += (destino.ritmo - ritmo) * 0.06 // el tempo cambia despacio, sin saltos
    const duracionPaso = 60 / (c.bpm * ritmo) / 2 // corcheas
    const compas = Math.floor(paso / 8) % c.acordes.length
    const i = paso % 8
    const acorde = c.acordes[compas]
    if (i === 0) {
      // colchón suave del acorde completo
      for (const n of acorde) tocar(NOTA(n), siguienteTiempo, duracionPaso * 8, 'sine', 0.018, 0.6)
    }
    const a = c.arpegio[i]
    if (a !== null) tocar(NOTA(acorde[a] + 12), siguienteTiempo, duracionPaso * 2.5, 'triangle', 0.03, 0.02)
    if (c.bajo[i] !== null) tocar(NOTA(acorde[0] - 12), siguienteTiempo, duracionPaso * 3, 'sine', 0.11, 0.03)
    const m = c.melodia[paso % c.melodia.length]
    if (m) tocar(NOTA(m), siguienteTiempo, duracionPaso * 3.5, 'sine', 0.035, 0.05)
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
    const f = filtro
    const n = nivel
    s.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.3)
    setTimeout(() => {
      s.disconnect()
      f.disconnect()
      n.disconnect()
    }, 2500)
  }
  salida = null
  filtro = null
  nivel = null
  sonando = false
}

function empezar() {
  const ctx = contextoAudio()
  if (!ctx) return
  detener()
  // notas -> filtro pasa-bajos -> (eco suave) -> volumen -> bocinas
  filtro = ctx.createBiquadFilter()
  filtro.type = 'lowpass'
  filtro.Q.value = 1.1 // un poco de resonancia para que el filtro se note
  filtro.frequency.value = destino.corte
  nivel = ctx.createGain()
  nivel.gain.value = destino.nivel
  salida = ctx.createGain()
  salida.gain.setValueAtTime(0.0001, ctx.currentTime)
  salida.gain.setTargetAtTime(volumen, ctx.currentTime, 0.4) // entra despacio
  const eco = ctx.createDelay(1)
  eco.delayTime.value = 0.38
  const retorno = ctx.createGain()
  retorno.gain.value = 0.28
  filtro.connect(salida)
  filtro.connect(eco).connect(retorno).connect(eco)
  retorno.connect(salida)
  salida.connect(nivel).connect(ctx.destination)
  sonando = true
  ritmo = destino.ritmo
  paso = 0
  siguienteTiempo = ctx.currentTime + 0.1
  programar()
  temporizador = setInterval(programar, 100)
}

// ¿Debe sonar música en esta pantalla?
function debeSonar(escena) {
  if (apartada || modo === 'apagada' || estaSilenciado()) return false
  if (escena === 'distraido' || escena === 'pausa' || escena === 'susto') return false
  return escena === 'sesion' || escena.startsWith('descanso') || modo === 'siempre'
}

function actualizar() {
  // descanso_fin = último minuto del descanso: se vuelve a cerrar el filtro como aviso.
  destino =
    escenaActual === 'sesion' || escenaActual === 'descanso_fin'
      ? ESTUDIO
      : escenaActual === 'descanso'
        ? DESCANSO
        : NORMAL
  if (filtro) {
    const t = contextoAudio().currentTime
    const lento = escenaActual === 'descanso_fin' ? 15 : 1.2 // ~45 s en el último minuto del descanso; si no, ~3 s
    filtro.frequency.setTargetAtTime(destino.corte, t, lento)
    nivel.gain.setTargetAtTime(destino.nivel, t, lento)
  }
  const quiero = debeSonar(escenaActual)
  if (quiero === sonando) return
  if (quiero) empezar()
  else detener()
}

// Otra música (las historias de la semana) pide que esta se calle un rato.
let apartada = false
export function apartarMusica(si) {
  apartada = si
  actualizar()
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
