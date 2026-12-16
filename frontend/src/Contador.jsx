import { useEffect, useRef, useState } from 'react'
import { sfx } from './sonido.js'
import Rodillo from './Rodillo.jsx'

// Número que "corre" hasta su nuevo valor en vez de cambiar de golpe,
// como los marcadores de los videojuegos. Cuando sube, da un golpe: crece,
// se ladea y se acomoda (clase "golpe" en estilos.css). Con sonido={false}
// el golpe se ve pero no suena.
// Los enteros con golpe (monedas, racha) giran como rodillo de tragamonedas
// (Rodillo.jsx); con rodillo={false} vuelve al número que corre.
export default function Contador({ valor, duracion = 600, decimales = 0, formato, desdeCero = false, golpe = true, sonido = true, rodillo = true }) {
  const conRodillo = rodillo && golpe && !formato && decimales === 0 && !desdeCero
  const inicial = desdeCero ? 0 : valor
  const [mostrado, setMostrado] = useState(inicial)
  const [golpes, setGolpes] = useState(0)
  const desde = useRef(inicial)
  const actual = useRef(inicial)
  const previo = useRef(valor)

  useEffect(() => {
    if (typeof valor !== 'number' || Number.isNaN(valor)) return
    if (golpe && typeof previo.current === 'number' && valor > previo.current) {
      setGolpes((g) => g + 1)
      if (sonido && !conRodillo) sfx('golpe')
    }
    previo.current = valor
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
  }, [valor, duracion, golpe, sonido, conRodillo])

  const numero = typeof mostrado === 'number' ? Number(mostrado.toFixed(decimales)) : mostrado
  const texto = formato ? formato(numero) : numero
  if (!golpe) return <>{texto}</>
  if (conRodillo)
    return (
      <span key={golpes} className={`contador con-rodillo ${golpes ? 'golpe' : ''}`}>
        <Rodillo valor={valor} sonido={sonido} />
      </span>
    )
  // La llave cambia con cada golpe para que la animación vuelva a empezar.
  return (
    <span key={golpes} className={`contador ${golpes ? 'golpe' : ''}`}>
      {texto}
    </span>
  )
}
