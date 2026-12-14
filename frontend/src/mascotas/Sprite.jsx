import { useMemo } from 'react'
import { aRects, contorno, TAM } from './pixel.js'
import { COSMETICOS, RANURAS, REF } from './cosmeticos.js'
import { MASCOTAS, paleta } from './mascotas.js'

const cache = new Map()

// Arma las capas: cuerpo → cuello → lentes → sombrero. Cada cosmético se mueve
// desde su punto de referencia hasta el punto de anclaje de ESA mascota.
export function capas(mascotaId, puesto = {}, tema = 'original', propios = null) {
  const pal = paleta(mascotaId, tema, propios)
  const clave = `${mascotaId}|${RANURAS.map((r) => puesto[r.id] || '').join('|')}|${pal.cuerpo[1]}|${pal.detalle[1]}`
  if (cache.has(clave)) return cache.get(clave)
  const m = MASCOTAS.find((x) => x.id === mascotaId) || MASCOTAS[0]
  const lista = [m.dibuja(pal)]
  if (m.extraSinSombrero && !puesto.cabeza) lista.unshift(m.extraSinSombrero())
  for (const r of RANURAS) {
    const c = COSMETICOS.find((x) => x.id === puesto[r.id])
    if (!c) continue
    const a = m.anclas[r.id]
    lista.push(c.dibuja(a.sep).movido(a.x - REF.x, a.y - REF.y))
  }
  const resultado = lista.map((l) => ({ borde: aRects(contorno(l)), relleno: aRects(l) }))
  cache.set(clave, resultado)
  return resultado
}

export default function Sprite({ mascota = 'foco', puesto = {}, tema, propios, tamano = 128, anima = true, className = '' }) {
  const lista = useMemo(
    () => capas(mascota, puesto, tema, propios),
    [mascota, puesto.cabeza, puesto.ojos, puesto.cuello, tema, propios?.cuerpo, propios?.detalle],
  )
  return (
    <svg
      className={`sprite ${anima ? 'sprite-vivo' : ''} ${className}`}
      width={tamano}
      height={tamano}
      viewBox={`-2 -2 ${TAM + 4} ${TAM + 4}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <ellipse className="sprite-sombra" cx="16" cy="32.2" rx="9" ry="1.4" fill="#0006" />
      <g className="sprite-cuerpo">
        {lista.map((capa, i) => (
          <g key={i}>
            {capa.borde.map((r, k) => <rect key={`b${k}`} x={r.x} y={r.y} width={r.w} height="1" fill={r.c} />)}
            {capa.relleno.map((r, k) => <rect key={k} x={r.x} y={r.y} width={r.w} height="1" fill={r.c} />)}
          </g>
        ))}
      </g>
    </svg>
  )
}
