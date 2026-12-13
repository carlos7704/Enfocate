import { useEffect, useRef } from 'react'

// Fondo animado: pintura líquida que gira despacio en remolino, dibujada con WebGL a
// baja resolución y estirada con suavizado (pixel suave). Cada escena tiene su par
// de colores y el cambio entre escenas se mezcla poco a poco.
// Si la computadora no tiene WebGL, queda un degradado fijo con los mismos colores.

const ESCENAS = {
  menu: { a: [0.86, 0.27, 0.24], b: [0.12, 0.42, 0.72], fondo: [0.07, 0.1, 0.13], giro: 1 },
  juego: { a: [0.13, 0.42, 0.36], b: [0.09, 0.28, 0.33], fondo: [0.05, 0.11, 0.12], giro: 0.6 },
  sesion: { a: [0.11, 0.33, 0.55], b: [0.13, 0.42, 0.36], fondo: [0.04, 0.08, 0.12], giro: 0.45 },
  distraido: { a: [0.85, 0.18, 0.16], b: [0.45, 0.06, 0.1], fondo: [0.1, 0.03, 0.04], giro: 1.8 },
  pausa: { a: [0.86, 0.55, 0.12], b: [0.45, 0.25, 0.08], fondo: [0.09, 0.07, 0.04], giro: 0.15 },
}

const VERTICES = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`

// Remolino: se tuerce el espacio alrededor del centro según la distancia y luego
// se deforma con ondas encadenadas. El resultado se pinta con tres tonos.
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
  vec2 uv = (gl_FragCoord.xy - 0.5 * res) / min(res.x, res.y);
  float r = length(uv);
  float ang = atan(uv.y, uv.x) + (t * 0.04 * giro) + r * (2.2 + giro * 0.8) - pulso * 2.5 / (0.4 + r);
  vec2 q = vec2(cos(ang), sin(ang)) * r * 3.2;
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    q += vec2(sin(q.y * 1.3 + t * 0.11 + fi), cos(q.x * 1.1 - t * 0.09 + fi * 1.7)) * 0.42;
  }
  float v = 0.5 + 0.5 * sin(q.x + q.y);
  float w = 0.5 + 0.5 * sin(length(q) * 1.6 - t * 0.15);
  vec3 col = mix(cf, ca, smoothstep(0.15, 0.85, v));
  col = mix(col, cb, smoothstep(0.35, 0.95, w) * 0.75);
  col *= 1.0 - smoothstep(0.55, 1.25, r) * 0.55;
  gl_FragColor = vec4(col, 1.0);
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
    let actual = { ...destino.current }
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
      }
      tiempo += dt * (1 + pulso.current * 6)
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
      <div className="fondo-viñeta" />
    </div>
  )
}
