import { useEffect, useRef, useState } from 'react'
import { enviar, obtener } from '../api.js'
import { estallido } from '../efectos.js'
import { sfx } from '../sonido.js'
import Icono from '../Icono.jsx'

// Iconos para tus recompensas, por categoría.
export const ICONOS = {
  Comida: ['🍕', '🍔', '🌮', '🍣', '🍩', '🍪', '🍫', '🍦', '🧋', '☕', '🥤', '🍿', '🍜', '🥐', '🍓'],
  Pantallas: ['📺', '🎮', '🕹️', '📱', '💻', '🎬', '🎧', '🎵', '📻', '👾'],
  Descanso: ['😴', '🛋️', '🛁', '🧘', '🌙', '☀️', '🏖️', '🌳', '🐶', '🐱'],
  Salir: ['🎉', '🎟️', '🎳', '🛍️', '🚲', '🛹', '⚽', '🏀', '🏊', '🎤', '🎨', '📚'],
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
    if (!archivo.type.startsWith('image/')) return fallar(new Error('Eso no es una imagen.'))
    const lector = new FileReader()
    lector.onerror = () => fallar(new Error('No pude leer la imagen.'))
    lector.onload = () => {
      const img = new Image()
      img.onerror = () => fallar(new Error('No pude abrir la imagen.'))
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

function Editor({ inicial, guardar, borrar, cerrar, avisar }) {
  const [d, setD] = useState({ nombre: '', descripcion: '', icono: '🎁', imagen: null, precio: 100, limite: 1, periodo: '', ...inicial })
  const [categoria, setCategoria] = useState('Comida')
  const archivo = useRef(null)
  const poner = (campo) => (v) => setD((x) => ({ ...x, [campo]: v }))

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
          guardar({ ...d, periodo: d.periodo || null, limite: d.periodo ? Number(d.limite) : null, precio: Number(d.precio) })
        }}
      >
        <h2>{inicial?.id ? 'Editar recompensa' : 'Nueva recompensa'}</h2>
        <div className="editor-cuerpo">
          <div className="editor-vista">
            <div className="cupon vista-previa">
              <div className="cupon-arte">{d.imagen ? <img src={d.imagen} alt="" /> : <span>{d.icono}</span>}</div>
              <b>{d.nombre || 'Tu recompensa'}</b>
              <small>{d.descripcion}</small>
              <span className="cupon-precio">
                {d.precio || 0} <Icono nombre="moneda" tamano={16} />
              </span>
            </div>
            <input ref={archivo} type="file" accept="image/*" hidden onChange={elegirImagen} />
            <button type="button" className="chico" onClick={() => archivo.current?.click()}>
              {d.imagen ? 'Cambiar imagen' : 'Subir imagen'}
            </button>
            {d.imagen && (
              <button type="button" className="chico" onClick={() => poner('imagen')(null)}>
                Quitar imagen
              </button>
            )}
          </div>
          <div className="editor-campos">
            <label>
              Nombre
              <input value={d.nombre} maxLength={60} autoFocus placeholder="Ej: un episodio de mi serie" onChange={(e) => poner('nombre')(e.target.value)} />
            </label>
            <label>
              Descripción (opcional)
              <input value={d.descripcion} maxLength={200} placeholder="Ej: solo después de terminar la tarea" onChange={(e) => poner('descripcion')(e.target.value)} />
            </label>
            <div className="editor-fila">
              <label>
                Precio
                <input type="number" min={1} max={100000} value={d.precio} onChange={(e) => poner('precio')(e.target.value)} />
              </label>
              <label>
                Límite
                <div className="editor-limite">
                  <input type="number" min={1} max={99} value={d.limite || 1} disabled={!d.periodo} onChange={(e) => poner('limite')(e.target.value)} />
                  <select value={d.periodo || ''} onChange={(e) => poner('periodo')(e.target.value)}>
                    {PERIODOS.map(([v, t]) => (
                      <option key={v} value={v}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </label>
            </div>
            <span className="campo-titulo">Icono</span>
            <div className="interruptor pestañas-iconos">
              {Object.keys(ICONOS).map((c) => (
                <button type="button" key={c} data-sfx="tab" className={categoria === c ? 'activo' : ''} onClick={() => setCategoria(c)}>
                  {c}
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
        <div className="acciones">
          {inicial?.id && (
            <button type="button" className="peligro" onClick={borrar}>
              Borrar
            </button>
          )}
          <button type="button" onClick={cerrar}>
            Cancelar
          </button>
          <button type="submit" className="primario" disabled={!d.nombre.trim()}>
            Guardar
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
      avisar(error.message, 'malo')
      return null
    }
  }

  if (!datos?.abierta) return null
  return (
    <section className="tienda-propia">
      <div className="toldo" aria-hidden="true" />
      <div className="tienda-propia-cabeza">
        <h2>🏪 Tu tienda</h2>
        <p className="nota">Premios reales que tú eliges. Canjéalos con tus monedas cuando no estés en sesión.</p>
      </div>
      <div className="rejilla cupones">
        {datos.recompensas.map((r) => (
          <div key={r.id} className="cupon">
            <button className="cupon-editar chico icono" data-sfx="tab" title="Editar" onClick={() => setEditando(r)}>
              ✏️
            </button>
            <div className="cupon-arte">{r.imagen ? <img src={r.imagen} alt="" /> : <span>{r.icono}</span>}</div>
            <b>{r.nombre}</b>
            {r.descripcion && <small>{r.descripcion}</small>}
            {r.limite && (
              <span className="cupon-limite">
                {r.usadas}/{r.limite} {NOMBRE_PERIODO[r.periodo]}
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
                  avisar(res.mensaje, 'bueno')
                  recargarPerfil()
                }
              }}
            >
              {r.precio} <Icono nombre="moneda" tamano={18} />
            </button>
            {r.motivo && <small className="motivo">{r.motivo}</small>}
          </div>
        ))}
        <button className="cupon cupon-nuevo" data-sfx="abrir" onClick={() => setEditando({})}>
          <span className="cupon-mas">+</span>
          Crear recompensa
        </button>
      </div>
      {editando && (
        <Editor
          inicial={editando}
          avisar={avisar}
          cerrar={() => setEditando(null)}
          guardar={async (d) => {
            const ruta = editando.id ? `/api/recompensas/${editando.id}` : '/api/recompensas'
            if (await llamar(ruta, d)) {
              sfx('ok')
              setEditando(null)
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
