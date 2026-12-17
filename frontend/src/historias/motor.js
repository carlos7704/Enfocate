// Motor de «Tu semana en historias». Todo sale de UN solo reloj, el del audio:
// la música, los sonidos de cada lámina y cada cuadro de animación se calculan
// con ese reloj, así van siempre sincronizados. Cada lámina dura exactamente
// 2 compases de la canción, así que los cambios caen en el ritmo.
// Las historias usan su propio AudioContext: pausar (mantener presionado)
// congela ese reloj y con él se congela todo, sonido incluido.
import { estaSilenciado } from '../sonido.js'
import { apartarMusica, volumenMusica } from '../musica.js'
import { sinMovimiento } from '../apariencia.js'

// ---------- preferencias ----------
export function musicaHistoriasEncendida() {
  return localStorage.getItem('historias_musica') !== '0'
}
const oyentes = new Set()
export function fijarMusicaHistorias(si) {
  localStorage.setItem('historias_musica', si ? '1' : '0')
  oyentes.forEach((f) => f(si))
}

// ---------- curvas (reglas de animación de la app) ----------
export const cl = (x) => Math.min(1, Math.max(0, x))
export const eo = (p) => 1 - (1 - cl(p)) ** 5 // entrada: ease-out quint
export const bo = (p) => {
  // rebote apenas perceptible (back-out s = 0.8)
  p = cl(p)
  const s = 0.8
  const q = p - 1
  return 1 + (s + 1) * q * q * q + s * q * q
}
export const sm = (p) => {
  p = cl(p)
  return p * p * (3 - 2 * p)
}
export const seg = (t, a, d) => (t - a) / d
export const esc = (x) =>
  String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

// ---------- música ----------
export const BPM = 104
export const B = 60 / BPM // un pulso en segundos
const S16 = B / 4
const LAM = 8 * B // una lámina = 2 compases
const MORPH = 1.5 * B
const NOTA = (n) => 440 * 2 ** ((n - 69) / 12)
// Fa maj7 · Sol6 · Mi m7 · La m7: luminoso y con ganas de seguir.
const ACORDES = [
  [53, 57, 60, 64],
  [55, 59, 62, 64],
  [52, 55, 59, 62],
  [57, 60, 64, 67],
]
const MELODIA = [76, 0, 0, 0, 0, 0, 74, 0, 72, 0, 0, 0, 74, 0, 0, 0, 79, 0, 0, 0, 0, 0, 76, 0, 74, 0, 72, 0, 0, 0, 0, 0]

// Forma del fondo de cada tipo de lámina: 5 manchas [x, y, radio], lóbulos y ondulación.
const FORMAS = {
  semana: { m: [[0.2, 0.2, 0.42], [0.85, 0.35, 0.3], [0.3, 0.8, 0.38], [0.9, 0.9, 0.34], [0.55, 0.55, 0.2]], l: 3, o: 0.12 },
  dias: { m: [[0.1, 0.9, 0.5], [0.5, 1.05, 0.4], [0.9, 0.85, 0.45], [0.5, 0.15, 0.25], [0.15, 0.3, 0.18]], l: 5, o: 0.08 },
  mejor: { m: [[0.5, 0.45, 0.55], [0.1, 0.1, 0.25], [0.9, 0.12, 0.22], [0.12, 0.92, 0.25], [0.88, 0.88, 0.28]], l: 6, o: 0.16 },
  hora: { m: [[0.5, 0.3, 0.42], [0.5, 0.3, 0.25], [0.1, 0.75, 0.3], [0.9, 0.7, 0.3], [0.5, 1, 0.35]], l: 12, o: 0.1 },
  tomates: { m: [[0.25, 0.35, 0.3], [0.75, 0.35, 0.3], [0.25, 0.7, 0.3], [0.75, 0.7, 0.3], [0.5, 0.52, 0.18]], l: 4, o: 0.14 },
  distractor: { m: [[0.8, 0.2, 0.48], [0.2, 0.45, 0.32], [0.75, 0.75, 0.25], [0.25, 0.95, 0.38], [0.6, 0.5, 0.14]], l: 7, o: 0.2 },
  tachados: { m: [[0.15, 0.5, 0.4], [0.85, 0.5, 0.4], [0.5, 0.1, 0.3], [0.5, 0.95, 0.3], [0.5, 0.5, 0.16]], l: 5, o: 0.1 },
  logros: { m: [[0.5, 0.2, 0.45], [0.1, 0.6, 0.3], [0.9, 0.6, 0.3], [0.5, 0.95, 0.4], [0.5, 0.55, 0.2]], l: 9, o: 0.12 },
  final: { m: [[0.5, 0.95, 0.62], [0.15, 0.2, 0.25], [0.85, 0.2, 0.25], [0.5, 0.05, 0.2], [0.5, 0.55, 0.3]], l: 8, o: 0.1 },
}
const COLORES = {
  azul: ['--azul', '--azul-osc'], verde: ['--verde', '--verde-osc'], morado: ['--morado', '--morado-osc'],
  oro: ['--oro', '--oro-oscuro'], rojo: ['--rojo', '--rojo-osc'], naranja: ['--naranja', '--naranja-osc'],
}

