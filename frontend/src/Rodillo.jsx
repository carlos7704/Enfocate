import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { sfx } from './sonido.js'
import { useVisto } from './visto.js'
import { permite } from './apariencia.js'

// Número como rodillo de tragamonedas: cada cifra es una tira 0-9 que gira
// hacia adelante hasta su nuevo valor (si "da la vuelta", sigue a la siguiente
// tira y luego se acomoda sin que se note). Las cifras de la izquierda paran
// un poco después, y cada una da un tic suave al llegar.
const TIRA = '01234567890123456789'.split('')
const quieto = () => !permite('rodillos')

// sentido "adelante": siempre gira hacia adelante (como tragamonedas).
// sentido "corto": gira por el camino más corto (para relojes que cuentan hacia atrás).
function Cifra({ n, orden, duracion, sonido, sentido }) {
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
    // Lugares en la tira (0 a 19, la tira trae dos vueltas de 0 a 9).
    let desde = antes
    let hasta = n > antes ? n : n + 10
    if (sentido === 'corto' && (n - antes + 10) % 10 > 5) {
      // Hacia atrás: baja por la tira (si da la vuelta, arranca en la segunda copia).
      desde = n < antes ? antes : antes + 10
      hasta = n
    }
    const ms = duracion + orden * 110
    el.style.transition = 'none'
    el.style.transform = `translateY(${-desde * 5}%)`
    el.getBoundingClientRect()
    el.style.transition = `transform ${ms}ms cubic-bezier(.22, 1, .36, 1)`
    el.style.transform = `translateY(${-hasta * 5}%)`
    const fin = setTimeout(() => {
      el.style.transition = 'none'
      el.style.transform = `translateY(${-n * 5}%)`
      if (sonido) sfx('tic', Math.min(1, orden * 0.2))
    }, ms)
    return () => clearTimeout(fin)
  }, [n, orden, duracion, sonido, sentido])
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

// Cualquier texto con cifras ("24:59", "1:05:00"): las cifras giran y lo demás queda fijo.
// Cada cifra se cuenta desde la derecha para que conserve su lugar si el texto crece.
export function RodilloTexto({ texto, duracion = 520, sonido = true, sentido = 'adelante', orden = true }) {
  const letras = String(texto).split('')
  return (
    <span className="rodillo" aria-label={String(texto)}>
      {letras.map((c, i) => {
        const desdeDerecha = letras.length - 1 - i
        if (!/[0-9]/.test(c)) return <span key={`s${desdeDerecha}`} className="rodillo-signo" aria-hidden="true">{c}</span>
        return <Cifra key={desdeDerecha} n={Number(c)} orden={orden ? i : 0} duracion={duracion} sonido={sonido} sentido={sentido} />
      })}
    </span>
  )
}

export default function Rodillo({ valor, duracion = 520, sonido = true }) {
  const v = Math.round(Number(valor) || 0)
  return <RodilloTexto texto={String(v)} duracion={duracion} sonido={sonido} />
}

// Números de Métricas: empiezan en ceros y, cuando aparecen en pantalla (con el
// scroll), ruedan hasta su valor, una cifra tras otra. Sirve con cualquier texto:
// "3 h 00 min", "77%", "1.7"… (solo giran las cifras). Sin tic para no saturar.
const ceros = (texto) => String(texto).replace(/[0-9]/g, '0')
export function RodilloEntrada({ texto, retraso = 0, duracion = 1100, alEmpezar }) {
  const ref = useRef(null)
  const visto = useRetrasado(useVisto(ref), retraso)
  const avisado = useRef(false)
  useEffect(() => {
    if (!visto || avisado.current || !alEmpezar) return
    avisado.current = true
    // Cuánto tarda en pararse la última cifra (cada cifra para 110 ms después).
    const cifras = (String(texto).match(/[0-9]/g) || []).length
    alEmpezar(cifras ? duracion + (cifras - 1) * 110 : 0)
  }, [visto, alEmpezar, texto, duracion])
  return (
    <span ref={ref} className="rodillo-entrada">
      <RodilloTexto texto={visto ? texto : ceros(texto)} duracion={duracion} sonido={false} />
    </span>
  )
}

// Se vuelve verdadero un rato después de que `listo` lo es.
function useRetrasado(listo, ms) {
  const [ya, setYa] = useState(false)
  useEffect(() => {
    if (!listo) return
    const t = setTimeout(() => setYa(true), ms)
    return () => clearTimeout(t)
  }, [listo, ms])
  return ya || (listo && quieto())
}
