import { useEffect, useRef, useState } from 'react'
import { ARTICULOS } from '../api.js'
import { estallido } from '../efectos.js'
import { sfx } from '../sonido.js'
import Icono from '../Icono.jsx'
import TiendaPropia from './TiendaPropia.jsx'
import MiScreamer from './MiScreamer.jsx'
import { Rareza, vestido } from './MiMascota.jsx'
import Sprite from '../mascotas/Sprite.jsx'
import { MASCOTAS } from '../mascotas/mascotas.js'
import { RAREZAS } from '../mascotas/cosmeticos.js'
import { comprarMascota, useMascota } from '../mascotas/estado.js'
import { t, tServidor } from '../idioma.js'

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
        {mantener && !disabled && <small>{llenando ? '…' : t('mantén')}</small>}
      </span>
    </button>
  )
}

function Niveles({ hechas, total }) {
  if (!total) return null
  return (
    <span className="niveles-articulo" title={t('Nivel {n} de {total}', { n: hechas + 1, total: total + 1 })}>
      {Array.from({ length: total + 1 }, (_, i) => (
        <i key={i} className={i <= hechas ? 'lleno' : ''} />
      ))}
      <b>{t('NV {n}', { n: hechas + 1 })}</b>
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
          <h3>{t(info.nombre) || a.id}</h3>
          <Niveles hechas={a.nivel_mejora} total={a.mejoras_total} />
        </div>
      </div>
      <p>{t(a.efecto)}</p>

      {a.guardados !== null && a.guardados !== undefined && (
        <div className="ranuras" title={t('Cuántos tienes guardados')}>
          {Array.from({ length: a.capacidad }, (_, k) => (
            <span key={k} className={k < a.guardados ? 'llena' : ''}>
              {k < a.guardados && <Icono nombre={info.svg} tamano={18} />}
            </span>
          ))}
          <small>
            {t('Guardados {n}/{total}', { n: a.guardados, total: a.capacidad })}
          </small>
        </div>
      )}
      {a.id === 'tienda_personalizada' && a.tuyo && <small className="dato-articulo">{a.capacidad > 1 ? t('Espacio para {n} recompensas', { n: a.capacidad }) : t('Espacio para 1 recompensa')}</small>}

      {!a.desbloqueado ? (
        <div className="falta-nivel">
          <span>
            {t('NIVEL {n} · te faltan {xp} XP', { n: a.nivel, xp: faltaXp })}
          </span>
          <div className="barra-xp-mini">
            <i style={{ transform: `scaleX(${Math.min(1, perfil.xp / xpParaNivel(a.nivel))})` }} />
          </div>
        </div>
      ) : a.tuyo ? (
        <span className="sello-tuyo">
          <Icono nombre="check" tamano={18} /> {t('Es tuyo')}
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
            {a.motivo && <small className={`motivo ${caro ? 'falta' : ''}`}>{tServidor(a.motivo)}</small>}
          </>
        )
      )}

      {a.mejoras_total > 0 && a.desbloqueado && (
        <div className="mejora">
          {sig ? (
            <>
              <div className="mejora-fila">
              <span className="mejora-titulo">
                <Icono nombre="arriba" tamano={16} /> {t('Nv {n}', { n: a.nivel_mejora + 2 })}: {t(sig.efecto)}
              </span>
              <BotonCompra
                className="azul"
                precio={sig.precio}
                disabled={!sig.disponible}
                caro={sigCara}
                onComprar={(b) => mejorar(a.id, b)}
              />
              </div>
              {sig.motivo && <small className={`motivo ${sigCara ? 'falta' : ''}`}>{tServidor(sig.motivo)}</small>}
            </>
          ) : (
            <span className="mejora-titulo maximo">
              <Icono nombre="estrella" tamano={16} /> {t('Nivel máximo')}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

// Mascotas y cosméticos: la vista previa es TU mascota con la prenda puesta.
function CartaMascota({ x, tipo, m, i, comprar }) {
  const d = tipo === 'mascota' ? MASCOTAS.find((y) => y.id === x.id) : null
  if (tipo === 'mascota' && !d) return null
  const dibujo =
    tipo === 'mascota'
      ? { ...vestido(m, x.id) }
      : { ...vestido(m), puesto: { ...m.puesto, [x.ranura]: x.id } }
  const caro = x.motivo?.startsWith('Te faltan')
  return (
    <div
      className={`tarjeta articulo carta repartida cosmetico ${x.tuyo ? 'es-tuyo' : ''} ${x.desbloqueado ? '' : 'bloqueado'}`}
      style={{ '--i': i, '--rareza': (RAREZAS[x.rareza] || { color: 'var(--verde)' }).color }}
    >
      <div className="cosmetico-vitrina">
        {x.rareza && <Rareza id={x.rareza} />}
        <Sprite {...dibujo} tamano={150} anima={false} />
      </div>
      <div className="cosmetico-texto">
        <h3>{t(x.nombre)}</h3>
      </div>
      <small className="nota">{tipo === 'mascota' ? t(d.especie) : t({ cabeza: 'Sombrero', ojos: 'Lentes', cuello: 'Cuello' }[x.ranura])}</small>
      {x.tuyo ? (
        <span className="sello-tuyo">
          <Icono nombre="check" tamano={18} /> {t('Es tuyo')}
        </span>
      ) : !x.desbloqueado ? (
        <div className="falta-nivel">
          <span>{t('Se desbloquea en nivel {n}', { n: x.nivel })}</span>
        </div>
      ) : (
        <>
          <BotonCompra precio={x.precio} disabled={!x.disponible} caro={caro} onComprar={(b) => comprar(tipo, x, b)} />
          {x.motivo && <small className={`motivo ${caro ? 'falta' : ''}`}>{tServidor(x.motivo)}</small>}
        </>
      )}
    </div>
  )
}

function TiendaMascotas({ avisar, recargarPerfil }) {
  const m = useMascota()
  if (!m) return null
  async function comprar(tipo, x, boton) {
    try {
      const r = await comprarMascota(tipo, x.id)
      sfx('compra')
      estallido(boton, { simbolo: '✨', cantidad: 10 })
      avisar(tServidor(r.mensaje), 'bueno')
      recargarPerfil?.()
    } catch (e) {
      avisar(tServidor(e.message), 'malo')
    }
  }
  return (
    <>
      <section className="seccion-tienda">
        <div className="seccion-cabeza">
          <h2>{t('Mascotas')}</h2>
          <p className="nota">{t('Te acompañan en la sesión. Solo se ven: no dan bonos.')}</p>
        </div>
        <div className="rejilla rejilla-cosmeticos">
          {m.mascotas.filter((x) => x.precio > 0).map((x, i) => (
            <CartaMascota key={x.id} x={x} tipo="mascota" m={m} i={i} comprar={comprar} />
          ))}
        </div>
      </section>
      <section className="seccion-tienda">
        <div className="seccion-cabeza">
          <h2>{t('Cosméticos')}</h2>
          <p className="nota">{t('Solo se ven: no dan bonos. La vista previa es tu mascota de hoy.')}</p>
        </div>
        <div className="rejilla rejilla-cosmeticos">
          {m.cosmeticos.map((x, i) => (
            <CartaMascota key={x.id} x={x} tipo="cosmetico" m={m} i={i} comprar={comprar} />
          ))}
        </div>
      </section>
    </>
  )
}

function tiempoHastaMedianoche() {
  const ahora = new Date()
  const fin = new Date(ahora)
  fin.setHours(24, 0, 0, 0)
  const min = Math.ceil((fin - ahora) / 60000)
  return t('{h} h {m} min', { h: Math.floor(min / 60), m: min % 60 })
}

function Oferta({ a, comprar }) {
  const [resta, setResta] = useState(tiempoHastaMedianoche)
  useEffect(() => {
    const cambio = setInterval(() => setResta(tiempoHastaMedianoche()), 30000)
    return () => clearInterval(cambio)
  }, [])
  const info = ARTICULOS[a.id] || {}
  return (
    <div className="tarjeta oferta-dia">
      <div className="oferta-icono">
        <Icono nombre={a.desbloqueado ? info.svg : 'candado'} tamano={64} />
      </div>
      <div className="oferta-texto">
        <span className="oferta-etiqueta">{t('Oferta del día')} · −{Math.round(a.descuento * 100)}%</span>
        <h2>{t(info.nombre)}</h2>
        <p>{t(a.efecto)}</p>
        <small className="nota">{t('Cambia en {t}.', { t: resta })}{DE_SESION.includes(a.id) ? ' ' + t('Cómprala durante una sesión.') : ''}</small>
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
          <small className="motivo">{a.tuyo ? t('Ya es tuyo') : t('Se desbloquea en nivel {n}', { n: a.nivel })}</small>
        )}
        {a.desbloqueado && !a.tuyo && a.motivo && <small className="motivo">{tServidor(a.motivo)}</small>}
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
      avisar(tServidor(r.mensaje), 'bueno')
    }
  }
  async function mejorar(id, boton) {
    const r = await accion('/api/tienda/mejorar', { articulo: id })
    if (r) {
      sfx('nivel')
      estallido(boton, { simbolo: '⬆️', cantidad: 12 })
      avisar(tServidor(r.mensaje), 'bueno')
    }
  }
  const oferta = perfil.tienda.find((a) => a.oferta)
  const sesion = perfil.tienda.filter((a) => DE_SESION.includes(a.id))
  const permanentes = perfil.tienda.filter((a) => !DE_SESION.includes(a.id))
  return (
    <div className="tienda">
      <h1>
        {t('Tienda')} · <span className="saldo-grande"><Icono nombre="moneda" tamano={30} /> {perfil.saldo}</span>
      </h1>

      {oferta && <Oferta a={oferta} comprar={comprar} />}

      <section className="seccion-tienda">
        <div className="seccion-cabeza">
          <h2>{t('Desbloqueables')}</h2>
          <p className="nota">{t('Cómpralos una vez y mejóralos para tener más espacio y más poder.')}</p>
        </div>
        <div className="rejilla">
          {permanentes.map((a, i) => (
            <Articulo key={a.id} a={a} perfil={perfil} i={i} comprar={comprar} mejorar={mejorar} />
          ))}
        </div>
      </section>

      <section className="seccion-tienda">
        <div className="seccion-cabeza">
          <h2>{t('Para la sesión')}</h2>
          <p className="nota">{t('Se compran mientras estudias (aquí o en la pantalla de la sesión) y duran esa sesión.')}</p>
        </div>
        <div className="rejilla">
          {sesion.map((a, i) => (
            <Articulo key={a.id} a={a} perfil={perfil} i={i + permanentes.length} comprar={comprar} mejorar={mejorar} />
          ))}
        </div>
      </section>

      <TiendaMascotas avisar={avisar} recargarPerfil={recargarPerfil} />

      <MiScreamer perfil={perfil} avisar={avisar} />

      <TiendaPropia perfil={perfil} avisar={avisar} recargarPerfil={recargarPerfil} />
    </div>
  )
}
