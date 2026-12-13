import { useEffect, useRef, useState } from 'react'
import { enviar, obtener } from '../api.js'
import { fijarVolumenEfectos, sfx, volumenEfectos } from '../sonido.js'
import { aplicarPaleta, CAMPOS, guardarPaleta, leerPaleta, PALETAS } from '../temas.js'
import { fijarModoMusica, fijarVolumenMusica, modoMusica, volumenMusica } from '../musica.js'

// Cuánto tiempo seguido tiene que durar cada distracción para dar un strike.
const UMBRALES = [
  ['celular_en_mano', '📱 Celular en la mano'],
  ['pagina_o_juego_prohibido', '🚫 Página o juego prohibido'],
  ['mirada_fuera', '👀 Mirada fuera (próximamente)'],
  ['nadie_frente_a_camara', '🚶 Nadie frente a la cámara'],
  ['camara_tapada', '⬛ Cámara tapada'],
]

function Deslizador({ etiqueta, valor, min, max, paso = 1, sufijo = ' s', fabrica, cambiar }) {
  return (
    <label className="deslizador">
      <span className="deslizador-cabeza">
        <span>{etiqueta}</span>
        <b>
          {valor}
          {sufijo}
        </b>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={paso}
        value={valor}
        onChange={(e) => cambiar(Number(e.target.value))}
        onPointerUp={() => sfx('click')}
      />
      {fabrica !== undefined && fabrica !== valor && (
        <small className="nota">
          De fábrica: {fabrica}
          {sufijo}
        </small>
      )}
    </label>
  )
}

function Interruptor({ encendido, cambiar, si, no }) {
  return (
    <div className="interruptor">
      <button className={encendido ? '' : 'activo'} onClick={() => cambiar(false)}>
        {no}
      </button>
      <button className={encendido ? 'activo' : ''} onClick={() => cambiar(true)}>
        {si}
      </button>
    </div>
  )
}

function PruebaCamara() {
  const [abierta, setAbierta] = useState(false)
  const [info, setInfo] = useState(null)
  const [cuadro, setCuadro] = useState(0)
  const urlAnterior = useRef(null)
  const [imagen, setImagen] = useState(null)

  useEffect(() => {
    if (!abierta) return
    let vivo = true
    const t = setInterval(async () => {
      try {
        const r = await fetch('/api/camara/prueba')
        const datos = await r.json()
        if (!vivo) return
        if (!r.ok) {
          setInfo({ estado: 'error', error: datos.detail })
          clearInterval(t) // por ejemplo, en modo simulado no hay cámara
          return
        }
        setInfo(datos)
        if (datos.estado === 'lista') {
          const img = await fetch(`/api/camara/cuadro?n=${Date.now()}`)
          if (img.status === 200 && vivo) {
            const url = URL.createObjectURL(await img.blob())
            if (urlAnterior.current) URL.revokeObjectURL(urlAnterior.current)
            urlAnterior.current = url
            setImagen(url)
            setCuadro((c) => c + 1)
          }
        }
      } catch {
        /* el servidor se cerró */
      }
    }, 250)
    return () => {
      vivo = false
      clearInterval(t)
      fetch('/api/camara/prueba/detener', { method: 'POST' }).catch(() => {})
    }
  }, [abierta])

  const chip = (activo, texto, bueno) => (
    <span className={`chip-estado ${activo ? (bueno ? 'bueno' : 'malo') : ''}`}>{texto}</span>
  )

  return (
    <div className="tarjeta prueba-camara">
      <h2>📷 Prueba de cámara</h2>
      <p className="nota">
        Mira lo que ve la IA: los celulares salen en rojo y las personas en verde. Úsala para acomodar la cámara antes
        de estudiar.
      </p>
      {!abierta ? (
        <button className="primario" onClick={() => setAbierta(true)}>
          Probar cámara
        </button>
      ) : (
        <>
          {info?.estado === 'error' && info.error?.includes('simulado') ? (
            <p className="nota">⚠️ {info.error} Abre la app normal para probarla.</p>
          ) : (
          <div className="pantalla-camara">
            {imagen && info?.estado === 'lista' ? (
              <img src={imagen} alt="Lo que ve la cámara" data-cuadro={cuadro} />
            ) : (
              <div className="pantalla-mensaje">
                {info?.estado === 'error' ? `⚠️ ${info.error}` : 'Cargando la IA y la cámara… (la primera vez tarda)'}
              </div>
            )}
          </div>
          )}
          {info?.estado === 'lista' && (
            <div className="chips">
              {chip(info.persona, info.persona ? '🙂 Te veo' : '🙂 No veo a nadie', true)}
              {chip(info.celular, info.celular ? '📱 ¡Celular detectado!' : '📱 Sin celular', false)}
              {chip(info.tapada, info.tapada ? '⬛ Cámara tapada' : '⬛ Cámara destapada', false)}
            </div>
          )}
          <button onClick={() => setAbierta(false)}>Cerrar prueba</button>
        </>
      )}
    </div>
  )
}

