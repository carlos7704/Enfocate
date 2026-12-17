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
  BAJOS,
  conAdornos,
  conRedoble,
  copiarParte,
  fijarParte,
  fijarModoMusica,
  fijarTemaMusica,
  fijarVolumenMusica,
  guardarCancionesPropias,
  INSTRUMENTOS,
  modoMusica,
  NOMBRES_NOTAS,
  notasMelodia,
  PASOS,
  parteVacia,
  PIEZAS,
  posicionMusica,
  sonarNota,
  probarCancion,
  RITMOS_ACORDE,
  temaMusica,
  TEMAS,
  TIPOS_ACORDE,
  variarMelodia,
  volumenMusica,
} from '../musica.js'

const FILAS_BATERIA = [
  ['bombo', 'Bombo'],
  ['caja', 'Caja'],
  ['platillo', 'Platillo'],
  ['abierto', 'Plat. abierto'],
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
// Estudio para componer. Control total: la canción es una fila de PARTES y cada parte
// tiene sus propias casillas de melodía y batería en los mismos 4 compases que la
// regla y los acordes. Nada se inventa al sonar: lo que ves es lo que oyes.
// Clic cambia una casilla, mantener presionado y arrastrar pinta varias.
// En la batería cada clic da la vuelta: nada → fuerte → suave → nada.
function Compositor({ inicial, sonando, escuchar, guardar, cancelar, Deslizador, comoEstudio, cambiarComoEstudio }) {
  const [c, setC] = useState(inicial)
  const [sel, setSel] = useState(1) // parte que estás editando
  const [bucle, setBucle] = useState(false) // repetir solo la parte que editas
  const pintura = useRef(null)
  const notas = notasMelodia(c)
  const parte = c.partes[Math.min(sel, c.partes.length - 1)]
  const indice = c.partes.indexOf(parte)

  useEffect(() => {
    const soltar = () => (pintura.current = null)
    window.addEventListener('pointerup', soltar)
    return () => {
      window.removeEventListener('pointerup', soltar)
      fijarParte(null)
    }
  }, [])
  useEffect(() => fijarParte(bucle ? indice : null), [bucle, indice])

  function cambiar(cambios) {
    setC((antes) => {
      const nueva = { ...antes, ...(typeof cambios === 'function' ? cambios(antes) : cambios) }
      actualizarPrueba(nueva)
      return nueva
    })
  }

  // Cambia solo la parte que editas.
  function cambiarParte(cambios) {
    cambiar((x) => ({
      partes: x.partes.map((p, k) => (k === indice ? { ...p, ...(typeof cambios === 'function' ? cambios(p) : cambios) } : p)),
    }))
  }

  function acorde(i, cambios) {
    cambiar((x) => ({ acordes: x.acordes.map((a, j) => (j === i ? { ...a, ...cambios } : a)) }))
  }

  // ----- partes: agregar, duplicar, mover y borrar
  function partes(nuevas, elegir) {
    cambiar({ partes: nuevas })
    setSel(elegir)
  }
  const duplicar = () => partes([...c.partes.slice(0, indice + 1), copiarParte(parte), ...c.partes.slice(indice + 1)], indice + 1)
  const agregar = () => partes([...c.partes, parteVacia(String.fromCharCode(65 + (c.partes.length % 26)))], c.partes.length)
  const borrarParte = () => c.partes.length > 1 && partes(c.partes.filter((_, k) => k !== indice), Math.max(0, indice - 1))
  function mover(d) {
    const j = indice + d
    if (j < 0 || j >= c.partes.length) return
    const lista = [...c.partes]
    ;[lista[indice], lista[j]] = [lista[j], lista[indice]]
    partes(lista, j)
  }

  // ----- casillas
  const ponerNota = (col, valor) => cambiarParte((p) => ({ melodia: p.melodia.map((m, j) => (j === col ? valor : m)) }))
  const ponerGolpe = (pieza, col, valor) =>
    cambiarParte((p) => ({ bateria: { ...p.bateria, [pieza]: p.bateria[pieza].map((g, j) => (j === col ? valor : g)) } }))
  const sonar = (fila) => sonarNota(c.voz, notas[fila] + (c.voz === 'campanitas' ? 12 : 0))

  function notaAbajo(e, col, fila) {
    e.preventDefault()
    const valor = parte.melodia[col] === fila ? null : fila
    pintura.current = { tipo: 'nota', valor }
    ponerNota(col, valor)
    if (valor !== null) sonar(fila)
  }
  function notaEncima(e, col, fila) {
    const p = pintura.current
    if (!p || p.tipo !== 'nota' || e.buttons !== 1) return
    if (p.valor === null) {
      if (parte.melodia[col] === fila) ponerNota(col, null)
    } else if (parte.melodia[col] !== fila) {
      ponerNota(col, fila)
      sonar(fila)
    }
  }
  function golpeAbajo(e, pieza, col) {
    e.preventDefault()
    const valor = (parte.bateria[pieza][col] + 1) % 3 // nada → fuerte → suave → nada
    pintura.current = { tipo: pieza, valor }
    ponerGolpe(pieza, col, valor)
  }
  function golpeEncima(e, pieza, col) {
    const p = pintura.current
    if (!p || p.tipo !== pieza || e.buttons !== 1) return
    if (parte.bateria[pieza][col] !== p.valor) ponerGolpe(pieza, col, p.valor)
  }

  function copiarCompas1() {
    cambiarParte((p) => ({ bateria: Object.fromEntries(PIEZAS.map((k) => [k, Array.from({ length: PASOS }, (_, j) => p.bateria[k][j % 16])])) }))
    sfx('ok')
  }

  const columna = (k) => `celda ${k % 4 === 0 ? 'tiempo' : ''} ${k % 16 === 0 ? 'inicio-compas' : ''}`
  const nombreParte = (p) => (['Intro', 'A', 'B', 'Respiro'].includes(p.nombre) ? t(p.nombre) : p.nombre)

  return (
    <div className="tarjeta compositor">
      {/* 1. Nombre y guardar */}
      <div className="estudio-cabeza">
        <button className="chico" onClick={cancelar}>
          ← {t('Volver')}
        </button>
        <input value={c.nombre} maxLength={30} placeholder={t('Nombre de tu canción')} onChange={(e) => cambiar({ nombre: e.target.value })} />
        <button className="primario" onClick={() => guardar(c)}>
          {t('Guardar canción')}
        </button>
      </div>

      {/* 2. Reproductor y partes de la canción */}
      <Transporte
        c={c}
        sonando={sonando}
        escuchar={escuchar}
        comoEstudio={comoEstudio}
        cambiarComoEstudio={cambiarComoEstudio}
        sel={indice}
        setSel={setSel}
        bucle={bucle}
        setBucle={setBucle}
        nombreParte={nombreParte}
      />
      <div className="parte-herramientas">
        <span className="parte-titulo">
          {t('Editando:')}{' '}
          <input className="parte-nombre" value={parte.nombre} maxLength={12} onChange={(e) => cambiarParte({ nombre: e.target.value })} />
        </span>
        <button className="chico" onClick={() => mover(-1)} disabled={indice === 0} title={t('Mover a la izquierda')}>
          ←
        </button>
        <button className="chico" onClick={() => mover(1)} disabled={indice === c.partes.length - 1} title={t('Mover a la derecha')}>
          →
        </button>
        <button className="chico" onClick={duplicar}>
          {t('Duplicar')}
        </button>
        <button className="chico" onClick={agregar}>
          + {t('Parte vacía')}
        </button>
        <button className="chico peligro" onClick={borrarParte} disabled={c.partes.length < 2}>
          {t('Borrar parte')}
        </button>
      </div>
      <div className="parte-opciones">
        <div className="campo">
          <span>{t('Acordes')}</span>
          <Botones opciones={[['si', 'Suenan'], ['no', 'Callan']]} valor={parte.acordes ? 'si' : 'no'} cambiar={(v) => cambiarParte({ acordes: v === 'si' })} />
        </div>
        <div className="campo">
          <span>{t('Acomodo de los acordes')}</span>
          <Botones opciones={[[0, '1'], [1, '2'], [2, '3']]} valor={parte.acomodo} cambiar={(v) => cambiarParte({ acomodo: v })} />
        </div>
        <div className="campo">
          <span>{t('Bajo')}</span>
          <Botones opciones={Object.entries(BAJOS)} valor={parte.bajo} cambiar={(v) => cambiarParte({ bajo: v })} />
        </div>
        <div className="campo">
          <span>{t('Soplido al final')}</span>
          <Botones opciones={[['no', 'No'], ['si', 'Sí']]} valor={parte.soplido ? 'si' : 'no'} cambiar={(v) => cambiarParte({ soplido: v === 'si' })} />
        </div>
      </div>

      {/* 3. La pista de la parte: regla, acordes, melodía y batería en las mismas columnas */}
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

        <div className={`pista-fila fila-acordes ${parte.acordes ? '' : 'callados'}`}>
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
          <button className="chico" onClick={() => cambiarParte((p) => ({ melodia: variarMelodia(p.melodia) }))} title={t('Mueve, quita y agrega algunas notas. Puedes corregir cualquier casilla después.')}>
            🎲 {t('Variar melodía')}
          </button>
          <button className="chico" onClick={() => cambiarParte({ melodia: Array(PASOS).fill(null) })}>
            {t('Borrar melodía')}
          </button>
        </div>
        {[7, 6, 5, 4, 3, 2, 1, 0].map((fila) => (
          <div key={fila} className="pista-fila">
            <span className="etiqueta-fila">{NOMBRES_NOTAS[notas[fila] % 12]}</span>
            {parte.melodia.map((m, col) => (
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
          <button className="chico" onClick={() => cambiarParte((p) => ({ bateria: conRedoble(p.bateria) }))}>
            🥁 {t('Redoble al final')}
          </button>
          <button className="chico" onClick={() => cambiarParte((p) => ({ bateria: conAdornos(p.bateria) }))}>
            ✨ {t('Adornos')}
          </button>
          <button className="chico" onClick={copiarCompas1}>
            {t('Copiar compás 1 a los demás')}
          </button>
          <button className="chico" onClick={() => cambiarParte({ bateria: Object.fromEntries(PIEZAS.map((k) => [k, Array(PASOS).fill(0)])) })}>
            {t('Borrar batería')}
          </button>
        </div>
        {FILAS_BATERIA.map(([pieza, nombre]) => (
          <div key={pieza} className="pista-fila bateria">
            <span className="etiqueta-fila">{t(nombre)}</span>
            {parte.bateria[pieza].map((x, col) => (
              <button
                key={col}
                aria-label={`${t(nombre)} ${col + 1}`}
                className={`${columna(col)} ${x === 1 ? 'puesta' : x === 2 ? 'puesta suave' : ''}`}
                onPointerDown={(e) => golpeAbajo(e, pieza, col)}
                onPointerEnter={(e) => golpeEncima(e, pieza, col)}
              />
            ))}
          </div>
        ))}

        <Aguja c={c} sonando={sonando} indice={indice} />
      </div>
      <small className="nota">
        {t('Melodía: clic pone o quita la nota. Batería: cada clic cambia entre nada, fuerte y suave (más clarito). Mantén presionado y arrastra para pintar varias. Los botones 🎲 🥁 ✨ escriben casillas que puedes cambiar después.')}
      </small>

      {/* 4. Cómo suena: lo que vale para toda la canción */}
      <h3 className="estudio-subtitulo">{t('Cómo suena (toda la canción)')}</h3>
      <div className="compositor-rejilla">
        <Deslizador etiqueta="Tempo" valor={c.bpm} min={60} max={100} paso={1} sufijo=" bpm" cambiar={(v) => cambiar({ bpm: v })} />
        <Deslizador etiqueta="Swing" valor={Math.round(c.swing * 100)} min={0} max={30} paso={1} sufijo="%" cambiar={(v) => cambiar({ swing: v / 100 })} />
        <Deslizador etiqueta="Toque humano" valor={Math.round((c.humano ?? 0.5) * 100)} min={0} max={100} paso={5} sufijo="%" cambiar={(v) => cambiar({ humano: v / 100 })} />
        <Deslizador etiqueta="Bombeo con el bombo" valor={Math.round((c.bombeo ?? 0.6) * 100)} min={0} max={100} paso={5} sufijo="%" cambiar={(v) => cambiar({ bombeo: v / 100 })} />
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
        {t('Toque humano: pequeñas imprecisiones de tiempo y fuerza, como alguien tocando de verdad (en 0 % suena exacto, como máquina). Bombeo: los acordes bajan un instante con cada bombo.')}
      </small>
    </div>
  )
}

// La aguja dorada: se mueve cada cuadro con el reloj del audio, sin redibujar la pista.
// Solo se ve cuando suena la parte que estás editando.
function Aguja({ c, sonando, indice }) {
  const aguja = useRef(null)
  useEffect(() => {
    if (!sonando) return
    let cuadro
    const mover = () => {
      const p = posicionMusica()
      if (aguja.current) {
        const activa = p && p.cancion === c.id && p.parte === indice
        aguja.current.style.setProperty('--x', activa ? p.fraccion : 0)
        aguja.current.style.opacity = activa ? 1 : 0
      }
      cuadro = requestAnimationFrame(mover)
    }
    cuadro = requestAnimationFrame(mover)
    return () => cancelAnimationFrame(cuadro)
  }, [sonando, c.id, indice])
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

// Reproductor: ▶/■, cómo suena al estudiar y la fila de partes. Clic en una parte
// la abre para editarla; «Repetir esta parte» deja sonando solo esa.
function Transporte({ c, sonando, escuchar, comoEstudio, cambiarComoEstudio, sel, setSel, bucle, setBucle, nombreParte }) {
  const pos = useParte(sonando)
  const suena = pos && pos.cancion === c.id ? pos.parte : -1
  return (
    <div className="reproductor">
      <div className="reproductor-controles">
        <button className={`boton-play ${sonando ? 'activo' : 'azul'}`} onClick={() => escuchar(c)}>
          {sonando ? '■ ' + t('Parar') : '▶ ' + t('Escuchar')}
        </button>
        <div className="interruptor">
          <button className={bucle ? '' : 'activo'} onClick={() => setBucle(false)}>
            {t('Toda la canción')}
          </button>
          <button className={bucle ? 'activo' : ''} onClick={() => setBucle(true)}>
            ⟲ {t('Solo esta parte')}
          </button>
        </div>
        <div className="interruptor">
          <button className={comoEstudio ? '' : 'activo'} onClick={() => cambiarComoEstudio(false)}>
            {t('Normal')}
          </button>
          <button className={comoEstudio ? 'activo' : ''} onClick={() => cambiarComoEstudio(true)}>
            {t('Estudiando')}
          </button>
        </div>
      </div>
      <div className="partes" role="tablist" aria-label={t('Partes de la canción')}>
        {c.partes.map((p, k) => (
          <button
            key={p.id}
            role="tab"
            aria-selected={k === sel}
            className={`parte ${k === sel ? 'elegida' : ''} ${k === suena ? 'sonando' : ''}`}
            onClick={() => setSel(k)}
          >
            <span className="parte-num">{k + 1}</span> {nombreParte(p)}
            {k === suena && <i className="parte-suena">♪</i>}
          </button>
        ))}
      </div>
      <small className="nota">{t('La canción toca las partes de izquierda a derecha y vuelve a empezar. Clic en una para editarla; la que suena lleva ♪.')}</small>
    </div>
  )
}
