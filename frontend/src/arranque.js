// Empezar a estudiar con la menor fricción posible: la app recuerda tu última
// misión y sus minutos, y propone tu siguiente pendiente. Un clic (o Enter) y ya.
import { obtener } from './api.js'
import { t } from './idioma.js'

export function recordarArranque(datos) {
  // Los pomodoros elegidos se recuerdan aunque esta vez no se usen.
  const pomodoros = datos.pomodoros || ultimoArranque()?.pomodoros
  localStorage.setItem('ultimo_arranque', JSON.stringify({ ...datos, pomodoros }))
}

export function ultimoArranque() {
  try {
    return JSON.parse(localStorage.getItem('ultimo_arranque') || 'null')
  } catch {
    return null
  }
}

export function minutosPreferidos() {
  return ultimoArranque()?.minutos || 25
}

// Modo de sesión: 'pomodoro' (bloques con descansos) o 'normal' (un solo bloque de minutos).
export function modoSesion() {
  return localStorage.getItem('modo_sesion') || 'pomodoro'
}

export function fijarModoSesion(modo) {
  localStorage.setItem('modo_sesion', modo)
}

// En Estudiar, los pasos de un pendiente se despliegan solos al pasar el mouse (se apaga en Ajustes → Pomodoro).
export function desplegarPasos() {
  return localStorage.getItem('desplegar_pasos') !== 'no'
}

export function fijarDesplegarPasos(si) {
  localStorage.setItem('desplegar_pasos', si ? 'si' : 'no')
}

export function pomodorosPreferidos() {
  return ultimoArranque()?.pomodoros || 2
}

// Los minutos del Pomodoro viven en Python (Ajustes → Pomodoro); aquí solo se leen.
export async function configPomodoro() {
  try {
    const a = await obtener('/api/ajustes')
    const v = a.valores
    return {
      enfoque: v.pomodoro_enfoque,
      corto: v.pomodoro_descanso_corto,
      largo: v.pomodoro_descanso_largo,
      cada: v.pomodoro_largo_cada,
    }
  } catch {
    return { enfoque: 25, corto: 5, largo: 15, cada: 4 }
  }
}

export const bloquesPara = (minutos, enfoque) => Math.max(1, Math.min(12, Math.ceil(minutos / enfoque - 1e-9)))

// Texto corto de un Pomodoro: "2 × 25 min".
export const textoPomodoro = (n, cfg) => `${n} × ${t('{n} min', { n: cfg?.enfoque ?? 25 })}`

// Primero lo que pusiste en "Hoy", luego lo que vence antes; el resto conserva su orden.
export function ordenarPorUrgencia(tareas) {
  const peso = (x) => (x.en_hoy ? 0 : x.dias_para_limite !== null && x.dias_para_limite !== undefined && x.dias_para_limite <= 1 ? 1 : 2)
  return [...tareas].sort((a, b) => peso(a) - peso(b))
}

// Lo que se empieza con "Empezar ya": tu primer pendiente de "Hoy" (o el que está por
// vencer, o el primero de tus listas); si no hay, tu última misión; si tampoco, una sesión libre de 25 min.
export async function propuestaRapida() {
  try {
    const listas = await obtener('/api/tareas')
    const x = ordenarPorUrgencia((listas?.listas || listas || []).flatMap((l) => l.tareas || []).filter((y) => !y.hecha))[0]
    // Si la tarea va a medias, se retoma con lo que falta.
    if (x) return { tipo: 'tarea', tarea_id: x.id, mision: x.texto, minutos: x.minutos_faltan ?? x.minutos, tomates: x.tomates_faltan, pomodoro: modoSesion() === 'pomodoro' }
  } catch {
    /* sin pendientes */
  }
  const u = ultimoArranque()
  const pomodoros = modoSesion() === 'pomodoro' ? pomodorosPreferidos() : undefined
  if (u?.mision) return { tipo: 'libre', mision: u.mision, minutos: u.minutos || 25, pomodoros }
  return { tipo: 'libre', mision: '', minutos: 25, pomodoros }
}

// Empieza la sesión de una propuesta (de propuestaRapida o de "Otra ronda").
// p.pomodoros (sesión libre) o p.pomodoro (tarea) la hacen Pomodoro.
export function empezar(accion, p) {
  recordarArranque({ mision: p.mision, minutos: p.minutos, tarea_id: p.tarea_id, pomodoros: p.pomodoros })
  if (p.tarea_id) return accion(`/api/tareas/${p.tarea_id}/iniciar`, { pomodoro: Boolean(p.pomodoro || p.pomodoros) })
  if (p.pomodoros) return accion('/api/sesion/iniciar', { mision: p.mision, pomodoros: Number(p.pomodoros) })
  return accion('/api/sesion/iniciar', { mision: p.mision, minutos: Number(p.minutos) })
}
