// Música lo-fi generada en vivo con el sintetizador del navegador (no hay archivos
// de audio). Como TODO sale de código, cada nota se puede ralentizar, desafinar y
// pasar por efectos mientras suena:
//   - En el menú la canción suena normal.
//   - Al ponerte a estudiar baja el tempo, el tono cae como una cinta que se frena
//     (slowed), el filtro pasa-bajos la apaga, crece la reverberación y la cinta
//     "tambalea" más (wow/flutter).
//   - En el descanso del Pomodoro se abre otra vez; en su último minuto se vuelve a cerrar.
//
// Una canción es un objeto sencillo (ver TEMAS): tempo, acordes, batería de 16 pasos,
// melodía de 16 corcheas e instrumentos. Para que no se sienta repetitiva, la canción
// tiene FORMA (intro, partes A y B, un respiro sin batería) y cada vuelta cambia algo:
// redobles al final de la vuelta, inversiones de acordes, melodía que improvisa
// alrededor de la tuya, contracanto, bajo que camina, notas fantasma, platillo
// abierto, pequeñas imperfecciones humanas y el "bombeo" de los acordes con el bombo.
// Los temas de fábrica se eligen gratis en Ajustes → Sonido; con «Tu música» (tienda) puedes
// armar las tuyas con el mismo formato.
import { alCambiarSilencio, contextoAudio, estaSilenciado } from './sonido.js'

const NOTA = (n) => 440 * Math.pow(2, (n - 69) / 12) // número MIDI -> Hz

export const NOMBRES_NOTAS = ['Do', 'Do#', 'Re', 'Mib', 'Mi', 'Fa', 'Fa#', 'Sol', 'Lab', 'La', 'Sib', 'Si']

// Tipos de acorde (intervalos en semitonos desde la raíz). Los de 9.ª van sin raíz,
// que es como suenan en el lo-fi: el bajo ya la toca.
export const TIPOS_ACORDE = {
  maj7: { nombre: 'maj7', notas: [0, 4, 7, 11] },
  m7: { nombre: 'm7', notas: [0, 3, 7, 10] },
  7: { nombre: '7', notas: [0, 4, 7, 10] },
  maj9: { nombre: 'maj9', notas: [4, 7, 11, 14] },
  m9: { nombre: 'm9', notas: [3, 7, 10, 14] },
  6: { nombre: '6', notas: [0, 4, 7, 9] },
  sus: { nombre: 'sus', notas: [0, 5, 7, 10] },
}

// Instrumentos (todos con osciladores).
export const INSTRUMENTOS = {
  rhodes: 'Piano eléctrico',
  piano: 'Piano suave',
  campanitas: 'Campanitas',
  colchon: 'Colchón',
  guitarra: 'Guitarra',
}

// Cómo se tocan los acordes dentro de un compás.
export const RITMOS_ACORDE = {
  largo: 'Largos',
  golpes: 'Golpecitos',
  arpegio: 'Arpegio',
}

const _ = null
const B = (s) => s.split('').map((c) => c === 'x') // "x...x..." -> [true, false, ...]

