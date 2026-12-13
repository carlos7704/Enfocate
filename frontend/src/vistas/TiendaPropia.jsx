import { useEffect, useRef, useState } from 'react'
import { enviar, obtener } from '../api.js'
import { estallido } from '../efectos.js'
import { sfx } from '../sonido.js'
import Icono from '../Icono.jsx'
import { fechaHora, t, tServidor } from '../idioma.js'

// Iconos para tus recompensas, por categoría.
export const ICONOS = {
  Comida: ['🍕', '🍔', '🌮', '🍣', '🍩', '🍪', '🍫', '🍦', '🧋', '☕', '🥤', '🍿', '🍜', '🥐', '🍓'],
  Pantallas: ['📺', '🎮', '🕹️', '📱', '💻', '🎬', '🎧', '🎵', '📻', '👾'],
  Descanso: ['😴', '🛋️', '🛁', '🧘', '🌙', '☀️', '🏖️', '🌳', '🐶', '🐱'],
  Salidas: ['🎉', '🎟️', '🎳', '🛍️', '🚲', '🛹', '⚽', '🏀', '🏊', '🎤', '🎨', '📚'],
  Premios: ['🎁', '⭐', '🏆', '💎', '👑', '🔥', '❤️', '🌈', '🚀', '🦄', '🧸', '💸'],
}

const PERIODOS = [
  ['', 'Sin límite'],
  ['dia', 'por día'],
  ['semana', 'por semana'],
  ['mes', 'por mes'],
]
const NOMBRE_PERIODO = { dia: 'hoy', semana: 'esta semana', mes: 'este mes' }

// Achica la imagen en el navegador (máx. 480 px) para que la base de datos no crezca.
function leerImagen(archivo) {
  return new Promise((resolver, fallar) => {
    if (!archivo.type.startsWith('image/')) return fallar(new Error(t('Eso no es una imagen.')))
    const lector = new FileReader()
    lector.onerror = () => fallar(new Error(t('No pude leer la imagen.')))
    lector.onload = () => {
      const img = new Image()
      img.onerror = () => fallar(new Error(t('No pude abrir la imagen.')))
      img.onload = () => {
        const escala = Math.min(1, 480 / Math.max(img.width, img.height))
        const c = document.createElement('canvas')
        c.width = Math.round(img.width * escala)
        c.height = Math.round(img.height * escala)
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
        resolver(c.toDataURL('image/webp', 0.85))
      }
      img.src = lector.result
    }
    lector.readAsDataURL(archivo)
  })
}

