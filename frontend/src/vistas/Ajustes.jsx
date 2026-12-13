import { useEffect, useRef, useState } from 'react'
import { enviar, obtener } from '../api.js'
import { fijarVolumenEfectos, sfx, volumenEfectos } from '../sonido.js'
import { aplicarPaleta, CAMPOS, guardarPaleta, leerPaleta, PALETAS } from '../temas.js'
import { apariencia, CLAVES_CRT, DEFECTO, fijarApariencia, restablecerApariencia } from '../apariencia.js'
import Icono from '../Icono.jsx'
import { fijarModoMusica, fijarVolumenMusica, modoMusica, volumenMusica } from '../musica.js'
import { guardarAlarma, leerAlarma, SONIDOS_ALARMA, sonarAlarma } from '../alarma.js'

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

// Categoría "Colores": "Paleta de colores" (nivel 1) da las 7 paletas; su mejora
// "Colores a tu gusto" (nivel 2) deja editar cada color.
function Colores({ perfil, irATienda }) {
  const [paleta, setPaleta] = useState(leerPaleta)
  const tiene = perfil?.skin
  const libres = perfil?.colores_libres
  const mejora = perfil?.tienda?.find((a) => a.id === 'skin')?.siguiente_mejora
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
            Elige entre {Object.keys(PALETAS).length} paletas con <b>Paleta de colores</b> (tienda, nivel 4). Al mejorarla a
            nivel 2 también puedes crear la tuya color por color.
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
      <h2>🎨 Paletas</h2>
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
      <span className="campo-titulo">
        Colores a tu gusto {libres && !elegida ? '(tu paleta)' : ''} {!libres && <span className="sello-nivel">NIVEL 2</span>}
      </span>
      <div className={`selectores-color ${libres ? '' : 'cerrados'}`}>
        {CAMPOS.map(([c, nombre]) => (
          <label key={c} className="selector-color">
            <input
              type="color"
              value={paleta[c]}
              disabled={!libres}
              onChange={(e) => cambiar({ ...paleta, [c]: e.target.value })}
            />
            <span>{nombre}</span>
          </label>
        ))}
      </div>
      {libres ? (
        <small className="nota">Los cambios se ven al instante. El fondo animado también toma tus colores.</small>
      ) : (
        <div className="colores-candado">
          <Icono nombre="candado" tamano={34} />
          <p>
            Mejora <b>Paleta de colores</b> a nivel 2 en la tienda para editar cada color
            {mejora ? ` (${mejora.precio} monedas, nivel ${mejora.nivel ?? 1}).` : '.'}
          </p>
          <button className="azul" onClick={irATienda}>
            Ir a la tienda
          </button>
        </div>
      )}
    </div>
  )
}

// Deslizador de intensidad (0 a 100 %) para los ajustes de imagen.
function Intensidad({ clave, etiqueta, valores, cambiar, min = 0, max = 100 }) {
  return (
    <Deslizador
      etiqueta={etiqueta}
      valor={valores[clave]}
      min={min}
      max={max}
      paso={5}
      sufijo="%"
      fabrica={DEFECTO[clave]}
      cambiar={(v) => cambiar({ [clave]: v })}
    />
  )
}

