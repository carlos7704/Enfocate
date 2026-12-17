// Música y sonidos de «Tu semana en historias», generados en vivo con el
// sintetizador del navegador (sin archivos). Un tema alegre propio que va
// creciendo lámina a lámina: empieza con el colchón y el arpegio, luego entran
// el bombo y el bajo, después la percusión y al final la melodía con el filtro
// abierto. Cada cosa que aparece en la lámina (el número que rueda, las barras,
// los logros) suena afinada con el acorde que está sonando.
import { alCambiarSilencio, contextoAudio, estaSilenciado } from './sonido.js'
import { apartarMusica, volumenMusica } from './musica.js'

const NOTA = (n) => 440 * Math.pow(2, (n - 69) / 12) // número MIDI -> Hz
const BPM = 104
const PASO = 60 / BPM / 4 // semicorcheas

// Fa maj7 · Sol6 · Mi m7 · La m7: luminoso y con ganas de seguir.
const ACORDES = [
  [53, 57, 60, 64],
  [55, 59, 62, 64],
  [52, 55, 59, 62],
  [57, 60, 64, 67],
]
const ARPEGIO = [0, 1, 2, 3, 2, 1, 2, 3]
// Melodía de 2 compases (32 semicorcheas), una nota cada tanto para que respire.
const MELODIA = [
  76, null, null, null, null, null, 74, null, 72, null, null, null, 74, null, null, null,
  79, null, null, null, null, null, 76, null, 74, null, 72, null, null, null, null, null,
]

let ctx = null
let maestro = null // volumen general (y el botón de silenciar)
let filtro = null // se abre conforme avanzan las láminas
let pausa = null // baja un poco al mantener presionado
let ruido = null
let reloj = null
let paso = 0
let siguiente = 0
let intensidad = 0
let activa = false

export function musicaHistoriasEncendida() {
  return localStorage.getItem('historias_musica') !== '0'
}

export function fijarMusicaHistorias(si) {
  localStorage.setItem('historias_musica', si ? '1' : '0')
  if (maestro) maestro.gain.setTargetAtTime(nivelMaestro(), ctx.currentTime, 0.15)
}

function nivelMaestro() {
  if (estaSilenciado() || !musicaHistoriasEncendida()) return 0.0001
  // Sigue el volumen de la música de la app, pero nunca tan bajo que no se oiga.
  return (0.25 + 0.75 * volumenMusica()) * 1.8
}

function bufferRuido() {
  if (ruido) return ruido
  const n = Math.floor(ctx.sampleRate * 0.5)
  ruido = ctx.createBuffer(1, n, ctx.sampleRate)
  const d = ruido.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
  return ruido
}

// Nota con ataque suave y caída exponencial; "brillo" suma una octava bajita (campanita).
function tono(frec, cuando, dur, { tipo = 'sine', vol = 0.05, ataque = 0.008, a = frec, brillo = 0, destino = filtro } = {}) {
  if (!ctx || !destino) return
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, cuando)
  g.gain.exponentialRampToValueAtTime(vol, cuando + ataque)
  g.gain.exponentialRampToValueAtTime(0.0001, cuando + dur)
  g.connect(destino)
  const voces = brillo ? [[1, 1], [2, brillo]] : [[1, 1]]
  for (const [m, nv] of voces) {
    const o = ctx.createOscillator()
    const gv = ctx.createGain()
    gv.gain.value = nv
    o.type = tipo
    o.frequency.setValueAtTime(frec * m, cuando)
    if (a !== frec) o.frequency.exponentialRampToValueAtTime(a * m, cuando + dur)
    o.connect(gv).connect(g)
    o.start(cuando)
    o.stop(cuando + dur + 0.05)
  }
}

