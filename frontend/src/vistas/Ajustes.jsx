import { useEffect, useRef, useState } from 'react'
import { enviar, obtener } from '../api.js'
import { fijarVolumenEfectos, sfx, volumenEfectos } from '../sonido.js'
import { aplicarPaleta, CAMPOS, guardarPaleta, leerPaleta, PALETAS } from '../temas.js'
import { apariencia, DEFECTO, fijarApariencia, restablecerApariencia } from '../apariencia.js'
import Icono from '../Icono.jsx'
import { fijarMusicaHistorias, musicaHistoriasEncendida } from '../historias/motor.js'
import { fijarModoMusica, fijarVolumenMusica, modoMusica, volumenMusica } from '../musica.js'
import { guardarAlarma, leerAlarma, SONIDOS_ALARMA, sonarAlarma } from '../alarma.js'
import { cambiarIdioma, idioma, IDIOMAS, t, tServidor } from '../idioma.js'
import { desplegarPasos, fijarDesplegarPasos } from '../arranque.js'
import {
  borrarHistorialAvisos,
  fijarPreferenciasAvisos,
  historialAvisos,
  notificar,
  preferenciasAvisos,
  TIPOS_AVISO,
} from '../notificaciones.js'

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
        <span>{t(etiqueta)}</span>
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
          {t('De fábrica:')} {fabrica}
          {sufijo}
        </small>
      )}
    </label>
  )
}

