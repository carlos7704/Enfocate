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
// melodía de 16 corcheas, instrumentos y ambiente (lluvia y vinilo). Los temas de
// fábrica se eligen gratis en Ajustes → Sonido; con «Tu música» (tienda) puedes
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
export const TEMAS = [
  {
    id: 'lluvia',
    nombre: 'Lluvia en la ventana',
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
    lluvia: 0.6,
    vinilo: 0.35,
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
    lluvia: 0,
    vinilo: 0.6,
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
    lluvia: 0.25,
    vinilo: 0.4,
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
    lluvia: 0,
    vinilo: 0.25,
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
    lluvia: 0,
    vinilo: 0.45,
  },
]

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
    return JSON.parse(localStorage.getItem('musica_propias') || '[]')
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
let ambiente = null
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

// Crujido de vinilo: chasquidos sueltos sobre un siseo muy bajito.
function bufferVinilo(ctx) {
  const largo = ctx.sampleRate * 4
  const b = ctx.createBuffer(1, largo, ctx.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < largo; i++) {
    d[i] = (Math.random() * 2 - 1) * 0.03
    if (Math.random() < 0.0004) {
      const fuerza = 0.3 + Math.random() * 0.7
      for (let k = 0; k < 40 && i + k < largo; k++) d[i + k] += (Math.random() * 2 - 1) * fuerza * Math.exp(-k / 6)
    }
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
function tocar(instrumento, midi, cuando, dur, vol = 1) {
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
    const g = envolvente(ctx, cuando, v * vol, ataque, largo, filtro)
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

function programar() {
  const ctx = contextoAudio()
  const c = cancionActual
  if (!ctx || !c) return
  const escala = notasMelodia(c)
  while (siguienteTiempo < ctx.currentTime + 0.3) {
    ritmo += (destino.ritmo - ritmo) * 0.03 // el tempo cambia despacio, sin saltos
    const dPaso = 60 / (c.bpm * ritmo) / 4 // semicorcheas
    const i = paso % 16
    const compas = Math.floor(paso / 16) % c.acordes.length
    const acorde = c.acordes[compas]
    // swing: las semicorcheas impares llegan un poquito tarde
    const t = siguienteTiempo + (i % 2 === 1 ? dPaso * (c.swing || 0) : 0)
    const notas = voces(acorde)

    // acordes
    if (c.ritmo === 'arpegio') {
      if (i % 2 === 0) tocar(c.teclas, notas[[0, 2, 1, 3, 2, 1, 3, 2][i / 2]] + 12, t, dPaso * 5, 0.8)
    } else if (c.ritmo === 'golpes') {
      if (i === 0 || i === 6 || i === 10) for (const n of notas) tocar(c.teclas, n, t, dPaso * (i === 0 ? 6 : 4), 0.7)
    } else if (i === 0) {
      for (const n of notas) tocar(c.teclas, n, t, dPaso * 16, 0.75)
    }

    // bajo: raíz al inicio y un golpe más en el 11
    if (i === 0 || i === 10) tocar('rhodes', bajoDe(acorde), t, dPaso * (i === 0 ? 7 : 5), 2.2)

    // melodía: 16 corcheas repartidas en 2 compases
    if (i % 2 === 0) {
      const m = c.melodia[Math.floor((paso % 32) / 2)]
      if (m !== null && m !== undefined) tocar(c.voz, escala[m] + 12 * (c.voz === 'campanitas' ? 1 : 0), t, dPaso * 6, 0.9)
    }

    // batería
    const b = c.bateria || {}
    if (b.bombo?.[i]) bombo(t, 1)
    if (b.caja?.[i]) caja(t, 1)
    if (b.platillo?.[i]) platillo(t, i % 4 === 0 ? 1 : 0.6)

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
    const nodos = [salida, nivel, filtro, envioEco, busBateria, desafinar, ambiente]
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

  // ambiente: lluvia y vinilo (no pasan por el filtro, así se oyen "en el cuarto")
  ambiente = ctx.createGain()
  ambiente.gain.value = 1
  ambiente.connect(salida)
  if (c.lluvia > 0) {
    const src = ctx.createBufferSource()
    src.buffer = bufferRuido(ctx)
    src.loop = true
    const fl = ctx.createBiquadFilter()
    fl.type = 'bandpass'
    fl.frequency.value = 1400
    fl.Q.value = 0.4
    const g = ctx.createGain()
    g.gain.value = 0.05 * c.lluvia
    src.connect(fl).connect(g).connect(ambiente)
    src.start()
    fuentes.push(src)
  }
  if (c.vinilo > 0) {
    const src = ctx.createBufferSource()
    src.buffer = bufferVinilo(ctx)
    src.loop = true
    const fl = ctx.createBiquadFilter()
    fl.type = 'highpass'
    fl.frequency.value = 900
    const g = ctx.createGain()
    g.gain.value = 0.22 * c.vinilo
    src.connect(fl).connect(g).connect(ambiente)
    src.start()
    fuentes.push(src)
  }

  sonando = true
  ritmo = destino.ritmo
  paso = 0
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
