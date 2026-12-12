// Audio del navegador. Se "desbloquea" con el clic de Iniciar para que el
// screamer pueda sonar después sin que tengas que hacer clic.
let contexto = null

export function desbloquearAudio() {
  try {
    contexto = contexto || new (window.AudioContext || window.webkitAudioContext)()
    if (contexto.state === 'suspended') contexto.resume()
  } catch {
    /* sin audio */
  }
}

// Sonido de reserva cuando no hay videos de screamer.
export function grito(volumen = 0.8) {
  if (!contexto) desbloquearAudio()
  if (!contexto) return
  const osc = contexto.createOscillator()
  const ganancia = contexto.createGain()
  osc.type = 'sawtooth'
  osc.frequency.setValueAtTime(220, contexto.currentTime)
  osc.frequency.exponentialRampToValueAtTime(1400, contexto.currentTime + 0.4)
  ganancia.gain.value = Math.min(1, Math.max(0, volumen)) * 0.6
  osc.connect(ganancia).connect(contexto.destination)
  osc.start()
  osc.stop(contexto.currentTime + 1.2)
}
