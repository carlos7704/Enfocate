import { useEffect, useState } from 'react'

// ¿Ya llegaste con el scroll a este elemento? Sirve para que las animaciones de
// Métricas (gráficas, barras, números) empiecen cuando de verdad las ves.
// Se vuelve a comprobar un momento después porque, mientras cargan los datos,
// la página se acomoda y algo que "se veía" puede quedar más abajo.
export function useVisto(ref, umbral = 0.6) {
  const [visto, setVisto] = useState(() => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const el = ref.current
    if (visto || !el) return
    let espera
    const enPantalla = () => {
      const r = el.getBoundingClientRect()
      const alto = Math.max(1, r.height)
      const visible = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0)
      return visible / Math.min(alto, window.innerHeight) >= umbral
    }
    const ojo = new IntersectionObserver(([e]) => {
      clearTimeout(espera)
      if (!e.isIntersecting) return
      espera = setTimeout(() => {
        if (enPantalla()) {
          ojo.disconnect()
          setVisto(true)
        }
      }, 250)
    }, { threshold: [0, umbral, 1] })
    ojo.observe(el)
    return () => {
      ojo.disconnect()
      clearTimeout(espera)
    }
  }, [ref, visto, umbral])
  return visto
}