function Imagen({ valores: servidor, poner }) {
  const [v, setV] = useState(apariencia)
  const cambiar = (cambios) => {
    fijarApariencia(cambios)
    setV(apariencia())
  }
  const crtApagado = CLAVES_CRT.every((c) => v[c] === 0)
  return (
    <>
      <div className="tarjeta">
        <h2>📺 Tele vieja (CRT)</h2>
        <p className="nota">Todo en 0 % apaga el efecto. Los cambios se ven al instante. La pantalla curva dobla toda la imagen; si tu computadora va lenta, bájala a 0 %.</p>
        <Intensidad clave="crt_lineas" etiqueta="Líneas de la pantalla" valores={v} cambiar={cambiar} />
        <Intensidad clave="crt_sombra" etiqueta="Sombra en las orillas" valores={v} cambiar={cambiar} />
        <Intensidad clave="crt_curva" etiqueta="Esquinas curvas" valores={v} cambiar={cambiar} />
        <Intensidad clave="crt_barril" etiqueta="Pantalla curva (barril)" valores={v} cambiar={cambiar} />
        <Intensidad clave="crt_resplandor" etiqueta="Resplandor" valores={v} cambiar={cambiar} />
        <div className="acciones-mini">
          <button onClick={() => cambiar(Object.fromEntries(CLAVES_CRT.map((c) => [c, 0])))} disabled={crtApagado}>
            Apagar CRT
          </button>
          <button
            onClick={() =>
              cambiar(Object.fromEntries(CLAVES_CRT.map((c) => [c, DEFECTO[c]])))
            }
          >
            CRT de fábrica
          </button>
        </div>
      </div>

      <div className="tarjeta">
        <h2>🌊 Fondo animado</h2>
        <Intensidad clave="fondo_velocidad" etiqueta="Velocidad de la pintura" valores={v} cambiar={cambiar} max={200} />
        <Intensidad clave="fondo_intensidad" etiqueta="Intensidad de los colores" valores={v} cambiar={cambiar} />
        <small className="nota">En 0 % de velocidad el fondo se queda quieto; en 0 % de intensidad queda de un solo color.</small>
      </div>

      <div className="tarjeta">
        <h2>🃏 Movimiento</h2>
        <Intensidad clave="cartas" etiqueta="Cartas que se mecen e inclinan" valores={v} cambiar={cambiar} max={150} />
        <Intensidad clave="particulas" etiqueta="Chispas, monedas y confeti" valores={v} cambiar={cambiar} max={150} />
        <Intensidad clave="sacudidas" etiqueta="Sacudidas de pantalla" valores={v} cambiar={cambiar} max={150} />
      </div>

      <div className="tarjeta">
        <h2>🔠 Pantalla</h2>
        <Intensidad clave="texto" etiqueta="Tamaño del texto" valores={v} cambiar={cambiar} min={80} max={130} />
        <div className="campo">
          <span>Abrir en pantalla completa</span>
          <Interruptor encendido={servidor.pantalla_completa} cambiar={poner('pantalla_completa')} no="No" si="Sí" />
          <small className="nota">Se aplica la próxima vez que abras la app. F11 entra y sale cuando quieras.</small>
        </div>
        <button onClick={() => { restablecerApariencia(); setV(apariencia()) }}>Imagen de fábrica</button>
      </div>
    </>
  )
}

function Sonido({ valores, datos, poner }) {
  const [efectos, setEfectos] = useState(volumenEfectos())
  const [musica, setMusica] = useState(modoMusica())
  const [volMusica, setVolMusica] = useState(volumenMusica())
  return (
    <>
      <div className="tarjeta">
        <h2>🔊 Efectos</h2>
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
        <small className="nota">Clics, monedas, cartas y avisos. En 0 % la app queda en silencio (menos el screamer).</small>
      </div>
      <div className="tarjeta">
        <h2>🎵 Música</h2>
        <div className="campo">
          <span>Cuándo suena</span>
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
        <h2>😱 Screamer</h2>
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
        <small className="nota">Nunca baja de 10 %: el susto es parte del experimento. Se guarda con el botón de abajo.</small>
      </div>
    </>
  )
}

// Un número pequeño (minutos) con su límite; vacío mientras escribes, se corrige al salir.
function Numero({ etiqueta, valor, min, max, cambiar }) {
  const [texto, setTexto] = useState(String(valor))
  useEffect(() => setTexto(String(valor)), [valor])
  return (
    <label className="numero-pomodoro">
      <span>{etiqueta}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value)
          const n = Math.round(Number(e.target.value))
          if (e.target.value !== '' && n >= min && n <= max) cambiar(n)
        }}
        onBlur={() => setTexto(String(valor))}
      />
    </label>
  )
}

