import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { obtener, MOTIVOS } from '../api.js'
import {
  barrasHistorias,
  detenerHistorias,
  empezarHistorias,
  fijarMusicaHistorias,
  laminaHistorias,
  logrosHistorias,
  musicaHistoriasEncendida,
  pausarHistorias,
  rodarHistorias,
} from '../historiasMusica.js'
import { t } from '../idioma.js'
import { RodilloEntrada } from '../Rodillo.jsx'

// «Tu semana en historias»: un resumen de la semana en pantallas que pasan solas,
// como las historias de Instagram. Toca a la derecha para seguir y a la izquierda
// para volver; mantén presionado para pausar.

const DURACION = 5200
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
const CORTOS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const ICONOS_MOTIVO = { celular_en_mano: '📱', pagina_o_juego_prohibido: '🚫', nadie_frente_a_camara: '🚶', camara_tapada: '⬛', mirada_fuera: '👀' }

export function horasMin(min) {
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  if (!h) return `${m} min`
  return m ? `${h} h ${m}` : `${h} h`
}

function rango(desde, hasta) {
  const f = (s) => new Date(s + 'T12:00:00')
  const op = { day: 'numeric', month: 'short' }
  return `${f(desde).toLocaleDateString(undefined, op)} – ${f(hasta).toLocaleDateString(undefined, op)}`
}

function laminas(s) {
  const lista = []
  const diferencia = s.minutos - s.minutos_pasada
  lista.push({
    color: 'azul',
    k: s.completa ? t('Tu semana') : t('Tu semana hasta hoy'),
    v: horasMin(s.minutos),
    s: s.minutos_pasada
      ? diferencia > 0
        ? t('{x} más que la semana pasada', { x: horasMin(diferencia) })
        : diferencia < 0
          ? t('{x} menos que la semana pasada', { x: horasMin(-diferencia) })
          : t('Igual que la semana pasada')
      : t('enfocado de verdad'),
    pie: rango(s.desde, s.hasta),
  })
  if (!s.minutos) {
    lista[0].s = t('Esta semana aún no estudias. Con 2 minutos ya empezaste.')
    return lista
  }
  lista.push({ color: 'verde', k: t('Días que estudiaste'), v: `${s.dias_estudiados}/7`, s: s.dias_estudiados === 7 ? t('¡Todos los días!') : s.dias_estudiados >= 5 ? t('¡Casi todos los días!') : t('Cada día cuenta para tu racha'), barras: s.por_dia })
  if (s.mejor_dia) lista.push({ color: 'morado', k: t('Tu mejor día'), v: t(DIAS[s.mejor_dia.dia_semana]), s: t('{x} enfocado', { x: horasMin(s.mejor_dia.minutos) }) })
  if (s.hora_dorada) {
    lista.push({
      color: 'oro',
      k: t('Tu hora dorada'),
      v: `${String(s.hora_dorada.hora).padStart(2, '0')}:00`,
      s: t('ahí estudiaste más: {x} ({p} % enfocado)', { x: horasMin(s.hora_dorada.minutos), p: s.hora_dorada.porcentaje }),
    })
  }
  if (s.tomates.total) {
    lista.push({ color: 'rojo', k: t('Pomodoros'), antes: '🍅', v: String(s.tomates.total), s: s.tomates.limpios ? t('{n} limpios, sin ningún strike', { n: s.tomates.limpios }) : t('La próxima semana, ¡a por uno limpio!') })
  }
  if (s.distractor) {
    lista.push({
      color: 'naranja',
      k: t('Lo que más te distrajo'),
      antes: ICONOS_MOTIVO[s.distractor.motivo] || '⚠️', v: `×${s.distractor.veces}`,
      s: t(MOTIVOS[s.distractor.motivo] || s.distractor.nombre),
    })
  } else {
    lista.push({ color: 'verde', k: t('Distracciones'), v: '0', s: t('Ni un strike en toda la semana. ¡Impecable!') })
  }
  if (s.tachados.tareas || s.tachados.pasos || s.proyecto) {
    lista.push({
      color: 'azul',
      k: t('Pendientes tachados'),
      v: String(s.tachados.tareas), despues: '✓',
      s: [s.tachados.pasos ? t('y {n} pasos', { n: s.tachados.pasos }) : '', s.proyecto ? t('Le diste más tiempo a «{x}»', { x: s.proyecto.nombre }) : '']
        .filter(Boolean)
        .join(' · '),
    })
  }
  if (s.logros.length) {
    lista.push({ color: 'morado', k: t('Logros de la semana'), antes: '🏅', v: String(s.logros.length), logros: s.logros.slice(0, 4) })
  }
  lista.push({
    color: 'oro',
    k: t('Lo que ganaste'),
    v: String(s.monedas), despues: '🪙',
    s: s.racha ? t('y vas en {n} días de racha 🔥', { n: s.racha }) : t('La racha empieza con un día'),
    final: true,
  })
  return lista
}