// Temas de fábrica: originales, todos gratis.
const TEMAS_BASE = [
  {
    id: 'lluvia',
    nombre: 'Tarde gris',
    bpm: 76,
    swing: 0.12,
    acordes: [{ raiz: 5, tipo: 'maj9' }, { raiz: 4, tipo: 'm7' }, { raiz: 2, tipo: 'm9' }, { raiz: 0, tipo: 'maj7' }],
    ritmo: 'largo',
    teclas: 'rhodes',
    voz: 'rhodes',
    tonalidad: 0,
    escala: 'mayor',
    melodia: [7, _, _, 6, _, _, 5, _, 4, _, _, _, 3, _, 4, _],
    bateria: { bombo: B('x......x..x.....'), caja: B('....x.......x...'), platillo: B('x.x.x.x.x.x.x.x.') },
    variacion: 0.6,
  },
  {
    id: 'cafe',
    nombre: 'Café de las tres',
    bpm: 84,
    swing: 0.18,
    acordes: [{ raiz: 2, tipo: 'm9' }, { raiz: 7, tipo: '7' }, { raiz: 0, tipo: 'maj9' }, { raiz: 9, tipo: 'm7' }],
    ritmo: 'golpes',
    teclas: 'piano',
    voz: 'rhodes',
    tonalidad: 0,
    escala: 'mayor',
    melodia: [4, _, 5, _, 7, _, _, _, 6, _, 5, _, 4, _, 2, _],
    bateria: { bombo: B('x.....x...x.....'), caja: B('....x.......x..x'), platillo: B('x.xxx.x.x.xxx.x.') },
    variacion: 0.6,
  },
  {
    id: 'medianoche',
    nombre: 'Medianoche',
    bpm: 68,
    swing: 0.08,
    acordes: [{ raiz: 9, tipo: 'm9' }, { raiz: 5, tipo: 'maj7' }, { raiz: 0, tipo: 'maj9' }, { raiz: 4, tipo: 'm7' }],
    ritmo: 'largo',
    teclas: 'colchon',
    voz: 'campanitas',
    tonalidad: 9,
    escala: 'menor',
    melodia: [5, _, _, _, 4, _, 3, _, _, _, 2, _, _, _, _, _],
    bateria: { bombo: B('x.........x.....'), caja: B('....x.......x...'), platillo: B('..x...x...x...x.') },
    variacion: 0.6,
  },
  {
    id: 'biblioteca',
    nombre: 'Biblioteca',
    bpm: 72,
    swing: 0.1,
    acordes: [{ raiz: 0, tipo: 'maj7' }, { raiz: 9, tipo: 'm7' }, { raiz: 5, tipo: 'maj7' }, { raiz: 7, tipo: '6' }],
    ritmo: 'arpegio',
    teclas: 'piano',
    voz: 'campanitas',
    tonalidad: 0,
    escala: 'mayor',
    melodia: [_, _, 7, _, _, _, 5, _, _, _, 6, _, _, _, 4, _],
    bateria: { bombo: B('x.......x.......'), caja: B('....x.......x...'), platillo: B('x...x...x...x...') },
    variacion: 0.6,
  },
  {
    id: 'atardecer',
    nombre: 'Atardecer',
    bpm: 88,
    swing: 0.15,
    acordes: [{ raiz: 7, tipo: 'maj7' }, { raiz: 6, tipo: 'm7' }, { raiz: 4, tipo: 'm9' }, { raiz: 2, tipo: 'sus' }],
    ritmo: 'golpes',
    teclas: 'guitarra',
    voz: 'piano',
    tonalidad: 7,
    escala: 'mayor',
    melodia: [2, _, 4, _, _, 5, _, 4, 2, _, _, _, 1, _, 2, _],
    bateria: { bombo: B('x..x....x.x.....'), caja: B('....x.......x...'), platillo: B('x.x.x.x.x.x.x.xx') },
    variacion: 0.6,
  },
]

// Las canciones se guardan sobre los 4 compases completos (64 semicorcheas), así
// la melodía y la batería se ven alineadas con la línea de tiempo. Las de antes
// (melodía de 16 corcheas en 2 compases y batería de 1 compás) se estiran solas.
export const PASOS = 64
export function normalizar(c) {
  let mel = c.melodia || []
  if (mel.length !== PASOS) {
    const corcheas = Array.from({ length: 32 }, (_, k) => mel[k % mel.length] ?? null)
    mel = Array.from({ length: PASOS }, (_, k) => (k % 2 === 0 ? corcheas[k / 2] : null))
  }
  const bateria = {}
  for (const pieza of ['bombo', 'caja', 'platillo']) {
    const fila = c.bateria?.[pieza] || []
    bateria[pieza] = fila.length === PASOS ? fila : Array.from({ length: PASOS }, (_, k) => !!fila[k % (fila.length || 1)])
  }
  return { ...c, melodia: mel.map((x) => (x === undefined ? null : x)), bateria }
}

export const TEMAS = TEMAS_BASE.map(normalizar)

// Una canción en blanco para empezar a componer (copia del primer tema).
export function cancionNueva() {
  const base = JSON.parse(JSON.stringify(TEMAS[0]))
  return { ...base, id: `propia_${Date.now().toString(36)}`, nombre: '' }
}

