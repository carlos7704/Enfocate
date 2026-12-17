// Las láminas de «Tu semana en historias». Cada una dice su color y forma de
// fondo, su HTML, qué suena (en pulsos desde que empieza) y cómo se dibuja en
// cada cuadro (t = pulsos desde que empieza). Una lámina dura 8 pulsos.
import { t as tr } from '../idioma.js'
import { MOTIVOS } from '../api.js'
import { sprite } from './sprites.js'
import { bo, cl, eo, esc, seg, sm } from './motor.js'

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
const CORTOS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const SPRITE_MOTIVO = { celular_en_mano: 'celular', pagina_o_juego_prohibido: 'pantalla', nadie_frente_a_camara: 'silla', camara_tapada: 'camara', mirada_fuera: 'ojos' }

export function horasMin(min) {
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  if (!h) return `${m} min`
  return m ? `${h} h ${m}` : `${h} h`
}

function rango(desde, hasta) {
  const f = (s) => new Date(s + 'T12:00:00')
  const op = { day: 'numeric', month: 'short' }
  return `${f(desde).toLocaleDateString(undefined, op)} – ${f(hasta).toLocaleDateString(undefined, op)}`
}

// Dibuja el reloj pixel a pixel (cada pixel = 4 px en pantalla, como todo lo demás).
function relojPixel(cv, ang, vivo) {
  if (!cv) return
  const c = cv.getContext('2d')
  c.clearRect(0, 0, 60, 60)
  for (let i = 0; i < 24; i++) {
    const a = ((i * 15 - 90) * Math.PI) / 180
    const x = Math.round(30 + Math.cos(a) * 26) - 1
    const y = Math.round(30 + Math.sin(a) * 26) - 1
    c.fillStyle = '#0a1215'
    c.fillRect(x - 1, y - 1, 4, 4)
    c.fillStyle = vivo && i * 15 <= ang ? '#fff' : '#ffffff66'
    c.fillRect(x, y, 2, 2)
  }
  const a = ((ang - 90) * Math.PI) / 180
  for (let r = 0; r <= 23; r++) {
    c.fillStyle = '#0a1215'
    c.fillRect(Math.round(30 + Math.cos(a) * r) - 2, Math.round(30 + Math.sin(a) * r) - 2, 4, 4)
  }
  for (let r = 0; r <= 22; r++) {
    c.fillStyle = '#fff'
    c.fillRect(Math.round(30 + Math.cos(a) * r) - 1, Math.round(30 + Math.sin(a) * r) - 1, 2, 2)
  }
  for (let y = -11; y <= 11; y++)
    for (let x = -11; x <= 11; x++) {
      const d = x * x + y * y
      if (d > 121) continue
      c.fillStyle = d > 100 ? '#fff' : d > 81 ? '#0a1215' : '#c9871a'
      c.fillRect(30 + x, 30 + y, 1, 1)
    }
}