function Pomodoro({ valores, datos, poner }) {
  const [alarma, setAlarma] = useState(leerAlarma)
  const lim = (clave) => datos.limites[clave]
  const cambiarAlarma = (cambios) => setAlarma(guardarAlarma(cambios))
  return (
    <>
      <div className="tarjeta">
        <h2>⏱️ Temporizador</h2>
        <div className="campo">
          <span>Tiempo (minutos)</span>
          <div className="fila-numeros">
            <Numero etiqueta="Pomodoro" valor={valores.pomodoro_enfoque} {...lim('pomodoro_enfoque')} cambiar={poner('pomodoro_enfoque')} />
            <Numero etiqueta="Descanso corto" valor={valores.pomodoro_descanso_corto} {...lim('pomodoro_descanso_corto')} cambiar={poner('pomodoro_descanso_corto')} />
            <Numero etiqueta="Descanso largo" valor={valores.pomodoro_descanso_largo} {...lim('pomodoro_descanso_largo')} cambiar={poner('pomodoro_descanso_largo')} />
          </div>
        </div>
        <div className="campo">
          <span>Empezar descansos solos</span>
          <Interruptor encendido={valores.auto_iniciar_descansos} cambiar={poner('auto_iniciar_descansos')} no="No" si="Sí" />
        </div>
        <div className="campo">
          <span>Empezar pomodoros solos</span>
          <Interruptor encendido={valores.auto_iniciar_pomodoros} cambiar={poner('auto_iniciar_pomodoros')} no="No" si="Sí" />
          <small className="nota">
            Si está en No, al acabar el descanso la app te espera hasta que le des clic (máximo 10 min; después la sesión
            termina como "Terminar antes").
          </small>
        </div>
        <div className="campo">
          <span>Descanso largo cada</span>
          <div className="fila-numeros">
            <Numero etiqueta="pomodoros" valor={valores.pomodoro_largo_cada} {...lim('pomodoro_largo_cada')} cambiar={poner('pomodoro_largo_cada')} />
          </div>
        </div>
        <small className="nota">
          En los descansos no te vigilo: ni cámara ni PC, sin strikes ni monedas, y el combo se congela. Cada pomodoro sin
          strikes da monedas extra al final.
        </small>
      </div>
      <div className="tarjeta">
        <h2>✅ Tareas</h2>
        <div className="campo">
          <span>Tachar tareas solas</span>
          <Interruptor encendido={valores.tachar_tareas_solas} cambiar={poner('tachar_tareas_solas')} no="No" si="Sí" />
          <small className="nota">Si empiezas un pendiente en Pomodoro y terminas todos sus pomodoros, se tacha sin preguntarte.</small>
        </div>
        <div className="campo">
          <span>Hechas al final</span>
          <Interruptor encendido={valores.hechas_al_final} cambiar={poner('hechas_al_final')} no="No" si="Sí" />
          <small className="nota">Las tareas tachadas bajan al final de su lista.</small>
        </div>
      </div>
      <div className="tarjeta">
        <h2>⏰ Alarma</h2>
        <div className="campo">
          <span>Sonido</span>
          <select value={alarma.sonido} onChange={(e) => {
            cambiarAlarma({ sonido: e.target.value })
            sonarAlarma({ ...alarma, sonido: e.target.value, repetir: 1 })
          }}>
            {Object.entries(SONIDOS_ALARMA).map(([id, nombre]) => (
              <option key={id} value={id}>
                {nombre}
              </option>
            ))}
          </select>
        </div>
        {alarma.sonido !== 'ninguna' && (
          <>
            <Deslizador
              etiqueta="Volumen"
              valor={alarma.volumen}
              min={0}
              max={100}
              paso={5}
              sufijo="%"
              cambiar={(v) => cambiarAlarma({ volumen: v })}
            />
            <div className="campo">
              <span>Repetir</span>
              <div className="fila-numeros">
                <Numero etiqueta="veces" valor={alarma.repetir} min={1} max={5} cambiar={(v) => cambiarAlarma({ repetir: v })} />
                <button onClick={() => sonarAlarma(alarma)}>▶ Probar</button>
              </div>
            </div>
          </>
        )}
        <small className="nota">Suena al terminar cada pomodoro y cada descanso. La alarma se guarda al momento.</small>
      </div>
    </>
  )
}

