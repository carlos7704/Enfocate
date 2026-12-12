// Gráficas hechas a mano con SVG (sin librerías), con el estilo del juego.
import { useEffect, useRef, useState } from 'react'

// Colores de las series. Validados para daltonismo sobre el fondo oscuro de los paneles.
export const COLOR_COMPLETO = '#16a6c4'
export const COLOR_LINEA_BASE = '#d08a00'

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export function diaCorto(iso) {
  const [, m, d] = iso.split('-')
  return `${Number(d)} ${MESES[Number(m) - 1]}`
}

const ALTO = 220
const MARGEN = { arriba: 16, derecha: 12, abajo: 28, izquierda: 40 }

function useAncho() {
  const ref = useRef(null)
  const [ancho, setAncho] = useState(600)
  useEffect(() => {
    if (!ref.current) return
    const obs = new ResizeObserver(([e]) => setAncho(Math.max(240, e.contentRect.width)))
    obs.observe(ref.current)
    return () => obs.disconnect()
  }, [])
  return [ref, ancho]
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
export function Columnas({ datos, valor, color, formato = (v) => v, globo, etiqueta }) {
  const [ref, ancho] = useAncho()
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
    <div ref={ref} className="grafica" onPointerLeave={() => setActivo(null)}>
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
            <g key={d.dia}>
              {/* zona invisible más grande que la barra para que sea fácil pasar el mouse */}
              <rect
                x={cx - banda / 2}
                y={MARGEN.arriba}
                width={banda}
                height={base - MARGEN.arriba}
                fill="transparent"
                onPointerEnter={() => setActivo({ i, x: cx, y: top })}
              />
              {camino && <path d={camino} fill={color(d)} opacity={activo && activo.i !== i ? 0.45 : 1} pointerEvents="none" />}
              {i % cada === 0 && (
                <text x={cx} y={ALTO - 8} className="grafica-eje" textAnchor="middle">
                  {diaCorto(d.dia)}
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

// Línea con puntos, una referencia punteada (promedio) y guía vertical al pasar el mouse.
export function Linea({ datos, valor, color, maximo, formato = (v) => v, globo, referencia, etiqueta }) {
  const [ref, ancho] = useAncho()
  const [activo, setActivo] = useState(null)
  const ticks = marcas(maximo ?? Math.max(...datos.map(valor), 0))
  const tope = ticks[ticks.length - 1] || 1
  const y = (v) => MARGEN.arriba + (ALTO - MARGEN.arriba - MARGEN.abajo) * (1 - v / tope)
  const ancho_util = ancho - MARGEN.izquierda - MARGEN.derecha
  const x = (i) => MARGEN.izquierda + (datos.length === 1 ? ancho_util / 2 : (ancho_util * i) / (datos.length - 1))
  const puntos = datos.map((d, i) => [x(i), y(valor(d))])
  const cada = Math.ceil(datos.length / Math.max(1, Math.floor((ancho - 60) / 56)))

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
    <div ref={ref} className="grafica" onPointerLeave={() => setActivo(null)}>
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
        {puntos.length > 1 && (
          <>
            <path
              d={`M${puntos[0][0]},${y(0)} ${puntos.map(([a, b]) => `L${a},${b}`).join(' ')} L${puntos[puntos.length - 1][0]},${y(0)} Z`}
              fill={color}
              opacity="0.1"
            />
            <polyline
              points={puntos.map((p) => p.join(',')).join(' ')}
              fill="none"
              stroke={color}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </>
        )}
        {activo !== null && (
          <line x1={puntos[activo][0]} x2={puntos[activo][0]} y1={MARGEN.arriba} y2={y(0)} className="grafica-guia" />
        )}
        {puntos.map(([a, b], i) => (
          <circle key={i} cx={a} cy={b} r={activo === i ? 6 : 4} fill={color} stroke="var(--panel)" strokeWidth="2" />
        ))}
        {datos.map(
          (d, i) =>
            i % cada === 0 && (
              <text key={d.dia} x={x(i)} y={ALTO - 8} className="grafica-eje" textAnchor="middle">
                {diaCorto(d.dia)}
              </text>
            ),
        )}
        <line x1={MARGEN.izquierda} x2={ancho - MARGEN.derecha} y1={y(0)} y2={y(0)} className="grafica-base" />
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