// Categoría "Colores": se desbloquea comprando "Paleta de colores" en la tienda.
function Colores({ perfil, irATienda }) {
  const [paleta, setPaleta] = useState(leerPaleta)
  const tiene = perfil?.skin
  function cambiar(nueva) {
    setPaleta(nueva)
    guardarPaleta(nueva)
    aplicarPaleta(nueva)
  }
  const elegida = Object.entries(PALETAS).find(([, p]) => CAMPOS.every(([c]) => p[c].toLowerCase() === paleta[c].toLowerCase()))?.[0]
  if (!tiene) {
    return (
      <div className="tarjeta colores bloqueado">
        <h2>🎨 Colores</h2>
        <div className="colores-candado">
          <div className="muestras-mini">
            {Object.values(PALETAS).slice(0, 5).map((p) => (
              <span key={p.nombre} style={{ background: `linear-gradient(135deg, ${p.azul} 0 50%, ${p.rojo} 50%)` }} />
            ))}
          </div>
          <p>
            Elige entre {Object.keys(PALETAS).length} paletas o crea la tuya color por color. Se desbloquea con{' '}
            <b>Paleta de colores</b> en la tienda (nivel 4).
          </p>
          <button className="azul" onClick={irATienda}>
            Ir a la tienda
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className="tarjeta colores">
      <h2>🎨 Colores</h2>
      <div className="paletas">
        {Object.entries(PALETAS).map(([id, p]) => (
          <button
            key={id}
            data-sfx="tab"
            className={`paleta ${elegida === id ? 'activo' : ''}`}
            onClick={() => cambiar({ ...CAMPOS.reduce((o, [c]) => ({ ...o, [c]: p[c] }), {}) })}
          >
            <span className="paleta-muestras" style={{ background: p.fondo }}>
              {['azul', 'verde', 'oro', 'rojo', 'morado'].map((c) => (
                <i key={c} style={{ background: p[c] }} />
              ))}
            </span>
            {p.nombre}
          </button>
        ))}
      </div>
      <span className="campo-titulo">Tu paleta {elegida ? '' : '(personalizada)'}</span>
      <div className="selectores-color">
        {CAMPOS.map(([c, nombre]) => (
          <label key={c} className="selector-color">
            <input type="color" value={paleta[c]} onChange={(e) => cambiar({ ...paleta, [c]: e.target.value })} />
            <span>{nombre}</span>
          </label>
        ))}
      </div>
      <small className="nota">Los cambios se ven al instante. El fondo animado también toma tus colores.</small>
    </div>
  )
}

export default function Ajustes({ avisar, perfil, irATienda }) {
  const [datos, setDatos] = useState(null)
  const [valores, setValores] = useState(null)
  const [efectos, setEfectos] = useState(volumenEfectos())
  const [musica, setMusica] = useState(modoMusica())
  const [volMusica, setVolMusica] = useState(volumenMusica())
  const [crt, setCrt] = useState(localStorage.getItem('crt') !== '0')

  useEffect(() => {
    obtener('/api/ajustes')
      .then((d) => {
        setDatos(d)
        setValores(d.valores)
      })
      .catch(() => avisar('No pude cargar los ajustes', 'malo'))
  }, [avisar])

  if (!datos) return <p className="cargando">Cargando…</p>
  const hayCambios = JSON.stringify(valores) !== JSON.stringify(datos.valores)
  const poner = (clave) => (v) => setValores({ ...valores, [clave]: v })

  async function guardar(ruta, cuerpo) {
    try {
      const d = await enviar(ruta, cuerpo)
      setDatos(d)
      setValores(d.valores)
      sfx('ok')
      avisar('Ajustes guardados. Se usan desde la próxima sesión.', 'bueno')
    } catch (error) {
      sfx('error')
      avisar(error.message, 'malo')
    }
  }

  return (
    <div className="ajustes">
      <h1>Ajustes</h1>

      <div className="rejilla-ajustes">
        <Colores perfil={perfil} irATienda={irATienda} />
        <div className="tarjeta">
          <h2>🔊 Sonido y apariencia</h2>
          <Deslizador
            etiqueta="Volumen de efectos"
            valor={Math.round(efectos * 100)}
            min={0}
            max={100}
            paso={5}
            sufijo="%"
            cambiar={(v) => {
              setEfectos(v / 100)
              fijarVolumenEfectos(v / 100)
            }}
          />
          <div className="campo">
            <span>Música tranquila</span>
            <div className="interruptor tres">
              {[
                ['apagada', 'Apagada'],
                ['sesion', 'Al estudiar'],
                ['siempre', 'Siempre'],
              ].map(([id, nombre]) => (
                <button
                  key={id}
                  className={musica === id ? 'activo' : ''}
                  onClick={() => {
                    setMusica(id)
                    fijarModoMusica(id)
                  }}
                >
                  {nombre}
                </button>
              ))}
            </div>
            <small className="nota">Al estudiar se vuelve más lenta y apagada. Se calla sola cuando te distraes o pausas, para que notes el silencio.</small>
          </div>
          <div className="campo">
            <span>Efecto de tele vieja (CRT)</span>
            <Interruptor
              encendido={crt}
              cambiar={(v) => {
                setCrt(v)
                localStorage.setItem('crt', v ? '1' : '0')
                document.body.classList.toggle('sin-crt', !v)
              }}
              no="Apagado"
              si="Encendido"
            />
          </div>
          {musica !== 'apagada' && (
            <Deslizador
              etiqueta="Volumen de música"
              valor={Math.round(volMusica * 100)}
              min={0}
              max={100}
              paso={5}
              sufijo="%"
              cambiar={(v) => {
                setVolMusica(v / 100)
                fijarVolumenMusica(v / 100)
              }}
            />
          )}
        </div>

        <div className="tarjeta">
          <h2>🧪 Experimento</h2>
          <div className="campo">
            <span>Modo</span>
            <Interruptor
              encendido={valores.modo === 'completo'}
              cambiar={(v) => poner('modo')(v ? 'completo' : 'linea_base')}
              no="Línea base"
              si="Completo"
            />
            <small className="nota">
              Línea base (días 1 a 3): solo registra, sin monedas, avisos ni screamers. Completo (días 4 a 10): todo
              el juego.
            </small>
          </div>
          <div className="campo">
            <span>Usar la cámara</span>
            <Interruptor encendido={valores.usar_camara} cambiar={poner('usar_camara')} no="Apagada" si="Encendida" />
            <small className="nota">
              Apagada: solo se vigila la computadora (páginas y juegos prohibidos), sin celular ni presencia. Se aplica
              desde la siguiente sesión.
            </small>
          </div>
          <div className="campo">
            <span>Datos secretos en la terminal</span>
            <Interruptor
              encendido={valores.mostrar_datos_secretos}
              cambiar={poner('mostrar_datos_secretos')}
              no="Ocultos"
              si="Visibles"
            />
            <small className="nota">
              Para probar. Durante el experimento déjalo en Ocultos para no ver cuántos strikes faltan.
            </small>
          </div>
          <div className="campo">
            <span>Abrir en pantalla completa</span>
            <Interruptor encendido={valores.pantalla_completa} cambiar={poner('pantalla_completa')} no="No" si="Sí" />
            <small className="nota">Se aplica la próxima vez que abras la app. F11 entra y sale cuando quieras.</small>
          </div>
          <div className="campo">
            <span>Avisarme cuando me detecte</span>
            <Interruptor encendido={valores.avisar_al_detectar} cambiar={poner('avisar_al_detectar')} no="No" si="Sí" />
            <small className="nota">Si te detecta con el celular, en una página prohibida o fuera de la cámara, te llega una notificación de Windows. No dice cuántos strikes llevas. En la línea base no avisa.</small>
          </div>
          <Deslizador
            etiqueta="Volumen del screamer"
            valor={Math.round(valores.volumen_screamer * 100)}
            min={10}
            max={100}
            paso={5}
            sufijo="%"
            fabrica={Math.round(datos.de_fabrica.volumen_screamer * 100)}
            cambiar={(v) => poner('volumen_screamer')(v / 100)}
          />
        </div>

        <div className="tarjeta">
          <h2>⏱️ Tiempo para dar strike</h2>
          <p className="nota">Segundos seguidos que debe durar la distracción para contar como strike.</p>
          {UMBRALES.map(([clave, nombre]) => (
            <Deslizador
              key={clave}
              etiqueta={nombre}
              valor={valores[clave]}
              min={datos.limites[clave].min}
              max={Math.min(datos.limites[clave].max, 180)}
              fabrica={datos.de_fabrica[clave]}
              cambiar={poner(clave)}
            />
          ))}
          <Deslizador
            etiqueta="🧊 Descanso después de un strike"
            valor={valores.enfriamiento_tras_strike_s}
            min={datos.limites.enfriamiento_tras_strike_s.min}
            max={120}
            fabrica={datos.de_fabrica.enfriamiento_tras_strike_s}
            cambiar={poner('enfriamiento_tras_strike_s')}
          />
        </div>

        <PruebaCamara />
      </div>

      <div className="acciones">
        <button className="primario" disabled={!hayCambios} onClick={() => guardar('/api/ajustes', valores)}>
          Guardar cambios
        </button>
        <button disabled={!hayCambios} onClick={() => setValores(datos.valores)}>
          Deshacer
        </button>
        <button onClick={() => guardar('/api/ajustes/restablecer')}>Volver a los de fábrica</button>
      </div>
    </div>
  )
}
