import { useEffect, useRef, useState } from 'react'
import { ARTICULOS } from '../api.js'
import { estallido } from '../efectos.js'
import { sfx } from '../sonido.js'
import Icono from '../Icono.jsx'
import TiendaPropia from './TiendaPropia.jsx'
import MiScreamer from './MiScreamer.jsx'

const DE_SESION = ['radar', 'pausa_extra', 'potenciador', 'escudo']
const MANTENER_DESDE = 100 // lo que cuesta 100 o más se compra manteniendo presionado
const MS_MANTENER = 750

// XP que pide un nivel: 50 × n × (n + 1), igual que en Python.
const xpParaNivel = (n) => 50 * n * (n + 1)

// Botón de compra. Si es caro, hay que mantenerlo presionado (se va llenando),
// para no comprar nada por accidente. Con el teclado basta con Enter.
function BotonCompra({ precio, original, disabled, caro, onComprar, className = '' }) {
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
        {mantener && !disabled && <small>{llenando ? '…' : 'mantén'}</small>}
      </span>
    </button>
  )
}

function Niveles({ hechas, total }) {
  if (!total) return null
  return (
    <span className="niveles-articulo" title={`Nivel ${hechas + 1} de ${total + 1}`}>
      {Array.from({ length: total + 1 }, (_, i) => (
        <i key={i} className={i <= hechas ? 'lleno' : ''} />
      ))}
      <b>NV {hechas + 1}</b>
    </span>
  )
}

function Articulo({ a, perfil, i, comprar, mejorar }) {
  const info = ARTICULOS[a.id] || {}
  const faltaXp = !a.desbloqueado ? Math.max(0, xpParaNivel(a.nivel) - perfil.xp) : 0
  const caro = a.motivo?.startsWith('Te faltan')
  const sig = a.siguiente_mejora
  const sigCara = sig?.motivo?.startsWith('Te faltan')
  return (
    <div
      className={`tarjeta articulo carta repartida ${a.desbloqueado ? '' : 'bloqueado'} ${a.oferta ? 'en-oferta' : ''} ${a.tuyo ? 'es-tuyo' : ''}`}
      style={{ '--i': i }}
    >
      {a.oferta && <span className="cinta-oferta">−{Math.round(a.descuento * 100)}%</span>}
      <div className="articulo-cabeza">
        <div className="icono">
          {a.desbloqueado ? <Icono nombre={info.svg} tamano={34} /> : <Icono nombre="candado" tamano={30} />}
        </div>
        <div className="articulo-titulo">
          <h3>{info.nombre || a.id}</h3>
          <Niveles hechas={a.nivel_mejora} total={a.mejoras_total} />
        </div>
      </div>
      <p>{a.efecto}</p>

      {a.guardados !== null && a.guardados !== undefined && (
        <div className="ranuras" title="Cuántos tienes guardados">
          {Array.from({ length: a.capacidad }, (_, k) => (
            <span key={k} className={k < a.guardados ? 'llena' : ''}>
              {k < a.guardados && <Icono nombre={info.svg} tamano={18} />}
            </span>
          ))}
          <small>
            Guardados {a.guardados}/{a.capacidad}
          </small>
        </div>
      )}
      {a.id === 'tienda_personalizada' && a.tuyo && <small className="dato-articulo">Espacio para {a.capacidad} recompensa{a.capacidad > 1 ? 's' : ''}</small>}

      {!a.desbloqueado ? (
        <div className="falta-nivel">
          <span>
            NIVEL {a.nivel} · te faltan {faltaXp} XP
          </span>
          <div className="barra-xp-mini">
            <i style={{ transform: `scaleX(${Math.min(1, perfil.xp / xpParaNivel(a.nivel))})` }} />
          </div>
        </div>
      ) : a.tuyo ? (
        <span className="sello-tuyo">
          <Icono nombre="check" tamano={18} /> Es tuyo
        </span>
      ) : (
        (
          <>
            <BotonCompra
              precio={a.precio}
              original={a.precio_original}
              disabled={!a.disponible}
              caro={caro}
              onComprar={(b) => comprar(a.id, b)}
            />
            {a.motivo && <small className={`motivo ${caro ? 'falta' : ''}`}>{a.motivo}</small>}
          </>
        )
      )}

      {a.mejoras_total > 0 && a.desbloqueado && (
        <div className="mejora">
          {sig ? (
            <>
              <div className="mejora-fila">
              <span className="mejora-titulo">
                <Icono nombre="arriba" tamano={16} /> Nv {a.nivel_mejora + 2}: {sig.efecto}
              </span>
              <BotonCompra
                className="azul"
                precio={sig.precio}
                disabled={!sig.disponible}
                caro={sigCara}
                onComprar={(b) => mejorar(a.id, b)}
              />
              </div>
              {sig.motivo && <small className={`motivo ${sigCara ? 'falta' : ''}`}>{sig.motivo}</small>}
            </>
          ) : (
            <span className="mejora-titulo maximo">
              <Icono nombre="estrella" tamano={16} /> Nivel máximo
            </span>
          )}
        </div>
      )}
    </div>
  )
}

