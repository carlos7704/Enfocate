"""Logros (permanentes, con niveles) y misiones diarias (se reinician cada día).

Lógica pura: recibe las estadísticas ya calculadas y la configuración de
config/economia.json, y dice el progreso de cada uno. No toca la base de datos.

Un logro puede tener varias metas ("metas": [1, 10, 30, 100]); cada meta
alcanzada es un nivel (bronce, plata, oro, diamante). Un nivel ganado no se
pierde aunque la estadística baje después (por ejemplo, si se rompe la racha).
"""


def metas_de(definicion: dict) -> list[float]:
    """Las metas de un logro: "metas" (varios niveles) o "meta" (uno solo)."""
    metas = definicion.get("metas")
    return list(metas) if metas else [definicion["meta"]]


def progreso(definiciones: list[dict], estadisticas: dict, guardados: dict | None = None) -> list[dict]:
    """Para cada logro o misión: cuánto llevas, la siguiente meta y el nivel alcanzado.

    `guardados` dice qué nivel ya se había ganado antes ({id: nivel}); nunca se baja de ahí.
    """
    guardados = guardados or {}
    resultado = []
    for d in definiciones:
        metas = metas_de(d)
        valor = estadisticas.get(d["estadistica"], 0)
        por_valor = sum(1 for m in metas if valor >= m)
        nivel = min(len(metas), max(por_valor, guardados.get(d["id"], 0)))
        completo = nivel >= len(metas)
        meta = metas[-1] if completo else metas[nivel]
        resultado.append({
            **d,
            "metas": metas,
            "meta": meta,
            "nivel": nivel,
            "niveles": len(metas),
            "valor": round(min(valor, meta), 1),
            "cumplido": nivel >= 1,
            "completo": completo,
            "porcentaje": 100 if completo else (round(100 * min(1.0, valor / meta)) if meta else 100),
        })
    return resultado


def nuevos(antes: list[dict], despues: list[dict]) -> list[dict]:
    """Los que subieron de nivel (o se cumplieron por primera vez)."""
    nivel_antes = {d["id"]: d.get("nivel", int(d["cumplido"])) for d in antes}
    return [
        {**d, "nivel_antes": nivel_antes.get(d["id"], 0)}
        for d in despues
        if d.get("nivel", int(d["cumplido"])) > nivel_antes.get(d["id"], 0)
    ]


def premio_nivel(niveles: list[dict], nivel: int) -> int:
    """Monedas que da alcanzar un nivel (1 = bronce)."""
    if not niveles or nivel < 1:
        return 0
    return int(niveles[min(nivel, len(niveles)) - 1].get("monedas", 0))