function golpeRuido(cuando, dur, { tipo = 'highpass', frec = 7000, a = frec, q = 0.7, vol = 0.02, destino = filtro } = {}) {
  if (!ctx || !destino) return
  const f = ctx.createBufferSource()
  f.buffer = bufferRuido()
  const bq = ctx.createBiquadFilter()
  bq.type = tipo
  bq.Q.value = q
  bq.frequency.setValueAtTime(frec, cuando)
  if (a !== frec) bq.frequency.exponentialRampToValueAtTime(a, cuando + dur)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, cuando)
  g.gain.exponentialRampToValueAtTime(vol, cuando + Math.min(0.01, dur / 3))
  g.gain.exponentialRampToValueAtTime(0.0001, cuando + dur)
  f.connect(bq).connect(g).connect(destino)
  f.start(cuando)
  f.stop(cuando + dur + 0.02)
}

const bombo = (t) => tono(130, t, 0.32, { vol: 0.2, a: 45, ataque: 0.004 })
const palmada = (t) => golpeRuido(t, 0.16, { tipo: 'bandpass', frec: 1800, q: 0.9, vol: 0.05 })
const platillo = (t, vol = 0.012) => golpeRuido(t, 0.05, { vol })

function programar() {
  while (siguiente < ctx.currentTime + 0.25) {
    const s = paso % 16
    const compas = Math.floor(paso / 16) % ACORDES.length
    const acorde = ACORDES[compas]
    const t = siguiente
    if (s === 0) for (const n of acorde) tono(NOTA(n), t, PASO * 16, { vol: 0.02, ataque: 0.5 })
    if (s % 2 === 0) tono(NOTA(acorde[ARPEGIO[(s / 2) % 8]] + 12), t, PASO * 2.2, { tipo: 'triangle', vol: 0.04 })
    if (intensidad >= 1) {
      if (s === 0 || s === 8 || s === 10) bombo(t)
      if (s === 0 || s === 3 || s === 8 || s === 11) tono(NOTA(acorde[0] - 12), t, PASO * 2.5, { vol: 0.09, ataque: 0.01 })
      if (s === 14) tono(NOTA(acorde[0]), t, PASO * 1.5, { vol: 0.05 })
    }
    if (intensidad >= 2) {
      if (s === 4 || s === 12) palmada(t)
      if (s % 4 === 2) platillo(t)
      else if (intensidad >= 3 && s % 2 === 1) platillo(t, 0.006)
    }
    if (intensidad >= 3) {
      const m = MELODIA[paso % MELODIA.length]
      if (m) tono(NOTA(m), t, PASO * 5, { vol: 0.03, brillo: 0.25, ataque: 0.01 })
    }
    siguiente += PASO
    paso++
  }
}

// Acorde que suena ahora (para afinar los efectos con la música).
function acordeActual() {
  return ACORDES[Math.floor(paso / 16) % ACORDES.length]
}

export function empezarHistorias() {
  ctx = contextoAudio()
  if (!ctx || activa) return
  activa = true
  apartarMusica(true) // la música de la app se calla mientras ves las historias
  maestro = ctx.createGain()
  maestro.gain.setValueAtTime(0.0001, ctx.currentTime)
  maestro.gain.setTargetAtTime(nivelMaestro(), ctx.currentTime, 0.4)
  pausa = ctx.createGain()
  filtro = ctx.createBiquadFilter()
  filtro.type = 'lowpass'
  filtro.Q.value = 0.9
  filtro.frequency.value = 1400
  const eco = ctx.createDelay(1)
  eco.delayTime.value = PASO * 3
  const retorno = ctx.createGain()
  retorno.gain.value = 0.22
  const compresor = ctx.createDynamicsCompressor()
  compresor.threshold.value = -20
  compresor.ratio.value = 3
  filtro.connect(pausa)
  filtro.connect(eco).connect(retorno).connect(eco)
  retorno.connect(pausa)
  pausa.connect(compresor).connect(maestro).connect(ctx.destination)
  paso = 0
  intensidad = 0
  siguiente = ctx.currentTime + 0.12
  programar()
  reloj = setInterval(programar, 50)
}

export function detenerHistorias() {
  if (!activa) return
  activa = false
  clearInterval(reloj)
  const m = maestro
  m.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.25)
  setTimeout(() => m.disconnect(), 1500)
  maestro = filtro = pausa = null
  apartarMusica(false)
}

