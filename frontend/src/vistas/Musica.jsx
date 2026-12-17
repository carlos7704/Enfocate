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
  posicionMusica,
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
      ) : editando ? (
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
            <button className="primario" disabled={propias.length >= espacio} onClick={() => setEditando(cancionNueva())}>
              + {t('Nueva canción')}
            </button>
            <span className="campo-titulo">{t('Empezar desde:')}</span>
            {TEMAS.map((x) => (
              <button
                key={x.id}
                className="chico"
                disabled={propias.length >= espacio}
                onClick={() => setEditando({ ...JSON.parse(JSON.stringify(x)), id: `propia_${Date.now().toString(36)}`, nombre: '' })}
              >
                {t(x.nombre)}
              </button>
            ))}
          </div>
          {propias.length >= espacio && mejora && (
            <small className="nota">{t('¿Quieres más espacio? Mejóralo en la tienda: {efecto}.', { efecto: t(mejora.efecto) })}</small>
          )}
        </div>
      )}
    </>
  )
}

// Estudio para componer: todo cambia al momento si la estás escuchando.
function Compositor({ inicial, sonando, escuchar, guardar, cancelar, Deslizador, comoEstudio, cambiarComoEstudio }) {
  const [c, setC] = useState(inicial)
  const pos = usePosicion(sonando)
  const enVuelta = pos?.cancion === c.id ? pos.enVuelta : null
  const colMelodia = enVuelta === null ? -1 : Math.floor((enVuelta % 32) / 2)
  const colBateria = enVuelta === null ? -1 : enVuelta % 16
  const notas = notasMelodia(c)

  function cambiar(cambios) {
    const nueva = { ...c, ...cambios }
    setC(nueva)
    actualizarPrueba(nueva)
  }

  function acorde(i, cambios) {
    cambiar({ acordes: c.acordes.map((a, j) => (j === i ? { ...a, ...cambios } : a)) })
  }

  function nota(col, fila) {
    cambiar({ melodia: c.melodia.map((m, j) => (j === col ? (m === fila ? null : fila) : m)) })
  }

  function golpe(pieza, i) {
    cambiar({ bateria: { ...c.bateria, [pieza]: c.bateria[pieza].map((x, j) => (j === i ? !x : x)) } })
  }

  return (
    <div className="tarjeta compositor">
      <h2>🎹 {t('Componer')}</h2>
      <div className="compositor-cabeza">
        <input value={c.nombre} maxLength={30} placeholder={t('Nombre de tu canción')} onChange={(e) => cambiar({ nombre: e.target.value })} />
      </div>

      <Reproductor c={c} sonando={sonando} escuchar={escuchar} pos={pos} comoEstudio={comoEstudio} cambiarComoEstudio={cambiarComoEstudio} />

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
      </div>
      <small className="nota">
        {t('Con más variación, cada vuelta improvisa alrededor de tu melodía, mete redobles, notas fantasma y toques humanos. En 0 % suena exacto a lo que escribiste.')}
      </small>

      <span className="campo-titulo">{t('Acordes (uno por compás)')}</span>
      <div className="acordes-editor">
        {c.acordes.map((a, i) => (
          <div key={i} className="acorde-editor">
            <select value={a.raiz} onChange={(e) => acorde(i, { raiz: Number(e.target.value) })}>
              {NOMBRES_NOTAS.map((n, k) => (
                <option key={k} value={k}>
                  {n}
                </option>
              ))}
            </select>
            <select value={a.tipo} onChange={(e) => acorde(i, { tipo: e.target.value })}>
              {Object.entries(TIPOS_ACORDE).map(([id, x]) => (
                <option key={id} value={id}>
                  {x.nombre}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>

      <div className="compositor-rejilla">
        <div className="campo">
          <span>{t('Cómo suenan los acordes')}</span>
          <Botones opciones={Object.entries(RITMOS_ACORDE)} valor={c.ritmo} cambiar={(v) => cambiar({ ritmo: v })} />
        </div>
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
      </div>

      <span className="campo-titulo">{t('Melodía (2 compases)')}</span>
      <div className="secuenciador" style={{ '--columnas': 16 }}>
        {[7, 6, 5, 4, 3, 2, 1, 0].map((fila) => (
          <div key={fila} className="fila-secuencia">
            <span className="etiqueta-fila">{NOMBRES_NOTAS[notas[fila] % 12]}</span>
            {c.melodia.map((m, col) => (
              <button
                key={col}
                aria-label={`${NOMBRES_NOTAS[notas[fila] % 12]} ${col + 1}`}
                className={`celda ${m === fila ? 'puesta' : ''} ${col % 4 === 0 ? 'tiempo' : ''} ${col === colMelodia ? 'ahora' : ''}`}
                onClick={() => nota(col, fila)}
              />
            ))}
          </div>
        ))}
      </div>

      <span className="campo-titulo">{t('Batería (1 compás)')}</span>
      <div className="secuenciador bateria">
        {FILAS_BATERIA.map(([pieza, nombre]) => (
          <div key={pieza} className="fila-secuencia">
            <span className="etiqueta-fila">{t(nombre)}</span>
            {c.bateria[pieza].map((x, i) => (
              <button
                key={i}
                aria-label={`${t(nombre)} ${i + 1}`}
                className={`celda ${x ? 'puesta' : ''} ${i % 4 === 0 ? 'tiempo' : ''} ${i === colBateria ? 'ahora' : ''}`}
                onClick={() => golpe(pieza, i)}
              />
            ))}
          </div>
        ))}
      </div>

      <div className="acciones">
        <button className="primario" onClick={() => guardar(c)}>
          {t('Guardar canción')}
        </button>
        <button onClick={cancelar}>{t('Cancelar')}</button>
      </div>
    </div>
  )
}

// Lee 30 veces por segundo por dónde va la música (solo mientras suena).
function usePosicion(activo) {
  const [pos, setPos] = useState(null)
  useEffect(() => {
    if (!activo) {
      setPos(null)
      return
    }
    let cuadro
    let ultimo = -1
    const leer = () => {
      const p = posicionMusica()
      if ((p?.paso ?? -1) !== ultimo) {
        ultimo = p?.paso ?? -1
        setPos(p)
      }
      cuadro = requestAnimationFrame(leer)
    }
    cuadro = requestAnimationFrame(leer)
    return () => cancelAnimationFrame(cuadro)
  }, [activo])
  return pos
}

// Reproductor: partes de la canción (clic = dejar esa parte en bucle) y una línea de
// tiempo de la vuelta actual, con los acordes y una aguja que avanza.
function Reproductor({ c, sonando, escuchar, pos, comoEstudio, cambiarComoEstudio }) {
  const [fija, setFija] = useState(null)
  const linea = useRef(null)
  const aguja = useRef(null)
  useEffect(() => () => fijarParte(null), [])
  // La aguja se mueve cada cuadro sin redibujar todo el compositor.
  useEffect(() => {
    if (!sonando) return
    let cuadro
    const mover = () => {
      const p = posicionMusica()
      if (aguja.current && linea.current) {
        const x = p && p.cancion === c.id ? p.fraccion * linea.current.clientWidth : 0
        aguja.current.style.transform = `translateX(${x}px)`
      }
      cuadro = requestAnimationFrame(mover)
    }
    cuadro = requestAnimationFrame(mover)
    return () => cancelAnimationFrame(cuadro)
  }, [sonando, c.id])
  const avance = pos && pos.cancion === c.id ? (pos.enVuelta + 1) / pos.pasosVuelta : 0
  const parte = pos && pos.cancion === c.id ? pos.parte : -1
  function elegirParte(id) {
    const nueva = fija === id ? null : id
    setFija(nueva)
    fijarParte(nueva)
  }
  return (
    <div className="reproductor">
      <div className="reproductor-controles">
        <button className={sonando ? 'activo' : 'azul'} onClick={() => escuchar(c)}>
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
      <div className="linea-tiempo" ref={linea}>
        {c.acordes.map((a, k) => (
          <div key={k} className={`compas ${sonando && avance * c.acordes.length > k && avance * c.acordes.length <= k + 1 ? 'sonando' : ''}`}>
            <b>
              {NOMBRES_NOTAS[a.raiz]}
              {TIPOS_ACORDE[a.tipo]?.nombre}
            </b>
            <span className="tiempos">
              <i />
              <i />
              <i />
              <i />
            </span>
          </div>
        ))}
        {sonando && <span className="aguja" ref={aguja} />}
      </div>
      <small className="nota">
        {fija ? t('En bucle: solo esta parte. Clic otra vez para oír la canción completa.') : t('La canción completa pasa por estas partes. Clic en una para repetirla en bucle.')}
      </small>
    </div>
  )
}
