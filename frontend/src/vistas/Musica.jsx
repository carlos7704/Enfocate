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
  saltarA,
  olvidarAguja,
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
  // Aquí lo importante es oír la música: los botones suenan al presionarlos, pero pasar
  // el cursor queda en silencio (se puede volver a encender).
  const [sonidoCursor, setSonidoCursor] = useState(() => localStorage.getItem('musica_sonido_cursor') === '1')
  function cambiarSonidoCursor(si) {
    setSonidoCursor(si)
    localStorage.setItem('musica_sonido_cursor', si ? '1' : '0')
  }
  const zona = (contenido) => (
    <div className="zona-musica" data-cursor-mudo={sonidoCursor ? undefined : ''}>
      {contenido}
    </div>
  )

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
    return zona(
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
        sonidoCursor={sonidoCursor}
        cambiarSonidoCursor={cambiarSonidoCursor}
      />
    )
  }
  return zona(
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
        <label className="seguir sonido-cursor">
          <input type="checkbox" checked={sonidoCursor} onChange={(e) => cambiarSonidoCursor(e.target.checked)} />
          {t('Sonido al pasar el cursor por los botones')}
        </label>
        <small className="nota">{t('En esta pestaña los botones solo suenan al presionarlos, para que pongas atención a la música.')}</small>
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
function Compositor({ inicial, sonando, escuchar, guardar, cancelar, Deslizador, comoEstudio, cambiarComoEstudio, sonidoCursor, cambiarSonidoCursor }) {
  const [c, setC] = useState(inicial)
  const [sel, setSel] = useState(1) // parte que estás editando
  const [bucle, setBucle] = useState(false) // repetir solo la parte que editas
  const [seguir, setSeguir] = useState(() => localStorage.getItem('musica_seguir') !== '0') // el editor va a la parte que suena
  const suena = useParte(sonando)
  const pintura = useRef(null)
  const [cursor, setCursor] = useState(null) // dónde quedó la aguja con la música parada
  const notas = notasMelodia(c)
  const parte = c.partes[Math.min(sel, c.partes.length - 1)]
  const indice = c.partes.indexOf(parte)

  useEffect(() => {
    const soltar = () => (pintura.current = null)
    window.addEventListener('pointerup', soltar)
    return () => {
      window.removeEventListener('pointerup', soltar)
      fijarParte(null)
      olvidarAguja()
    }
  }, [])
  useEffect(() => fijarParte(bucle ? indice : null), [bucle, indice])
  // Seguir la reproducción (como en los programas de música): al cambiar de parte, el editor la abre.
  const parteSonando = suena && suena.cancion === c.id ? suena.parte : -1
  useEffect(() => {
    if (seguir && !bucle && parteSonando >= 0 && !guia.arrastrando) setSel(parteSonando)
  }, [seguir, bucle, parteSonando])
  function cambiarSeguir(si) {
    setSeguir(si)
    localStorage.setItem('musica_seguir', si ? '1' : '0')
  }
  // Mover la aguja (clic o arrastrar en la línea de la canción o en la regla de compases):
  // la parte se abre para editar y la música salta ahí; parada, empezará desde ahí.
  // Mientras arrastras, la aguja sigue al mouse cuadro a cuadro (sin saltos); al soltar,
  // la música brinca a ese punto, como en los programas de música.
  // x = qué tanto de la parte (0 a 1), final = se soltó el mouse.
  function moverAguja(k, x, final = true) {
    guia.arrastrando = !final
    guia.parte = k
    guia.x = x
    if (k !== indice) setSel(k)
    if (final) {
      saltarA(k, x * PASOS)
      setCursor({ parte: k, paso: Math.round(x * PASOS) })
    }
  }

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
        moverAguja={moverAguja}
        cursor={cursor}
        bucle={bucle}
        setBucle={setBucle}
        seguir={seguir}
        cambiarSeguir={cambiarSeguir}
        suena={parteSonando}
        nombreParte={nombreParte}
        notas={notas}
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
        <div className="pista-fila regla" title={t('Clic o arrastra para mover la línea de reproducción')} {...arrastre((x, final) => moverAguja(indice, x, final), true)}>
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
                data-sfx="ninguno" /* ya suena la nota */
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

        <Aguja c={c} sonando={sonando} indice={indice} cursor={cursor} />
      </div>
      <small className="nota">
        {t('Melodía: clic pone o quita la nota. Batería: cada clic cambia entre nada, fuerte y suave (más clarito). Mantén presionado y arrastra para pintar varias. Los botones 🎲 🥁 ✨ escriben casillas que puedes cambiar después.')}
      </small>
      <label className="seguir sonido-cursor">
        <input type="checkbox" checked={sonidoCursor} onChange={(e) => cambiarSonidoCursor(e.target.checked)} />
        {t('Sonido al pasar el cursor por los botones')}
      </label>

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

// La aguja mientras la arrastras (se comparte entre la línea de la canción y la pista).
const guia = { arrastrando: false, parte: 0, x: 0 }

// Clic y arrastrar sobre una franja para mover la aguja (como en los programas de música).
// alMover(x, final): x de 0 a 1 en la franja; final = se soltó el mouse.
// conEtiqueta: la franja empieza después de la columna de nombres de la pista.
function arrastre(alMover, conEtiqueta = false) {
  const leer = (e) => {
    const caja = e.currentTarget.getBoundingClientRect()
    const etiqueta = conEtiqueta ? parseFloat(getComputedStyle(e.currentTarget).getPropertyValue('--etiqueta')) || 0 : 0
    const x = (e.clientX - caja.left - etiqueta) / (caja.width - etiqueta)
    return Math.max(0, Math.min(0.9999, x))
  }
  return {
    onPointerDown: (e) => {
      if (e.button !== 0) return
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      alMover(leer(e), false)
    },
    onPointerMove: (e) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) alMover(leer(e), false)
    },
    onPointerUp: (e) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) alMover(leer(e), true)
    },
    onPointerCancel: (e) => {
      if (guia.arrastrando) alMover(guia.x, true)
    },
  }
}