function Editor({ inicial, guardar, borrar, cerrar, avisar, reglas }) {
  const [d, setD] = useState({ nombre: '', descripcion: '', icono: '🎁', imagen: null, precio: 100, limite: 1, periodo: '', ...inicial, periodo: inicial?.periodo || '', limite: inicial?.limite || 1 })
  const [categoria, setCategoria] = useState('Comida')
  const archivo = useRef(null)
  const poner = (campo) => (v) => setD((x) => ({ ...x, [campo]: v }))
  const nueva = !inicial?.id
  const cuerpo = { ...d, periodo: d.periodo || null, limite: d.periodo ? Number(d.limite) : null, precio: Number(d.precio) }
  const bajoMinimo = Number(d.precio) < (reglas?.precio_minimo || 1)

  // Al editar: pregunta al servidor cuánto cuesta el cambio (bajar precio o aflojar límite).
  const [cambio, setCambio] = useState(null)
  const claveCambio = `${cuerpo.precio}|${cuerpo.limite}|${cuerpo.periodo}`
  useEffect(() => {
    if (nueva || bajoMinimo || !cuerpo.precio) return setCambio(null)
    const espera = setTimeout(() => {
      enviar(`/api/recompensas/${inicial.id}/costo`, { precio: cuerpo.precio, limite: cuerpo.limite, periodo: cuerpo.periodo })
        .then(setCambio)
        .catch(() => setCambio(null))
    }, 250)
    return () => clearTimeout(espera)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claveCambio])
  const bloqueado = Boolean(cambio?.libre_desde)

  async function elegirImagen(e) {
    const f = e.target.files?.[0]
    if (!f) return
    try {
      poner('imagen')(await leerImagen(f))
      sfx('ok')
    } catch (error) {
      sfx('error')
      avisar(error.message, 'malo')
    }
  }

  return (
    <div className="modal-fondo" onClick={cerrar}>
      <form
        className="tarjeta modal editor-recompensa"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          guardar(cuerpo)
        }}
      >
        <h2>{inicial?.id ? t('Editar recompensa') : t('Nueva recompensa')}</h2>
        <div className="editor-cuerpo">
          <div className="editor-vista">
            <div className="cupon vista-previa">
              <div className="cupon-arte">{d.imagen ? <img src={d.imagen} alt="" /> : <span>{d.icono}</span>}</div>
              <b>{d.nombre || t('Tu recompensa')}</b>
              <small>{d.descripcion}</small>
              <span className="cupon-precio">
                {d.precio || 0} <Icono nombre="moneda" tamano={16} />
              </span>
            </div>
            <input ref={archivo} type="file" accept="image/*" hidden onChange={elegirImagen} />
            <button type="button" className="chico" onClick={() => archivo.current?.click()}>
              {d.imagen ? t('Cambiar imagen') : t('Subir imagen')}
            </button>
            {d.imagen && (
              <button type="button" className="chico" onClick={() => poner('imagen')(null)}>
                {t('Quitar imagen')}
              </button>
            )}
          </div>
          <div className="editor-campos">
            <label>
              {t('Nombre')}
              <input value={d.nombre} maxLength={60} autoFocus placeholder={t('Ej: un episodio de mi serie')} onChange={(e) => poner('nombre')(e.target.value)} />
            </label>
            <label>
              {t('Descripción (opcional)')}
              <input value={d.descripcion} maxLength={200} placeholder={t('Ej: solo después de terminar la tarea')} onChange={(e) => poner('descripcion')(e.target.value)} />
            </label>
            <div className="editor-fila">
              <label>
                {t('Precio')}
                <input type="number" min={1} max={100000} value={d.precio} onChange={(e) => poner('precio')(e.target.value)} />
              </label>
              <label>
                {t('Límite')}
                <div className="editor-limite">
                  <input type="number" min={1} max={99} value={d.limite || 1} disabled={!d.periodo} onChange={(e) => poner('limite')(e.target.value)} />
                  <select value={d.periodo || ''} onChange={(e) => poner('periodo')(e.target.value)}>
                    {PERIODOS.map(([v, nombre]) => (
                      <option key={v} value={v}>
                        {t(nombre)}
                      </option>
                    ))}
                  </select>
                </div>
              </label>
            </div>
            <span className="campo-titulo">{t('Icono')}</span>
            <div className="interruptor pestañas-iconos">
              {Object.keys(ICONOS).map((c) => (
                <button type="button" key={c} data-sfx="tab" className={categoria === c ? 'activo' : ''} onClick={() => setCategoria(c)}>
                  {t(c)}
                </button>
              ))}
            </div>
            <div className="rejilla-iconos">
              {ICONOS[categoria].map((i) => (
                <button type="button" key={i} data-sfx="tab" className={d.icono === i ? 'activo' : ''} onClick={() => poner('icono')(i)}>
                  {i}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className={`candado-aviso ${bloqueado ? 'malo' : cambio?.facilita ? 'caro' : ''}`}>
          {nueva ? (
            <>🔒 {t('Crear cuesta {n} monedas. Precio mínimo: {min}. Después, el precio queda sellado: subirlo es gratis, pero bajarlo cuesta la diferencia.', { n: reglas?.costo_crear, min: reglas?.precio_minimo })}</>
          ) : bajoMinimo ? (
            <>{t('El precio mínimo es {n} monedas.', { n: reglas?.precio_minimo })}</>
          ) : bloqueado ? (
            <>🔒 {t('Candado activo: ya la hiciste más fácil hace poco. Podrás volver a hacerlo el {fecha}.', { fecha: fechaHora(cambio.libre_desde, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) })}</>
          ) : cambio?.facilita ? (
            <>🔒 {t('Hacerla más fácil cuesta {n} monedas y activa un candado de {dias} días.', { n: cambio.costo, dias: reglas?.dias_candado })}</>
          ) : (
            <>🔒 {t('Precio sellado. Cambiar nombre, icono, imagen o hacerla más cara es gratis.')}</>
          )}
        </div>
        <div className="acciones">
          {inicial?.id && (
            <button type="button" className="peligro" onClick={borrar}>
              {t('Borrar')}
            </button>
          )}
          <button type="button" onClick={cerrar}>
            {t('Cancelar')}
          </button>
          <button type="submit" className="primario" disabled={!d.nombre.trim() || bajoMinimo || bloqueado}>
            {nueva ? t('Crear (−{n})', { n: reglas?.costo_crear ?? 0 }) : cambio?.facilita ? t('Pagar {n} y guardar', { n: cambio.costo }) : t('Guardar')}
          </button>
        </div>
      </form>
    </div>
  )
}

// Tu tienda: recompensas reales que tú inventas. Se ve como otra tienda (cupones).
export default function TiendaPropia({ perfil, avisar, recargarPerfil }) {
  const [datos, setDatos] = useState(null)
  const [editando, setEditando] = useState(null)

  useEffect(() => {
    obtener('/api/recompensas').then(setDatos).catch(() => setDatos({ abierta: false, recompensas: [] }))
  }, [perfil?.saldo, perfil?.tienda_personalizada])

  async function llamar(ruta, cuerpo) {
    try {
      const r = await enviar(ruta, cuerpo)
      setDatos(r)
      return r
    } catch (error) {
      sfx('error')
      avisar(tServidor(error.message), 'malo')
      return null
    }
  }

  if (!datos?.abierta) return null
  return (
    <section className="tienda-propia">
      <div className="toldo" aria-hidden="true" />
      <div className="tienda-propia-cabeza">
        <h2>🏪 {t('Tu tienda')}</h2>
        <p className="nota">{t('Premios reales que tú eliges. Canjéalos con tus monedas cuando no estés en sesión.')}</p>
        {datos.espacio && (
          <span className="espacio-tienda">
            {t('Espacio {n}/{total}', { n: datos.recompensas.length, total: datos.espacio })}
          </span>
        )}
      </div>
      <div className="rejilla cupones">
        {datos.recompensas.map((r, i) => (
          <div key={r.id} className="cupon carta repartida" style={{ '--i': i }}>
            <button className="cupon-editar chico icono" data-sfx="tab" title={t('Editar')} onClick={() => setEditando(r)}>
              ✏️
            </button>
            <div className="cupon-arte">{r.imagen ? <img src={r.imagen} alt="" /> : <span>{r.icono}</span>}</div>
            <b>{r.nombre}</b>
            {r.descripcion && <small>{r.descripcion}</small>}
            {r.limite && (
              <span className="cupon-limite">
                {r.usadas}/{r.limite} {t(NOMBRE_PERIODO[r.periodo])}
              </span>
            )}
            <button
              className="cupon-precio-boton"
              data-sfx="ninguno"
              disabled={!r.disponible}
              onClick={async (e) => {
                const boton = e.currentTarget
                const res = await llamar(`/api/recompensas/${r.id}/canjear`)
                if (res) {
                  sfx('compra')
                  estallido(boton, { simbolo: r.icono, cantidad: 12 })
                  avisar(tServidor(res.mensaje), 'bueno')
                  recargarPerfil()
                }
              }}
            >
              <span className="candado-mini" title={t('Precio sellado')}>🔒</span>
              {r.precio} <Icono nombre="moneda" tamano={18} />
            </button>
            {r.motivo && <small className="motivo">{tServidor(r.motivo)}</small>}
          </div>
        ))}
        {!datos.espacio || datos.recompensas.length < datos.espacio ? (
          <button className="cupon cupon-nuevo carta" data-sfx="abrir" onClick={() => setEditando({})}>
            <span className="cupon-mas">+</span>
            {t('Crear recompensa')}
          </button>
        ) : (
          <div className="cupon cupon-nuevo cupon-lleno">
            <Icono nombre="candado" tamano={40} />
            {t('Tu tienda está llena')}
            <small>{t('Mejora la Tienda personalizada (arriba) para tener más espacio.')}</small>
          </div>
        )}
      </div>
      {editando && (
        <Editor
          inicial={editando}
          avisar={avisar}
          reglas={datos.reglas}
          cerrar={() => setEditando(null)}
          guardar={async (d) => {
            const ruta = editando.id ? `/api/recompensas/${editando.id}` : '/api/recompensas'
            if (await llamar(ruta, d)) {
              sfx('ok')
              setEditando(null)
              recargarPerfil()
            }
          }}
          borrar={async () => {
            if (await llamar(`/api/recompensas/${editando.id}/borrar`)) {
              sfx('borrar')
              setEditando(null)
            }
          }}
        />
      )}
    </section>
  )
}
