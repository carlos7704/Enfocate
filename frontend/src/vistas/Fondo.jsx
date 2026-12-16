import { colorGL } from '../temas.js'
import { nivel } from '../apariencia.js'
import { useEffect, useRef } from 'react'

// Fondo animado: corrientes de pintura líquida dibujadas con WebGL a baja
// resolución y estiradas con suavizado (pixel suave). Cada escena tiene su par
// de colores y el cambio entre escenas se mezcla poco a poco.
// Si la computadora no tiene WebGL, queda un degradado fijo con los mismos colores.

// Las escenas normales toman sus colores de la paleta elegida (temas.js).
// "rapidez" = qué tan rápido corren las corrientes: se aceleran al estudiar y
// casi se detienen en el descanso. El cambio de rapidez es lento (≈1.5 s) y
// suma tiempo poco a poco, así nunca da un salto.
let ESCENAS = {}
function calcularEscenas() {
  ESCENAS = {
    // Menú: verde y azul oscuro, tranquilo (pantalla de inicio minimalista).
    menu: { a: colorGL('verde', 0.5), b: colorGL('azul', 0.32), fondo: colorGL('fondo', 0.75), giro: 0.5, rapidez: 0.7 },
    juego: { a: colorGL('verde', 0.6), b: colorGL('azul', 0.55), fondo: colorGL('fondo', 1.1), giro: 0.6, rapidez: 1 },
    sesion: { a: colorGL('azul', 0.5), b: colorGL('verde', 0.5), fondo: colorGL('fondo', 0.9), giro: 0.45, rapidez: 1.7 },
    distraido: { a: [0.85, 0.18, 0.16], b: [0.45, 0.06, 0.1], fondo: [0.1, 0.03, 0.04], giro: 1.8, rapidez: 2.4 },
    pausa: { a: [0.86, 0.55, 0.12], b: [0.45, 0.25, 0.08], fondo: [0.09, 0.07, 0.04], giro: 0.15, rapidez: 0.35 },
    // Descanso del Pomodoro: verde agua tranquilo, casi sin movimiento.
    descanso: { a: [0.2, 0.72, 0.6], b: [0.12, 0.38, 0.5], fondo: [0.03, 0.08, 0.09], giro: 0.2, rapidez: 0.22 },
    descanso_fin: { a: [0.2, 0.72, 0.6], b: [0.12, 0.38, 0.5], fondo: [0.03, 0.08, 0.09], giro: 0.2, rapidez: 0.5 },
  }
}
calcularEscenas()

