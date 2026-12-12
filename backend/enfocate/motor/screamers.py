"""Elección del screamer: al azar, sin repetir el último."""

import random


def elegir_screamer(
    archivos: list[str],
    ultimo: str | None = None,
    rng: random.Random | None = None,
    evitar_repetir: bool = True,
) -> str | None:
    """Devuelve el archivo a reproducir, o None si no hay ninguno."""
    if not archivos:
        return None
    rng = rng or random.Random()
    candidatos = archivos
    if evitar_repetir and ultimo in archivos and len(archivos) > 1:
        candidatos = [a for a in archivos if a != ultimo]
    return rng.choice(candidatos)
