import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/nunito/600.css'
import '@fontsource/nunito/700.css'
import '@fontsource/nunito/800.css'
import '@fontsource/nunito/900.css'
import App from './App.jsx'
import { activarRespuestasGlobales } from './efectos.js'
import { activarCartas } from './cartas.js'
import { aplicarApariencia } from './apariencia.js'
import { iniciarBarril } from './barril.js'
import './estilos.css'

activarRespuestasGlobales()
activarCartas()
iniciarBarril()
aplicarApariencia()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
