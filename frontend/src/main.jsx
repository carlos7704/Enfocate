import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/nunito/600.css'
import '@fontsource/nunito/700.css'
import '@fontsource/nunito/800.css'
import '@fontsource/nunito/900.css'
import App from './App.jsx'
import { activarRespuestasGlobales } from './efectos.js'
import { activarCartas } from './cartas.js'
import { activarResorte } from './resorte.js'
import { aplicarApariencia } from './apariencia.js'
import './estilos.css'

activarRespuestasGlobales()
activarCartas()
activarResorte()
aplicarApariencia()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
