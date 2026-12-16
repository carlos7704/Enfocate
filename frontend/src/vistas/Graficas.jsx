// Gráficas hechas a mano con SVG (sin librerías), con el estilo del juego.
import { useEffect, useRef, useState } from 'react'
import { fecha, t } from '../idioma.js'

// Colores de las series. Validados para daltonismo sobre el fondo oscuro de los paneles.
export const COLOR_COMPLETO = '#16a6c4'
export const COLOR_LINEA_BASE = '#d08a00'

// "13 dic", "Dec 13", "12月13日"… según el idioma elegido.
export function diaCorto(iso) {
  const [a, m, d] = iso.split('-').map(Number)
  return fecha(new Date(a, m - 1, d), { day: 'numeric', month: 'short' })
}

const ALTO = 220

// Gráficas que se dibujan: al llegar a ellas con el scroll, la línea se traza
// de izquierda a derecha como un lápiz (arranca y frena suave) y cada punto
// aparece justo cuando la línea llega a él; las barras crecen una tras otra.
// Con movimiento reducido salen quietas.
const TRAZO_MS = 1600
const quieto = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
// Momento (ms) en que el trazo llega a la fracción f del ancho. Es la inversa de
// la curva suave de ida y vuelta (1 - cos(πt)) / 2: lento al inicio y al final.
const llega = (f) => (TRAZO_MS * Math.acos(1 - 2 * Math.min(1, Math.max(0, f)))) / Math.PI

const MARGEN = { arriba: 16, derecha: 12, abajo: 28, izquierda: 40 }

// Ancho de la gráfica y si ya se vio en pantalla (se dibuja al llegar a ella con el scroll).
function useAncho() {
  const ref = useRef(null)
  const [ancho, setAncho] = useState(600)
  const [vista, setVista] = useState(false)
  useEffect(() => {
    if (!ref.current) return
    const obs = new ResizeObserver(([e]) => setAncho(Math.max(240, e.contentRect.width)))
    obs.observe(ref.current)
    const ojo = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        setVista(true)
        ojo.disconnect()
      }
    }, { threshold: 0.35 })
    ojo.observe(ref.current)
    return () => {
      obs.disconnect()
      ojo.disconnect()
    }
  }, [])
  return [ref, ancho, vista]
}

// Marcas redondas del eje: 0, 25, 50... según el máximo.
function marcas(maximo) {
  if (maximo <= 0) return [0, 1]
  const paso0 = maximo / 4
  const potencia = 10 ** Math.floor(Math.log10(paso0))
  const paso = [1, 2, 2.5, 5, 10].map((f) => f * potencia).find((p) => p >= paso0)
  const lista = []
  for (let v = 0; v <= maximo + paso * 0.001; v += paso) lista.push(Math.round(v * 100) / 100)
  if (lista[lista.length - 1] < maximo) lista.push(lista[lista.length - 1] + paso)
  return lista
}

function Ejes({ ancho, ticks, y, formato }) {
  return (
    <g>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={MARGEN.izquierda} x2={ancho - MARGEN.derecha} y1={y(t)} y2={y(t)} className="grafica-rejilla" />
          <text x={MARGEN.izquierda - 8} y={y(t)} className="grafica-eje" textAnchor="end" dominantBaseline="middle">
            {formato(t)}
          </text>
        </g>
      ))}
    </g>
  )
}

function Globo({ globo }) {
  if (!globo) return null
  return (
    <div className="grafica-globo" style={{ left: globo.x, top: globo.y }}>
      <b>{globo.titulo}</b>
      {globo.filas.map(([color, texto]) => (
        <div key={texto}>
          {color && <i style={{ background: color }} />}
          {texto}
        </div>
      ))}
    </div>
  )
}

