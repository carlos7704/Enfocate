import { useLayoutEffect, useRef } from 'react'
import { sfx } from './sonido.js'

// Número como rodillo de tragamonedas: cada cifra es una tira 0-9 que gira
// hacia adelante hasta su nuevo valor (si "da la vuelta", sigue a la siguiente
// tira y luego se acomoda sin que se note). Las cifras de la izquierda paran
// un poco después, y cada una da un tic suave al llegar.
const TIRA = '01234567890123456789'.split('')
const quieto = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function Cifra({ n, orden, duracion, sonido }) {
  const tira = useRef(null)
  const pos = useRef(n)
  useLayoutEffect(() => {
    const el = tira.current
    if (!el) return
    const antes = pos.current
    pos.current = n
    if (antes === n || quieto()) {
      el.style.transition = 'none'
      el.style.transform = `translateY(${-n * 5}%)`
      return
    }
    const destino = n > antes ? n : n + 10
    const ms = duracion + orden * 110
    // Arranca desde donde estaba (sin transición) y luego gira.
    el.style.transition = 'none'
    el.style.transform = `translateY(${-antes * 5}%)`
    el.getBoundingClientRect()
    el.style.transition = `transform ${ms}ms cubic-bezier(.22, 1, .36, 1)`
    el.style.transform = `translateY(${-destino * 5}%)`
    const fin = setTimeout(() => {
      el.style.transition = 'none'
      el.style.transform = `translateY(${-n * 5}%)`
      if (sonido) sfx('tic', Math.min(1, orden * 0.2))
    }, ms)
    return () => clearTimeout(fin)
  }, [n, orden, duracion, sonido])
  return (
    <span className="rodillo-cifra">
      <span ref={tira} className="rodillo-tira" style={{ transform: `translateY(${-n * 5}%)` }}>
        {TIRA.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </span>
    </span>
  )
}

export default function Rodillo({ valor, duracion = 520, sonido = true }) {
  const v = Math.max(0, Math.round(Number(valor) || 0))
  const texto = String(v)
  const negativo = Number(valor) < 0
  // Se cuentan desde la derecha para que cada columna conserve su lugar
  // cuando el número gana una cifra.
  return (
    <span className="rodillo" aria-label={String(Math.round(Number(valor) || 0))}>
      {negativo && <span aria-hidden="true">-</span>}
      {texto.split('').map((d, i) => {
        const desdeDerecha = texto.length - 1 - i
        return <Cifra key={desdeDerecha} n={Number(d)} orden={i} duracion={duracion} sonido={sonido} />
      })}
    </span>
  )
}
