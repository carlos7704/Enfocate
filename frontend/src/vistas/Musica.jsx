// Ajustes → Música: cuándo suena, temas lo-fi de fábrica (gratis) y «Tu música»
// (artículo de la tienda), un pequeño estudio para componer tus propias canciones.
// Todo se guarda en esta computadora (localStorage), como la paleta de colores.
import { useEffect, useRef, useState } from 'react'
import { t } from '../idioma.js'
import { sfx } from '../sonido.js'
import {
  actualizarPrueba,
  cancionesPropias,
  cancionNueva,
  dejarDeProbar,
  efectoEnPrueba,
  fijarParte,
  FORMA,
  fijarModoMusica,
  fijarTemaMusica,
  fijarVolumenMusica,
  guardarCancionesPropias,
  INSTRUMENTOS,
  modoMusica,
  NOMBRES_NOTAS,
  notasMelodia,
  PASOS,
  posicionMusica,
  sonarNota,
  probarCancion,
  RITMOS_ACORDE,
  temaMusica,
  TEMAS,
  TIPOS_ACORDE,
  volumenMusica,
} from '../musica.js'

const FILAS_BATERIA = [
  ['bombo', 'Bombo'],
  ['caja', 'Caja'],
  ['platillo', 'Platillo'],
]

function Botones({ opciones, valor, cambiar }) {
  return (
    <div className="interruptor">
      {opciones.map(([id, nombre]) => (
        <button key={id} className={valor === id ? 'activo' : ''} onClick={() => cambiar(id)}>
          {t(nombre)}
        </button>
      ))}
    </div>
  )
}

function resumen(c) {
  return `${c.bpm} bpm · ${t(INSTRUMENTOS[c.teclas])}`
}