function tiempoHastaMedianoche() {
  const ahora = new Date()
  const fin = new Date(ahora)
  fin.setHours(24, 0, 0, 0)
  const min = Math.ceil((fin - ahora) / 60000)
  return `${Math.floor(min / 60)} h ${min % 60} min`
}

function Oferta({ a, comprar }) {
  const [resta, setResta] = useState(tiempoHastaMedianoche)
  useEffect(() => {
    const t = setInterval(() => setResta(tiempoHastaMedianoche()), 30000)
    return () => clearInterval(t)
  }, [])
  const info = ARTICULOS[a.id] || {}
  return (
    <div className="tarjeta oferta-dia">
      <div className="oferta-icono">
        <Icono nombre={a.desbloqueado ? info.svg : 'candado'} tamano={64} />
      </div>
      <div className="oferta-texto">
        <span className="oferta-etiqueta">Oferta del día · −{Math.round(a.descuento * 100)}%</span>
        <h2>{info.nombre}</h2>
        <p>{a.efecto}</p>
        <small className="nota">Cambia en {resta}.{DE_SESION.includes(a.id) ? ' Cómprala durante una sesión.' : ''}</small>
      </div>
      <div className="oferta-compra">
        {a.desbloqueado && !a.tuyo ? (
          <BotonCompra
            precio={a.precio}
            original={a.precio_original}
            disabled={!a.disponible}
            caro={a.motivo?.startsWith('Te faltan')}
            onComprar={(b) => comprar(a.id, b)}
          />
        ) : (
          <small className="motivo">{a.tuyo ? 'Ya es tuyo' : `Se desbloquea en nivel ${a.nivel}`}</small>
        )}
        {a.desbloqueado && !a.tuyo && a.motivo && <small className="motivo">{a.motivo}</small>}
      </div>
    </div>
  )
}

export default function Tienda({ perfil, accion, avisar, recargarPerfil }) {
  if (!perfil) return null
  async function comprar(id, boton) {
    const r = await accion('/api/tienda/comprar', { articulo: id })
    if (r) {
      sfx('compra')
      estallido(boton, { simbolo: ARTICULOS[id]?.icono || '✨', cantidad: 10 })
      avisar(r.mensaje, 'bueno')
    }
  }
  async function mejorar(id, boton) {
    const r = await accion('/api/tienda/mejorar', { articulo: id })
    if (r) {
      sfx('nivel')
      estallido(boton, { simbolo: '⬆️', cantidad: 12 })
      avisar(r.mensaje, 'bueno')
    }
  }
  const oferta = perfil.tienda.find((a) => a.oferta)
  const sesion = perfil.tienda.filter((a) => DE_SESION.includes(a.id))
  const permanentes = perfil.tienda.filter((a) => !DE_SESION.includes(a.id))
  return (
    <div className="tienda">
      <h1>
        Tienda · <span className="saldo-grande"><Icono nombre="moneda" tamano={30} /> {perfil.saldo}</span>
      </h1>

      {oferta && <Oferta a={oferta} comprar={comprar} />}

      <section className="seccion-tienda">
        <div className="seccion-cabeza">
          <h2>Desbloqueables</h2>
          <p className="nota">Cómpralos una vez y mejóralos para tener más espacio y más poder.</p>
        </div>
        <div className="rejilla">
          {permanentes.map((a, i) => (
            <Articulo key={a.id} a={a} perfil={perfil} i={i} comprar={comprar} mejorar={mejorar} />
          ))}
        </div>
      </section>

      <section className="seccion-tienda">
        <div className="seccion-cabeza">
          <h2>Para la sesión</h2>
          <p className="nota">Se compran mientras estudias (aquí o en la pantalla de la sesión) y duran esa sesión.</p>
        </div>
        <div className="rejilla">
          {sesion.map((a, i) => (
            <Articulo key={a.id} a={a} perfil={perfil} i={i + permanentes.length} comprar={comprar} mejorar={mejorar} />
          ))}
        </div>
      </section>

      <MiScreamer perfil={perfil} avisar={avisar} />

      <TiendaPropia perfil={perfil} avisar={avisar} recargarPerfil={recargarPerfil} />
    </div>
  )
}