// Se guarda en esta computadora (no en Python): solo cambia cómo se ve la lista en Estudiar.
function DesplegarPasos() {
  const [si, setSi] = useState(desplegarPasos)
  return (
    <div className="campo">
      <span>{t('Desplegar pasos al pasar el mouse')}</span>
      <Interruptor
        encendido={si}
        cambiar={(v) => {
          fijarDesplegarPasos(v)
          setSi(v)
        }}
        no={t('No')}
        si={t('Sí')}
      />
      <small className="nota">{t('En Estudiar, los pasos de un pendiente se abren solos al poner el mouse encima. Si lo apagas, se abren con clic en ☰.')}</small>
    </div>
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
    const sondeo = setInterval(async () => {
      try {
        const r = await fetch('/api/camara/prueba')
        const datos = await r.json()
        if (!vivo) return
        if (!r.ok) {
          setInfo({ estado: 'error', error: datos.detail })
          clearInterval(sondeo) // por ejemplo, en modo simulado no hay cámara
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
      clearInterval(sondeo)
      fetch('/api/camara/prueba/detener', { method: 'POST' }).catch(() => {})
    }
  }, [abierta])

  const chip = (activo, texto, bueno) => (
    <span className={`chip-estado ${activo ? (bueno ? 'bueno' : 'malo') : ''}`}>{texto}</span>
  )

  return (
    <div className="tarjeta prueba-camara">
      <h2>📷 {t('Prueba de cámara')}</h2>
      <p className="nota">
        {t('Mira lo que ve la IA: los celulares salen en rojo y las personas en verde. Úsala para acomodar la cámara antes de estudiar.')}
      </p>
      {!abierta ? (
        <button className="primario" onClick={() => setAbierta(true)}>
          {t('Probar cámara')}
        </button>
      ) : (
        <>
          {info?.estado === 'error' && info.error?.includes('simulado') ? (
            <p className="nota">⚠️ {tServidor(info.error)} {t('Abre la app normal para probarla.')}</p>
          ) : (
          <div className="pantalla-camara">
            {imagen && info?.estado === 'lista' ? (
              <img src={imagen} alt={t('Lo que ve la cámara')} data-cuadro={cuadro} />
            ) : (
              <div className="pantalla-mensaje">
                {info?.estado === 'error' ? `⚠️ ${tServidor(info.error)}` : t('Cargando la IA y la cámara… (la primera vez tarda)')}
              </div>
            )}
          </div>
          )}
          {info?.estado === 'lista' && (
            <div className="chips">
              {chip(info.persona, '🙂 ' + (info.persona ? t('Te veo') : t('No veo a nadie')), true)}
              {chip(info.celular, '📱 ' + (info.celular ? t('¡Celular detectado!') : t('Sin celular')), false)}
              {chip(info.tapada, '⬛ ' + (info.tapada ? t('Cámara tapada') : t('Cámara destapada')), false)}
            </div>
          )}
          <button onClick={() => setAbierta(false)}>{t('Cerrar prueba')}</button>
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
        <h2>🎨 {t('Colores')}</h2>
        <div className="colores-candado">
          <div className="muestras-mini">
            {Object.values(PALETAS).slice(0, 5).map((p) => (
              <span key={p.nombre} style={{ background: `linear-gradient(135deg, ${p.azul} 0 50%, ${p.rojo} 50%)` }} />
            ))}
          </div>
          <p>
            {t('Elige entre {n} paletas con «Paleta de colores» (tienda, nivel 4). Al mejorarla a nivel 2 también puedes crear la tuya color por color.', { n: Object.keys(PALETAS).length })}
          </p>
          <button className="azul" onClick={irATienda}>
            {t('Ir a la tienda')}
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className="tarjeta colores">
      <h2>🎨 {t('Paletas')}</h2>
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
            {t(p.nombre)}
          </button>
        ))}
      </div>
      <span className="campo-titulo">
        {t('Colores a tu gusto')} {libres && !elegida ? t('(tu paleta)') : ''} {!libres && <span className="sello-nivel">{t('NIVEL {n}', { n: 2 })}</span>}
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
            <span>{t(nombre)}</span>
          </label>
        ))}
      </div>
      {libres ? (
        <small className="nota">{t('Los cambios se ven al instante. El fondo animado también toma tus colores.')}</small>
      ) : (
        <div className="colores-candado">
          <Icono nombre="candado" tamano={34} />
          <p>
            {t('Mejora «Paleta de colores» a nivel 2 en la tienda para editar cada color')}
            {mejora ? ' ' + t('({n} monedas, nivel {nivel}).', { n: mejora.precio, nivel: mejora.nivel ?? 1 }) : '.'}
          </p>
          <button className="azul" onClick={irATienda}>
            {t('Ir a la tienda')}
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
  const crtApagado = ['crt_lineas', 'crt_sombra', 'crt_curva', 'crt_resplandor'].every((c) => v[c] === 0)
  return (
    <>
      <div className="tarjeta">
        <h2>📺 {t('Tele vieja (CRT)')}</h2>
        <p className="nota">{t('Todo en 0 % apaga el efecto. Los cambios se ven al instante.')}</p>
        <Intensidad clave="crt_lineas" etiqueta={t('Líneas de la pantalla')} valores={v} cambiar={cambiar} />
        <Intensidad clave="crt_sombra" etiqueta={t('Sombra en las orillas')} valores={v} cambiar={cambiar} />
        <Intensidad clave="crt_curva" etiqueta={t('Esquinas curvas')} valores={v} cambiar={cambiar} />
        <Intensidad clave="crt_resplandor" etiqueta={t('Resplandor')} valores={v} cambiar={cambiar} />
        <div className="acciones-mini">
          <button onClick={() => cambiar({ crt_lineas: 0, crt_sombra: 0, crt_curva: 0, crt_resplandor: 0 })} disabled={crtApagado}>
            {t('Apagar CRT')}
          </button>
          <button
            onClick={() =>
              cambiar({ crt_lineas: DEFECTO.crt_lineas, crt_sombra: DEFECTO.crt_sombra, crt_curva: DEFECTO.crt_curva, crt_resplandor: DEFECTO.crt_resplandor })
            }
          >
            {t('CRT de fábrica')}
          </button>
        </div>
      </div>

      <div className="tarjeta">
        <h2>🌊 {t('Fondo animado')}</h2>
        <Intensidad clave="fondo_velocidad" etiqueta={t('Velocidad de la pintura')} valores={v} cambiar={cambiar} max={200} />
        <Intensidad clave="fondo_intensidad" etiqueta={t('Intensidad de los colores')} valores={v} cambiar={cambiar} />
        <small className="nota">{t('En 0 % de velocidad el fondo se queda quieto; en 0 % de intensidad queda de un solo color.')}</small>
      </div>

      <div className="tarjeta">
        <h2>🃏 {t('Movimiento')}</h2>
        <Intensidad clave="cartas" etiqueta={t('Cartas que se mecen e inclinan')} valores={v} cambiar={cambiar} max={150} />
        <Intensidad clave="particulas" etiqueta={t('Chispas, monedas y confeti')} valores={v} cambiar={cambiar} max={150} />
        <Intensidad clave="sacudidas" etiqueta={t('Sacudidas de pantalla')} valores={v} cambiar={cambiar} max={150} />
      </div>

      <div className="tarjeta">
        <h2>🔠 {t('Pantalla')}</h2>
        <Intensidad clave="texto" etiqueta={t('Tamaño del texto')} valores={v} cambiar={cambiar} min={80} max={130} />
        <small className="nota">{t('La pantalla completa y el tamaño de la ventana están en la pestaña Ventana.')}</small>
        <button onClick={() => { restablecerApariencia(); setV(apariencia()) }}>{t('Imagen de fábrica')}</button>
      </div>

      <div className="tarjeta">
        <h2>✨ {t('Animaciones')}</h2>
        <div className="campo">
          <span>{t('Animaciones')}</span>
          <Interruptor encendido={v.animaciones !== 0} cambiar={(si) => cambiar({ animaciones: si ? 1 : 0 })} no={t('Reducidas')} si={t('Completas')} />
          <small className="nota">{t('Reducidas quita casi todo el movimiento (entradas, rebotes, fondo y chispas). Útil si te marea o si tu compu va lenta.')}</small>
        </div>
        {v.animaciones !== 0 &&
          [
            ['resorte', 'Botones con resorte', 'Se inclinan hacia el mouse y rebotan al hacer clic.'],
            ['rodillos', 'Números que ruedan', 'Monedas, XP y el reloj giran como tragamonedas.'],
            ['graficas', 'Gráficas que se dibujan', 'En Métricas, las líneas y barras se trazan al verse.'],
            ['mascota_viva', 'Mascota que te mira', 'Sigue el mouse con los ojos, parpadea y se duerme.'],
          ].map(([clave, nombre, nota]) => (
            <div className="campo" key={clave}>
              <span>{t(nombre)}</span>
              <Interruptor encendido={v[clave] !== 0} cambiar={(si) => cambiar({ [clave]: si ? 1 : 0 })} no={t('No')} si={t('Sí')} />
              <small className="nota">{t(nota)}</small>
            </div>
          ))}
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
        <h2>🔊 {t('Efectos')}</h2>
        <Deslizador
          etiqueta={t('Volumen de efectos')}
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
        <small className="nota">{t('Clics, monedas, cartas y avisos. En 0 % la app queda en silencio (menos el screamer).')}</small>
      </div>
      <div className="tarjeta">
        <h2>🎵 {t('Música')}</h2>
        <div className="campo">
          <span>{t('Cuándo suena')}</span>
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
                {t(nombre)}
              </button>
            ))}
          </div>
          <small className="nota">{t('Al estudiar se vuelve más lenta y apagada. Se calla sola cuando te distraes o pausas, para que notes el silencio.')}</small>
        </div>
        {musica !== 'apagada' && (
          <Deslizador
            etiqueta={t('Volumen de música')}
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
        <h2>😱 {t('Screamer')}</h2>
        <Deslizador
          etiqueta={t('Volumen del screamer')}
          valor={Math.round(valores.volumen_screamer * 100)}
          min={10}
          max={100}
          paso={5}
          sufijo="%"
          fabrica={Math.round(datos.de_fabrica.volumen_screamer * 100)}
          cambiar={(v) => poner('volumen_screamer')(v / 100)}
        />
        <small className="nota">{t('Nunca baja de 10 %: el susto es parte del experimento. Se guarda con el botón de abajo.')}</small>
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
        <h2>⏱️ {t('Temporizador')}</h2>
        <div className="campo">
          <span>{t('Tiempo (minutos)')}</span>
          <div className="fila-numeros">
            <Numero etiqueta={t('Pomodoro')} valor={valores.pomodoro_enfoque} {...lim('pomodoro_enfoque')} cambiar={poner('pomodoro_enfoque')} />
            <Numero etiqueta={t('Descanso corto')} valor={valores.pomodoro_descanso_corto} {...lim('pomodoro_descanso_corto')} cambiar={poner('pomodoro_descanso_corto')} />
            <Numero etiqueta={t('Descanso largo')} valor={valores.pomodoro_descanso_largo} {...lim('pomodoro_descanso_largo')} cambiar={poner('pomodoro_descanso_largo')} />
          </div>
        </div>
        <div className="campo">
          <span>{t('Empezar descansos solos')}</span>
          <Interruptor encendido={valores.auto_iniciar_descansos} cambiar={poner('auto_iniciar_descansos')} no={t('No')} si={t('Sí')} />
        </div>
        <div className="campo">
          <span>{t('Empezar pomodoros solos')}</span>
          <Interruptor encendido={valores.auto_iniciar_pomodoros} cambiar={poner('auto_iniciar_pomodoros')} no={t('No')} si={t('Sí')} />
          <small className="nota">
            {t('Si está en No, al acabar el descanso la app te espera hasta que le des clic (máximo 10 min; después la sesión termina como «Terminar antes»).')}
          </small>
        </div>
        <div className="campo">
          <span>{t('Descanso largo cada')}</span>
          <div className="fila-numeros">
            <Numero etiqueta={t('pomodoros')} valor={valores.pomodoro_largo_cada} {...lim('pomodoro_largo_cada')} cambiar={poner('pomodoro_largo_cada')} />
          </div>
        </div>
        <small className="nota">
          {t('En los descansos no te vigilo: ni cámara ni PC, sin strikes ni monedas, y el combo se congela. Cada pomodoro sin strikes da monedas extra al final.')}
        </small>
      </div>
      <div className="tarjeta">
        <h2>✅ {t('Tareas')}</h2>
        <div className="campo">
          <span>{t('Tachar tareas solas')}</span>
          <Interruptor encendido={valores.tachar_tareas_solas} cambiar={poner('tachar_tareas_solas')} no={t('No')} si={t('Sí')} />
          <small className="nota">{t('Si al acabar el tiempo ya marcaste todos los pasos del pendiente, se tacha sin preguntarte. Si no, siempre te pregunta.')}</small>
        </div>
        <div className="campo">
          <span>{t('Hechas al final')}</span>
          <Interruptor encendido={valores.hechas_al_final} cambiar={poner('hechas_al_final')} no={t('No')} si={t('Sí')} />
          <small className="nota">{t('Las tareas tachadas bajan al final de su lista.')}</small>
        </div>
        <DesplegarPasos />
      </div>
      <div className="tarjeta">
        <h2>⏰ {t('Alarma')}</h2>
        <div className="campo">
          <span>{t('Sonido')}</span>
          <select value={alarma.sonido} onChange={(e) => {
            cambiarAlarma({ sonido: e.target.value })
            sonarAlarma({ ...alarma, sonido: e.target.value, repetir: 1 })
          }}>
            {Object.entries(SONIDOS_ALARMA).map(([id, nombre]) => (
              <option key={id} value={id}>
                {t(nombre)}
              </option>
            ))}
          </select>
        </div>
        {alarma.sonido !== 'ninguna' && (
          <>
            <Deslizador
              etiqueta={t('Volumen')}
              valor={alarma.volumen}
              min={0}
              max={100}
              paso={5}
              sufijo="%"
              cambiar={(v) => cambiarAlarma({ volumen: v })}
            />
            <div className="campo">
              <span>{t('Repetir')}</span>
              <div className="fila-numeros">
                <Numero etiqueta={t('veces')} valor={alarma.repetir} min={1} max={5} cambiar={(v) => cambiarAlarma({ repetir: v })} />
                <button onClick={() => sonarAlarma(alarma)}>▶ {t('Probar')}</button>
              </div>
            </div>
          </>
        )}
        <small className="nota">{t('Suena al terminar cada pomodoro y cada descanso. La alarma se guarda al momento.')}</small>
      </div>
    </>
  )
}

