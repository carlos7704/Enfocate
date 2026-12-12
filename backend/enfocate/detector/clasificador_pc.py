"""Decide si lo que hay abierto en la computadora es una distracción.

Es lógica pura (sin leer el sistema): recibe la ventana activa y los
procesos abiertos, y devuelve los motivos que debe contar el motor de strikes.
Las listas de fábrica viven en config/reglas.json; Carlos las cambia desde la app.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class Ventana:
    titulo: str
    proceso: str  # nombre del programa, por ejemplo "chrome.exe"


def normalizar(nombre: str) -> str:
    """'Steam.exe' -> 'steam'. Así la lista funciona igual en Windows, macOS y Linux."""
    nombre = nombre.strip().lower()
    return nombre[:-4] if nombre.endswith(".exe") else nombre


class ClasificadorPC:
    def __init__(self, reglas: dict):
        self._procesos_prohibidos = {normalizar(p) for p in reglas["lista_negra_procesos"]}
        self._sitios_prohibidos = [s.lower() for s in reglas["sitios_prohibidos"]]
        self._sitios_permitidos = [s.lower() for s in reglas["sitios_permitidos"]]

    def motivos(self, ventana: Ventana | None, procesos: set[str]) -> dict[str, str]:
        """Devuelve {motivo: detalle}. Vacío si no hay distracción."""
        encontrados = {normalizar(p) for p in procesos} & self._procesos_prohibidos
        if encontrados:
            return {"pagina_o_juego_prohibido": f"programa abierto: {sorted(encontrados)[0]}"}

        if ventana is not None:
            titulo = ventana.titulo.lower()
            # Un navegador pone el título de la pestaña en la ventana: así vemos el sitio.
            prohibido = next((s for s in self._sitios_prohibidos if s in titulo), None)
            permitido = any(s in titulo for s in self._sitios_permitidos)
            if prohibido and not permitido:
                return {"pagina_o_juego_prohibido": f"ventana con '{prohibido}': {ventana.titulo}"}
        return {}
