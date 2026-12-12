"""Carga de la configuración del juego desde la carpeta config/ del repo."""

import json
from pathlib import Path

CONFIG_DIR = Path(__file__).resolve().parents[2] / "config"


def cargar(nombre: str) -> dict:
    """Lee config/<nombre>.json y devuelve su contenido."""
    with open(CONFIG_DIR / f"{nombre}.json", encoding="utf-8") as archivo:
        return json.load(archivo)


MEDIA_DIR = Path(__file__).resolve().parents[2] / "media" / "screamers"