export default function AjustesMusica({ perfil, irATienda, Deslizador }) {
  const [modo, setModo] = useState(modoMusica())
  const [volumen, setVolumen] = useState(volumenMusica())
  const [tema, setTema] = useState(temaMusica())
  const [propias, setPropias] = useState(cancionesPropias)
  const [sonando, setSonando] = useState(null) // id de la canción que se está escuchando
  const [comoEstudio, setComoEstudio] = useState(false)
  const [editando, setEditando] = useState(null)
  const [base, setBase] = useState(TEMAS[0].id)

  const tiene = perfil?.musica_propia
  const articulo = perfil?.tienda?.find((a) => a.id === 'musica_propia')
  const espacio = articulo?.capacidad || 1
  const mejora = articulo?.siguiente_mejora

  // Al salir de la pestaña se deja de probar y vuelve la música normal.
  useEffect(() => () => dejarDeProbar(), [])

  function escuchar(c) {
    if (sonando === c.id) {
      dejarDeProbar()
      setSonando(null)
      return
    }
    probarCancion(c, comoEstudio)
    setSonando(c.id)
  }

  function cambiarComoEstudio(si) {
    setComoEstudio(si)
    efectoEnPrueba(si)
  }

  function elegir(id) {
    setTema(id)
    fijarTemaMusica(id)
    sfx('click')
  }

  function guardar(c) {
    const nombre = c.nombre.trim() || t('Mi canción {n}', { n: propias.length + 1 })
    const lista = propias.some((x) => x.id === c.id)
      ? propias.map((x) => (x.id === c.id ? { ...c, nombre } : x))
      : [...propias, { ...c, nombre }]
    guardarCancionesPropias(lista)
    setPropias(lista)
    setEditando(null)
    dejarDeProbar()
    setSonando(null)
    sfx('ok')
  }

  function borrar(c) {
    const lista = propias.filter((x) => x.id !== c.id)
    guardarCancionesPropias(lista)
    setPropias(lista)
    if (tema === c.id) elegir(TEMAS[0].id)
  }

  const visibles = tiene ? propias : []
  if (tiene && editando) {
    return (
      <Compositor
        inicial={editando}
        sonando={sonando === editando.id}
        escuchar={escuchar}
        guardar={guardar}
        comoEstudio={comoEstudio}
        cambiarComoEstudio={cambiarComoEstudio}
        cancelar={() => {
          setEditando(null)
          dejarDeProbar()
          setSonando(null)
        }}
        Deslizador={Deslizador}
      />
    )
  }
  return (
    <>
      <div className="tarjeta">
        <h2>🎵 {t('Música')}</h2>
        <div className="campo">
          <span>{t('Cuándo suena')}</span>
          <Botones
            opciones={[
              ['apagada', 'Apagada'],
              ['sesion', 'Al estudiar'],
              ['siempre', 'Siempre'],
            ]}
            valor={modo}
            cambiar={(id) => {
              setModo(id)
              fijarModoMusica(id)
            }}
          />
          <small className="nota">
            {t('Al estudiar se frena como una cinta: más lenta, más grave, más apagada y con más eco. Se calla sola cuando te distraes o pausas, para que notes el silencio.')}
          </small>
        </div>
        {modo !== 'apagada' && (
          <Deslizador
            etiqueta="Volumen de música"
            valor={Math.round(volumen * 100)}
            min={0}
            max={100}
            paso={5}
            sufijo="%"
            cambiar={(v) => {
              setVolumen(v / 100)
              fijarVolumenMusica(v / 100)
            }}
          />
        )}
      </div>

      <div className="tarjeta temas-musica">
        <h2>📻 {t('Temas')}</h2>
        <p className="nota">{t('Elige qué suena. ▶ para escucharlo aquí mismo.')}</p>
        <div className="lista-temas">
          {[...TEMAS, ...visibles].map((c) => (
            <div key={c.id} className={`tema-musica ${tema === c.id ? 'activo' : ''}`}>
              <button className="tema-elegir" data-sfx="tab" onClick={() => elegir(c.id)}>
                <b>{TEMAS.includes(c) ? t(c.nombre) : c.nombre}</b>
                <small>{resumen(c)}</small>
              </button>
              <button className={`boton-icono ${sonando === c.id ? 'activo' : ''}`} title={t('Escuchar')} onClick={() => escuchar(c)}>
                {sonando === c.id ? '■' : '▶'}
              </button>
            </div>
          ))}
          <div className={`tema-musica ${tema === 'azar' ? 'activo' : ''}`}>
            <button className="tema-elegir" data-sfx="tab" onClick={() => elegir('azar')}>
              <b>🎲 {t('Al azar')}</b>
              <small>{t('Uno distinto cada vez que empieza')}</small>
            </button>
          </div>
        </div>
        <div className="campo">
          <span>{t('Escuchar como al estudiar')}</span>
          <div className="interruptor">
            <button className={comoEstudio ? '' : 'activo'} onClick={() => cambiarComoEstudio(false)}>
              {t('Normal')}
            </button>
            <button className={comoEstudio ? 'activo' : ''} onClick={() => cambiarComoEstudio(true)}>
              {t('Estudiando')}
            </button>
          </div>
          <small className="nota">{t('Cambia mientras suena para oír cómo se frena.')}</small>
        </div>
      </div>

      {!tiene ? (
        <div className="tarjeta colores bloqueado">
          <h2>🎹 {t('Tu música')}</h2>
          <div className="colores-candado">
            <p>{t('Compón tus propias canciones lo-fi: acordes, batería, melodía, instrumentos y variaciones. Se desbloquea con «Tu música» en la tienda (nivel 2).')}</p>
            <button className="azul" onClick={irATienda}>
              {t('Ir a la tienda')}
            </button>
          </div>
        </div>
      ) : (
        <div className="tarjeta">
          <h2>🎹 {t('Tu música')}</h2>
          <p className="nota">{t('Canciones: {n} de {total}', { n: propias.length, total: espacio })}</p>
          <div className="lista-propias">
            {propias.map((c) => (
              <div key={c.id} className="propia">
                <span>
                  <b>{c.nombre}</b> <small className="nota">{resumen(c)}</small>
                </span>
                <button className="chico" onClick={() => setEditando(JSON.parse(JSON.stringify(c)))}>
                  {t('Editar')}
                </button>
                <button className="chico peligro" onClick={() => borrar(c)}>
                  {t('Borrar')}
                </button>
              </div>
            ))}
          </div>
          <div className="acciones">
            <button className="primario" disabled={propias.length >= espacio} onClick={() => {
                const x = TEMAS.find((y) => y.id === base)
                setEditando(x ? { ...JSON.parse(JSON.stringify(x)), id: `propia_${Date.now().toString(36)}`, nombre: '' } : cancionNueva())
              }}>
              + {t('Nueva canción')}
            </button>
            <label className="empezar-desde">
              <span>{t('Empezar desde:')}</span>
              <select value={base} onChange={(e) => setBase(e.target.value)} disabled={propias.length >= espacio}>
                {TEMAS.map((x) => (
                  <option key={x.id} value={x.id}>
                    {t(x.nombre)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {propias.length >= espacio && mejora && (
            <small className="nota">{t('¿Quieres más espacio? Mejóralo en la tienda: {efecto}.', { efecto: t(mejora.efecto) })}</small>
          )}
        </div>
      )}
    </>
  )
}

// ---------------------------------------------------------------------------------
// Estudio para componer. Todo vive sobre UNA línea de tiempo de 4 compases: la regla,
// los acordes, la melodía y la batería usan las mismas 64 columnas (semicorcheas),
// así la aguja del reproductor pasa exactamente por encima de lo que está sonando.
// Clic pone o quita; mantener presionado y arrastrar pinta varias casillas.
function Compositor({ inicial, sonando, escuchar, guardar, cancelar, Deslizador, comoEstudio, cambiarComoEstudio }) {
  const [c, setC] = useState(inicial)
  const pintura = useRef(null)
  const notas = notasMelodia(c)

  useEffect(() => {
    const soltar = () => (pintura.current = null)
    window.addEventListener('pointerup', soltar)
    return () => window.removeEventListener('pointerup', soltar)
  }, [])

  function cambiar(cambios) {
    setC((antes) => {
      const nueva = { ...antes, ...(typeof cambios === 'function' ? cambios(antes) : cambios) }
      actualizarPrueba(nueva)
      return nueva
    })
  }

  function acorde(i, cambios) {
    cambiar((x) => ({ acordes: x.acordes.map((a, j) => (j === i ? { ...a, ...cambios } : a)) }))
  }

  function ponerNota(col, valor) {
    cambiar((x) => ({ melodia: x.melodia.map((m, j) => (j === col ? valor : m)) }))
  }

  function ponerGolpe(pieza, col, valor) {
    cambiar((x) => ({ bateria: { ...x.bateria, [pieza]: x.bateria[pieza].map((g, j) => (j === col ? valor : g)) } }))
  }

  // Melodía: una nota por columna. Al presionar decides si pintas o borras.
  function notaAbajo(e, col, fila) {
    e.preventDefault()
    const valor = c.melodia[col] === fila ? null : fila
    pintura.current = { tipo: 'nota', valor: valor === null ? null : fila }
    ponerNota(col, valor)
    if (valor !== null) sonarNota(c.voz, notas[fila] + (c.voz === 'campanitas' ? 12 : 0))
  }
  function notaEncima(e, col, fila) {
    const p = pintura.current
    if (!p || p.tipo !== 'nota' || e.buttons !== 1) return
    if (p.valor === null) {
      if (c.melodia[col] === fila) ponerNota(col, null)
    } else if (c.melodia[col] !== fila) {
      ponerNota(col, fila)
      sonarNota(c.voz, notas[fila] + (c.voz === 'campanitas' ? 12 : 0))
    }
  }
  function golpeAbajo(e, pieza, col) {
    e.preventDefault()
    const valor = !c.bateria[pieza][col]
    pintura.current = { tipo: pieza, valor }
    ponerGolpe(pieza, col, valor)
  }
  function golpeEncima(e, pieza, col) {
    const p = pintura.current
    if (!p || p.tipo !== pieza || e.buttons !== 1) return
    if (c.bateria[pieza][col] !== p.valor) ponerGolpe(pieza, col, p.valor)
  }

  function copiarBateria() {
    cambiar((x) => {
      const b = {}
      for (const [pieza] of FILAS_BATERIA) b[pieza] = Array.from({ length: PASOS }, (_, k) => x.bateria[pieza][k % 16])
      return { bateria: b }
    })
    sfx('ok')
  }

  const columna = (k) => `celda ${k % 4 === 0 ? 'tiempo' : ''} ${k % 16 === 0 ? 'inicio-compas' : ''}`

  return (
    <div className="tarjeta compositor">
      {/* 1. Arriba: nombre, guardar y el reproductor (siempre a la vista) */}
      <div className="estudio-cabeza">
        <button className="chico" onClick={cancelar}>
          ← {t('Volver')}
        </button>
        <input value={c.nombre} maxLength={30} placeholder={t('Nombre de tu canción')} onChange={(e) => cambiar({ nombre: e.target.value })} />
        <button className="primario" onClick={() => guardar(c)}>
          {t('Guardar canción')}
        </button>
      </div>

      <Transporte c={c} sonando={sonando} escuchar={escuchar} comoEstudio={comoEstudio} cambiarComoEstudio={cambiarComoEstudio} />

      {/* 2. La línea de tiempo: regla, acordes, melodía y batería en las mismas columnas */}
      <div className="pista" style={{ '--pasos': PASOS }}>
        <div className="pista-fila regla">
          <span className="etiqueta-fila" />
          {c.acordes.map((_, k) => (
            <span key={k} className="regla-compas">
              <b>{t('Compás {n}', { n: k + 1 })}</b>
              <span className="regla-tiempos">
                {[1, 2, 3, 4].map((x) => (
                  <i key={x}>{x}</i>
                ))}
              </span>
            </span>
          ))}
        </div>

        <div className="pista-fila fila-acordes">
          <span className="etiqueta-fila">{t('Acordes')}</span>
          {c.acordes.map((a, i) => (
            <div key={i} className="bloque-acorde">
              <select aria-label={t('Nota del acorde {n}', { n: i + 1 })} value={a.raiz} onChange={(e) => acorde(i, { raiz: Number(e.target.value) })}>
                {NOMBRES_NOTAS.map((n, k) => (
                  <option key={k} value={k}>
                    {n}
                  </option>
                ))}
              </select>
              <select aria-label={t('Tipo del acorde {n}', { n: i + 1 })} value={a.tipo} onChange={(e) => acorde(i, { tipo: e.target.value })}>
                {Object.entries(TIPOS_ACORDE).map(([id, x]) => (
                  <option key={id} value={id}>
                    {x.nombre}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>

        <div className="pista-grupo">
          <span>{t('Melodía')}</span>
          <button className="chico" onClick={() => cambiar({ melodia: Array(PASOS).fill(null) })}>
            {t('Borrar melodía')}
          </button>
        </div>
        {[7, 6, 5, 4, 3, 2, 1, 0].map((fila) => (
          <div key={fila} className="pista-fila">
            <span className="etiqueta-fila">{NOMBRES_NOTAS[notas[fila] % 12]}</span>
            {c.melodia.map((m, col) => (
              <button
                key={col}
                aria-label={`${NOMBRES_NOTAS[notas[fila] % 12]} ${col + 1}`}
                className={`${columna(col)} ${m === fila ? 'puesta' : ''}`}
                onPointerDown={(e) => notaAbajo(e, col, fila)}
                onPointerEnter={(e) => notaEncima(e, col, fila)}
              />
            ))}
          </div>
        ))}

        <div className="pista-grupo">
          <span>{t('Batería')}</span>
          <button className="chico" onClick={copiarBateria}>
            {t('Copiar compás 1 a los demás')}
          </button>
          <button className="chico" onClick={() => cambiar({ bateria: Object.fromEntries(FILAS_BATERIA.map(([p]) => [p, Array(PASOS).fill(false)])) })}>
            {t('Borrar batería')}
          </button>
        </div>
        {FILAS_BATERIA.map(([pieza, nombre]) => (
          <div key={pieza} className="pista-fila bateria">
            <span className="etiqueta-fila">{t(nombre)}</span>
            {c.bateria[pieza].map((x, col) => (
              <button
                key={col}
                aria-label={`${t(nombre)} ${col + 1}`}
                className={`${columna(col)} ${x ? 'puesta' : ''}`}
                onPointerDown={(e) => golpeAbajo(e, pieza, col)}
                onPointerEnter={(e) => golpeEncima(e, pieza, col)}
              />
            ))}
          </div>
        ))}

        <Aguja c={c} sonando={sonando} />
      </div>
      <small className="nota">{t('Clic para poner o quitar. Mantén presionado y arrastra para pintar varias casillas. Las líneas gruesas separan los compases.')}</small>

      {/* 3. Cómo suena: todo lo que no es dibujar notas */}
      <h3 className="estudio-subtitulo">{t('Cómo suena')}</h3>
      <div className="compositor-rejilla">
        <Deslizador etiqueta="Tempo" valor={c.bpm} min={60} max={100} paso={1} sufijo=" bpm" cambiar={(v) => cambiar({ bpm: v })} />
        <Deslizador etiqueta="Swing" valor={Math.round(c.swing * 100)} min={0} max={30} paso={1} sufijo="%" cambiar={(v) => cambiar({ swing: v / 100 })} />
        <Deslizador
          etiqueta="Variación"
          valor={Math.round((c.variacion ?? 0.6) * 100)}
          min={0}
          max={100}
          paso={5}
          sufijo="%"
          cambiar={(v) => cambiar({ variacion: v / 100 })}
        />
        <label className="campo">
          <span>{t('Instrumento de los acordes')}</span>
          <select value={c.teclas} onChange={(e) => cambiar({ teclas: e.target.value })}>
            {Object.entries(INSTRUMENTOS).map(([id, n]) => (
              <option key={id} value={id}>
                {t(n)}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          <span>{t('Instrumento de la melodía')}</span>
          <select value={c.voz} onChange={(e) => cambiar({ voz: e.target.value })}>
            {Object.entries(INSTRUMENTOS).map(([id, n]) => (
              <option key={id} value={id}>
                {t(n)}
              </option>
            ))}
          </select>
        </label>
        <div className="campo">
          <span>{t('Escala de la melodía')}</span>
          <div className="acorde-editor">
            <select value={c.tonalidad} onChange={(e) => cambiar({ tonalidad: Number(e.target.value) })}>
              {NOMBRES_NOTAS.map((n, k) => (
                <option key={k} value={k}>
                  {n}
                </option>
              ))}
            </select>
            <select value={c.escala} onChange={(e) => cambiar({ escala: e.target.value })}>
              <option value="mayor">{t('mayor')}</option>
              <option value="menor">{t('menor')}</option>
            </select>
          </div>
        </div>
        <div className="campo">
          <span>{t('Cómo suenan los acordes')}</span>
          <Botones opciones={Object.entries(RITMOS_ACORDE)} valor={c.ritmo} cambiar={(v) => cambiar({ ritmo: v })} />
        </div>
      </div>
      <small className="nota">
        {t('Con más variación, cada vuelta improvisa alrededor de tu melodía, mete redobles, notas fantasma y toques humanos. En 0 % suena exacto a lo que escribiste.')}
      </small>
    </div>
  )
}

// La aguja dorada: se mueve cada cuadro con el reloj del audio, sin redibujar la pista.
function Aguja({ c, sonando }) {
  const aguja = useRef(null)
  useEffect(() => {
    if (!sonando) return
    let cuadro
    const mover = () => {
      const p = posicionMusica()
      if (aguja.current) {
        const activa = p && p.cancion === c.id
        aguja.current.style.setProperty('--x', activa ? p.fraccion : 0)
        aguja.current.style.opacity = activa ? 1 : 0
      }
      cuadro = requestAnimationFrame(mover)
    }
    cuadro = requestAnimationFrame(mover)
    return () => cancelAnimationFrame(cuadro)
  }, [sonando, c.id])
  if (!sonando) return null
  return <span className="aguja" ref={aguja} />
}

// Vuelta y parte que suenan (solo se redibuja cuando cambian, no a cada nota).
function useParte(activo) {
  const [estado, setEstado] = useState(null)
  useEffect(() => {
    if (!activo) {
      setEstado(null)
      return
    }
    let cuadro
    let clave = ''
    const leer = () => {
      const p = posicionMusica()
      const nueva = p ? `${p.cancion}:${p.vuelta}:${p.parte}` : ''
      if (nueva !== clave) {
        clave = nueva
        setEstado(p && { cancion: p.cancion, vuelta: p.vuelta, parte: p.parte })
      }
      cuadro = requestAnimationFrame(leer)
    }
    cuadro = requestAnimationFrame(leer)
    return () => cancelAnimationFrame(cuadro)
  }, [activo])
  return estado
}

// Reproductor: ▶/■, cómo suena al estudiar y las partes de la canción
// (clic en una = repetirla en bucle).
function Transporte({ c, sonando, escuchar, comoEstudio, cambiarComoEstudio }) {
  const [fija, setFija] = useState(null)
  const pos = useParte(sonando)
  useEffect(() => () => fijarParte(null), [])
  const parte = pos && pos.cancion === c.id ? pos.parte : -1
  function elegirParte(id) {
    const nueva = fija === id ? null : id
    setFija(nueva)
    fijarParte(nueva)
  }
  return (
    <div className="reproductor">
      <div className="reproductor-controles">
        <button className={`boton-play ${sonando ? 'activo' : 'azul'}`} onClick={() => escuchar(c)}>
          {sonando ? '■ ' + t('Parar') : '▶ ' + t('Escuchar')}
        </button>
        <div className="interruptor">
          <button className={comoEstudio ? '' : 'activo'} onClick={() => cambiarComoEstudio(false)}>
            {t('Normal')}
          </button>
          <button className={comoEstudio ? 'activo' : ''} onClick={() => cambiarComoEstudio(true)}>
            {t('Estudiando')}
          </button>
        </div>
        <span className="reproductor-vuelta">{pos && pos.cancion === c.id ? t('Vuelta {n}', { n: pos.vuelta + 1 }) : ''}</span>
      </div>
      <div className="partes" role="group" aria-label={t('Partes de la canción')}>
        {FORMA.map((p, k) => (
          <button
            key={p.id}
            className={`parte ${k === parte ? 'sonando' : ''} ${fija === p.id ? 'fija' : ''} ${p.bateria ? '' : 'sin-bateria'}`}
            title={fija === p.id ? t('Quitar el bucle') : t('Repetir solo esta parte')}
            onClick={() => elegirParte(p.id)}
          >
            {t(p.nombre)}
            {fija === p.id && ' ⟲'}
          </button>
        ))}
      </div>
      <small className="nota">
        {fija ? t('En bucle: solo esta parte. Clic otra vez para oír la canción completa.') : t('La canción completa pasa por estas partes. Clic en una para repetirla en bucle.')}
      </small>
    </div>
  )
}
