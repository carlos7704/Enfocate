import { useEffect, useState } from 'react'
import Icono from '../Icono.jsx'
import { sfx } from '../sonido.js'
import Sprite from '../mascotas/Sprite.jsx'
import { MASCOTAS, TEMAS, paleta } from '../mascotas/mascotas.js'
import { RANURAS, RAREZAS } from '../mascotas/cosmeticos.js'
import { useMascota, vestirMascota } from '../mascotas/estado.js'
import { t, tServidor } from '../idioma.js'

export function Rareza({ id }) {
  const r = RAREZAS[id] || RAREZAS.comun
  return (
    <span className="rareza" style={{ '--rareza': r.color }}>
      {t(r.nombre)}
    </span>
  )
}

const PESTANAS = [
  { id: 'cabeza', nombre: 'Sombrero' },
  { id: 'ojos', nombre: 'Lentes' },
  { id: 'cuello', nombre: 'Cuello' },
  { id: 'colores', nombre: 'Colores' },
]

// Lo que se necesita para dibujar una mascota tal como la tienes.
export function vestido(m, id = m.elegida) {
  return { mascota: id, puesto: m.puesto, tema: m.temas[id] || 'original', propios: m.colores[id] }
}

// Pestaña "Colores": temas de fábrica (nivel 1) y colores a tu gusto (mejora).
function Colores({ m, avisar, irATienda }) {
  const id = m.elegida
  const actual = m.temas[id] || 'original'
  const inicial = () => {
    const o = paleta(id, 'original')
    return { cuerpo: o.cuerpo[1], detalle: o.detalle[1], ...m.colores[id] }
  }
  const [propios, setPropios] = useState(inicial)
  useEffect(() => setPropios(inicial()), [id]) // eslint-disable-line react-hooks/exhaustive-deps

  const temasDeEsta = m.mascotas.find((x) => x.id === id)?.temas || ['original']

  async function cambiar(cambios) {
    try {
      sfx('carta')
      await vestirMascota(cambios)
    } catch (e) {
      avisar?.(tServidor(e.message), 'malo')
    }
  }

  if (m.nivel_temas < 1) {
    return (
      <div className="colores-bloqueado">
        <Icono nombre="candado" tamano={34} />
        <b>{t('Temas de mascota')}</b>
        <p>{t('Cómpralo en la tienda para cambiarle los colores a tus mascotas.')}</p>
        <button className="primario" onClick={irATienda}>
          {t('Ir a la tienda')}
        </button>
      </div>
    )
  }
  return (
    <div className="colores-mascota">
      <div className="rejilla-armario">
        {temasDeEsta.map((tema) => (
          <button
            key={tema}
            className={`prenda ${actual === tema ? 'puesta' : ''}`}
            data-sfx="ninguno"
            onClick={() => cambiar({ tema })}
          >
            <Sprite {...vestido(m)} tema={tema} propios={null} tamano={96} anima={false} />
            <b>{t(TEMAS[id]?.[tema]?.nombre || tema)}</b>
            <small>{actual === tema ? t('✓ Puesto') : t('Ponértelo')}</small>
          </button>
        ))}
      </div>

      <div className={`a-tu-gusto ${m.nivel_temas >= 2 ? '' : 'bloqueado'}`}>
        <div className="a-tu-gusto-cabeza">
          <b>{t('A tu gusto')}</b>
          {m.nivel_temas < 2 && (
            <small>
              <Icono nombre="candado" tamano={13} /> {t('Mejora de «Temas de mascota» en la tienda')}
            </small>
          )}
        </div>
        {m.nivel_temas >= 2 && (
          <div className="a-tu-gusto-fila">
            <Sprite mascota={id} puesto={m.puesto} tema="propio" propios={propios} tamano={96} anima={false} />
            <label>
              <span>{t('Cuerpo')}</span>
              <input type="color" value={propios.cuerpo} onChange={(e) => setPropios({ ...propios, cuerpo: e.target.value })} />
            </label>
            <label>
              <span>{t('Detalles')}</span>
              <input type="color" value={propios.detalle} onChange={(e) => setPropios({ ...propios, detalle: e.target.value })} />
            </label>
            <button className="primario" onClick={() => cambiar({ colores: propios })}>
              {actual === 'propio' ? t('Guardar') : t('Usar mis colores')}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// Vestidor: eliges mascota y le pones un cosmético por ranura (sombrero, lentes, cuello).
export default function MiMascota({ irATienda, avisar }) {
  const m = useMascota()
  const [pestana, setPestana] = useState('cabeza')
  const [probando, setProbando] = useState(null) // cosmético que aún no tienes, solo para verlo
  if (!m) return null
  const dibujo = MASCOTAS.find((x) => x.id === m.elegida) || MASCOTAS[0]
  const puestoVista = probando ? { ...m.puesto, [probando.ranura]: probando.id } : m.puesto

  async function cambiar(cambios) {
    try {
      await vestirMascota(cambios)
    } catch (e) {
      avisar?.(tServidor(e.message), 'malo')
    }
  }

  function elegir(c) {
    sfx('carta')
    if (!c.tuyo) return setProbando(probando?.id === c.id ? null : c)
    setProbando(null)
    cambiar({ puesto: { [c.ranura]: m.puesto[c.ranura] === c.id ? null : c.id } })
  }

  return (
    <div className="vestidor">
      <h1>{t('Tu mascota')}</h1>
      <div className="vestidor-cuerpo">
        <div className="tarjeta vestidor-escenario">
          <Sprite {...vestido(m)} puesto={puestoVista} tamano={270} />
          <div className="escenario-nombre">
            <b>{t(dibujo.nombre)}</b>
            <span>{t(dibujo.especie)}</span>
          </div>
          <div className="ranuras-puestas">
            {RANURAS.slice().reverse().map((r) => {
              const c = m.cosmeticos.find((x) => x.id === puestoVista[r.id])
              return (
                <button
                  key={r.id}
                  className={`ranura-puesta ${pestana === r.id ? 'activa' : ''}`}
                  data-sfx="tab"
                  onClick={() => setPestana(r.id)}
                >
                  <small>{t(PESTANAS.find((p) => p.id === r.id).nombre)}</small>
                  <b>{c ? t(c.nombre) : t('Vacío')}</b>
                </button>
              )
            })}
          </div>
          {Object.values(m.puesto).some(Boolean) && !probando && (
            <button
              className="quitar-todo"
              onClick={() => {
                sfx('carta')
                cambiar({ puesto: { cabeza: null, ojos: null, cuello: null } })
              }}
            >
              {t('Quitar todo')}
            </button>
          )}
          {probando && (
            <div className="probando">
              <span>
                {t('Probándote')} <b>{t(probando.nombre)}</b>
              </span>
              <button className="primario" onClick={irATienda}>
                {probando.precio} <Icono nombre="moneda" tamano={18} /> {t('en la tienda')}
              </button>
            </div>
          )}
        </div>

        <div className="tarjeta vestidor-armario">
          <div className="pestanas-armario">
            {PESTANAS.map((p) => (
              <button
                key={p.id}
                data-sfx="tab"
                className={pestana === p.id ? 'activo' : ''}
                onClick={() => {
                  setPestana(p.id)
                  setProbando(null)
                }}
              >
                {t(p.nombre)}
              </button>
            ))}
          </div>
          {pestana === 'colores' ? (
            <Colores m={m} avisar={avisar} irATienda={irATienda} />
          ) : (
            <div className="rejilla-armario">
              {/* "Nada": la ranura vacía, para dejar a tu mascota sin nada puesto. */}
              <button
                className={`prenda ${!m.puesto[pestana] ? 'puesta' : ''}`}
                data-sfx="ninguno"
                onClick={() => {
                  sfx('carta')
                  setProbando(null)
                  cambiar({ puesto: { [pestana]: null } })
                }}
              >
                <Sprite {...vestido(m)} puesto={{}} tamano={104} anima={false} />
                <b>{t('Nada')}</b>
                <small>{!m.puesto[pestana] ? t('✓ Puesto') : t('Quitártelo')}</small>
              </button>
              {m.cosmeticos
                .filter((c) => c.ranura === pestana)
                .map((c) => {
                  const puesto = m.puesto[c.ranura] === c.id
                  return (
                    <button
                      key={c.id}
                      className={`prenda ${puesto ? 'puesta' : ''} ${probando?.id === c.id ? 'probada' : ''}`}
                      data-sfx="ninguno"
                      onClick={() => elegir(c)}
                      style={{ '--rareza': (RAREZAS[c.rareza] || RAREZAS.comun).color }}
                    >
                      <Sprite {...vestido(m)} puesto={{ [c.ranura]: c.id }} tamano={104} anima={false} />
                      <b>{t(c.nombre)}</b>
                      {c.tuyo ? (
                        <small>{puesto ? t('✓ Puesto') : t('Ponértelo')}</small>
                      ) : (
                        <small className="precio-prenda">
                          <Icono nombre="candado" tamano={13} /> {c.desbloqueado ? c.precio : t('Nivel {n}', { n: c.nivel })}
                        </small>
                      )}
                    </button>
                  )
                })}
            </div>
          )}
          <p className="nota">{t('Los cosméticos son solo visuales: no dan monedas ni bonos, así el juego no se desbalancea.')}</p>
        </div>
      </div>

      <section className="seccion-tienda">
        <div className="seccion-cabeza">
          <h2>{t('Tus mascotas')}</h2>
          <p className="nota">{t('El mismo atuendo le queda a todas: cada una dice dónde tiene la cabeza, los ojos y el cuello.')}</p>
        </div>
        <div className="fila-mascotas">
          {m.mascotas.map((x) => {
            const d = MASCOTAS.find((y) => y.id === x.id)
            if (!d) return null
            return (
              <button
                key={x.id}
                className={`mascota-carta ${m.elegida === x.id ? 'activa' : ''} ${x.tuyo ? '' : 'ajena'}`}
                data-sfx="tab"
                onClick={() => (x.tuyo ? cambiar({ elegida: x.id }) : irATienda())}
              >
                <Sprite {...vestido(m, x.id)} puesto={puestoVista} tamano={130} anima={m.elegida === x.id} />
                <b>{t(d.nombre)}</b>
                <small>
                  {x.tuyo ? (
                    t(d.especie)
                  ) : (
                    <>
                      <Icono nombre="candado" tamano={13} /> {x.desbloqueado ? x.precio : t('Nivel {n}', { n: x.nivel })}
                    </>
                  )}
                </small>
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}