// Cada lámina sube un poco la energía y abre el filtro; la última, a tope.
export function laminaHistorias(i, total) {
  if (!activa) return
  const final = i === total - 1
  intensidad = final ? 3 : Math.min(3, i)
  const corte = final ? 9000 : 1400 + (i / Math.max(1, total - 1)) * 6000
  filtro.frequency.setTargetAtTime(corte, ctx.currentTime, 0.35)
  const t = ctx.currentTime
  // Cambio de lámina: soplido que sube y una campanita del acorde.
  golpeRuido(t, 0.28, { tipo: 'bandpass', frec: 500, a: 3500, q: 1.1, vol: 0.05, destino: pausa })
  tono(NOTA(acordeActual()[3] + 24), t + 0.04, 0.35, { vol: 0.02, brillo: 0.3, destino: pausa })
  if (final) {
    // Fanfarria: arpegio que sube hasta la octava y un golpe grave.
    const a = acordeActual()
    ;[0, 1, 2, 3].forEach((k, j) => tono(NOTA(a[k] + 12), t + 0.1 + j * 0.08, 0.6, { vol: 0.035, brillo: 0.3, destino: pausa }))
    tono(NOTA(a[0] + 24), t + 0.42, 1.2, { vol: 0.035, brillo: 0.4, destino: pausa })
    bombo(t + 0.1)
  }
}

export function pausarHistorias(si) {
  if (!activa) return
  pausa.gain.setTargetAtTime(si ? 0.45 : 1, ctx.currentTime, 0.12)
}

// El número grande rueda: tics que suben de tono y una campana al llegar.
export function rodarHistorias(duracionMs) {
  if (!activa) return
  const t = ctx.currentTime
  const dur = duracionMs / 1000
  const n = dur > 0 ? Math.max(6, Math.round(dur / 0.07)) : 0
  for (let k = 0; k < n; k++) {
    const p = k / n
    const cuando = t + dur * (1 - Math.pow(1 - p, 2)) // se frenan como el rodillo
    tono(900 + p * 900, cuando, 0.03, { tipo: 'triangle', vol: 0.012, destino: pausa })
  }
  const a = acordeActual()
  tono(NOTA(a[0] + 24), t + dur, 0.7, { vol: 0.04, brillo: 0.35, destino: pausa })
  tono(NOTA(a[2] + 24), t + dur + 0.06, 0.6, { vol: 0.03, brillo: 0.3, destino: pausa })
  golpeRuido(t + dur, 0.3, { frec: 6000, vol: 0.015, destino: pausa })
}

// Las barras de los días crecen una tras otra, cada una una nota más arriba.
export function barrasHistorias(valores, retraso, separacion) {
  if (!activa) return
  const escala = [0, 2, 4, 7, 9, 12, 14] // pentatónica: siempre suena bonito
  const base = acordeActual()[0] + 12
  valores.forEach((v, k) => {
    const cuando = ctx.currentTime + retraso + k * separacion
    if (v) tono(NOTA(base + escala[k]), cuando, 0.25, { tipo: 'triangle', vol: 0.03, brillo: 0.2, destino: pausa })
    else tono(NOTA(base + escala[k] - 12), cuando, 0.08, { tipo: 'triangle', vol: 0.012, destino: pausa })
  })
}

// Cada logro que aparece suena como una campanita brillante.
export function logrosHistorias(n, retraso, separacion) {
  if (!activa) return
  const a = acordeActual()
  for (let k = 0; k < n; k++) {
    const cuando = ctx.currentTime + retraso + k * separacion
    tono(NOTA(a[k % 4] + 24), cuando, 0.4, { vol: 0.03, brillo: 0.4, destino: pausa })
    golpeRuido(cuando, 0.12, { frec: 8000, vol: 0.01, destino: pausa })
  }
}

alCambiarSilencio(() => {
  if (maestro) maestro.gain.setTargetAtTime(nivelMaestro(), ctx.currentTime, 0.1)
})