// ---------------------------------------------------------------- efectos por escena
// ritmo: tempo relativo · tono: centésimas de semitono (cinta que se frena)
// corte: filtro pasa-bajos (Hz) · eco: reverberación · tambaleo: wow/flutter en centésimas
// nivel: volumen relativo · bateria: cuánto se oye la batería
const NORMAL = { ritmo: 1, tono: 0, corte: 7000, eco: 0.22, tambaleo: 6, nivel: 1, bateria: 1 }
const ESTUDIO = { ritmo: 0.72, tono: -140, corte: 650, eco: 0.6, tambaleo: 16, nivel: 0.6, bateria: 0.55 }
const DESCANSO = { ritmo: 0.9, tono: -30, corte: 3800, eco: 0.35, tambaleo: 8, nivel: 0.85, bateria: 0.85 }

const REFUERZO = 1.5 // el lo-fi es suave: se sube un poco para que el 50 % se oiga bien

// ---------------------------------------------------------------- preferencias
// La música viene encendida por defecto (una sola vez se enciende aunque antes estuviera apagada).
if (!localStorage.getItem('musica_v2')) {
  localStorage.setItem('musica_v2', '1')
  localStorage.setItem('musica_modo', 'siempre')
}
let modo = localStorage.getItem('musica_modo') || 'siempre' // apagada | sesion | siempre
let volumen = Number(localStorage.getItem('musica_volumen') ?? 0.5)
let tema = localStorage.getItem('musica_tema') || 'lluvia' // id de un tema, 'azar' o el id de una propia
let propiasPermitidas = false // las pone App.jsx según la tienda

export function cancionesPropias() {
  try {
    return JSON.parse(localStorage.getItem('musica_propias') || '[]').map(normalizar)
  } catch {
    return []
  }
}

export function guardarCancionesPropias(lista) {
  localStorage.setItem('musica_propias', JSON.stringify(lista))
  // Si cambió la que está sonando, se oye el cambio al momento.
  if (sonando && !prueba && cancionActual && lista.some((c) => c.id === cancionActual.id)) reiniciar()
}

export function permitirMusicaPropia(si) {
  if (propiasPermitidas === !!si) return
  propiasPermitidas = !!si
  if (sonando && !prueba) reiniciar()
}

export function temaMusica() {
  return tema
}

export function fijarTemaMusica(id) {
  tema = id
  localStorage.setItem('musica_tema', id)
  if (sonando && !prueba) reiniciar()
}

function elegirCancion() {
  if (prueba) return prueba
  const propias = propiasPermitidas ? cancionesPropias() : []
  if (tema === 'azar') {
    const todas = [...TEMAS, ...propias]
    return todas[Math.floor(Math.random() * todas.length)]
  }
  return TEMAS.find((x) => x.id === tema) || propias.find((x) => x.id === tema) || TEMAS[0]
}

// ---------------------------------------------------------------- estado del motor
let escenaActual = 'menu'
let sonando = false
let cancionActual = null
let prueba = null // canción que se está probando desde Ajustes (suena aunque la música esté apagada)
let destino = NORMAL
let ritmo = 1
let temporizador = null
let paso = 0
let siguienteTiempo = 0
// nodos
let salida = null
let nivel = null
let filtro = null
let envioEco = null
let busBateria = null
let desafinar = null // suma del tono y el tambaleo; se conecta al "detune" de cada nota
let tono = null
let profTambaleo = null
let busTeclas = null
let busBarrido = null
let fuentes = [] // osciladores y ruidos que viven todo el tema

let ruido = null // 2 s de ruido blanco, se reutiliza
function bufferRuido(ctx) {
  if (ruido && ruido.sampleRate === ctx.sampleRate) return ruido
  ruido = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const d = ruido.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return ruido
}

// Reverberación artificial: ruido que se apaga poco a poco.
function respuestaEco(ctx, segundos = 2.8) {
  const largo = Math.floor(ctx.sampleRate * segundos)
  const b = ctx.createBuffer(2, largo, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c)
    for (let i = 0; i < largo; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / largo, 2.6)
  }
  return b
}

// ---------------------------------------------------------------- instrumentos
function oscilador(ctx, tipo, frecuencia, cuando) {
  const osc = ctx.createOscillator()
  osc.type = tipo
  osc.frequency.setValueAtTime(frecuencia, cuando)
  if (desafinar) {
    const d = desafinar
    d.connect(osc.detune)
    osc.onended = () => {
      try {
        d.disconnect(osc.detune)
      } catch {
        /* ya desconectado */
      }
    }
  }
  return osc
}

