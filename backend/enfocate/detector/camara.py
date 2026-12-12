"""Señales simples de la cámara que no necesitan IA."""


def camara_tapada(imagen, brillo_maximo: float = 15.0) -> bool:
    """Una imagen casi negra significa que la cámara está tapada."""
    muestra = imagen[::8, ::8]  # basta con un octavo de los píxeles
    return float(muestra.mean()) < brillo_maximo