// Columnas: una por día. color(d) decide la serie; globo(d) da el texto al pasar el mouse.
export function Columnas({ datos, valor, color, formato = (v) => v, globo, etiqueta, rotulo = (d) => diaCorto(d.dia) }) {
  const [ref, ancho, vista] = useAncho()
  const [activo, setActivo] = useState(null)
  const maximo = Math.max(...datos.map(valor), 0)
  const ticks = marcas(maximo)
  const tope = ticks[ticks.length - 1] || 1
  const y = (v) => MARGEN.arriba + (ALTO - MARGEN.arriba - MARGEN.abajo) * (1 - v / tope)
  const banda = (ancho - MARGEN.izquierda - MARGEN.derecha) / Math.max(1, datos.length)
  const grosor = Math.min(24, banda - 2)
  const base = y(0)
  const cada = Math.ceil(datos.length / Math.max(1, Math.floor((ancho - 60) / 56)))
  return (
    <div ref={ref} className={`grafica ${vista ? 'vista' : 'sin-ver'}`} onPointerLeave={() => setActivo(null)}>
      <svg width={ancho} height={ALTO} role="img" aria-label={etiqueta}>
        <Ejes ancho={ancho} ticks={ticks} y={y} formato={formato} />
        {datos.map((d, i) => {
          const v = valor(d)
          const cx = MARGEN.izquierda + banda * i + banda / 2
          const alto = Math.max(0, base - y(v))
          const r = Math.min(4, alto, grosor / 2)
          const x = cx - grosor / 2
          const top = base - alto
          const camino = alto
            ? `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + grosor - r} Q${x + grosor},${top} ${x + grosor},${top + r} V${base} Z`
            : ''
          return (
            <g key={d.dia ?? i}>
              {/* zona invisible más grande que la barra para que sea fácil pasar el mouse */}
              <rect
                x={cx - banda / 2}
                y={MARGEN.arriba}
                width={banda}
                height={base - MARGEN.arriba}
                fill="transparent"
                onPointerEnter={() => setActivo({ i, x: cx, y: top })}
              />
              {camino && (
                <path
                  d={camino}
                  fill={color(d)}
                  opacity={activo && activo.i !== i ? 0.45 : 1}
                  pointerEvents="none"
                  className="grafica-barra"
                  style={quieto() ? undefined : { animationDelay: `${Math.round((i / Math.max(1, datos.length)) * 500)}ms` }}
                />
              )}
              {i % cada === 0 && (
                <text x={cx} y={ALTO - 8} className="grafica-eje" textAnchor="middle">
                  {rotulo(d)}
                </text>
              )}
            </g>
          )
        })}
        <line x1={MARGEN.izquierda} x2={ancho - MARGEN.derecha} y1={base} y2={base} className="grafica-base" />
      </svg>
      <Globo globo={activo && { x: activo.x, y: activo.y, ...globo(datos[activo.i]) }} />
    </div>
  )
}

// Letra del día de la semana (D L M M J V S), como en las apps de idiomas.
// Iniciales de lunes a domingo (el mismo texto que usa la racha).
const letras = () => t('L M M J V S D').split(' ')
function letraDia(iso) {
  const [a, m, d] = iso.split('-').map(Number)
  return letras()[(new Date(a, m - 1, d).getDay() + 6) % 7]
}

// Encabezado de la gráfica: punto + nombre de la serie a la izquierda, total grande a la derecha.
export function CabeceraGrafica({ titulo, series, total, detalle }) {
  return (
    <div className="grafica-cabecera">
      <div>
        <h3>{titulo}</h3>
        <div className="leyenda">
          {series.map(([color, nombre]) => (
            <span key={nombre}>
              <i className="punto" style={{ background: color }} />
              {nombre}
            </span>
          ))}
        </div>
      </div>
      {total != null && (
        <div className="grafica-total">
          <b>{total}</b>
          {detalle && <small>{detalle}</small>}
        </div>
      )}
    </div>
  )
}