function envolvente(ctx, cuando, vol, ataque, dur, destinoNodo) {
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, cuando)
  g.gain.linearRampToValueAtTime(vol, cuando + ataque)
  g.gain.exponentialRampToValueAtTime(0.0001, cuando + dur)
  g.connect(destinoNodo)
  return g
}

// Una nota de un instrumento. dur en segundos.
function tocar(instrumento, midi, cuando, dur, vol = 1, hacia = busTeclas) {
  const ctx = contextoAudio()
  const f = NOTA(midi)
  const partes = {
    // piano eléctrico: seno + un poco de su octava, con trémolo suave
    rhodes: [['sine', 1, 0.05], ['sine', 2, 0.012]],
    piano: [['triangle', 1, 0.035], ['sine', 2, 0.01]],
    // campana: parcial inarmónico
    campanitas: [['sine', 1, 0.03], ['sine', 2.76, 0.012]],
    colchon: [['sawtooth', 1, 0.008], ['sawtooth', 1.004, 0.008]],
    guitarra: [['triangle', 1, 0.04], ['square', 1, 0.004]],
  }[instrumento] || [['sine', 1, 0.04]]
  const ataque = { colchon: 0.5, campanitas: 0.005, guitarra: 0.004, piano: 0.008 }[instrumento] ?? 0.015
  const largo = { campanitas: Math.min(dur, 1.6), guitarra: Math.min(dur, 1.2), piano: Math.min(dur, 2.2) }[instrumento] ?? dur
  for (const [tipo, multiplo, v] of partes) {
    const osc = oscilador(ctx, tipo, f * multiplo, cuando)
    const g = envolvente(ctx, cuando, v * vol, ataque, largo, hacia || filtro)
    if (instrumento === 'rhodes') {
      // trémolo: una LFO lenta mueve el volumen
      const lfo = ctx.createOscillator()
      const prof = ctx.createGain()
      lfo.frequency.value = 4.5
      prof.gain.value = v * vol * 0.25
      lfo.connect(prof).connect(g.gain)
      lfo.start(cuando)
      lfo.stop(cuando + largo + 0.1)
    }
    osc.connect(g)
    osc.start(cuando)
    osc.stop(cuando + largo + 0.1)
  }
}

function bombo(cuando, vol) {
  const ctx = contextoAudio()
  const osc = oscilador(ctx, 'sine', 120, cuando)
  osc.frequency.exponentialRampToValueAtTime(42, cuando + 0.18)
  const g = envolvente(ctx, cuando, 0.32 * vol, 0.004, 0.45, busBateria)
  osc.connect(g)
  osc.start(cuando)
  osc.stop(cuando + 0.5)
  // sidechain: los acordes bajan un poco con cada bombo y vuelven a subir
  if (busTeclas) {
    const gg = busTeclas.gain
    gg.cancelScheduledValues(cuando)
    gg.setValueAtTime(1, cuando)
    gg.linearRampToValueAtTime(1 - 0.35 * vol, cuando + 0.02)
    gg.setTargetAtTime(1, cuando + 0.04, 0.12)
  }
}

function platilloAbierto(cuando, vol) {
  ruidoCorto(cuando, 0.35, 0.03 * vol, 'highpass', 6500)
}

// Soplido que sube antes de cambiar de parte (como un platillo al revés).
function barrido(cuando, dur) {
  const ctx = contextoAudio()
  const src = ctx.createBufferSource()
  src.buffer = bufferRuido(ctx)
  const fl = ctx.createBiquadFilter()
  fl.type = 'bandpass'
  fl.Q.value = 2
  fl.frequency.setValueAtTime(400, cuando)
  fl.frequency.exponentialRampToValueAtTime(5000, cuando + dur)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, cuando)
  g.gain.exponentialRampToValueAtTime(0.05, cuando + dur)
  g.gain.linearRampToValueAtTime(0.0001, cuando + dur + 0.05)
  src.connect(fl).connect(g).connect(busBarrido)
  src.start(cuando)
  src.stop(cuando + dur + 0.1)
}

