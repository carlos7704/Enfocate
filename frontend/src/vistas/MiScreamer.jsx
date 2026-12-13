import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { enviar, obtener } from '../api.js'
import { sonarEstilo } from '../screamerSonidos.js'
import { sfx } from '../sonido.js'
import Icono from '../Icono.jsx'
import Screamer, { VistaEstilo } from './Screamer.jsx'

// «Tu screamer»: aparece en la tienda cuando compras el artículo.
// Nivel 1: eliges un estilo. Nivel 2: subes tu sonido. Nivel 3: subes tu video.
// Los archivos se guardan solo en tu computadora (junto a la base de datos).

const NOMBRE = { sonido: 'sonido', video: 'video' }

function Ranura({ tipo, nivelPide, datos, editable, subir, quitar, usar }) {
  const entrada = useRef(null)
  const bloqueada = datos.nivel < nivelPide
  const url = datos[tipo]
  const activo = datos[`usar_${tipo}`]
  const formatos = datos.formatos[tipo].map((f) => f.slice(1).toUpperCase()).join(', ')
  return (
    <div className={`ranura-screamer ${bloqueada ? 'bloqueada' : ''}`}>
      <h3>
        {tipo === 'sonido' ? '🔊 Tu sonido' : '🎬 Tu video'} <small>Nv {nivelPide}</small>
      </h3>
      {bloqueada ? (
        <p className="nota">
          <Icono nombre="candado" tamano={18} /> Mejora «Tu screamer» a nivel {nivelPide} (arriba) para subir tu {NOMBRE[tipo]}.
        </p>
      ) : (
        <>
          {url ? (
            tipo === 'sonido' ? (
              <audio src={url} controls preload="none" />
            ) : (
              <video src={url} controls muted preload="metadata" className="video-mini" />
            )
          ) : (
            <p className="nota">
              {formatos}, hasta {datos.tamano_maximo_mb[tipo]} MB. Se queda en tu computadora.
            </p>
          )}
          {tipo === 'video' && url && (
            <p className="nota">
              {datos.video_con_audio
                ? '🔈 Tu video trae sonido: sonará el del video y se callará el sonido del estilo y el tuyo.'
                : '🔇 Tu video no trae sonido: sonará tu sonido o el del estilo.'}
            </p>
          )}
          <div className="ranura-botones">
            <input
              ref={entrada}
              type="file"
              hidden
              accept={datos.formatos[tipo].join(',')}
              onChange={(e) => {
                const archivo = e.target.files?.[0]
                e.target.value = ''
                if (archivo) subir(tipo, archivo)
              }}
            />
            <button className="chico" disabled={!editable} onClick={() => entrada.current?.click()}>
              {url ? 'Cambiar' : `Subir ${NOMBRE[tipo]}`}
            </button>
            {url && (
              <>
                <button className={`chico ${activo ? 'azul' : ''}`} disabled={!editable} aria-pressed={activo} onClick={() => usar(tipo, !activo)}>
                  {activo ? '✓ En uso' : 'Usarlo'}
                </button>
                <button className="chico" disabled={!editable} onClick={() => quitar(tipo)}>
                  Quitar
                </button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}

export default function MiScreamer({ perfil, avisar }) {
  const [datos, setDatos] = useState(null)
  const [volumen, setVolumen] = useState(null)
  const [subiendo, setSubiendo] = useState(null)
  const [vista, setVista] = useState(null)
  const guardarVolumen = useRef(null)
  const articulo = perfil.tienda.find((a) => a.id === 'screamer_personalizado')

  useEffect(() => {
    if (!perfil.screamer_personalizado) return
    obtener('/api/screamer-propio')
      .then((d) => {
        setDatos(d)
        setVolumen(d.volumen)
      })
      .catch(() => {})
  }, [perfil.screamer_personalizado, articulo?.nivel_mejora])
  useEffect(() => () => clearTimeout(guardarVolumen.current), [])

  async function llamar(promesa) {
    try {
      const d = await promesa
      setDatos(d)
      return d
    } catch (error) {
      sfx('error')
      avisar(error.message, 'malo')
      return null
    }
  }
  const guardar = (cambios) => llamar(enviar('/api/screamer-propio', cambios))

  async function subir(tipo, archivo) {
    const extension = '.' + archivo.name.split('.').pop().toLowerCase()
    if (!datos.formatos[tipo].includes(extension)) return avisar(`Formato no permitido para tu ${tipo}.`, 'malo')
    if (archivo.size > datos.tamano_maximo_mb[tipo] * 1024 * 1024)
      return avisar(`Pesa demasiado (máximo ${datos.tamano_maximo_mb[tipo]} MB).`, 'malo')
    setSubiendo(tipo)
    const d = await llamar(
      fetch(`/api/screamer-propio/archivo/${tipo}?nombre=${encodeURIComponent(archivo.name)}`, { method: 'POST', body: archivo }).then(
        async (r) => {
          const j = await r.json().catch(() => ({}))
          if (!r.ok) throw new Error(j.detail || `Error ${r.status}`)
          return j
        },
      ),
    )
    setSubiendo(null)
    if (d) {
      sfx('ok')
      avisar(tipo === 'sonido' ? 'Tu sonido está listo.' : 'Tu video está listo.', 'bueno')
    }
  }

  function verVistaPrevia() {
    const fijos = datos.estilos.filter((e) => e.id !== 'azar').map((e) => e.id)
    const estilo = datos.estilo === 'azar' ? fijos[Math.floor(Math.random() * fijos.length)] : datos.estilo
    const video = datos.usar_video ? datos.video : null
    setVista({
      estilo,
      video,
      sonido: datos.usar_sonido ? datos.sonido : null,
      video_con_audio: Boolean(video && datos.video_con_audio),
      volumen,
      id: Date.now(),
    })
  }

  if (!perfil.screamer_personalizado || !datos) return null
  const editable = datos.editable
  return (
    <section className="mi-screamer">
      <div className="mi-screamer-cabeza">
        <h2>👻 Tu screamer</h2>
        <p className="nota">Elige cómo te asusta. Nunca se apaga: llega igual cuando te distraes de más.</p>
        <button className="primario" data-sfx="abrir" onClick={verVistaPrevia}>
          <Icono nombre="play" tamano={18} /> Vista previa
        </button>
      </div>
      {!editable && <p className="nota aviso-sesion">Termina tu sesión para cambiar tu screamer.</p>}

      <div className="estilos-screamer">
        {datos.estilos.map((e) => (
          <button
            key={e.id}
            className={`estilo-carta ${datos.estilo === e.id ? 'elegido' : ''}`}
            data-sfx="ninguno"
            disabled={!editable}
            title={e.descripcion}
            onClick={async () => {
              if (e.id !== 'azar') {
                const callar = sonarEstilo(e.id, volumen)
                setTimeout(callar, 1200) // solo una probadita
              }
              if (await guardar({ estilo: e.id })) sfx('tab')
            }}
          >
            <div className={`screamer-mini estilo-${e.id}`}>
              {e.id === 'azar' ? <div className="screamer-texto azar-texto">?</div> : <VistaEstilo estilo={e.id} quieta />}
            </div>
            <b>{e.nombre}</b>
            <small>{e.descripcion}</small>
          </button>
        ))}
      </div>

      <div className="ranuras-screamer">
        <Ranura
          tipo="sonido"
          nivelPide={2}
          datos={datos}
          editable={editable && !subiendo}
          subir={subir}
          quitar={(t) => llamar(enviar(`/api/screamer-propio/archivo/${t}/borrar`))}
          usar={(t, v) => guardar({ [`usar_${t}`]: v })}
        />
        <Ranura
          tipo="video"
          nivelPide={3}
          datos={datos}
          editable={editable && !subiendo}
          subir={subir}
          quitar={(t) => llamar(enviar(`/api/screamer-propio/archivo/${t}/borrar`))}
          usar={(t, v) => guardar({ [`usar_${t}`]: v })}
        />
        <div className="ranura-screamer">
          <label className="deslizador">
            <span className="deslizador-cabeza">
              🔊 Volumen del screamer <b>{Math.round(volumen * 100)}%</b>
            </span>
            <input
              type="range"
              min={datos.volumen_minimo}
              max={1}
              step={0.05}
              value={volumen}
              disabled={!editable}
              onChange={(e) => {
                const v = Number(e.target.value)
                setVolumen(v)
                clearTimeout(guardarVolumen.current)
                guardarVolumen.current = setTimeout(() => guardar({ volumen: v }), 400)
              }}
            />
            <small className="nota">Mínimo {Math.round(datos.volumen_minimo * 100)}%: el screamer nunca se queda mudo.</small>
          </label>
          {subiendo && <p className="nota">Guardando tu {subiendo}…</p>}
        </div>
      </div>

      {/* En un portal: así cubre toda la ventana aunque la tienda esté animada. */}
      {vista && createPortal(<Screamer key={vista.id} {...vista} prueba alTerminar={() => setVista(null)} />, document.body)}
    </section>
  )
}