function Experimento({ valores, poner }) {
  return (
    <>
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
            Línea base (días 1 a 3): solo registra, sin monedas, avisos ni screamers. Completo (días 4 a 10): todo el juego.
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
          <small className="nota">Para probar. Durante el experimento déjalo en Ocultos para no ver cuántos strikes faltan.</small>
        </div>
      </div>
      <div className="tarjeta">
        <h2>🔔 Avisos</h2>
        <div className="campo">
          <span>Avisarme cuando me detecte</span>
          <Interruptor encendido={valores.avisar_al_detectar} cambiar={poner('avisar_al_detectar')} no="No" si="Sí" />
          <small className="nota">
            Si te detecta con el celular, en una página prohibida o fuera de la cámara, te llega una notificación del sistema. No
            dice cuántos strikes llevas. En la línea base no avisa.
          </small>
        </div>
      </div>
    </>
  )
}

function Deteccion({ valores, datos, poner }) {
  return (
    <>
      <div className="tarjeta">
        <h2>📷 Cámara</h2>
        <div className="campo">
          <span>Usar la cámara</span>
          <Interruptor encendido={valores.usar_camara} cambiar={poner('usar_camara')} no="Apagada" si="Encendida" />
          <small className="nota">
            Apagada: solo se vigila la computadora (páginas y juegos prohibidos), sin celular ni presencia. Se aplica desde la
            siguiente sesión.
          </small>
        </div>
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
    </>
  )
}

const PESTAÑAS = [
  ['pomodoro', '🍅', 'Pomodoro'],
  ['imagen', '📺', 'Imagen'],
  ['sonido', '🔊', 'Sonido'],
  ['colores', '🎨', 'Colores'],
  ['experimento', '🧪', 'Experimento'],
  ['deteccion', '📷', 'Detección'],
]

export default function Ajustes({ avisar, perfil, irATienda }) {
  const [datos, setDatos] = useState(null)
  const [valores, setValores] = useState(null)
  const [pestaña, setPestaña] = useState(() => sessionStorage.getItem('pestaña_ajustes') || 'imagen')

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

  function elegir(id) {
    setPestaña(id)
    sessionStorage.setItem('pestaña_ajustes', id)
  }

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

  const props = { valores, datos, poner }
  return (
    <div className="ajustes">
      <h1>Ajustes</h1>

      <div className="pestañas-ajustes" role="tablist">
        {PESTAÑAS.map(([id, icono, nombre]) => (
          <button
            key={id}
            role="tab"
            aria-selected={pestaña === id}
            data-sfx="tab"
            className={pestaña === id ? 'activo' : ''}
            onClick={() => elegir(id)}
          >
            <span aria-hidden="true">{icono}</span> {nombre}
          </button>
        ))}
      </div>

      <div className="rejilla-ajustes" key={pestaña}>
        {pestaña === 'pomodoro' && <Pomodoro {...props} />}
        {pestaña === 'imagen' && <Imagen {...props} />}
        {pestaña === 'sonido' && <Sonido {...props} />}
        {pestaña === 'colores' && <Colores perfil={perfil} irATienda={irATienda} />}
        {pestaña === 'experimento' && <Experimento {...props} />}
        {pestaña === 'deteccion' && <Deteccion {...props} />}
      </div>

      {(pestaña !== 'colores' || hayCambios) && (
        <div className={`acciones barra-guardar ${hayCambios ? 'fija' : ''}`}>
          {hayCambios && <span className="nota">Tienes cambios sin guardar</span>}
          <button className="primario" disabled={!hayCambios} onClick={() => guardar('/api/ajustes', valores)}>
            Guardar cambios
          </button>
          <button disabled={!hayCambios} onClick={() => setValores(datos.valores)}>
            Deshacer
          </button>
          <button onClick={() => guardar('/api/ajustes/restablecer')}>Volver a los de fábrica</button>
        </div>
      )}
    </div>
  )
}
