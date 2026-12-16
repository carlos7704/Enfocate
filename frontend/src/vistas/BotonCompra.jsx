import { useEffect, useRef, useState } from 'react'
import { sfx } from '../sonido.js'
import Icono from '../Icono.jsx'
import { t } from '../idioma.js'

const MANTENER_DESDE = 100 // lo que cuesta 100 o más se compra manteniendo presionado
const MS_MANTENER = 750

// Botón de compra. Si es caro, hay que mantenerlo presionado (se va llenando),
// para no comprar nada por accidente. Con el teclado basta con Enter.
export default function BotonCompra({ precio, original, disabled, caro, onComprar, className = '' }) {
  const [llenando, setLlenando] = useState(false)
  const reloj = useRef(null)
  const mantener = precio >= MANTENER_DESDE
  const soltar = () => {
    clearTimeout(reloj.current)
    setLlenando(false)
  }
  useEffect(() => () => clearTimeout(reloj.current), [])
  return (
    <button
      className={`primario boton-compra ${mantener ? 'mantener' : ''} ${llenando ? 'llenando' : ''} ${caro ? 'caro' : ''} ${className}`}
      data-sfx="ninguno"
      disabled={disabled}
      style={{ '--ms-mantener': `${MS_MANTENER}ms` }}
      onPointerDown={(e) => {
        if (!mantener || disabled || e.button !== 0) return
        const boton = e.currentTarget
        // La carta se inclina hacia el mouse y el botón se mueve un poco: sin "capturar" el
        // puntero, el botón creía que te saliste de él y cancelaba la compra.
        boton.setPointerCapture?.(e.pointerId)
        setLlenando(true)
        sfx('carta')
        reloj.current = setTimeout(() => {
          setLlenando(false)
          onComprar(boton)
        }, MS_MANTENER)
      }}
      onPointerUp={soltar}
      onPointerLeave={soltar}
      onPointerCancel={soltar}
      onClick={(e) => {
        // Clic normal en lo barato; en lo caro solo cuenta el teclado (detail 0).
        if (!mantener || e.detail === 0) onComprar(e.currentTarget)
      }}
    >
      <span className="relleno" aria-hidden="true" />
      <span className="boton-compra-texto">
        {original && original !== precio && <s>{original}</s>}
        {precio} <Icono nombre="moneda" tamano={18} />
        {mantener && !disabled && <small>{llenando ? '…' : t('mantén')}</small>}
      </span>
    </button>
  )
}