export default function SemanaHistorias({ hace = 0, alCerrar }) {
  const [semana, setSemana] = useState(null)
  const [i, setI] = useState(0)
  const [pausa, setPausa] = useState(false)
  const barra = useRef(null)
  const transcurrido = useRef(0)

  useEffect(() => {
    obtener(`/api/semana?hace=${hace}`).then(setSemana).catch(alCerrar)
  }, [hace, alCerrar])

  const lam = useMemo(() => (semana ? laminas(semana) : []), [semana])
  const ir = useCallback(
    (k) => {
      if (k < 0) return
      if (k >= lam.length) return alCerrar()
      transcurrido.current = 0
      setI(k)
    },
    [lam.length, alCerrar],
  )

  // Música propia mientras están abiertas (la de la app se calla).
  useEffect(() => {
    if (!semana) return
    empezarHistorias()
    return detenerHistorias
  }, [semana])

  // Cada lámina suena al entrar: soplido, más energía en la música y, si trae
  // barras o logros, una nota por cada una cuando aparece.
  useEffect(() => {
    const l = lam[i]
    if (!l) return
    laminaHistorias(i, lam.length)
    if (l.barras) barrasHistorias(l.barras, 0.15 + 0.25, 0.07)
    if (l.logros) logrosHistorias(l.logros.length, 0.2 + 0.15, 0.1)
  }, [i, lam])

  useEffect(() => pausarHistorias(pausa), [pausa])

  const [conMusica, setConMusica] = useState(musicaHistoriasEncendida)

  // El número o la palabra grande se achica si no cabe ("Miércoles", "Mercredi"…).
  const grande = useRef(null)
  const dentro = useRef(null)
  useLayoutEffect(() => {
    const caja = grande.current
    const texto = dentro.current
    if (!caja || !texto) return
    const ajustar = () => {
      caja.style.fontSize = ''
      const hay = caja.clientWidth
      const ocupa = texto.getBoundingClientRect().width
      if (ocupa > hay) caja.style.fontSize = `${parseFloat(getComputedStyle(caja).fontSize) * (hay / ocupa) * 0.9}px`
    }
    ajustar()
    document.fonts?.ready.then(ajustar)
    window.addEventListener('resize', ajustar)
    return () => window.removeEventListener('resize', ajustar)
  }, [i, lam])

  // La barrita de arriba avanza sola; al llenarse pasa a la siguiente lámina.
  useEffect(() => {
    if (!lam.length) return
    let antes = performance.now()
    let marco
    const paso = (ahora) => {
      if (!pausa) transcurrido.current += ahora - antes
      antes = ahora
      const p = Math.min(1, transcurrido.current / DURACION)
      if (barra.current) barra.current.style.width = `${p * 100}%`
      if (p >= 1) {
        if (i < lam.length - 1) ir(i + 1)
        return
      }
      marco = requestAnimationFrame(paso)
    }
    marco = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(marco)
  }, [i, pausa, lam.length, ir])

  useEffect(() => {
    const tecla = (e) => {
      if (e.key === 'Escape') alCerrar()
      else if (e.key === 'ArrowRight' || e.key === ' ') ir(i + 1)
      else if (e.key === 'ArrowLeft') ir(i - 1)
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [i, ir, alCerrar])

  if (!semana) return null
  const l = lam[i]
  const maximo = Math.max(1, ...(l.barras || [1]))
  return (
    <div className="modal-fondo historias-fondo" onClick={alCerrar}>
      <div className="historias-marco" onClick={(e) => e.stopPropagation()}>
        <div
          className={`historia historia-${l.color}`}
          onPointerDown={() => setPausa(true)}
          onPointerUp={(e) => {
            setPausa(false)
            if (e.target.closest('button')) return
            const r = e.currentTarget.getBoundingClientRect()
            ir(e.clientX - r.left < r.width / 3 ? i - 1 : i + 1)
          }}
          onPointerLeave={() => setPausa(false)}
        >
          <div className="historia-segmentos">
            {lam.map((_, k) => (
              <i key={k}>
                <b ref={k === i ? barra : null} style={{ width: k < i ? '100%' : k > i ? '0%' : undefined }} />
              </i>
            ))}
          </div>
          <button
            className="historia-sonido"
            onClick={() => {
              fijarMusicaHistorias(!conMusica)
              setConMusica(!conMusica)
            }}
            aria-label={conMusica ? t('Silenciar música') : t('Activar música')}
            title={conMusica ? t('Silenciar música') : t('Activar música')}
          >
            {conMusica ? '🔊' : '🔇'}
          </button>
          <button className="historia-cerrar" onClick={alCerrar} aria-label={t('Cerrar')}>
            ✕
          </button>
          <div className="historia-contenido" key={i}>
            <div className="historia-k">{l.k}</div>
            <div className="historia-v" ref={grande}>
              <span className="historia-v-dentro" ref={dentro}>
                {l.antes && <span className="historia-emoji">{l.antes}</span>}
                <RodilloEntrada texto={l.v} duracion={900} alEmpezar={rodarHistorias} />
                {l.despues && <span className="historia-emoji">{l.despues}</span>}
              </span>
            </div>
            {l.s && <div className="historia-s">{l.s}</div>}
            {l.barras && (
              <div className="historia-barras">
                {l.barras.map((m, k) => (
                  <span key={k} title={horasMin(m)}>
                    <i style={{ height: `${Math.max(4, (100 * m) / maximo)}%`, animationDelay: `${0.15 + k * 0.07}s` }} className={m ? '' : 'vacia'} />
                    <small>{t(CORTOS[k])}</small>
                  </span>
                ))}
              </div>
            )}
            {l.logros && (
              <ul className="historia-logros">
                {l.logros.map((g, k) => (
                  <li key={`${g.id}-${g.nivel}`} style={{ animationDelay: `${0.2 + k * 0.1}s` }}>
                    <span>{g.icono}</span> {t(g.nombre)}
                  </li>
                ))}
              </ul>
            )}
            {l.pie && <div className="historia-pie">{l.pie}</div>}
            {l.final && (
              <div className="historia-acciones">
                <button className="primario" onClick={alCerrar}>
                  {t('¡A por otra semana!')}
                </button>
                <button onClick={() => ir(0)}>{t('Ver otra vez')}</button>
              </div>
            )}
          </div>
        </div>
        <p className="historia-ayuda">{t('Toca a la derecha para seguir, a la izquierda para volver. Mantén presionado para pausar.')}</p>
      </div>
    </div>
  )
}
