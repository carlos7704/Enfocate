"""Logros (permanentes) y misiones diarias (se reinician cada día).

Lógica pura: recibe las estadísticas ya calculadas y la configuración de
config/economia.json, y dice el progreso de cada uno. No toca la base de datos.
"""


def progreso(definiciones: list[dict], estadisticas: dict) -> list[dict]:
    """Para cada logro o misión: cuánto llevas, la meta y si ya está cumplido."""
    resultado = []
    for d in definiciones:
        valor = estadisticas.get(d["estadistica"], 0)
        resultado.append({
            **d,
            "valor": round(min(valor, d["meta"]), 1),
            "cumplido": valor >= d["meta"],
            "porcentaje": round(100 * min(1.0, valor / d["meta"])) if d["meta"] else 100,
        })
    return resultado


def nuevos(antes: list[dict], despues: list[dict]) -> list[dict]:
    """Los que pasaron de no cumplidos a cumplidos."""
    ya = {d["id"] for d in antes if d["cumplido"]}
    return [d for d in despues if d["cumplido"] and d["id"] not in ya]
