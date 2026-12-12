"""Reproducción del screamer.

Por ahora abre el video con el reproductor de tu sistema (con su sonido). La
ventana a pantalla completa por encima de todo y el tope de volumen llegan en
el paso 7, junto con la interfaz.
"""

import os
import subprocess
import sys
from pathlib import Path

EXTENSIONES = {".mp4", ".webm", ".mkv", ".mov", ".avi"}


def listar_screamers(carpeta: Path) -> list[str]:
    if not carpeta.is_dir():
        return []
    return sorted(str(p) for p in carpeta.iterdir() if p.suffix.lower() in EXTENSIONES)


def reproducir(ruta: str) -> bool:
    """Abre el video. Devuelve False si no se pudo."""
    try:
        if sys.platform == "win32":
            os.startfile(ruta)  # noqa: S606
        elif sys.platform == "darwin":
            subprocess.Popen(["open", ruta])
        else:
            subprocess.Popen(["xdg-open", ruta])
        return True
    except Exception:
        return False


def pitido() -> None:
    """Sonido de reserva cuando no hay videos en media/screamers."""
    try:
        if sys.platform == "win32":
            import winsound

            winsound.Beep(1000, 600)
        else:
            print("\a", end="", flush=True)
    except Exception:
        pass
