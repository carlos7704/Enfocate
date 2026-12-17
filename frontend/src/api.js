// Funciones para hablar con el servidor de Python.

export async function obtener(ruta) {
  const r = await fetch(ruta)
  if (!r.ok) throw new Error(`Error ${r.status}`)
  return r.json()
}

export async function enviar(ruta, cuerpo = {}) {
  const r = await fetch(ruta, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  })
  const datos = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(datos.detail || `Error ${r.status}`)
  return datos
}

// Nombres legibles para mostrar en pantalla (en español; se traducen con t() al mostrarlos).
export const RESULTADOS = { completa: 'Completa', antes: 'Terminada antes', abandonada: 'Abandonada' }
export const MOTIVOS = {
  celular_en_mano: 'Celular en la mano',
  pagina_o_juego_prohibido: 'Página o juego prohibido',
  nadie_frente_a_camara: 'Nadie frente a la cámara',
  camara_tapada: 'Cámara tapada',
  mirada_fuera: 'Mirada fuera',
}

export const ARTICULOS = {
  // svg: dibujo de Icono.jsx; icono: emoji para partículas y textos.
  radar: { nombre: 'Radar', icono: '📡', svg: 'radar' },
  pausa_extra: { nombre: 'Pausa extra', icono: '☕', svg: 'taza' },
  potenciador: { nombre: 'Potenciador', icono: '⚡', svg: 'rayo' },
  congelador_racha: { nombre: 'Congelador de racha', icono: '🧊', svg: 'hielo' },
  escudo: { nombre: 'Escudo', icono: '🛡️', svg: 'escudo' },
  tienda_personalizada: { nombre: 'Tienda personalizada', icono: '🏪', svg: 'tienda' },
  skin: { nombre: 'Paleta de colores', icono: '🎨', svg: 'paleta' },
  screamer_personalizado: { nombre: 'Tu screamer', icono: '👻', svg: 'fantasma' },
  temas_mascota: { nombre: 'Temas de mascota', icono: '🐾', svg: 'paleta' },
  musica_propia: { nombre: 'Tu música', icono: '🎵', svg: 'nota' },
}

export const DESGLOSE = {
  tiempo: 'Minutos enfocados',
  bono_mision: 'Misión cumplida',
  bono_duracion: 'Duración completa',
  bono_limpia: 'Sesión limpia',
  cofre: 'Cofre',
  bono_racha: 'Bono de racha',
  jefe_semanal: 'Jefe semanal',
  mision_diaria: 'Misiones diarias',
  tomate_limpio: 'Pomodoros sin strikes',
  logros: 'Medallas de logros',
}

export function reloj(segundos) {
  const s = Math.max(0, Math.round(segundos || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${String(m).padStart(2, '0')}:${ss}`
}

// Mismo cálculo que backend/enfocate/economia/reglas.py: XP para llegar al nivel n.
export const xpParaNivel = (n) => 50 * n * (n + 1)
export function nivelParaXp(xp) {
  let n = 0
  while (xpParaNivel(n + 1) <= xp) n++
  return n
}
