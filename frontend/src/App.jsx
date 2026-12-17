import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { enviar, MOTIVOS, obtener } from './api.js'
import { useServidor } from './useServidor.js'
import { desbloquearAudio, sfx } from './sonido.js'
import { musicaEscena, permitirMusicaPropia } from './musica.js'
import { sonarAlarma } from './alarma.js'
import { destello, letrero, sacudir } from './efectos.js'
import { conTransicion } from './transiciones.js'
import { aplicarPaleta, CLASICO, esPredefinida, leerPaleta } from './temas.js'
import { empezar, propuestaRapida, ultimoArranque } from './arranque.js'
import Inicio from './vistas/Inicio.jsx'
import Sesion from './vistas/Sesion.jsx'
import Cierre from './vistas/Cierre.jsx'
import Resumen from './vistas/Resumen.jsx'
import Tienda from './vistas/Tienda.jsx'
import MiMascota from './vistas/MiMascota.jsx'
import { recargarMascota } from './mascotas/estado.js'
import Historial from './vistas/Historial.jsx'
import Metricas from './vistas/Metricas.jsx'
import Bloqueos from './vistas/Bloqueos.jsx'
import Logros from './vistas/Logros.jsx'
import Ajustes from './vistas/Ajustes.jsx'
import Pendientes from './vistas/Pendientes.jsx'
import Screamer from './vistas/Screamer.jsx'
import Simulador from './vistas/Simulador.jsx'
import Encabezado from './vistas/Encabezado.jsx'
import MenuPrincipal from './vistas/MenuPrincipal.jsx'
import ArranqueRapido from './vistas/ArranqueRapido.jsx'
import Fondo from './vistas/Fondo.jsx'
import Tutorial, { CLAVE_TUTORIAL } from './vistas/Tutorial.jsx'
import { t, tServidor, useIdioma } from './idioma.js'
import Notificaciones from './vistas/Notificaciones.jsx'
import SemanaHistorias from './vistas/SemanaHistorias.jsx'
import { avisosDeSesion, notificar } from './notificaciones.js'

