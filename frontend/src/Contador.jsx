import { useEffect, useRef, useState } from 'react'

// Número que "corre" hasta su nuevo valor en vez de cambiar de golpe,
// como los marcadores de los videojuegos.
export default function Contador({ valor, duracion = 600, decimales = 0, formato, desdeCero = false }) {
  const inicial = desdeCero ? 0 : valor
  const [mostrado, setMostrado] = useState(inicial)
  const desde = useRef(inicial)
  const actual = useRef(inicial)

  useEffect(() => {
    if (typeof valor !== 'number' || Number.isNaN(valor)) return
    desde.current = actual.current
    const inicio = performance.now()
    let marco
    function paso(t) {
      const avance = Math.min(1, (t - inicio) / duracion)
      const suave = 1 - Math.pow(1 - avance, 3)
      const v = desde.current + (valor - desde.current) * suave
      actual.current = v
      setMostrado(v)
      if (avance < 1) marco = requestAnimationFrame(paso)
    }
    marco = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(marco)
  }, [valor, duracion])

  const numero = typeof mostrado === 'number' ? Number(mostrado.toFixed(decimales)) : mostrado
  return <>{formato ? formato(numero) : numero}</>
}