export function armarLaminas(s) {
  const L = []
  const dif = s.minutos - s.minutos_pasada

  // 1. Tu semana: el total rueda y aparece la comparación con la semana pasada.
  const total = horasMin(s.minutos)
  const chip = !s.minutos
    ? tr('Esta semana aún no estudias. Con 2 minutos ya empezaste.')
    : !s.minutos_pasada
      ? tr('enfocado de verdad')
      : dif > 0
        ? tr('{x} más que la semana pasada', { x: horasMin(dif) })
        : dif < 0
          ? tr('{x} menos que la semana pasada', { x: horasMin(-dif) })
          : tr('Igual que la semana pasada')
  L.push({
    color: 'azul',
    forma: 'semana',
    html: (k) =>
      `<div class="h-k">${esc(s.completa ? tr('Tu semana') : tr('Tu semana hasta hoy'))}</div><div class="h-v">${k.reelHTML(total)}</div>` +
      `<div class="h-chip">${dif && s.minutos_pasada && s.minutos ? sprite('flecha', 4, dif < 0 ? 'al-reves' : '') : ''}<span>${esc(chip)}</span></div><div class="h-pie">${esc(rango(s.desde, s.hasta))}</div>`,
    sonidos(k, b, d) {
      this.plan = k.reelPlan(total, 1, 2)
      k.reelSonidos(this.plan, b, d)
      k.FX.pop(b + 4.5 * k.B, d, 2)
      k.FX.brilla(b + 6 * k.B, d, 1)
    },
    dibuja(k, t) {
      k.entra(k.q('.h-k'), t, 0)
      k.entra(k.q('.h-v'), t, 0.5, 60)
      k.reelDibuja(k.q('.h-v'), this.plan, t)
      k.entra(k.q('.h-chip'), t, 4.5)
      k.entra(k.q('.h-pie'), t, 6)
    },
  })
  if (!s.minutos) return L

  // 2. Días: cada día cae en medio pulso con su nota; el 6/7 se estampa.
  const maximo = Math.max(1, ...s.por_dia)
  L.push({
    color: 'verde',
    forma: 'dias',
    html: () =>
      `<div class="h-k">${esc(tr('Días que estudiaste'))}</div><div class="h-dias">${s.por_dia
        .map((m, i) => `<span title="${esc(horasMin(m))}"><i class="${m ? '' : 'no'}" style="height:${Math.max(5, (100 * m) / maximo)}%"></i>${esc(tr(CORTOS[i]))}</span>`)
        .join('')}</div><div class="h-v">${s.dias_estudiados}/7</div>` +
      `<div class="h-s">${esc(s.dias_estudiados === 7 ? tr('¡Todos los días!') : s.dias_estudiados >= 5 ? tr('¡Casi todos los días!') : tr('Cada día cuenta para tu racha'))}</div>`,
    sonidos(k, b, d) {
      s.por_dia.forEach((m, i) => (m ? k.FX.pop(b + (1 + i * 0.5) * k.B, d, i) : k.FX.tic(b + (1 + i * 0.5) * k.B, d, 0)))
      k.FX.golpe(b + 5 * k.B, d)
      k.FX.acorde(b + 5 * k.B, d)
      k.FX.brilla(b + 6.5 * k.B, d, 3)
    },
    dibuja(k, t) {
      k.entra(k.q('.h-k'), t, 0)
      k.qa('.h-dias i').forEach((el, i) => (el.style.transform = `scaleY(${k.reducido ? 1 : bo(seg(t, 1 + i * 0.5, 1))})`))
      const v = k.q('.h-v')
      const p = eo(seg(t, 5, 0.6))
      v.style.visibility = t < 5 ? 'hidden' : 'visible'
      v.style.transform = k.reducido ? '' : `scale(${1 + 0.6 * (1 - p)})`
      k.entra(k.q('.h-s'), t, 6.5)
    },
  })

  // 3. Mejor día: un cursor recorre la semana, se frena en tu mejor día y caen las letras.
  if (s.mejor_dia) {
    const dia = s.mejor_dia.dia_semana
    const nombre = [...tr(DIAS[dia]).toUpperCase()]
    const pasos = 7 + dia
    const fin = 3.5 + nombre.length * 0.25
    L.push({
      color: 'morado',
      forma: 'mejor',
      html: () =>
        `<div class="h-k">${esc(tr('Tu mejor día'))}</div><div class="h-tira">${CORTOS.map((x) => `<span>${esc(tr(x))}</span>`).join('')}<div class="h-cursor"></div></div>` +
        `<div class="h-v h-letras">${nombre.map((c) => `<span>${esc(c)}</span>`).join('')}</div><div class="h-s">${esc(tr('{x} enfocado', { x: horasMin(s.mejor_dia.minutos) }))}</div>`,
      sonidos(k, b, d) {
        for (let n = 0; n <= pasos; n++) k.FX.tic(b + (1 + (1 - (1 - n / pasos) ** (1 / 3)) * 2) * k.B, d, n / pasos)
        k.FX.acorde(b + 3 * k.B, d)
        nombre.forEach((_, i) => k.FX.clack(b + (3.5 + i * 0.25) * k.B, d))
        k.FX.golpe(b + fin * k.B, d)
        k.FX.ding(b + fin * k.B, d)
      },
      dibuja(k, t) {
        k.entra(k.q('.h-k'), t, 0)
        k.entra(k.q('.h-tira'), t, 0.25)
        const c = k.q('.h-cursor')
        const pos = k.reducido ? dia : Math.round((1 - (1 - cl(seg(t, 1, 2))) ** 3) * pasos) % 7
        c.style.left = `calc(${pos} * ((100% - 36px) / 7 + 6px))`
        c.style.visibility = t < 1 ? 'hidden' : 'visible'
        k.qa('.h-letras span').forEach((el, i) => {
          const a = 3.5 + i * 0.25
          const p = seg(t, a, 0.6)
          el.style.visibility = t < a ? 'hidden' : 'visible'
          el.style.transform = k.reducido ? '' : `translateY(${-50 * (1 - bo(p))}px) scale(${1 + 0.5 * (1 - eo(p))})`
        })
        if (t >= fin) k.confeti(fin)
        k.entra(k.q('.h-s'), t, fin + 0.5)
      },
    })
  }

  // 4. Hora dorada: la aguja barre el reloj, se encienden las marcas y sale el sol.
  if (s.hora_dorada) {
    const hora = `${String(s.hora_dorada.hora).padStart(2, '0')}:00`
    L.push({
      color: 'oro',
      forma: 'hora',
      html: (k) =>
        `<div class="h-k">${esc(tr('Tu hora dorada'))}</div><div class="h-reloj"><canvas width="60" height="60"></canvas><div class="h-centro">${sprite('sol', 4)}</div></div>` +
        `<div class="h-v">${k.reelHTML(hora)}</div><div class="h-s">${esc(tr('ahí estudiaste más: {x} ({p} % enfocado)', { x: horasMin(s.hora_dorada.minutos), p: s.hora_dorada.porcentaje }))}</div>`,
      sonidos(k, b, d) {
        k.FX.barrido(b + k.B, d, 2 * k.B)
        k.FX.golpe(b + 3 * k.B, d)
        k.FX.acorde(b + 3 * k.B, d)
        this.plan = k.reelPlan(hora, 3.5, 1.5)
        k.reelSonidos(this.plan, b, d)
      },
      dibuja(k, t) {
        k.entra(k.q('.h-k'), t, 0)
        k.entra(k.q('.h-reloj'), t, 0.25)
        const ang = (k.reducido ? 1 : sm(seg(t, 1, 2))) * s.hora_dorada.hora * 15
        relojPixel(k.q('.h-reloj canvas'), ang, t > 1)
        const sol = k.q('.h-centro')
        sol.style.transform = `translate(-50%, -50%) scale(${t < 3 ? 0 : k.reducido ? 1 : Math.round(bo(seg(t, 3, 1)) * 4) / 4})`
        k.entra(k.q('.h-v'), t, 3.5, 60)
        k.reelDibuja(k.q('.h-v'), this.plan, t)
        k.entra(k.q('.h-s'), t, 6)
      },
    })
  }

  // 5. Pomodoros: el número rueda, salen los tomates uno por semicorchea y brillan los limpios.
  if (s.tomates.total) {
    const n = Math.min(15, s.tomates.total)
    const limpios = Math.min(n, s.tomates.limpios)
    L.push({
      color: 'rojo',
      forma: 'tomates',
      html: (k) =>
        `<div class="h-k">${esc(tr('Pomodoros'))}</div><div class="h-v">${k.reelHTML(String(s.tomates.total))}</div>` +
        `<div class="h-tomates">${Array.from({ length: n }, (_, i) => `<div>${sprite('tomate', 4)}${i < limpios ? `<i class="h-chispa">${sprite('chispa', 4)}</i>` : ''}</div>`).join('')}</div>` +
        `<div class="h-s">${esc(s.tomates.limpios ? tr('{n} limpios, sin ningún strike', { n: s.tomates.limpios }) : tr('La próxima semana, ¡a por uno limpio!'))}</div>`,
      sonidos(k, b, d) {
        this.plan = k.reelPlan(String(s.tomates.total), 0.5, 1.5)
        k.reelSonidos(this.plan, b, d)
        for (let i = 0; i < n; i++) k.FX.pop(b + (2.25 + i * 0.25) * k.B, d, i % 8)
        for (let i = 0; i < limpios; i++) k.FX.brilla(b + (6 + i * 0.125) * k.B, d, i)
      },
      dibuja(k, t) {
        k.entra(k.q('.h-k'), t, 0)
        k.entra(k.q('.h-v'), t, 0.5, 60)
        k.reelDibuja(k.q('.h-v'), this.plan, t)
        k.qa('.h-tomates > div').forEach((el, i) => {
          const a = 2.25 + i * 0.25
          el.style.visibility = t < a ? 'hidden' : 'visible'
          el.style.transform = k.reducido ? '' : `scale(${bo(seg(t, a, 0.75))})`
        })
        k.qa('.h-chispa').forEach((el, i) => {
          const a = 6 + i * 0.125
          el.style.transform = `scale(${t < a ? 0 : k.reducido ? 1 : [1, 2, 1][Math.min(2, Math.floor(cl(seg(t, a, 0.75)) * 3))]})`
        })
        k.entra(k.q('.h-s'), t, 6)
      },
    })
  }

  // 6. Lo que más te distrajo: el ícono vibra, se estampa la cuenta y una raya lo tacha.
  if (s.distractor) {
    const icono = SPRITE_MOTIVO[s.distractor.motivo] || 'celular'
    const veces = String(s.distractor.veces)
    L.push({
      color: 'naranja',
      forma: 'distractor',
      html: (k) =>
        `<div class="h-k">${esc(tr('Lo que más te distrajo'))}</div><div class="h-tachable">${sprite(icono, icono === 'celular' ? 8 : 6)}<div class="h-raya"></div></div>` +
        `<div class="h-v">×${k.reelHTML(veces)}</div><div class="h-s">${esc(tr(MOTIVOS[s.distractor.motivo] || s.distractor.nombre))}</div>`,
      sonidos(k, b, d) {
        k.FX.zumba(b + k.B, d)
        k.FX.zumba(b + 2 * k.B, d)
        this.plan = k.reelPlan(veces, 3, 1.25)
        k.reelSonidos(this.plan, b, d)
        k.FX.tacha(b + 5 * k.B, d)
      },
      dibuja(k, t) {
        k.entra(k.q('.h-k'), t, 0)
        const c = k.q('.h-tachable')
        k.entra(c, t, 0.25)
        const vib = !k.reducido && ((t > 1 && t < 1.45) || (t > 2 && t < 2.45)) ? Math.round(Math.sin(t * 90) * 1.5) * 4 : 0
        c.style.transform += ` translateX(${vib}px)`
        k.entra(k.q('.h-v'), t, 3, 60)
        k.reelDibuja(k.q('.h-v'), this.plan, t)
        const r = k.q('.h-raya')
        r.style.visibility = t < 5 ? 'hidden' : 'visible'
        r.style.transform = `scaleX(${k.reducido ? 1 : Math.round(eo(seg(t, 5, 0.75)) * 12) / 12})`
        k.entra(k.q('.h-s'), t, 6)
      },
    })
  } else {
    L.push({
      color: 'verde',
      forma: 'distractor',
      html: () =>
        `<div class="h-k">${esc(tr('Distracciones'))}</div><div class="h-icono">${sprite('palomita', 8)}</div><div class="h-v">0</div><div class="h-s">${esc(tr('Ni un strike en toda la semana. ¡Impecable!'))}</div>`,
      sonidos(k, b, d) {
        k.FX.pop(b + k.B, d, 0)
        k.FX.golpe(b + 3 * k.B, d)
        k.FX.ding(b + 3 * k.B, d)
      },
      dibuja(k, t) {
        k.entra(k.q('.h-k'), t, 0)
        k.entra(k.q('.h-icono'), t, 1)
        k.entra(k.q('.h-v'), t, 3, 60)
        if (t >= 3) k.confeti(3)
        k.entra(k.q('.h-s'), t, 5)
      },
    })
  }

  // 7. Pendientes tachados: una hoja de cuaderno con tus pendientes. Un lápiz baja,
  // tacha cada renglón (rayón + palomita + el contador sube) y al final cae un sello
  // de «¡Hecho!» que sacude la hoja.
  if (s.tachados.tareas || s.tachados.pasos || s.proyecto) {
    const nombres = (s.tachados.nombres || []).slice(0, 5)
    const filas = nombres.length ? nombres : Array.from({ length: Math.min(5, s.tachados.tareas) }, () => null)
    const n = filas.length
    const total = s.tachados.tareas
    const mas = Math.max(0, total - n)
    const A = (i) => 1.5 + i * 0.75 // cuándo empieza a tachar el renglón i (pulsos)
    const sello = n ? A(n - 1) + 1 : 1.5
    const detalle = [s.tachados.pasos ? tr('y {n} pasos', { n: s.tachados.pasos }) : '', s.proyecto ? tr('Le diste más tiempo a «{x}»', { x: s.proyecto.nombre }) : '']
      .filter(Boolean)
      .join(' · ')
    const anchos = [180, 230, 150, 210, 170]
    L.push({
      color: 'azul',
      forma: 'tachados',
      html: () =>
        `<div class="h-k">${esc(tr('Pendientes tachados'))}</div><div class="h-v h-cuenta-tachados">0</div>` +
        `<div class="h-hoja">${filas
          .map(
            (f, i) =>
              `<div class="h-fila"><i class="h-casilla"></i><span class="h-check">${sprite('palomita', 2)}</span>` +
              (f ? `<span class="h-texto">${esc(f)}</span>` : `<span class="h-texto h-garabato" style="width:${anchos[i]}px"></span>`) +
              `<b class="h-tacho"></b></div>`,
          )
          .join('')}${mas ? `<div class="h-fila h-mas">${esc(tr('y {n} más', { n: mas }))}</div>` : ''}` +
        `<div class="h-lapiz">${sprite('lapiz', 3)}</div><div class="h-sello">${esc(tr('¡Hecho!'))}</div></div>` +
        (detalle ? `<div class="h-s">${esc(detalle)}</div>` : ''),
      sonidos(k, b, d) {
        k.FX.brilla(b + 1 * k.B, d, 0)
        filas.forEach((_, i) => {
          k.FX.tacha(b + A(i) * k.B, d)
          k.FX.pop(b + (A(i) + 0.5) * k.B, d, i)
          k.FX.clack(b + (A(i) + 0.5) * k.B, d)
        })
        if (mas) for (let i = 0; i < Math.min(mas, 8); i++) k.FX.tic(b + (sello - 0.5 + i * 0.0625) * k.B, d, i / 8)
        k.FX.golpe(b + sello * k.B, d)
        k.FX.acorde(b + sello * k.B, d)
        k.FX.ding(b + (sello + 0.25) * k.B, d)
      },
      dibuja(k, t) {
        k.entra(k.q('.h-k'), t, 0)
        const hoja = k.q('.h-hoja')
        k.entra(hoja, t, 0.25, 60)
        // Sacudida de 4 px en 4 px cuando cae el sello.
        if (!k.reducido && t >= sello && t < sello + 0.4) hoja.style.transform += ` translate(${[4, -4, 4, -4, 0][Math.floor(seg(t, sello, 0.4) * 5)]}px, ${[4, 0, -4, 0, 0][Math.floor(seg(t, sello, 0.4) * 5)]}px)`

        // El contador sube con cada palomita y salta al total con el sello.
        const hechas = filas.filter((_, i) => t >= A(i) + 0.5).length
        const v = k.q('.h-cuenta-tachados')
        const valor = t >= sello ? total : hechas
        const ultimo = t >= sello ? sello : hechas ? A(hechas - 1) + 0.5 : -9
        v.textContent = String(valor)
        k.entra(v, t, 0.5, 40)
        if (!k.reducido && t - ultimo < 0.5) v.style.transform = `scale(${1 + 0.3 * (1 - eo(seg(t, ultimo, 0.5)))})`

        const filasEl = k.qa('.h-fila:not(.h-mas)')
        const punto = (i, p) => {
          // dónde va la punta del lápiz en el renglón i (p = 0 inicio, 1 final del texto)
          const fila = filasEl[i]
          const txt = fila.querySelector('.h-texto')
          const x = fila.offsetLeft + txt.offsetLeft + Math.min(txt.offsetWidth, fila.offsetWidth - txt.offsetLeft) * p
          return [x, fila.offsetTop + fila.offsetHeight / 2]
        }
        filasEl.forEach((fila, i) => {
          const txt = fila.querySelector('.h-texto')
          const raya = fila.querySelector('.h-tacho')
          raya.style.left = `${txt.offsetLeft - 4}px`
          raya.style.width = `${Math.min(txt.offsetWidth, fila.offsetWidth - txt.offsetLeft) + 8}px`
          const p = k.reducido ? (t >= A(i) ? 1 : 0) : Math.round(cl(seg(t, A(i), 0.5)) * 16) / 16
          raya.style.transform = `scaleX(${p})`
          txt.classList.toggle('tachado', t >= A(i) + 0.5)
          const ch = fila.querySelector('.h-check')
          ch.style.transform = `scale(${t < A(i) + 0.5 ? 0 : k.reducido ? 1 : bo(seg(t, A(i) + 0.5, 0.6))})`
        })
        k.entra(k.q('.h-mas'), t, sello - 0.5, 20)

        // El lápiz: baja al primer renglón, tacha, salta al siguiente y se va.
        const lapiz = k.q('.h-lapiz')
        let pos = null
        if (n && t >= 1 && t < sello + 0.5) {
          const i = Math.min(n - 1, Math.max(0, Math.floor((t - 1.5) / 0.75)))
          if (t < A(0)) {
            const [x, y] = punto(0, 0)
            const p = eo(seg(t, 1, 0.5))
            pos = [x + 80 * (1 - p), y - 120 * (1 - p)]
          } else if (t < A(i) + 0.5) pos = punto(i, cl(seg(t, A(i), 0.5)))
          else if (i < n - 1) {
            const p = sm(seg(t, A(i) + 0.5, 0.25))
            const [x0, y0] = punto(i, 1)
            const [x1, y1] = punto(i + 1, 0)
            pos = [x0 + (x1 - x0) * p, y0 + (y1 - y0) * p - Math.sin(p * Math.PI) * 24]
          } else {
            const [x, y] = punto(n - 1, 1)
            const p = eo(seg(t, A(n - 1) + 0.5, 0.75))
            pos = [x + 120 * p, y - 160 * p]
          }
        }
        lapiz.style.visibility = pos ? 'visible' : 'hidden'
        if (pos) lapiz.style.transform = `translate(${Math.round(pos[0] / 4) * 4}px, ${Math.round((pos[1] - 46) / 4) * 4}px)`

        // El sello cae grande y se asienta.
        const se = k.q('.h-sello')
        se.style.visibility = t < sello ? 'hidden' : 'visible'
        se.style.transform = k.reducido ? '' : `scale(${1 + 1.4 * (1 - eo(seg(t, sello, 0.35)))})`
        if (t >= sello) k.confeti(sello)
        k.entra(k.q('.h-s'), t, sello + 0.75)
      },
    })
  }

  // 8. Logros: cada uno entra con su trofeo y una campanita.
  if (s.logros.length) {
    const lista = s.logros.slice(0, 4)
    L.push({
      color: 'morado',
      forma: 'logros',
      html: () =>
        `<div class="h-k">${esc(tr('Logros de la semana'))}</div><div class="h-v">${s.logros.length}</div>` +
        `<ul class="h-logros">${lista.map((g) => `<li>${sprite('trofeo', 2)}<span>${esc(tr(g.nombre))}</span></li>`).join('')}</ul>`,
      sonidos(k, b, d) {
        k.FX.golpe(b + 0.5 * k.B, d)
        lista.forEach((_, i) => {
          k.FX.brilla(b + (2 + i) * k.B, d, i)
          k.FX.pop(b + (2 + i) * k.B, d, i)
        })
      },
      dibuja(k, t) {
        k.entra(k.q('.h-k'), t, 0)
        k.entra(k.q('.h-v'), t, 0.5, 60)
        k.qa('.h-logros li').forEach((el, i) => k.entra(el, t, 2 + i, 30))
      },
    })
  }

  // 9. Final: caen las monedas, el contador sube con cada una y cierra con fanfarria y la racha.
  L.push({
    color: 'oro',
    forma: 'final',
    final: true,
    html: () =>
      `<div class="h-k">${esc(tr('Lo que ganaste'))}</div><div class="h-pila">${Array.from({ length: 12 }, (_, i) => `<div style="bottom:${Math.floor(i / 3) * 16}px;left:calc(50% + ${[-72, 0, 72][i % 3]}px)">${sprite('moneda', 4)}</div>`).join('')}</div>` +
      `<div class="h-v h-cuenta">0</div><div class="h-s h-racha">${sprite('llama', 3)}<span>${esc(s.racha ? tr('y vas en {n} días de racha', { n: s.racha }) : tr('La racha empieza con un día'))}</span></div>` +
      `<div class="h-acciones"><button class="h-boton" data-accion="cerrar">${esc(tr('¡A por otra semana!'))}</button><button class="h-boton sec" data-accion="otra">${esc(tr('Ver otra vez'))}</button></div>`,
    sonidos(k, b, d) {
      for (let i = 0; i < 12; i++) k.FX.moneda(b + (1 + i * 0.25) * k.B, d, i)
      k.FX.fanfarria(b + 4.5 * k.B, d)
      k.FX.brilla(b + 6 * k.B, d, 2)
    },
    dibuja(k, t) {
      k.entra(k.q('.h-k'), t, 0)
      k.qa('.h-pila > div').forEach((el, i) => {
        const a = 0.5 + i * 0.25
        el.style.visibility = t < a ? 'hidden' : 'visible'
        el.style.transform = k.reducido ? '' : `translateY(${-260 * (1 - cl(seg(t, a, 0.5))) ** 2}px)`
      })
      const n = Math.min(12, Math.max(0, Math.floor((t - 1) / 0.25) + 1))
      const v = k.q('.h-cuenta')
      v.textContent = (t >= 4.5 ? s.monedas : Math.round((s.monedas * n) / 12)).toLocaleString()
      v.style.transform = t >= 4.5 && !k.reducido ? `scale(${1 + 0.3 * (1 - eo(seg(t, 4.5, 0.6)))})` : ''
      if (t >= 4.5) k.confeti(4.5)
      k.entra(k.q('.h-racha'), t, 5)
      k.entra(k.q('.h-acciones'), t, 6)
    },
  })
  return L
}