export function crearHistorias({ raiz, laminas, alCerrar }) {
  const reducido = sinMovimiento()
  const $ = (s) => raiz.querySelector(s)
  const h = $('.historia')
  const lz = $('.historia-lienzo')
  const segs = $('.historia-segmentos')
  const fxc = $('.historia-fondo')
  const cf = $('.historia-confeti')
  const g = fxc.getContext('2d')

  // ---------- audio ----------
  const ctx = new (window.AudioContext || window.webkitAudioContext)()
  let ruido = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate)
  {
    const d = ruido.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const nivel = () => (estaSilenciado() || !musicaHistoriasEncendida() ? 0 : (0.25 + 0.75 * volumenMusica()) * 1.8)
  const maestro = ctx.createGain()
  maestro.gain.value = nivel()
  const comp = ctx.createDynamicsCompressor()
  comp.threshold.value = -18
  comp.ratio.value = 3
  const filtro = ctx.createBiquadFilter()
  filtro.type = 'lowpass'
  filtro.frequency.value = 1400
  filtro.Q.value = 0.9
  const musBus = ctx.createGain()
  musBus.connect(filtro)
  const eco = ctx.createDelay(1)
  eco.delayTime.value = S16 * 3
  const retorno = ctx.createGain()
  retorno.gain.value = 0.2
  filtro.connect(comp)
  filtro.connect(eco).connect(retorno).connect(eco)
  retorno.connect(comp)
  comp.connect(maestro).connect(ctx.destination)
  const alCambiarPref = () => maestro.gain.setTargetAtTime(nivel(), ctx.currentTime, 0.1)
  oyentes.add(alCambiarPref)
  apartarMusica(true) // la música de la app se calla mientras ves las historias

  function tono(f, t, dur, o = {}) {
    const { tipo = 'sine', vol = 0.05, at = 0.008, a = f, brillo = 0, dest = musBus } = o
    const gn = ctx.createGain()
    gn.gain.setValueAtTime(0.0001, t)
    gn.gain.exponentialRampToValueAtTime(vol, t + at)
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    gn.connect(dest)
    for (const [m, nv] of brillo ? [[1, 1], [2, brillo]] : [[1, 1]]) {
      const os = ctx.createOscillator()
      const gv = ctx.createGain()
      gv.gain.value = nv
      os.type = tipo
      os.frequency.setValueAtTime(f * m, t)
      if (a !== f) os.frequency.exponentialRampToValueAtTime(a * m, t + dur)
      os.connect(gv).connect(gn)
      os.start(t)
      os.stop(t + dur + 0.05)
    }
  }
  function ruid(t, dur, o = {}) {
    const { tipo = 'highpass', f = 7000, a = f, q = 0.7, vol = 0.02, dest = musBus } = o
    const s = ctx.createBufferSource()
    s.buffer = ruido
    const bq = ctx.createBiquadFilter()
    bq.type = tipo
    bq.Q.value = q
    bq.frequency.setValueAtTime(f, t)
    if (a !== f) bq.frequency.exponentialRampToValueAtTime(a, t + dur)
    const gn = ctx.createGain()
    gn.gain.setValueAtTime(0.0001, t)
    gn.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.01, dur / 3))
    gn.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    s.connect(bq).connect(gn).connect(dest)
    s.start(t)
    s.stop(t + dur + 0.02)
  }

  let t0 = 0
  let paso = 0
  let sig = 0
  let inten = 0
  const acordeEn = (t) => ACORDES[Math.floor(Math.max(0, t - t0) / (4 * B)) % 4]
  function programarMusica() {
    while (sig < ctx.currentTime + 0.25) {
      const s = paso % 16
      const ac = ACORDES[Math.floor(paso / 16) % 4]
      const t = sig
      if (s === 0) for (const n of ac) tono(NOTA(n), t, S16 * 16, { vol: 0.02, at: 0.5 })
      if (s % 2 === 0) tono(NOTA(ac[[0, 1, 2, 3, 2, 1, 2, 3][(s / 2) % 8]] + 12), t, S16 * 2.2, { tipo: 'triangle', vol: 0.04 })
      if (inten >= 1) {
        if (s === 0 || s === 8 || s === 10) tono(130, t, 0.32, { vol: 0.2, a: 45, at: 0.004 })
        if (s === 0 || s === 3 || s === 8 || s === 11) tono(NOTA(ac[0] - 12), t, S16 * 2.5, { vol: 0.09, at: 0.01 })
      }
      if (inten >= 2) {
        if (s === 4 || s === 12) ruid(t, 0.16, { tipo: 'bandpass', f: 1800, q: 0.9, vol: 0.05 })
        if (s % 4 === 2) ruid(t, 0.05, { vol: 0.012 })
      }
      if (inten >= 3) {
        const m = MELODIA[paso % 32]
        if (m) tono(NOTA(m), t, S16 * 5, { vol: 0.03, brillo: 0.25, at: 0.01 })
      }
      sig += S16
      paso++
    }
  }

  // Los sonidos de cada lámina van a un bus propio que se corta si saltas de lámina.
  let fxBus = null
  function nuevoFx() {
    if (fxBus) {
      const v = fxBus
      v.gain.setTargetAtTime(0, ctx.currentTime, 0.02)
      setTimeout(() => v.disconnect(), 300)
    }
    fxBus = ctx.createGain()
    fxBus.connect(maestro)
    return fxBus
  }
  const FX = {
    morph: (t, d) => acordeEn(t).forEach((n, i) => tono(NOTA(n), t, MORPH, { vol: 0.012, at: MORPH * 0.5, a: NOTA(n + (i % 2 ? 12 : 0)), dest: d })),
    sopla: (t, d) => ruid(t, 0.3, { tipo: 'bandpass', f: 500, a: 3500, q: 1.1, vol: 0.05, dest: d }),
    tic: (t, d, p = 0) => tono(900 + p * 900, t, 0.03, { tipo: 'triangle', vol: 0.014, dest: d }),
    clack: (t, d) => {
      tono(1500, t, 0.05, { tipo: 'triangle', vol: 0.02, dest: d })
      ruid(t, 0.03, { f: 5000, vol: 0.012, dest: d })
    },
    ding: (t, d) => {
      const a = acordeEn(t)
      tono(NOTA(a[0] + 24), t, 0.7, { vol: 0.04, brillo: 0.35, dest: d })
      tono(NOTA(a[2] + 24), t + 0.05, 0.6, { vol: 0.03, brillo: 0.3, dest: d })
      ruid(t, 0.3, { f: 6000, vol: 0.015, dest: d })
    },
    pop: (t, d, k = 0) => {
      const a = acordeEn(t)
      tono(NOTA(a[k % 4] + 12 + 12 * Math.floor((k % 8) / 4)), t, 0.18, { tipo: 'triangle', vol: 0.035, brillo: 0.2, dest: d })
      tono(220, t, 0.06, { vol: 0.04, a: 440, dest: d })
    },
    golpe: (t, d) => {
      tono(140, t, 0.35, { vol: 0.22, a: 40, at: 0.003, dest: d })
      ruid(t, 0.12, { tipo: 'lowpass', f: 900, vol: 0.05, dest: d })
    },
    acorde: (t, d) => acordeEn(t).forEach((n, i) => tono(NOTA(n + 12), t + i * 0.015, 0.5, { tipo: 'triangle', vol: 0.025, brillo: 0.2, dest: d })),
    brilla: (t, d, k = 0) => tono(NOTA(88 + [0, 3, 5, 7, 10][k % 5]), t, 0.25, { vol: 0.016, brillo: 0.4, dest: d }),
    barrido: (t, d, dur) => {
      tono(300, t, dur, { tipo: 'triangle', vol: 0.03, a: 1200, at: dur * 0.6, dest: d })
      ruid(t, dur, { tipo: 'bandpass', f: 400, a: 4000, q: 2, vol: 0.02, dest: d })
    },
    zumba: (t, d) => {
      for (let i = 0; i < 6; i++) tono(150, t + i * 0.07, 0.05, { tipo: 'square', vol: 0.02, dest: d })
    },
    tacha: (t, d) => ruid(t, 0.22, { tipo: 'bandpass', f: 3000, a: 800, q: 1.5, vol: 0.05, dest: d }),
    moneda: (t, d, k = 0) => {
      tono(NOTA(95 + (k % 3) * 2), t, 0.09, { vol: 0.022, brillo: 0.3, dest: d })
      tono(NOTA(100 + (k % 3) * 2), t + 0.05, 0.12, { vol: 0.018, brillo: 0.3, dest: d })
    },
    fanfarria: (t, d) => {
      const a = acordeEn(t)
      ;[0, 1, 2, 3].forEach((k, j) => tono(NOTA(a[k] + 12), t + (j * B) / 4, 0.6, { vol: 0.035, brillo: 0.3, dest: d }))
      tono(NOTA(a[0] + 24), t + B, 1.4, { vol: 0.04, brillo: 0.4, dest: d })
      FX.golpe(t, d)
    },
  }

  // ---------- rodillos sincronizados ----------
  // Cada cifra gira 2 vueltas y para un poco después que la anterior. Los tics
  // salen de la misma curva: suenan justo cuando la cifra pasa por cada número.
  const reelHTML = (txt) =>
    [...String(txt)]
      .map((c) =>
        /\d/.test(c)
          ? `<span class="reel"><span class="reel-tira">${'0123456789'.repeat(3).split('').map((d, i) => `<span${i === 20 + Number(c) ? ' class="final"' : ''}>${d}</span>`).join('')}</span></span>`
          : c === ' '
            ? '<span class="reel-hueco"></span>'
            : `<span>${esc(c)}</span>`,
      )
      .join('')
  const reelPlan = (txt, ini, dur) =>
    [...String(txt)].filter((c) => /\d/.test(c)).map((c, i) => ({ n: Number(c), ini, dur: dur + i * 0.25, total: 20 + Number(c) }))
  function reelDibuja(el, plan, t) {
    if (!el || !plan) return
    el.querySelectorAll('.reel').forEach((r, i) => {
      const p = plan[i]
      const avance = reducido ? 1 : eo(seg(t, p.ini, p.dur))
      // Al parar, la tira se cambia por la cifra quieta: sin recorte, con su sombra
      // y alineada con las letras (antes quedaba cortada a medio pixel).
      const fijo = avance >= 0.999
      r.classList.toggle('fijo', fijo)
      if (fijo) return (r.firstElementChild.style.transform = '')
      const alto = r.offsetHeight || 1
      r.firstElementChild.style.transform = `translateY(${-Math.round(avance * p.total * alto)}px)`
    })
  }
  function reelSonidos(plan, base, d) {
    if (!plan.length) return
    plan.forEach((p, i) => {
      if (i === plan.length - 1)
        for (let n = 1; n < p.total; n++) {
          const q = 1 - (1 - n / p.total) ** (1 / 5)
          FX.tic(base + (p.ini + q * p.dur) * B, d, n / p.total)
        }
      FX.clack(base + (p.ini + p.dur) * B, d)
    })
    FX.ding(base + Math.max(...plan.map((p) => p.ini + p.dur)) * B, d)
  }

  // ---------- confeti (pixel, sin girar) ----------
  const COLS = ['#fff', '#fdb53a', '#43c28e', '#2c9df0', '#f2574b', '#b77cf2']
  cf.innerHTML = reducido ? '' : Array.from({ length: 28 }, (_, i) => `<i style="background:${COLS[i % 6]}"></i>`).join('')
  const piezas = [...cf.children].map((el, i) => {
    const a = (i / 28) * Math.PI * 2 + (i % 3) * 0.3
    const v = 180 + ((i * 37) % 120)
    return { el, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 160 }
  })
  let confetiEn = null
  const sn = (v) => Math.round(v / 4) * 4
  function dibujaConfeti(t) {
    piezas.forEach((p) => {
      if (confetiEn == null || t < confetiEn) return (p.el.style.transform = 'scale(0)')
      const s = (t - confetiEn) * B
      p.el.style.transform = s < 1.6 ? `translate(${sn(p.vx * s)}px,${sn(p.vy * s + 420 * s * s)}px)` : 'scale(0)'
    })
  }

  // ---------- fondo que se transforma (morph) ----------
  // Lienzo de 100 × 178 que se ve pixelado (4 px por pixel): manchas de pintura que
  // flotan. Al cambiar de lámina, colores, posiciones y formas se transforman poco a poco.
  const css = (n) => getComputedStyle(raiz).getPropertyValue(n).trim()
  const rgb = (hex) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex) ? hex.replace('#', '') : '888888'
    return [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16))
  }
  const mezcla = (a, b, p) => a.map((x, i) => x + (b[i] - x) * p)
  const objetivo = (l) => {
    const [c1, c2] = COLORES[l.color] || COLORES.azul
    const base = rgb(css(c1))
    const osc = rgb(css(c2))
    const f = FORMAS[l.forma] || FORMAS.semana
    return {
      base,
      c: [osc, mezcla(base, [255, 255, 255], 0.28), mezcla(osc, base, 0.5), mezcla(base, [255, 255, 255], 0.45), osc],
      m: f.m.map((x) => [...x]),
      l: f.l,
      o: f.o,
    }
  }
  let desde = null
  let hacia = null
  let morphIni = 0
  function fondoAhora(n) {
    if (!desde) return hacia
    const p = reducido ? 1 : sm((n - morphIni) / MORPH)
    return {
      base: mezcla(desde.base, hacia.base, p),
      c: hacia.c.map((c, i) => mezcla(desde.c[i], c, p)),
      m: hacia.m.map((m, i) => mezcla(desde.m[i], m, p)),
      l: desde.l + (hacia.l - desde.l) * p,
      o: desde.o + (hacia.o - desde.o) * p,
      p,
    }
  }
  const col = (c) => `rgb(${c.map(Math.round).join(',')})`
  function dibujaFondo(n, pulso) {
    const f = fondoAhora(n)
    const W = fxc.width
    const H = fxc.height
    const mueve = reducido ? 0 : 1
    g.fillStyle = col(f.base)
    g.fillRect(0, 0, W, H)
    const extra = f.p != null && f.p < 1 ? Math.sin(f.p * Math.PI) : 0
    f.m.forEach(([x, y, r], k) => {
      g.beginPath()
      const cx = x * W + Math.sin(n * 0.4 + k * 2) * 6 * mueve
      const cy = y * H + Math.cos(n * 0.33 + k) * 7 * mueve
      const R = r * W * (1 + 0.05 * (1 - eo(pulso)) * (k === 4) * mueve + 0.15 * extra)
      for (let a = 0; a <= 48; a++) {
        const th = (a / 48) * Math.PI * 2
        const rr = R * (1 + (f.o + 0.1 * extra) * Math.sin(f.l * th + n * (0.6 + k * 0.15) * mueve + k + extra * 3))
        g.lineTo(cx + Math.cos(th) * rr, cy + Math.sin(th) * rr)
      }
      g.fillStyle = col(f.c[k])
      g.globalAlpha = 0.85
      g.fill()
      g.globalAlpha = 1
    })
  }

  // ---------- herramientas para las láminas ----------
  const kit = {
    FX,
    B,
    reducido,
    reelHTML,
    reelPlan,
    reelDibuja,
    reelSonidos,
    q: (s) => lz.querySelector(s),
    qa: (s) => lz.querySelectorAll(s),
    confeti: (t) => (confetiEn = reducido ? null : t),
    // Entrada: sube un poco y crece con un rebote apenas perceptible (solo transform).
    entra(el, t, a, dist = 40) {
      if (!el) return
      el.style.visibility = t < a ? 'hidden' : 'visible'
      if (reducido) return (el.style.transform = '')
      const p = bo(seg(t, a, 1.25))
      el.style.transform = `translateY(${(1 - p) * dist}px) scale(${0.6 + 0.4 * eo(seg(t, a, 1))})`
    },
  }

  // La palabra o el número grande se achica si no cabe.
  function ajustarGrande() {
    const v = lz.querySelector('.h-v')
    if (!v) return
    v.style.fontSize = ''
    const w = lz.clientWidth - 52
    if (v.scrollWidth > w) v.style.fontSize = `${(parseFloat(getComputedStyle(v).fontSize) * w * 0.92) / v.scrollWidth}px`
  }

  // ---------- reproductor ----------
  segs.innerHTML = laminas.map(() => '<i><b></b></i>').join('')
  let idx = -1
  let inicio = 0
  let programada = -1
  let activo = true
  let pausado = false
  const ahora = () => ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0)

  function mostrar(i) {
    idx = i
    const l = laminas[i]
    desde = hacia ? fondoAhora(ctx.currentTime) : null
    hacia = objetivo(l)
    morphIni = ctx.currentTime
    lz.innerHTML = l.html(kit)
    lz.dataset.final = l.final ? '1' : ''
    ajustarGrande()
    document.fonts?.ready.then(ajustarGrande)
    confetiEn = null
    inten = l.final ? 3 : Math.min(3, i)
    filtro.frequency.setTargetAtTime(l.final ? 9000 : 1400 + (i / Math.max(1, laminas.length - 1)) * 6000, ctx.currentTime, 0.35)
  }
  function programar(i, base) {
    programada = i
    const d = nuevoFx()
    FX.sopla(base, d)
    FX.morph(base, d)
    laminas[i].sonidos(kit, base, d)
  }
  function saltar(i) {
    if (i < 0) i = 0
    if (i >= laminas.length) return alCerrar()
    // cae en la siguiente corchea para no romper el ritmo
    const base = t0 + Math.ceil((ctx.currentTime + 0.06 - t0) / (B / 2)) * (B / 2)
    inicio = base
    programar(i, base)
    mostrar(i)
  }
  function cuadro() {
    if (!activo) return
    programarMusica()
    const n = ahora()
    // la siguiente lámina se programa un poco antes para que su primer sonido no llegue tarde
    if (idx < laminas.length - 1 && programada === idx && ctx.currentTime > inicio + LAM - 0.3) programar(idx + 1, inicio + LAM)
    if (idx < laminas.length - 1 && n >= inicio + LAM) {
      inicio += LAM
      mostrar(idx + 1)
    }
    const t = Math.max(0, (n - inicio) / B)
    laminas[idx].dibuja(kit, t)
    dibujaConfeti(t)
    ;[...segs.children].forEach((s, k) => {
      s.firstElementChild.style.width = k < idx ? '100%' : k > idx ? '0%' : `${Math.min(100, (100 * t) / 8)}%`
    })
    dibujaFondo(n, ((n - t0) / B) % 1)
    requestAnimationFrame(cuadro)
  }

  let empezado = false
  async function empezar() {
    if (empezado) return true
    // Sin un clic antes, el navegador no deja sonar: resume() se queda esperando.
    await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 300))])
    if (ctx.state !== 'running' || !activo) return false
    empezado = true
    t0 = ctx.currentTime + 0.15
    sig = t0
    paso = 0
    inicio = t0
    programar(0, t0)
    mostrar(0)
    requestAnimationFrame(cuadro)
    return true
  }

  function pausar(si) {
    if (si === pausado || !empezado) return
    pausado = si
    if (si) ctx.suspend()
    else ctx.resume()
  }

  return {
    empezar,
    saltar: (d) => saltar(idx + d),
    irA: (i) => saltar(i),
    pausar,
    destruir() {
      activo = false
      oyentes.delete(alCambiarPref)
      maestro.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15)
      setTimeout(() => ctx.close().catch(() => {}), 700)
      apartarMusica(false)
      ruido = null
    },
  }
}