function ruidoCorto(cuando, dur, vol, tipoFiltro, frecuencia) {
  const ctx = contextoAudio()
  const src = ctx.createBufferSource()
  src.buffer = bufferRuido(ctx)
  const fl = ctx.createBiquadFilter()
  fl.type = tipoFiltro
  fl.frequency.value = frecuencia
  const g = envolvente(ctx, cuando, vol, 0.002, dur, busBateria)
  src.connect(fl).connect(g)
  src.start(cuando, Math.random() * 1.5)
  src.stop(cuando + dur + 0.05)
}

function caja(cuando, vol) {
  ruidoCorto(cuando, 0.22, 0.09 * vol, 'bandpass', 1800)
  const ctx = contextoAudio()
  const osc = oscilador(ctx, 'triangle', 190, cuando)
  const g = envolvente(ctx, cuando, 0.05 * vol, 0.002, 0.1, busBateria)
  osc.connect(g)
  osc.start(cuando)
  osc.stop(cuando + 0.15)
}

function platillo(cuando, vol) {
  ruidoCorto(cuando, 0.05, 0.035 * vol, 'highpass', 7500)
}

// ---------------------------------------------------------------- notas de la canción
function voces(acorde) {
  const base = 45 + ((acorde.raiz - 9 + 12) % 12) // raíz entre La2 y Sol#3
  return (TIPOS_ACORDE[acorde.tipo] || TIPOS_ACORDE.maj7).notas.map((n) => base + n)
}

function bajoDe(acorde) {
  return 33 + ((acorde.raiz - 9 + 12) % 12)
}

// Pentatónica de la tonalidad: 8 notas (0 = la más grave).
export function notasMelodia(cancion) {
  const pasos = cancion.escala === 'menor' ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9]
  let raiz = 60 + cancion.tonalidad
  if (raiz > 66) raiz -= 12
  return Array.from({ length: 8 }, (_, i) => raiz + pasos[i % 5] + 12 * Math.floor(i / 5))
}

// ---------------------------------------------------------------- forma de la canción
// Cada "vuelta" es una pasada completa por los 4 acordes. Las vueltas siguen esta
// forma y luego se repite; así la canción respira en vez de ser el mismo bucle.
//   bateria: 0 nada · 0.5 suave (sin caja) · 1 completa
//   melodia: 0 calla · 1 la tuya tal cual · 2 la tuya con variaciones
//   contra: contracanto agudo · bajo: 'raiz' o 'camina'
export const FORMA = [
  { id: 'intro', nombre: 'Intro', bateria: 0, melodia: 0, contra: false, bajo: 'raiz' },
  { id: 'a', nombre: 'A', bateria: 1, melodia: 1, contra: false, bajo: 'raiz' },
  { id: 'a2', nombre: 'A', bateria: 1, melodia: 2, contra: true, bajo: 'raiz' },
  { id: 'b', nombre: 'B', bateria: 0.5, melodia: 0, contra: true, bajo: 'camina' },
  { id: 'b2', nombre: 'B', bateria: 1, melodia: 2, contra: false, bajo: 'camina' },
  { id: 'respiro', nombre: 'Respiro', bateria: 0, melodia: 2, contra: true, bajo: 'raiz' },
  { id: 'a3', nombre: 'A', bateria: 1, melodia: 1, contra: true, bajo: 'raiz' },
]