// Línea con puntos grandes y rejilla suave. color puede ser un texto o una función por día
// (así cada tramo toma el color del modo del día al que llega).
export function Linea({ datos, valor, color, maximo, formato = (v) => v, globo, referencia, etiqueta }) {
  const [ref, ancho, vista] = useAncho()
  const [activo, setActivo] = useState(null)
  const colorDe = typeof color === 'function' ? color : () => color
  const ticks = marcas(maximo ?? Math.max(...datos.map(valor), 0))
  const tope = ticks[ticks.length - 1] || 1
  const y = (v) => MARGEN.arriba + (ALTO - MARGEN.arriba - MARGEN.abajo) * (1 - v / tope)
  const margenX = 14
  const ancho_util = ancho - MARGEN.izquierda - MARGEN.derecha - margenX * 2
  const x = (i) =>
    MARGEN.izquierda + margenX + (datos.length === 1 ? ancho_util / 2 : (ancho_util * i) / (datos.length - 1))
  const puntos = datos.map((d, i) => [x(i), y(valor(d))])
  const pocos = datos.length <= 10
  const cada = pocos ? 1 : Math.ceil(datos.length / Math.max(1, Math.floor((ancho - 60) / 56)))

  function mover(e) {
    const caja = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - caja.left
    let mejor = 0
    puntos.forEach(([xx], i) => {
      if (Math.abs(xx - px) < Math.abs(puntos[mejor][0] - px)) mejor = i
    })
    setActivo(mejor)
  }

  return (
    <div ref={ref} className={`grafica ${vista ? 'vista' : 'sin-ver'}`} onPointerLeave={() => setActivo(null)}>
      <svg width={ancho} height={ALTO} role="img" aria-label={etiqueta} onPointerMove={mover}>
        <Ejes ancho={ancho} ticks={ticks} y={y} formato={formato} />
        {referencia && (
          <g>
            <line
              x1={MARGEN.izquierda}
              x2={ancho - MARGEN.derecha}
              y1={y(referencia.valor)}
              y2={y(referencia.valor)}
              className="grafica-referencia"
            />
            <text x={ancho - MARGEN.derecha} y={y(referencia.valor) - 6} className="grafica-eje" textAnchor="end">
              {referencia.nombre} {formato(referencia.valor)}
            </text>
          </g>
        )}
        {activo !== null && (
          <line x1={puntos[activo][0]} x2={puntos[activo][0]} y1={MARGEN.arriba} y2={y(0)} className="grafica-guia" />
        )}
        {puntos.slice(1).map(([a, b], i) => {
          // Cada tramo se dibuja justo cuando el trazo pasa por él.
          const largo = Math.hypot(a - puntos[i][0], b - puntos[i][1])
          const ini = llega(i / (puntos.length - 1))
          const fin = llega((i + 1) / (puntos.length - 1))
          return (
            <line
              key={i}
              x1={puntos[i][0]}
              y1={puntos[i][1]}
              x2={a}
              y2={b}
              stroke={colorDe(datos[i + 1])}
              strokeWidth="3"
              strokeLinecap="round"
              className="grafica-tramo"
              style={
                quieto()
                  ? undefined
                  : {
                      // El hueco es un poco más largo y el trazo arranca 4 px antes, así la
                      // punta redonda no se asoma como puntito antes de tiempo.
                      strokeDasharray: `${largo} ${largo + 8}`,
                      strokeDashoffset: largo + 4,
                      animation: `traza-tramo ${Math.max(16, fin - ini).toFixed(0)}ms linear ${ini.toFixed(0)}ms both`,
                    }
              }
            />
          )
        })}
        {puntos.map(([a, b], i) => (
          <circle
            key={i}
            cx={a}
            cy={b}
            r={activo === i ? 8 : 6}
            fill={colorDe(datos[i])}
            stroke="var(--panel)"
            strokeWidth="3"
            className="grafica-punto"
            style={quieto() ? undefined : { animationDelay: `${Math.max(0, llega(datos.length === 1 ? 0 : i / (datos.length - 1)) - 140).toFixed(0)}ms` }}
          />
        ))}
        {datos.map(
          (d, i) =>
            i % cada === 0 && (
              <text
                key={d.dia}
                x={x(i)}
                y={ALTO - 8}
                className={`grafica-eje ${pocos ? 'grafica-letra' : ''} ${activo === i ? 'activa' : ''}`}
                textAnchor="middle"
              >
                {pocos ? letraDia(d.dia) : diaCorto(d.dia)}
              </text>
            ),
        )}
      </svg>
      <Globo globo={activo !== null && { x: puntos[activo][0], y: puntos[activo][1], ...globo(datos[activo]) }} />
    </div>
  )
}

export function Leyenda({ series }) {
  return (
    <div className="leyenda">
      {series.map(([color, nombre]) => (
        <span key={nombre}>
          <i style={{ background: color }} />
          {nombre}
        </span>
      ))}
    </div>
  )
}