const VERTICES = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`

// Corrientes de pintura: bandas de color que fluyen en diagonal y se ondulan
// unas sobre otras, como tinta en agua. No hay centro ni remolino: todo avanza
// despacio de un lado al otro. El "pulso" acelera la corriente un momento.
const FRAGMENTOS = `
precision mediump float;
uniform vec2 res;
uniform float t;
uniform float giro;
uniform float pulso;
uniform vec3 ca;
uniform vec3 cb;
uniform vec3 cf;
void main() {
  vec2 uv = gl_FragCoord.xy / min(res.x, res.y);
  float vel = 0.06 + giro * 0.05;
  vec2 q = uv * 2.4 + vec2(t * vel, -t * vel * 0.35);
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    q += 0.55 * vec2(
      sin(q.y * 1.7 + t * 0.07 * (fi + 1.0) + fi * 2.1),
      cos(q.x * 1.3 - t * 0.05 * (fi + 1.0) + fi * 1.3)
    );
  }
  float bandas = 0.5 + 0.5 * sin(q.x * 1.4 + q.y * 0.8 + pulso * 3.0);
  float vetas = 0.5 + 0.5 * sin((q.x - q.y) * 2.6 - t * 0.12);
  vec3 col = mix(cf, ca, smoothstep(0.25, 0.9, bandas));
  col = mix(col, cb, smoothstep(0.55, 1.0, vetas) * 0.7);
  col += (smoothstep(0.93, 1.0, bandas) * 0.12) * ca;
  vec2 c = gl_FragCoord.xy / res - 0.5;
  col *= 1.0 - dot(c, c) * 0.9;
  gl_FragColor = vec4(col * 0.85, 1.0);
}`

// Cada cuántos pixeles reales se dibuja uno del remolino (pixel suave).
const ESCALA = 5

function compilar(gl, tipo, codigo) {
  const s = gl.createShader(tipo)
  gl.shaderSource(s, codigo)
  gl.compileShader(s)
  return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null
}

const mezclar = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k)

export default function Fondo({ escena, warp }) {
  const lienzo = useRef(null)
  const destino = useRef(ESCENAS[escena] || ESCENAS.juego)
  const pulso = useRef(0)

  useEffect(() => {
    destino.current = ESCENAS[escena] || ESCENAS.juego
    function cambioPaleta() {
      calcularEscenas()
      destino.current = ESCENAS[escena] || ESCENAS.juego
    }
    window.addEventListener('paleta', cambioPaleta)
    return () => window.removeEventListener('paleta', cambioPaleta)
  }, [escena])

  useEffect(() => {
    if (warp) pulso.current = 1
  }, [warp])

  useEffect(() => {
    const c = lienzo.current
    const gl = c?.getContext('webgl', { antialias: false, alpha: false })
    if (!gl) return
    const vs = compilar(gl, gl.VERTEX_SHADER, VERTICES)
    const fs = compilar(gl, gl.FRAGMENT_SHADER, FRAGMENTOS)
    if (!vs || !fs) return
    const prog = gl.createProgram()
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    gl.useProgram(prog)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const p = gl.getAttribLocation(prog, 'p')
    gl.enableVertexAttribArray(p)
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
    const u = Object.fromEntries(['res', 't', 'giro', 'pulso', 'ca', 'cb', 'cf'].map((n) => [n, gl.getUniformLocation(prog, n)]))

    const quieto = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    let actual = { rapidez: 1, ...destino.current }
    let marco
    let anterior = performance.now()
    let tiempo = 40

    function medir() {
      c.width = Math.max(1, Math.round(window.innerWidth / ESCALA))
      c.height = Math.max(1, Math.round(window.innerHeight / ESCALA))
      gl.viewport(0, 0, c.width, c.height)
    }
    medir()
    window.addEventListener('resize', medir)

    function dibujar(ahora) {
      const dt = Math.min(0.1, (ahora - anterior) / 1000)
      anterior = ahora
      const k = Math.min(1, dt * 2.5)
      const d = destino.current
      actual = {
        a: mezclar(actual.a, d.a, k),
        b: mezclar(actual.b, d.b, k),
        fondo: mezclar(actual.fondo, d.fondo, k),
        giro: actual.giro + (d.giro - actual.giro) * k,
        rapidez: actual.rapidez + ((d.rapidez ?? 1) - actual.rapidez) * Math.min(1, dt * 1.6),
      }
      tiempo += dt * (nivel('fondo_velocidad') * actual.rapidez + pulso.current * 6)
      pulso.current = Math.max(0, pulso.current - dt * 1.3)
      gl.uniform2f(u.res, c.width, c.height)
      gl.uniform1f(u.t, tiempo)
      gl.uniform1f(u.giro, actual.giro)
      gl.uniform1f(u.pulso, pulso.current)
      gl.uniform3fv(u.ca, actual.a)
      gl.uniform3fv(u.cb, actual.b)
      gl.uniform3fv(u.cf, actual.fondo)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      if (!quieto || pulso.current > 0 || k < 1) marco = requestAnimationFrame(dibujar)
    }
    marco = requestAnimationFrame(dibujar)

    // Con la ventana oculta no hace falta dibujar.
    function visibilidad() {
      cancelAnimationFrame(marco)
      if (!document.hidden) {
        anterior = performance.now()
        marco = requestAnimationFrame(dibujar)
      }
    }
    document.addEventListener('visibilitychange', visibilidad)
    // Al cambiar de escena con movimiento reducido, se dibuja otra vez.
    const vigia = setInterval(() => {
      if (quieto && !document.hidden) {
        cancelAnimationFrame(marco)
        marco = requestAnimationFrame(dibujar)
      }
    }, 1500)

    return () => {
      cancelAnimationFrame(marco)
      clearInterval(vigia)
      window.removeEventListener('resize', medir)
      document.removeEventListener('visibilitychange', visibilidad)
    }
  }, [])

  return (
    <div className={`fondo fondo-${escena} ${warp ? 'warp' : ''}`} aria-hidden="true">
      <canvas ref={lienzo} className="fondo-lienzo" />
      <div className="chispas" />
      <div className="chispas lentas" />
      <div className="fondo-viñeta" />
    </div>
  )
}