// Azar repetible: la misma vuelta siempre varía igual (suena compuesto, no aleatorio).
function azar(semilla) {
  let a = semilla >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Melodía de una vuelta: la tuya o una variación (vecinos de la escala, notas que
// se callan y notas de paso que rellenan huecos).
function melodiaDeVuelta(c, vuelta, modo) {
  if (modo !== 2) return c.melodia
  const r = azar(vuelta * 7919 + 13)
  const v = c.variacion ?? 0.6
  const m = c.melodia.map((n) => {
    if (n === null || n === undefined) return null
    if (r() < v * 0.2) return null
    if (r() < v * 0.35) return Math.max(0, Math.min(7, n + (r() < 0.5 ? -1 : 1)))
    return n
  })
  for (let i = 2; i < m.length; i += 2) {
    if (m[i] === null && m[i - 2] !== null && r() < v * 0.3) m[i] = Math.max(0, Math.min(7, m[i - 2] + (r() < 0.5 ? -1 : 1)))
  }
  return m
}

// El reproductor del compositor puede dejar sonando una sola parte en bucle.
let parteFija = null
export function fijarParte(id) {
  parteFija = FORMA.find((x) => x.id === id) || null
}

// Lo que sonó y cuándo, para dibujar la línea de tiempo del reproductor.
let marcas = []
export function posicionMusica() {
  const ctx = contextoAudio()
  if (!sonando || !ctx || !cancionActual) return null
  // lo que se oye va un poquito detrás del reloj (lo que tarda en llegar a las bocinas)
  const ahora = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0)
  let actual = null
  for (const x of marcas) if (x.t <= ahora) actual = x
  if (!actual) return null
  const pasosVuelta = 16 * cancionActual.acordes.length
  const vuelta = Math.floor(actual.paso / pasosVuelta)
  return {
    paso: actual.paso,
    enVuelta: actual.paso % pasosVuelta,
    // avance suave dentro de la vuelta (0 a 1), para la aguja del reproductor
    fraccion: ((actual.paso % pasosVuelta) + Math.min(1, (ahora - actual.t) / actual.d)) / pasosVuelta,
    pasosVuelta,
    vuelta,
    parte: parteFija ? FORMA.indexOf(parteFija) : vuelta % FORMA.length,
    cancion: cancionActual.id,
  }
}

function programar() {
  const ctx = contextoAudio()
  const c = cancionActual
  if (!ctx || !c) return
  const escala = notasMelodia(c)
  const v = c.variacion ?? 0.6
  const n = c.acordes.length
  while (siguienteTiempo < ctx.currentTime + 0.3) {
    ritmo += (destino.ritmo - ritmo) * 0.03 // el tempo cambia despacio, sin saltos
    const dPaso = 60 / (c.bpm * ritmo) / 4 // semicorcheas
    const i = paso % 16
    const compas = Math.floor(paso / 16) % n
    const vuelta = Math.floor(paso / (16 * n))
    const parte = parteFija || FORMA[vuelta % FORMA.length]
    const siguiente = parteFija || FORMA[(vuelta + 1) % FORMA.length]
    const ultimoCompas = compas === n - 1
    const r = azar(paso * 31 + 7)
    const acorde = c.acordes[compas]
    // swing + un poquito de imprecisión humana
    const humano = (r() - 0.5) * 0.014 * v
    const t = Math.max(siguienteTiempo, siguienteTiempo + (i % 2 === 1 ? dPaso * (c.swing || 0) : 0) + humano)
    const fuerza = 1 - v * 0.25 + r() * v * 0.3 // velocidad de cada golpe

    // inversiones: cada vuelta los acordes se acomodan distinto
    let notas = voces(acorde)
    const inversion = vuelta % 3
    if (inversion === 1) notas = [...notas.slice(1), notas[0] + 12]
    if (inversion === 2) notas = [notas[3] - 12, ...notas.slice(0, 3)]

    // acordes
    if (c.ritmo === 'arpegio') {
      if (i % 2 === 0) tocar(c.teclas, notas[[0, 2, 1, 3, 2, 1, 3, 2][i / 2]] + 12, t, dPaso * 5, 0.8 * fuerza)
    } else if (c.ritmo === 'golpes') {
      if (i === 0 || i === 6 || i === 10) for (const x of notas) tocar(c.teclas, x, t + r() * 0.012, dPaso * (i === 0 ? 6 : 4), 0.7 * fuerza)
    } else if (i === 0) {
      // rasgueo: las notas entran apenas separadas, como dedos en un piano
      notas.forEach((x, k) => tocar(c.teclas, x, t + k * 0.012 * v, dPaso * 16, 0.75 * fuerza))
    }

    // bajo
    const raiz = bajoDe(acorde)
    if (parte.bajo === 'camina') {
      const proximo = bajoDe(c.acordes[(compas + 1) % n])
      const linea = { 0: raiz, 6: raiz + 7, 10: raiz + 12, 14: proximo + (proximo > raiz ? -1 : 1) }
      if (linea[i] !== undefined) tocar('rhodes', linea[i], t, dPaso * (i === 0 ? 5 : 3), 2.1 * fuerza, filtro)
    } else if (i === 0 || i === 10) {
      tocar('rhodes', raiz, t, dPaso * (i === 0 ? 7 : 5), 2.2 * fuerza, filtro)
    }

    // melodía: una casilla por semicorchea a lo largo de los 4 compases
    const enVuelta = paso % PASOS
    if (parte.melodia) {
      const mel = melodiaDeVuelta(c, vuelta, parte.melodia)
      const m = mel[enVuelta]
      if (m !== null && m !== undefined) tocar(c.voz, escala[m] + 12 * (c.voz === 'campanitas' ? 1 : 0), t, dPaso * 6, 0.9 * fuerza)
    }

    // contracanto: una nota del acorde, suave, a mitad de compás, con el mismo
    // instrumento de la melodía (nada de campanas que aparecen de la nada)
    if (parte.contra && i === 8 && r() < 0.5 + v * 0.4) {
      const tonos = voces(acorde)
      tocar(c.voz, tonos[1 + Math.floor(r() * 3)] + 12, t, dPaso * 8, 0.4)
    }

    // batería
    const b = c.bateria || {}
    const redoble = parte.bateria && siguiente.bateria && ultimoCompas && i >= 12 && (vuelta % 2 === 1 || r() < v)
    if (parte.bateria) {
      if (b.bombo?.[enVuelta]) bombo(t, parte.bateria * fuerza)
      if (parte.bateria === 1 && !redoble) {
        if (b.caja?.[enVuelta]) caja(t, fuerza)
        else if ((i === 7 || i === 15) && r() < v * 0.35) caja(t, 0.25) // nota fantasma
      }
      if (b.platillo?.[enVuelta] && r() > v * 0.12) platillo(t, (i % 4 === 0 ? 1 : 0.6) * fuerza)
      if (i === 14 && compas % 2 === 1 && r() < v * 0.5) platilloAbierto(t, fuerza)
    }
    if (redoble) {
      // redoble al final de la vuelta: caja que crece o platillos en semicorcheas
      if (vuelta % 4 === 1) caja(t, 0.4 + (i - 12) * 0.2)
      else if (i % 2 === 0 || r() < 0.6) caja(t, 0.3 + (i - 12) * 0.15)
      platillo(t, 0.5)
    }
    // soplido antes de que entre la batería otra vez
    if (!parte.bateria && siguiente.bateria && ultimoCompas && i === 8) barrido(t, dPaso * 8)

    marcas.push({ t: siguienteTiempo, paso, d: dPaso })
    if (marcas.length > 64) marcas = marcas.slice(-32)
    siguienteTiempo += dPaso
    paso++
  }
}

// ---------------------------------------------------------------- encender y apagar
function aplicarDestino(segundos) {
  if (!salida) return
  const t = contextoAudio().currentTime
  filtro.frequency.setTargetAtTime(destino.corte, t, segundos)
  nivel.gain.setTargetAtTime(destino.nivel, t, segundos)
  envioEco.gain.setTargetAtTime(destino.eco, t, segundos)
  tono.offset.setTargetAtTime(destino.tono, t, segundos * 1.5) // la "cinta" se frena despacio
  profTambaleo.gain.setTargetAtTime(destino.tambaleo, t, segundos)
  busBateria.gain.setTargetAtTime(destino.bateria, t, segundos)
}

function detener() {
  clearInterval(temporizador)
  temporizador = null
  if (salida) {
    const ctx = contextoAudio()
    const s = salida
    const viejas = fuentes
    const nodos = [salida, nivel, filtro, envioEco, busBateria, desafinar, busTeclas, busBarrido]
    s.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.3)
    setTimeout(() => {
      for (const f of viejas) {
        try {
          f.stop()
        } catch {
          /* ya parada */
        }
      }
      for (const n of nodos) n?.disconnect()
    }, 2500)
  }
  fuentes = []
  salida = null
  sonando = false
}

