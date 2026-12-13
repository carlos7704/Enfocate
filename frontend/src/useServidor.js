import { useEffect, useRef, useState } from 'react'
import { conTransicion } from './transiciones.js'

// Se conecta al WebSocket de Python y se reconecta solo si se cae.
export function useServidor(alEvento) {
  const [estado, setEstado] = useState(null)
  const [conectado, setConectado] = useState(false)
  const alEventoRef = useRef(alEvento)
  alEventoRef.current = alEvento
  const faseRef = useRef(undefined)

  useEffect(() => {
    let socket
    let cerrado = false
    let reintento

    function conectar() {
      const protocolo = location.protocol === 'https:' ? 'wss' : 'ws'
      socket = new WebSocket(`${protocolo}://${location.host}/ws`)
      socket.onopen = () => setConectado(true)
      socket.onmessage = (mensaje) => {
        const datos = JSON.parse(mensaje.data)
        if (datos.tipo === 'estado') {
          // Si cambia la fase (empieza, termina, pausa), el cambio de pantalla va con fundido.
          const nueva = datos.estado
          if (faseRef.current !== undefined && nueva?.fase !== faseRef.current) conTransicion(() => setEstado(nueva))
          else setEstado(nueva)
          faseRef.current = nueva?.fase
        }
        else if (datos.tipo === 'evento') alEventoRef.current?.(datos.evento)
      }
      socket.onclose = () => {
        setConectado(false)
        if (!cerrado) reintento = setTimeout(conectar, 1000)
      }
    }
    conectar()
    return () => {
      cerrado = true
      clearTimeout(reintento)
      socket?.close()
    }
  }, [])

  return { estado, conectado }
}