export default function App() {
  // Al cambiar de idioma se vuelve a dibujar toda la app.
  useIdioma()
  const [perfil, setPerfil] = useState(null)
  const [vista, setVistaDirecta] = useState('menu')
  const setVista = useCallback((v) => {
    sfx('pantalla')
    conTransicion(() => setVistaDirecta(v))
  }, [])
  const [warp, setWarp] = useState(false)
  const [avisos, setAvisos] = useState([])
  const [screamer, setScreamer] = useState(null)
  const [resumen, setResumen] = useState(null)
  const [ultimoStrike, setUltimoStrike] = useState(0)
  const [preguntarSalir, setPreguntarSalir] = useState(false)
  const [cerrada, setCerrada] = useState(false)
  const [verTutorial, setVerTutorial] = useState(() => !localStorage.getItem(CLAVE_TUTORIAL))
  // «Tu semana en historias»: null = cerrada; si no, cuántas semanas atrás (0 = esta).
  const [verSemana, setVerSemana] = useState(null)
  const cerrarSemana = useCallback(() => setVerSemana(null), [])

  const recargarPerfil = useCallback(() => {
    obtener('/api/perfil').then(setPerfil).catch(() => {})
  }, [])

  const avisar = useCallback((texto, tipo = 'info') => {
    const id = Date.now() + Math.random()
    setAvisos((a) => [...a, { id, texto, tipo }])
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), 4000)
  }, [])

  // Efecto de "salto": las estrellas se estiran y el fondo cambia de escena.
  const hacerWarp = useCallback(() => {
    setWarp(true)
    setTimeout(() => setWarp(false), 900)
  }, [])

  const elegirDelMenu = useCallback(
    (id) => {
      if (id === 'salir') {
        setPreguntarSalir(true)
        return
      }
      if (id === 'tutorial') {
        sfx('pagina')
        setVerTutorial(true)
        return
      }
      if (id === 'empezar') {
        // Ventana rápida: eliges un pendiente con un clic o escribes una misión nueva.
        sfx('abrir')
        desbloquearAudio()
        setArranque(true)
        return
      }
      if (id === 'inicio') {
        sfx('inicio')
        hacerWarp()
      }
      setVista(id)
    },
    [hacerWarp],
  )

  const alEvento = useCallback(
    (evento) => {
      switch (evento.tipo) {
        case 'strike':
          avisar(t('Strike: {motivo}', { motivo: t(MOTIVOS[evento.motivo]) || evento.motivo }), 'malo')
          setUltimoStrike(Date.now())
          sfx('strike')
          sacudir()
          destello('malo')
          letrero(t('¡STRIKE!'), 'malo')
          break
        case 'escudo_absorbio':
          avisar('🛡️ ' + t('Tu escudo absorbió un strike'), 'bueno')
          sfx('escudo')
          destello('escudo')
          letrero(t('¡BLOQUEADO!'), 'info')
          recargarPerfil()
          break
        case 'screamer':
          setScreamer({
            estilo: evento.estilo,
            video: evento.video,
            sonido: evento.sonido,
            video_con_audio: evento.video_con_audio,
            volumen: evento.volumen,
            id: evento.id,
          })
          break
        case 'aviso':
          avisar(tServidor(evento.texto))
          break
        case 'sesion_cerrada':
          // El resumen se encarga de la celebración por etapas.
          conTransicion(() => setResumen(evento.resumen))
          recargarPerfil()
          // Los avisos grandes salen después de que el resumen hace su entrada.
          avisosDeSesion(evento.resumen, t).forEach((a, k) => notificar(a, { demora: 2600 + k * 1100 }))
          break
        // Pomodoro: la alarma suena al terminar un bloque y al terminar un descanso.
        case 'bloque_terminado':
          sonarAlarma()
          letrero('🍅 ' + (evento.limpio ? t('¡POMODORO LIMPIO!') : t('¡POMODORO!')), 'info')
          break
        case 'descanso':
          letrero(evento.largo ? t('¡DESCANSO LARGO!') : t('¡A DESCANSAR!'), 'info')
          break
        case 'espera':
          if (evento.siguiente === 'enfoque') sonarAlarma()
          break
        case 'bloque':
          if (evento.solo) sonarAlarma()
          sfx('inicio')
          letrero(t('¡A ESTUDIAR!'), 'info')
          break
        case 'sesion_iniciada':
          // El resumen viejo se limpia cuando ya se ve la sesión (ver más abajo).
          hacerWarp()
          sfx('inicio')
          letrero(t('¡A ESTUDIAR!'), 'info')
          recargarPerfil()
          break
        default:
      }
    },
    [avisar, recargarPerfil, hacerWarp],
  )

  const { estado, conectado } = useServidor(alEvento)

  const [arranque, setArranque] = useState(false)
  // Qué empezaría "Empezar ya" (se recalcula cada vez que vuelves al menú).
  const [propuesta, setPropuesta] = useState(null)
  const enMenu = vista === 'menu' && !resumen && estado?.fase === 'inicio'
  useEffect(() => {
    if (enMenu) propuestaRapida().then(setPropuesta)
  }, [enMenu])

  useEffect(recargarPerfil, [recargarPerfil])

  useEffect(() => {
    // Con "Paleta de colores" se usan las 7 paletas; tus propios colores piden la mejora
    // "Colores a tu gusto" (nivel 2 del artículo).
    const p = leerPaleta()
    aplicarPaleta(perfil?.skin && (perfil.colores_libres || esPredefinida(p)) ? p : CLASICO)
  }, [perfil?.skin, perfil?.colores_libres])

  // Acción genérica: llama al servidor y muestra el error de las reglas si lo hay.
  const accion = useCallback(
    async (ruta, cuerpo) => {
      try {
        const r = await enviar(ruta, cuerpo)
        recargarPerfil()
        return r
      } catch (error) {
        avisar(tServidor(error.message), 'malo')
        sfx('error')
        sacudir('suave')
        return null
      }
    },
    [avisar, recargarPerfil],
  )
  const accionRef = useRef(accion)
  accionRef.current = accion

  const fase = estado?.fase
  const enSesion = fase === 'activa' || fase === 'pausada' || fase === 'descanso' || fase === 'espera'
  // Al empezar una sesión se limpian el resumen viejo y la ventana de "Empezar ya".
  // La sesión ya tapa ambos, así que esto no se ve (antes se quitaban primero y parpadeaba).
  useEffect(() => {
    if (enSesion) {
      setResumen(null)
      setArranque(false)
    }
  }, [enSesion])

  // Entre "¿cumpliste tu misión?" y el resumen hay un instante en que la sesión ya
  // cerró pero el resumen no ha llegado. Se sigue mostrando la pantalla de cierre
  // para que no aparezca otra pantalla un momento (eso se veía como parpadeo).
  const ultimoCierre = useRef(null)
  const faseAnterior = useRef(fase)
  const [esperaResumen, setEsperaResumen] = useState(false)
  if (fase === 'por_cerrar') ultimoCierre.current = estado
  useEffect(() => {
    const antes = faseAnterior.current
    faseAnterior.current = fase
    if (antes === 'por_cerrar' && fase !== 'por_cerrar' && !resumen) {
      setEsperaResumen(true)
      const t = setTimeout(() => setEsperaResumen(false), 2500)
      return () => clearTimeout(t)
    }
  }, [fase, resumen])
  useEffect(() => {
    if (resumen) setEsperaResumen(false)
  }, [resumen])
  const recienCerrada = faseAnterior.current === 'por_cerrar' && fase !== 'por_cerrar'
  const enCierre = fase === 'por_cerrar' || ((esperaResumen || recienCerrada) && !resumen && !enSesion && ultimoCierre.current)

  let contenido
  if (!estado) {
    contenido = <p className="cargando">{t('Conectando con Enfócate…')}</p>
  } else if (enSesion) {
    contenido = (
      <Sesion estado={estado} perfil={perfil} accion={accion} avisar={avisar} ultimoStrike={ultimoStrike} />
    )
  } else if (enCierre) {
    contenido = <Cierre estado={fase === 'por_cerrar' ? estado : ultimoCierre.current} accion={accion} enviando={fase !== 'por_cerrar'} />
  } else if (resumen) {
    contenido = (
      <Resumen
        resumen={resumen}
        alCerrar={() => conTransicion(() => setResumen(null))}
        otraRonda={() => {
          const u = ultimoArranque() || {}
          const p = { mision: resumen.mision === '(sin misión)' || resumen.mision === '(estudio libre)' ? '' : resumen.mision, minutos: u.minutos || 25 }
          if (resumen.pomodoros) p.pomodoros = resumen.pomodoros.bloques // otra ronda igual de Pomodoro
          // Si un pendiente quedó a medias, «Otra ronda» lo retoma con lo que falta.
          if (resumen.tarea_pendiente) p.tarea_id = resumen.tarea_pendiente
          desbloquearAudio()
          empezar(accion, p) // el resumen se limpia al empezar la sesión (abajo)
        }}
      />
    )
  } else if (vista === 'menu') {
    contenido = <MenuPrincipal perfil={perfil} elegir={elegirDelMenu} propuesta={propuesta} />
  } else if (vista === 'tienda') {
    contenido = <Tienda perfil={perfil} accion={accion} avisar={avisar} recargarPerfil={recargarPerfil} />
  } else if (vista === 'mascota') {
    contenido = <MiMascota irATienda={() => setVista('tienda')} avisar={avisar} recargarPerfil={recargarPerfil} />
  } else if (vista === 'historial') {
    contenido = <Historial />
  } else if (vista === 'metricas') {
    contenido = <Metricas />
  } else if (vista === 'logros') {
    contenido = <Logros />
  } else if (vista === 'pendientes') {
    contenido = <Pendientes avisar={avisar} accion={accion} />
  } else if (vista === 'ajustes') {
    contenido = <Ajustes avisar={avisar} accion={accion} perfil={perfil} irATienda={() => setVista('tienda')} />
  } else if (vista === 'bloqueos') {
    contenido = <Bloqueos avisar={avisar} />
  } else {
    contenido = <Inicio perfil={perfil} accion={accion} avisar={avisar} verPendientes={() => setVista('pendientes')} />
  }

  // Cada pantalla entra con una pequeña animación (cambia la "llave").
  const claveVista = !estado
    ? 'cargando'
    : enSesion
      ? 'sesion'
      : enCierre
        ? 'cierre'
        : resumen
          ? 'resumen'
          : vista

  // En el descanso del Pomodoro: fondo y música relajados; en el último minuto
  // la música vuelve a apagarse poco a poco para avisarte que ya casi regresas.
  const escena = enSesion
    ? estado.fase === 'descanso'
      ? estado.pomodoro?.descanso_restante_s <= 60
        ? 'descanso_fin'
        : 'descanso'
      : estado.fase === 'pausada' || estado.fase === 'espera'
      ? 'pausa'
      : estado.distracciones.length
        ? 'distraido'
        : 'sesion'
    : vista === 'menu' && !resumen && !enCierre
      ? 'menu'
      : 'juego'

  useEffect(() => musicaEscena(screamer ? 'susto' : escena), [escena, screamer])
  // Tus canciones solo suenan si tienes «Tu música» (si no, suena el tema de fábrica).
  useEffect(() => permitirMusicaPropia(perfil?.musica_propia), [perfil?.musica_propia])
  // Si cambian tus monedas o tu nivel (compras, mejoras, subir de nivel), la mascota se vuelve a leer.
  useEffect(() => { recargarMascota() }, [perfil?.saldo, perfil?.xp])


  // F11: pantalla completa (en la ventana de la app la maneja Python; en el navegador, el navegador).
  useEffect(() => {
    function tecla(e) {
      if (e.key !== 'F11') return
      e.preventDefault()
      enviar('/api/ventana/pantalla-completa').catch(() => {
        if (document.fullscreenElement) document.exitFullscreen?.()
        else document.documentElement.requestFullscreen?.()
      })
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])

  // Otras pantallas (Métricas, Ajustes) piden abrir las historias con un evento.
  useEffect(() => {
    const abrir = (e) => setVerSemana(e.detail?.hace ?? 0)
    window.addEventListener('abrir-semana', abrir)
    return () => window.removeEventListener('abrir-semana', abrir)
  }, [])

  // Al empezar una semana nueva, la primera vez que abres la app sale el resumen
  // de la semana pasada (si estudiaste). Se apaga en Ajustes → Avisos.
  const revisoSemana = useRef(false)
  useEffect(() => {
    if (revisoSemana.current || !estado || estado.fase !== 'inicio' || verTutorial) return
    revisoSemana.current = true
    if (localStorage.getItem('historias_auto') === '0') return
    obtener('/api/semana?hace=1')
      .then((s) => {
        if (!s.minutos || localStorage.getItem('semana_vista') === s.desde) return
        localStorage.setItem('semana_vista', s.desde)
        setTimeout(() => setVerSemana(1), 900)
      })
      .catch(() => {})
  }, [estado, verTutorial])

  // Cada pantalla nueva empieza desde arriba (antes heredaba el scroll de la anterior).
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [claveVista])

  return (
    <div className={`app escena-${escena} ${!enSesion && !enCierre && !resumen && vista !== 'menu' ? 'con-lateral' : ''}`}>
      <Fondo escena={escena} warp={warp} />
      <Encabezado
        perfil={perfil}
        vista={vista}
        setVista={setVista}
        enSesion={enSesion || Boolean(enCierre) || Boolean(resumen)}
        conectado={conectado}
        pedirSalir={() => setPreguntarSalir(true)}
      />
      {estado?.modo === 'linea_base' && (
        <div className="banda-linea-base">
          {t('Modo línea base: solo registra en silencio. Sin monedas, sin avisos y sin screamers.')}
        </div>
      )}
      <main>
        {estado?.error_camara && enSesion && (
          <div className="tarjeta aviso-camara">
            ⚠️ {tServidor(estado.error_camara)} {t('Solo se está vigilando la computadora.')}
          </div>
        )}
        <div key={claveVista} className="vista-animada">
          {contenido}
        </div>
        {enSesion && <Simulador />}
      </main>
      <div className="avisos">
        {avisos.map((a) => (
          <div key={a.id} className={`aviso aviso-${a.tipo}`}>
            {a.texto}
          </div>
        ))}
      </div>
      <Notificaciones />
      {verSemana !== null && !enSesion && !screamer && <SemanaHistorias hace={verSemana} alCerrar={cerrarSemana} />}
      {verTutorial && estado && !enSesion && !screamer && <Tutorial alCerrar={() => setVerTutorial(false)} />}
      <div className="crt" aria-hidden="true">
        <div className="crt-lineas" />
        <div className="crt-brillo" />
        <div className="crt-marco" />
      </div>
      {arranque && enMenu && (
        <ArranqueRapido
          cerrar={() => setArranque(false)}
          empezar={(p) => {
            sfx('inicio')
            hacerWarp()
            empezar(accion, p) // la ventana se quita sola al cambiar a la sesión (sin parpadeo)
          }}
        />
      )}
      {preguntarSalir && (
        <div className="modal-fondo" onClick={() => setPreguntarSalir(false)}>
          <div className="tarjeta modal" onClick={(e) => e.stopPropagation()}>
            <h2>{t('¿Cerrar Enfócate?')}</h2>
            <p className="nota">{t('Tus monedas, racha y pendientes quedan guardados.')}</p>
            <div className="acciones">
              <button className="grande" autoFocus onClick={() => setPreguntarSalir(false)}>
                {t('Quedarme')}
              </button>
              <button
                className="peligro grande"
                data-sfx="cerrar"
                onClick={async () => {
                  setPreguntarSalir(false)
                  try {
                    await enviar('/api/salir')
                    setCerrada(true)
                  } catch (error) {
                    avisar(tServidor(error.message), 'malo')
                  }
                }}
              >
                {t('Cerrar')}
              </button>
            </div>
          </div>
        </div>
      )}
      {cerrada && (
        <div className="modal-fondo">
          <div className="tarjeta modal">
            <h2>{t('¡Hasta luego!')}</h2>
            <p className="nota">{t('Enfócate se cerró. Ya puedes cerrar esta pestaña.')}</p>
          </div>
        </div>
      )}
      {screamer && <Screamer {...screamer} alTerminar={() => setScreamer(null)} />}
    </div>
  )
}
