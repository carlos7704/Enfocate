import { useEffect, useRef, useState } from 'react'
import { sfx } from '../sonido.js'
import { t } from '../idioma.js'

// Las tarjetas que dejaste abiertas con un clic se recuerdan (localStorage "plegables_fijos").
const leerFijos = () => {
  try {
    return JSON.parse(localStorage.getItem('plegables_fijos')) || {}
  } catch {
    return {}
  }
}

const RETRASO_ABRIR = 120 // ms: pasar de largo no despliega nada
const RETRASO_CERRAR = 250

// Tarjeta que solo enseña su resumen. Al pasar el mouse por el resumen se despliega todo;
// un clic en el resumen la deja abierta. "siempre" va siempre a la vista (por ejemplo el mapa
// de hábitos): pasar por ahí no la despliega, pero tampoco la cierra si ya estaba abierta.
// Solo se anima el alto (grid-template-rows) y transform, nunca opacity desde 0.
// Con "abierta" + "alPedir" la controla quien la usa (acordeón: una abierta a la vez):
// alPedir(true) al pasar el mouse por el resumen y alPedir(false) al salir de la tarjeta.
export default function Plegable({ id, className = '', resumen, siempre, children, abierta, alPedir }) {
  const [fijo, setFijo] = useState(() => !!leerFijos()[id])
  const [propio, setPropio] = useState(false)
  const controlada = abierta !== undefined
  const abierto = controlada ? abierta : propio
  const setAbierto = (v) => (controlada ? alPedir?.(v) : setPropio(v))
  const reloj = useRef(null)
  useEffect(() => () => clearTimeout(reloj.current), [])
  const programar = (valor, ms) => {
    clearTimeout(reloj.current)
    reloj.current = setTimeout(() => setAbierto(valor), ms)
  }
  const alternar = () => {
    // En acordeón no se fija: el clic solo la abre (y se queda abierta mientras estés en ella).
    if (controlada) return (clearTimeout(reloj.current), alPedir?.(true))
    const nuevo = !fijo
    setFijo(nuevo)
    sfx(nuevo ? 'abrir' : 'cerrar')
    if (id) localStorage.setItem('plegables_fijos', JSON.stringify({ ...leerFijos(), [id]: nuevo }))
  }
  const abrir = () => programar(true, RETRASO_ABRIR)
  return (
    <div
      className={`tarjeta plegable ${abierto || (!controlada && fijo) ? 'abierto' : ''} ${!controlada && fijo ? 'fijo' : ''} ${className}`}
      onPointerLeave={() => programar(false, RETRASO_CERRAR)}
      onPointerEnter={() => (controlada ? abrir() : abierto && clearTimeout(reloj.current))}
    >
      <div
        className="plegable-resumen"
        role="button"
        tabIndex={0}
        aria-expanded={abierto || (!controlada && fijo)}
        title={controlada ? undefined : fijo ? t('Clic para cerrar') : t('Clic para dejarlo abierto')}
        onClick={alternar}
        onPointerEnter={abrir}
        onFocus={(e) => e.target.matches(':focus-visible') && setAbierto(true)}
        onBlur={() => setAbierto(false)}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return
          e.preventDefault()
          alternar()
        }}
      >
        {resumen}
        <span className="plegable-flecha" aria-hidden="true">
          ▾
        </span>
      </div>
      {siempre && <div className="plegable-siempre">{siempre}</div>}
      <div className="plegable-cuerpo" onPointerEnter={() => abierto && clearTimeout(reloj.current)}>
        <div>
          <div className="plegable-dentro">{children}</div>
        </div>
      </div>
    </div>
  )
}
