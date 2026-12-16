import { useMemo, useRef } from 'react'
import { aRects, contorno, TAM } from './pixel.js'
import { COSMETICOS, RANURAS, REF } from './cosmeticos.js'
import { conCara, MASCOTAS, paleta } from './mascotas.js'
import { useMirada } from './mirada.js'

const cache = new Map()

// Arma las capas: cuerpo → cuello → lentes → sombrero. Cada cosmético se mueve
// desde su punto de referencia hasta el punto de anclaje de ESA mascota.
// `cara` = hacia dónde miran los ojos y si están cerrados (mirada.js).
export function capas(mascotaId, puesto = {}, tema = 'original', propios = null, cara = null) {
  const pal = paleta(mascotaId, tema, propios)
  const ojos = cara ? `${cara.dx},${cara.dy},${cara.cerrado ? 1 : 0}` : ''
  const clave = `${mascotaId}|${RANURAS.map((r) => puesto[r.id] || '').join('|')}|${pal.cuerpo[1]}|${pal.detalle[1]}|${ojos}`
  if (cache.has(clave)) return cache.get(clave)
  const m = MASCOTAS.find((x) => x.id === mascotaId) || MASCOTAS[0]
  const lista = [conCara(cara, () => m.dibuja(pal))]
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

// mirada: los ojos siguen al cursor y parpadea. dormir: además se duerme si
// dejas el mouse quieto (no en la sesión, ahí manda el ánimo).
export default function Sprite({ mascota = 'foco', puesto = {}, tema, propios, tamano = 128, anima = true, mirada = false, dormir = false, cerrado = false, className = '' }) {
  const ref = useRef(null)
  const vista = useMirada(ref, { activa: mirada, dormir })
  const cara = cerrado ? { ...vista, cerrado: true } : vista
  const usaCara = (mirada || cerrado) && (cara.dx || cara.dy || cara.cerrado) ? cara : null
  const lista = useMemo(
    () => capas(mascota, puesto, tema, propios, usaCara),
    [mascota, puesto.cabeza, puesto.ojos, puesto.cuello, tema, propios?.cuerpo, propios?.detalle, usaCara?.dx, usaCara?.dy, usaCara?.cerrado],
  )
  return (
    <svg
      ref={ref}
      className={`sprite ${anima ? 'sprite-vivo' : ''} ${cara.dormido ? 'sprite-dormido' : ''} ${className}`}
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
      {cara.dormido && (
        <g className="sprite-zzz" fill="#f4f1e8">
          <rect x="25" y="2" width="4" height="1" /><rect x="27" y="3" width="1" height="1" /><rect x="26" y="4" width="1" height="1" /><rect x="25" y="5" width="4" height="1" />
        </g>
      )}
    </svg>
  )
}