// Dónde va la aguja en este cuadro: la que arrastras, la que suena o donde la dejaste.
function dondeVa(c, sonando, cursor) {
  if (guia.arrastrando) return { parte: guia.parte, x: guia.x }
  if (sonando) {
    const p = posicionMusica()
    if (!p) return undefined // justo después de un salto: se queda donde está
    return p.cancion === c.id ? { parte: p.parte, x: p.fraccion } : null
  }
  return cursor ? { parte: cursor.parte, x: cursor.paso / PASOS } : null
}

// Mueve un elemento cada cuadro sin redibujar React.
function useCadaCuadro(fn, deps) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    let cuadro
    const paso = () => {
      ref.current()
      cuadro = requestAnimationFrame(paso)
    }
    cuadro = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(cuadro)
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps
}

// La aguja dorada de la pista: se mueve cada cuadro con el reloj del audio o con tu mouse.
// Siempre se ve mientras suena; tenue y punteada si suena otra parte distinta a la que editas.
// Con la música parada se queda donde la dejaste (de ahí empieza al darle ▶).
function Aguja({ c, sonando, indice, cursor }) {
  const aguja = useRef(null)
  useCadaCuadro(() => {
    const el = aguja.current
    const d = dondeVa(c, sonando, cursor)
    if (!el || d === undefined) return
    el.style.setProperty('--x', d ? d.x : 0)
    el.style.opacity = d ? 1 : 0
    el.classList.toggle('otra', !!d && d.parte !== indice)
    el.classList.toggle('parada', !sonando)
  }, [])
  return <span className="aguja" ref={aguja} style={{ opacity: 0 }} />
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

// Reproductor como en los programas de música: arriba los controles y abajo la
// LÍNEA DE LA CANCIÓN, con cada parte como un bloque (con un dibujito de sus notas)
// y una aguja que recorre la canción completa sin perderse nunca.
function Transporte({ c, sonando, escuchar, comoEstudio, cambiarComoEstudio, sel, moverAguja, cursor, bucle, setBucle, seguir, cambiarSeguir, suena, nombreParte }) {
  const aguja = useRef(null)
  const n = c.partes.length
  useCadaCuadro(() => {
    const el = aguja.current
    const d = dondeVa(c, sonando, cursor)
    if (!el || d === undefined) return
    el.style.left = d ? `${((d.parte + d.x) / n) * 100}%` : '0%'
    el.style.opacity = d ? 1 : 0
    el.classList.toggle('parada', !sonando)
  }, [])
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
        <label className="seguir">
          <input type="checkbox" checked={seguir} onChange={(e) => cambiarSeguir(e.target.checked)} />
          {t('Seguir la reproducción')}
        </label>
        <div className="interruptor">
          <button className={comoEstudio ? '' : 'activo'} onClick={() => cambiarComoEstudio(false)}>
            {t('Normal')}
          </button>
          <button className={comoEstudio ? 'activo' : ''} onClick={() => cambiarComoEstudio(true)}>
            {t('Estudiando')}
          </button>
        </div>
      </div>
      <div
        className="linea-cancion"
        role="tablist"
        aria-label={t('Partes de la canción')}
        style={{ '--partes': n }}
        {...arrastre((x, final) => {
          const k = Math.min(n - 1, Math.floor(x * n))
          moverAguja(k, x * n - k, final)
        })}
      >
        {c.partes.map((p, k) => (
          <button
            key={p.id}
            role="tab"
            aria-selected={k === sel}
            className={`bloque-parte ${k === sel ? 'elegida' : ''} ${k === suena ? 'sonando' : ''} ${bucle && k === sel ? 'en-bucle' : ''}`}
            onClick={(e) => e.detail === 0 && moverAguja(k, 0) /* con teclado */}
          >
            <span className="bloque-nombre">
              <b>{k + 1}</b> {nombreParte(p)}
              {bucle && k === sel && ' ⟲'}
            </span>
            <MiniParte p={p} />
          </button>
        ))}
        <span className="aguja-cancion" ref={aguja} style={{ opacity: 0 }} />
      </div>
      <small className="nota">
        {t('Clic o arrastra en la línea de la canción (o en la regla de compases) para mover la reproducción; esa parte se abre para editarla. Con la música parada, ▶ empieza desde ahí. Con «Seguir la reproducción» el editor cambia solo a la parte que suena.')}
      </small>
    </div>
  )
}

// Dibujito de una parte (como los clips de un programa de música): notas arriba, batería abajo.
function MiniParte({ p }) {
  const notas = []
  p.melodia.forEach((m, k) => m !== null && notas.push(<rect key={'m' + k} x={k} y={7 - m} width="1.6" height="1" />))
  const golpes = []
  p.bateria.bombo.forEach((x, k) => x && golpes.push(<rect key={'b' + k} x={k} y="11" width="1" height="1.5" />))
  p.bateria.caja.forEach((x, k) => x && golpes.push(<rect key={'c' + k} x={k} y="9.5" width="1" height="1.2" />))
  return (
    <svg className="mini-parte" viewBox="0 0 64 13" preserveAspectRatio="none" aria-hidden="true">
      {[16, 32, 48].map((x) => (
        <line key={x} x1={x} x2={x} y1="0" y2="13" />
      ))}
      {p.acordes && <rect className="mini-acordes" x="0" y="0" width="64" height="8" />}
      <g className="mini-notas">{notas}</g>
      <g className="mini-golpes">{golpes}</g>
    </svg>
  )
}