function Experimento({ valores, poner }) {
  return (
    <>
      <div className="tarjeta">
        <h2>🧪 {t('Experimento')}</h2>
        <div className="campo">
          <span>{t('Modo')}</span>
          <Interruptor
            encendido={valores.modo === 'completo'}
            cambiar={(v) => poner('modo')(v ? 'completo' : 'linea_base')}
            no={t('Línea base')}
            si={t('Completo')}
          />
          <small className="nota">
            {t('Línea base (días 1 a 3): solo registra, sin monedas, avisos ni screamers. Completo (días 4 a 10): todo el juego.')}
          </small>
        </div>
        <div className="campo">
          <span>{t('Datos secretos en la terminal')}</span>
          <Interruptor
            encendido={valores.mostrar_datos_secretos}
            cambiar={poner('mostrar_datos_secretos')}
            no={t('Ocultos')}
            si={t('Visibles')}
          />
          <small className="nota">{t('Para probar. Durante el experimento déjalo en Ocultos para no ver cuántos strikes faltan.')}</small>
        </div>
      </div>
    </>
  )
}

function Deteccion({ valores, datos, poner }) {
  return (
    <>
      <div className="tarjeta">
        <h2>📷 {t('Cámara')}</h2>
        <div className="campo">
          <span>{t('Usar la cámara')}</span>
          <Interruptor encendido={valores.usar_camara} cambiar={poner('usar_camara')} no={t('Apagada')} si={t('Encendida')} />
          <small className="nota">
            {t('Apagada: solo se vigila la computadora (páginas y juegos prohibidos), sin celular ni presencia. Se aplica desde la siguiente sesión.')}
          </small>
        </div>
      </div>
      <div className="tarjeta">
        <h2>⏱️ {t('Tiempo para dar strike')}</h2>
        <p className="nota">{t('Segundos seguidos que debe durar la distracción para contar como strike.')}</p>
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
          etiqueta={t('🧊 Descanso después de un strike')}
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

// Elegir idioma: se guarda en esta computadora y se aplica al instante.
// Python también lo usa para escribir las notificaciones del sistema.
function Idioma() {
  const [actual, setActual] = useState(idioma)
  return (
    <div className="tarjeta">
      <h2>🌐 {t('Idioma')}</h2>
      <div className="idiomas">
        {IDIOMAS.map((i) => (
          <button
            key={i.codigo}
            data-sfx="tab"
            lang={i.codigo}
            className={`idioma-opcion ${actual === i.codigo ? 'activo' : ''}`}
            onClick={() => {
              cambiarIdioma(i.codigo)
              setActual(i.codigo)
              enviar('/api/idioma', { idioma: i.codigo }).catch(() => {})
            }}
          >
            {i.nombre}
          </button>
        ))}
      </div>
      <small className="nota">{t('Lo que tú escribes (misiones, pendientes y recompensas) se queda como lo escribiste.')}</small>
    </div>
  )
}

const MODOS_VENTANA = [
  ['completa', 'Pantalla completa'],
  ['maximizada', 'Maximizada'],
  ['ventana', 'Ventana'],
]

function Ventana({ valores, poner, avisar }) {
  return (
    <>
      <div className="tarjeta">
        <h2>🪟 {t('Ventana')}</h2>
        <div className="campo">
          <span>{t('Al abrir la app')}</span>
          <div className="interruptor tres">
            {MODOS_VENTANA.map(([id, nombre]) => (
              <button key={id} className={valores.modo_ventana === id ? 'activo' : ''} onClick={() => poner('modo_ventana')(id)}>
                {t(nombre)}
              </button>
            ))}
          </div>
          <small className="nota">
            {t('Pantalla completa tapa la barra de tareas; Maximizada llena la pantalla pero deja ver la barra; Ventana abre una ventana mediana que puedes mover. F11 entra y sale de pantalla completa cuando quieras.')}
          </small>
          <div className="acciones-mini">
            <button
              onClick={() =>
                enviar('/api/ventana/modo', { modo: valores.modo_ventana })
                  .then(() => sfx('ok'))
                  .catch((e) => avisar(tServidor(e.message), 'malo'))
              }
            >
              ▶ {t('Probar ahora')}
            </button>
          </div>
        </div>
        <div className="campo">
          <span>{t('Siempre encima de otras ventanas')}</span>
          <Interruptor encendido={valores.siempre_encima} cambiar={poner('siempre_encima')} no={t('No')} si={t('Sí')} />
          <small className="nota">{t('Útil en modo Ventana: el reloj de la sesión queda a la vista mientras usas otro programa. Se aplica al guardar.')}</small>
        </div>
      </div>
      <div className="tarjeta">
        <h2>⏰ {t('Recordatorio diario')}</h2>
        <div className="campo">
          <span>{t('Recordarme estudiar')}</span>
          <Interruptor encendido={valores.recordatorio_activo} cambiar={poner('recordatorio_activo')} no={t('No')} si={t('Sí')} />
          <small className="nota">{t('Si a esa hora aún no estudias, te llega una notificación del sistema (una vez al día, con la app abierta). Si tienes racha, te dice cuántos días te esperan.')}</small>
        </div>
        {valores.recordatorio_activo && (
          <Deslizador
            etiqueta={t('Hora del recordatorio')}
            valor={valores.recordatorio_hora}
            min={5}
            max={23}
            sufijo=":00"
            cambiar={poner('recordatorio_hora')}
          />
        )}
      </div>
    </>
  )
}

function hace(ms) {
  const min = Math.round((Date.now() - ms) / 60000)
  if (min < 1) return t('ahora')
  if (min < 60) return t('hace {n} min', { n: min })
  const h = Math.round(min / 60)
  if (h < 24) return t('hace {n} h', { n: h })
  return t('hace {n} días', { n: Math.round(h / 24) })
}

function Avisos({ valores, poner }) {
  const [p, setP] = useState(preferenciasAvisos)
  const [historial, setHistorial] = useState(historialAvisos)
  const [auto, setAuto] = useState(() => localStorage.getItem('historias_auto') !== '0')
  const [musicaHist, setMusicaHist] = useState(musicaHistoriasEncendida)
  const cambiar = (cambios) => {
    fijarPreferenciasAvisos(cambios)
    setP(preferenciasAvisos())
  }
  return (
    <>
      <div className="tarjeta">
        <h2>🏅 {t('Avisos de momentos importantes')}</h2>
        <p className="nota">{t('Salen en una esquina cuando desbloqueas algo. Elige cuáles quieres ver.')}</p>
        {TIPOS_AVISO.map(([id, icono, nombre]) => (
          <div className="campo" key={id}>
            <span>
              {icono} {t(nombre)}
            </span>
            <Interruptor encendido={p[id] !== false} cambiar={(si) => cambiar({ [id]: si })} no={t('No')} si={t('Sí')} />
          </div>
        ))}
        <Deslizador etiqueta={t('Cuánto tiempo se ven')} valor={p.segundos} min={3} max={15} cambiar={(n) => cambiar({ segundos: n })} />
        <div className="campo">
          <span>{t('Dónde salen')}</span>
          <Interruptor encendido={p.lugar === 'abajo'} cambiar={(abajo) => cambiar({ lugar: abajo ? 'abajo' : 'arriba' })} no={t('Arriba')} si={t('Abajo')} />
        </div>
        <div className="campo">
          <span>{t('Con sonido')}</span>
          <Interruptor encendido={p.sonido} cambiar={(si) => cambiar({ sonido: si })} no={t('No')} si={t('Sí')} />
        </div>
        <div className="acciones-mini">
          <button
            onClick={() =>
              notificar(
                { tipo: 'logro', icono: '🏅', medalla: 'oro', titulo: t('¡Logro desbloqueado!'), texto: t('Así se ve un aviso'), monedas: 40 },
                { prueba: true },
              )
            }
          >
            ▶ {t('Probar aviso')}
          </button>
        </div>
      </div>
      <div className="tarjeta">
        <h2>📖 {t('Tu semana en historias')}</h2>
        <div className="campo">
          <span>{t('Mostrarla al empezar la semana')}</span>
          <Interruptor
            encendido={auto}
            cambiar={(si) => {
              setAuto(si)
              localStorage.setItem('historias_auto', si ? '1' : '0')
            }}
            no={t('No')}
            si={t('Sí')}
          />
          <small className="nota">{t('El primer día que abres la app en una semana nueva, te enseña cómo te fue la anterior. También está en Métricas.')}</small>
        </div>
        <div className="campo">
          <span>{t('Música y sonidos en las historias')}</span>
          <Interruptor
            encendido={musicaHist}
            cambiar={(si) => {
              setMusicaHist(si)
              fijarMusicaHistorias(si)
            }}
            no={t('No')}
            si={t('Sí')}
          />
        </div>
        <div className="acciones-mini">
          <button onClick={() => window.dispatchEvent(new CustomEvent('abrir-semana', { detail: { hace: 0 } }))}>▶ {t('Esta semana')}</button>
          <button onClick={() => window.dispatchEvent(new CustomEvent('abrir-semana', { detail: { hace: 1 } }))}>▶ {t('La semana pasada')}</button>
        </div>
      </div>
      <div className="tarjeta">
        <h2>🔔 {t('Notificaciones del sistema')}</h2>
        <div className="campo">
          <span>{t('Avisarme cuando me detecte')}</span>
          <Interruptor encendido={valores.avisar_al_detectar} cambiar={poner('avisar_al_detectar')} no={t('No')} si={t('Sí')} />
          <small className="nota">
            {t('Si te detecta con el celular, en una página prohibida o fuera de la cámara, te llega una notificación del sistema. No dice cuántos strikes llevas. En la línea base no avisa.')}
          </small>
        </div>
        <small className="nota">{t('El recordatorio diario para estudiar está en la pestaña Ventana.')}</small>
      </div>
      <div className="tarjeta">
        <h2>🕘 {t('Últimos avisos')}</h2>
        {historial.length ? (
          <>
            <ul className="historial-avisos">
              {historial.map((a, k) => (
                <li key={k}>
                  <span>{a.icono}</span>
                  <span>
                    <b>{a.titulo}</b>
                    <em>{a.texto}{a.monedas ? ` · +${a.monedas} 🪙` : ''}</em>
                  </span>
                  <small>{hace(a.cuando)}</small>
                </li>
              ))}
            </ul>
            <div className="acciones-mini">
              <button
                onClick={() => {
                  borrarHistorialAvisos()
                  setHistorial([])
                }}
              >
                {t('Borrar lista')}
              </button>
            </div>
          </>
        ) : (
          <p className="nota">{t('Aún no hay avisos. Aparecerán cuando desbloquees logros, subas de nivel o cumplas misiones.')}</p>
        )}
      </div>
    </>
  )
}

const PESTAÑAS = [
  ['idioma', '🌐', 'Idioma'],
  ['pomodoro', '🍅', 'Pomodoro'],
  ['ventana', '🪟', 'Ventana'],
  ['imagen', '📺', 'Imagen'],
  ['sonido', '🔊', 'Sonido'],
  ['colores', '🎨', 'Colores'],
  ['avisos', '🔔', 'Avisos'],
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
      .catch(() => avisar(t('No pude cargar los ajustes'), 'malo'))
  }, [avisar])

  if (!datos) return <p className="cargando">{t('Cargando…')}</p>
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
      avisar(t('Ajustes guardados. Se usan desde la próxima sesión.'), 'bueno')
    } catch (error) {
      sfx('error')
      avisar(tServidor(error.message), 'malo')
    }
  }

  const props = { valores, datos, poner }
  return (
    <div className="ajustes">
      <h1>{t('Ajustes')}</h1>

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
            <span aria-hidden="true">{icono}</span> {t(nombre)}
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
        {pestaña === 'idioma' && <Idioma />}
        {pestaña === 'ventana' && <Ventana {...props} avisar={avisar} />}
        {pestaña === 'avisos' && <Avisos {...props} />}
      </div>

      {((pestaña !== 'colores' && pestaña !== 'idioma') || hayCambios) && (
        <div className={`acciones barra-guardar ${hayCambios ? 'fija' : ''}`}>
          {hayCambios && <span className="nota">{t('Tienes cambios sin guardar')}</span>}
          <button className="primario" disabled={!hayCambios} onClick={() => guardar('/api/ajustes', valores)}>
            {t('Guardar cambios')}
          </button>
          <button disabled={!hayCambios} onClick={() => setValores(datos.valores)}>
            {t('Deshacer')}
          </button>
          <button onClick={() => guardar('/api/ajustes/restablecer')}>{t('Volver a los de fábrica')}</button>
        </div>
      )}
    </div>
  )
}