function empezar() {
  const ctx = contextoAudio()
  if (!ctx) return
  detener()
  cancionActual = elegirCancion()
  const c = cancionActual

  // notas -> filtro pasa-bajos -> (seco + reverberación) -> volumen -> nivel de escena -> bocinas
  filtro = ctx.createBiquadFilter()
  filtro.type = 'lowpass'
  filtro.Q.value = 1.1 // un poco de resonancia para que el filtro se note
  filtro.frequency.value = destino.corte
  busBateria = ctx.createGain()
  busBateria.gain.value = destino.bateria
  busBateria.connect(filtro)
  nivel = ctx.createGain()
  nivel.gain.value = destino.nivel
  salida = ctx.createGain()
  salida.gain.setValueAtTime(0.0001, ctx.currentTime)
  salida.gain.setTargetAtTime(volumen * REFUERZO, ctx.currentTime, 0.4) // entra despacio
  envioEco = ctx.createGain()
  envioEco.gain.value = destino.eco
  const eco = ctx.createConvolver()
  eco.buffer = respuestaEco(ctx)
  filtro.connect(salida)
  filtro.connect(envioEco).connect(eco).connect(salida)
  salida.connect(nivel).connect(ctx.destination)

  // tono + tambaleo de cinta, conectados al "detune" de cada nota
  desafinar = ctx.createGain()
  tono = ctx.createConstantSource()
  tono.offset.value = destino.tono
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 0.55
  profTambaleo = ctx.createGain()
  profTambaleo.gain.value = destino.tambaleo
  tono.connect(desafinar)
  lfo.connect(profTambaleo).connect(desafinar)
  tono.start()
  lfo.start()
  fuentes = [tono, lfo]

  // bus de acordes y melodía: el bombo lo "aplasta" un instante (sidechain)
  busTeclas = ctx.createGain()
  busTeclas.gain.value = 1
  busTeclas.connect(filtro)
  // barrido suave antes de cada cambio de parte
  busBarrido = ctx.createGain()
  busBarrido.gain.value = 1
  busBarrido.connect(filtro)

  sonando = true
  ritmo = destino.ritmo
  paso = 0
  marcas = []
  siguienteTiempo = ctx.currentTime + 0.1
  programar()
  temporizador = setInterval(programar, 100)
}

