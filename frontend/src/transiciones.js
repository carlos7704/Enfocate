// Cambio de pantalla. Antes se usaba un fundido (View Transitions), pero en Windows
// se veía un parpadeo. Ahora el cambio es inmediato y la pantalla nueva solo se
// desliza un poquito con CSS (.vista-animada), sin opacidad: no puede parpadear.
export function conTransicion(cambio) {
  cambio()
}
