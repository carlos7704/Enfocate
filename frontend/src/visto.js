import { useEffect, useState } from 'react'

// ¿Ya llegaste con el scroll a este elemento? Sirve para que las animaciones de
// Métricas (gráficas, barras, números) empiecen cuando de verdad las ves.
// Se revisa cada 0.2 s (son pocos elementos y cuesta casi nada) y debe verse
// en dos revisiones seguidas: mientras cargan los datos la página se acomoda y
// algo que "se veía" un instante puede quedar más abajo.
export function useVisto(ref, umbral = 0.6) {
  const [visto, setVisto] = useState(() => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    if (visto) return
    let seguidas = 0
    const revisa = setInterval(() => {
      const el = ref.current
      if (!el || document.hidden) return
      const r = el.getBoundingClientRect()
      const alto = Math.max(1, Math.min(r.height, window.innerHeight))
      const visible = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0)
      const dentro = r.width > 0 && visible / alto >= umbral
      seguidas = dentro ? seguidas + 1 : 0
      if (seguidas >= 2) {
        clearInterval(revisa)
        setVisto(true)
      }
    }, 200)
    return () => clearInterval(revisa)
  }, [ref, visto, umbral])
  return visto
}