function reiniciar() {
  if (!sonando) return
  empezar()
}

// ¿Debe sonar música en esta pantalla?
function debeSonar(escena) {
  if (estaSilenciado()) return false
  if (prueba) return true
  if (apartada || modo === 'apagada') return false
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
  if (prueba) destino = efectoPrueba ? ESTUDIO : NORMAL
  // ~45 s en el último minuto del descanso; si no, unos segundos (se nota el frenón de la cinta)
  aplicarDestino(escenaActual === 'descanso_fin' ? 15 : 1.4)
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

// Una nota suelta para oír lo que pones en el compositor (aunque no esté sonando nada).
export function sonarNota(instrumento, midi) {
  const ctx = contextoAudio()
  if (!ctx || estaSilenciado()) return
  if (sonando) {
    tocar(instrumento, midi, ctx.currentTime + 0.01, 0.5, 0.9)
    return
  }
  const g = ctx.createGain()
  g.gain.value = Math.max(0.15, volumen) * REFUERZO
  g.connect(ctx.destination)
  tocar(instrumento, midi, ctx.currentTime + 0.01, 0.5, 0.9, g)
  setTimeout(() => g.disconnect(), 2000)
}

// ---------------------------------------------------------------- escuchar desde Ajustes
let efectoPrueba = false
// Toca una canción (de fábrica o tuya) para oírla. conEfecto = como suena al estudiar.
export function probarCancion(cancion, conEfecto = false) {
  prueba = cancion
  efectoPrueba = conEfecto
  destino = conEfecto ? ESTUDIO : NORMAL
  if (sonando) empezar()
  actualizar()
}

// Cambia el efecto de estudio en la prueba sin reiniciar la canción (se oye el frenón).
export function efectoEnPrueba(si) {
  efectoPrueba = si
  actualizar()
}

export function dejarDeProbar() {
  if (!prueba) return
  prueba = null
  efectoPrueba = false
  parteFija = null
  const seguir = debeSonar(escenaActual)
  if (seguir) empezar()
  else detener()
  actualizar()
}

// Cambia la canción en prueba sin reiniciarla (para oír al momento lo que editas).
export function actualizarPrueba(cancion) {
  if (!prueba) return
  prueba = cancion
  cancionActual = cancion
}

export function cancionEnPrueba() {
  return prueba
}

// ---------------------------------------------------------------- ajustes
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
  if (salida) salida.gain.setTargetAtTime(volumen * REFUERZO, contextoAudio().currentTime, 0.05)
}

alCambiarSilencio(() => actualizar())
