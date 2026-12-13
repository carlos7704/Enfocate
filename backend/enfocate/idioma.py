"""Traducciones para los textos que escribe Python (las notificaciones del sistema).

La interfaz (React) usa los mismos diccionarios: config/idiomas/<código>.json.
En ellos cada texto en español apunta a su traducción; si falta, se queda en español.
Los datos que van dentro de un texto se escriben entre llaves: "Pomodoro {n} de {total}".
"""

from __future__ import annotations

import json
from functools import lru_cache

from enfocate.config import CONFIG_DIR

IDIOMAS = ("es", "en", "zh", "hi", "fr")
POR_DEFECTO = "es"


@lru_cache(maxsize=None)
def diccionario(codigo: str) -> dict[str, str]:
    if codigo == POR_DEFECTO or codigo not in IDIOMAS:
        return {}
    try:
        with open(CONFIG_DIR / "idiomas" / f"{codigo}.json", encoding="utf-8") as archivo:
            return json.load(archivo)
    except (OSError, ValueError) as error:
        print(f"No pude leer las traducciones de {codigo}:", error)
        return {}


def tr(texto: str, idioma: str = POR_DEFECTO, **datos) -> str:
    """Traduce un texto escrito en español y rellena sus {datos}."""
    traducido = diccionario(idioma).get(texto) or texto
    for clave, valor in datos.items():
        traducido = traducido.replace("{" + clave + "}", str(valor))
    return traducido
