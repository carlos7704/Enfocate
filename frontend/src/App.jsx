import { useCallback, useEffect, useRef, useState } from 'react'
import { enviar, MOTIVOS, obtener } from './api.js'
import { useServidor } from './useServidor.js'
import { sfx } from './sonido.js'
import { destello, estallido, letrero, sacudir } from './efectos.js'
import Inicio from './vistas/Inicio.jsx'
import Sesion from './vistas/Sesion.jsx'
import Cierre from './vistas/Cierre.jsx'
import Resumen from './vistas/Resumen.jsx'
import Tienda from './vistas/Tienda.jsx'
import Historial from './vistas/Historial.jsx'
import Metricas from './vistas/Metricas.jsx'
import Bloqueos from './vistas/Bloqueos.jsx'
import Screamer from './vistas/Screamer.jsx'
import Simulador from './vistas/Simulador.jsx'
import Encabezado from './vistas/Encabezado.jsx'
import MenuPrincipal from './vistas/MenuPrincipal.jsx'
import Fondo from './vistas/Fondo.jsx'

export default function App() {
  const [perfil, setPerfil] = useState(null)
  const [vista, setVista] = useState('menu')
  const [warp, setWarp] = useState(false)
  const [avisos, setAvisos] = useState([])
  const [screamer, setScreamer] = useState(null)
  const [resumen, setResumen] = useState(null)
  const [ultimoStrike, setUltimoStrike] = useState(0)
  const [tema, setTema] = useState(() => localStorage.getItem('tema') || 'normal')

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
          avisar(`Strike: ${MOTIVOS[evento.motivo] || evento.motivo}`, 'malo')
          setUltimoStrike(Date.now())
          sfx('strike')
          sacudir()
          destello('malo')
          letrero('¡STRIKE!', 'malo')
          break
        case 'escudo_absorbio':
          avisar('🛡️ Tu escudo absorbió un strike', 'bueno')
          sfx('escudo')
          destello('escudo')
          letrero('¡BLOQUEADO!', 'info')
          recargarPerfil()
          break
        case 'screamer':
          setScreamer({ video: evento.video, volumen: evento.volumen, id: evento.id })
          break
        case 'aviso':
          avisar(evento.texto)
          break
        case 'sesion_cerrada':
          setResumen(evento.resumen)
          if (evento.resumen?.monedas > 0) {
            sfx('victoria')
            destello('bueno')
            setTimeout(() => estallido(null, { cantidad: 24 }), 200)
          } else {
            sfx('derrota')
          }
          recargarPerfil()
          break
        case 'sesion_iniciada':
          setResumen(null)
          hacerWarp()
          sfx('inicio')
          letrero('¡A ESTUDIAR!', 'info')
          recargarPerfil()
          break
        default:
      }
    },
    [avisar, recargarPerfil, hacerWarp],
  )

  const { estado, conectado } = useServidor(alEvento)

  useEffect(recargarPerfil, [recargarPerfil])

  // ¿Subiste de nivel? Celebración grande.
  const nivelAnterior = useRef(null)
  useEffect(() => {
    if (!perfil) return
    if (nivelAnterior.current !== null && perfil.nivel > nivelAnterior.current) {
      setTimeout(() => {
        sfx('nivel')
        letrero(`¡NIVEL ${perfil.nivel}!`, 'bueno')
        estallido(null, { simbolo: '⭐', cantidad: 20 })
      }, 1200)
    }
    nivelAnterior.current = perfil.nivel
  }, [perfil])
  useEffect(() => {
    document.body.className = tema === 'neon' && perfil?.skin ? 'tema-neon' : ''
    localStorage.setItem('tema', tema)
  }, [tema, perfil])

  // Acción genérica: llama al servidor y muestra el error de las reglas si lo hay.
  const accion = useCallback(
    async (ruta, cuerpo) => {
      try {
        const r = await enviar(ruta, cuerpo)
        recargarPerfil()
        return r
      } catch (error) {
        avisar(error.message, 'malo')
        sfx('error')
        sacudir('suave')
        return null
      }
    },
    [avisar, recargarPerfil],
  )

  const fase = estado?.fase
  const enSesion = fase === 'activa' || fase === 'pausada'

  let contenido
  if (!estado) {
    contenido = <p className="cargando">Conectando con Enfócate…</p>
  } else if (enSesion) {
    contenido = (
      <Sesion estado={estado} perfil={perfil} accion={accion} avisar={avisar} ultimoStrike={ultimoStrike} />
    )
  } else if (fase === 'por_cerrar') {
    contenido = <Cierre estado={estado} accion={accion} />
  } else if (resumen) {
    contenido = <Resumen resumen={resumen} alCerrar={() => setResumen(null)} />
  } else if (vista === 'menu') {
    contenido = <MenuPrincipal perfil={perfil} elegir={elegirDelMenu} />
  } else if (vista === 'tienda') {
    contenido = <Tienda perfil={perfil} accion={accion} avisar={avisar} />
  } else if (vista === 'historial') {
    contenido = <Historial />
  } else if (vista === 'metricas') {
    contenido = <Metricas />
  } else if (vista === 'bloqueos') {
    contenido = <Bloqueos avisar={avisar} />
  } else {
    contenido = <Inicio perfil={perfil} accion={accion} />
  }

  const escena = enSesion
    ? estado.fase === 'pausada'
      ? 'pausa'
      : estado.distracciones.length
        ? 'distraido'
        : 'sesion'
    : vista === 'menu' && !resumen && fase !== 'por_cerrar'
      ? 'menu'
      : 'juego'

  return (
    <div className={`app escena-${escena}`}>
      <Fondo escena={escena} warp={warp} />
      <Encabezado
        perfil={perfil}
        vista={vista}
        setVista={setVista}
        enSesion={enSesion || fase === 'por_cerrar'}
        conectado={conectado}
        tema={tema}
        setTema={setTema}
      />
      {estado?.modo === 'linea_base' && (
        <div className="banda-linea-base">
          Modo línea base: solo registra en silencio. Sin monedas, sin avisos y sin screamers.
        </div>
      )}
      <main>
        {estado?.error_camara && enSesion && (
          <div className="tarjeta aviso-camara">
            ⚠️ {estado.error_camara} Solo se está vigilando la computadora.
          </div>
        )}
        {contenido}
        {enSesion && <Simulador />}
      </main>
      <div className="avisos">
        {avisos.map((a) => (
          <div key={a.id} className={`aviso aviso-${a.tipo}`}>
            {a.texto}
          </div>
        ))}
      </div>
      {screamer && <Screamer {...screamer} alTerminar={() => setScreamer(null)} />}
    </div>
  )
}
