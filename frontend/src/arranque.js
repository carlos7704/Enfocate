// Empezar a estudiar con la menor fricción posible: la app recuerda tu última
// misión y sus minutos, y propone tu siguiente pendiente. Un clic (o Enter) y ya.
import { obtener } from './api.js'

export function recordarArranque(datos) {
  localStorage.setItem('ultimo_arranque', JSON.stringify(datos))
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

// Lo que se empieza con "Empezar ya": el primer pendiente de tu primera lista con
// pendientes; si no hay, tu última misión; si tampoco, una sesión libre de 25 min.
export async function propuestaRapida() {
  try {
    const listas = await obtener('/api/tareas')
    for (const l of listas?.listas || listas || []) {
      const t = (l.tareas || []).find((x) => !x.hecha)
      if (t) return { tipo: 'tarea', tarea_id: t.id, mision: t.texto, minutos: t.minutos }
    }
  } catch {
    /* sin pendientes */
  }
  const u = ultimoArranque()
  if (u?.mision) return { tipo: 'libre', mision: u.mision, minutos: u.minutos || 25 }
  return { tipo: 'libre', mision: '', minutos: 25 }
}

// Empieza la sesión de una propuesta (de propuestaRapida o de "Otra ronda").
export function empezar(accion, p) {
  recordarArranque({ mision: p.mision, minutos: p.minutos, tarea_id: p.tarea_id })
  if (p.tarea_id) return accion(`/api/tareas/${p.tarea_id}/iniciar`)
  return accion('/api/sesion/iniciar', { mision: p.mision, minutos: Number(p.minutos) })
}
