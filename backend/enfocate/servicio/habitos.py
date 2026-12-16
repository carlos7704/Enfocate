"""Cuentas de los hábitos: qué días tocan, la racha, la fuerza y el historial.

Son funciones puras (no tocan la base de datos), así se prueban fácil.

- Un hábito es "diario", de "dias" concretos (p. ej. lunes, miércoles y viernes)
  o de "semana" (X veces por semana, el día que quieras).
- Cada día marcado tiene un valor (1 = hecho en los de sí/no; minutos, páginas,
  etc. en los de cantidad) y puede ser "descanso": ese día no cuenta ni rompe nada.
- La fuerza (0 a 100) sube poco a poco cuando cumples y baja poco a poco cuando no,
  así un día malo no borra semanas de trabajo (idea parecida a la app Loop).
"""

from datetime import date, timedelta

FRECUENCIAS = ("diario", "dias", "semana")
TIPOS = ("si_no", "cantidad")


def lunes(dia: date) -> date:
    return dia - timedelta(days=dia.weekday())


def dias_del_habito(h: dict) -> set[int]:
    """Días de la semana en que toca (0 = lunes)."""
    if h["frecuencia"] == "dias":
        return {int(d) for d in str(h.get("dias") or "").split(",") if d.strip().isdigit()}
    return set(range(7))


def toca(h: dict, dia: date) -> bool:
    """Si ese día hay que hacerlo (en los semanales cualquier día cuenta)."""
    return dia.weekday() in dias_del_habito(h)


def meta(h: dict) -> float:
    return float(h["meta"]) if h["tipo"] == "cantidad" and h.get("meta") else 1.0


def cumplido(h: dict, registro: dict | None) -> bool:
    return bool(registro) and not registro.get("descanso") and (registro.get("valor") or 0) >= meta(h)


def avance(h: dict, registro: dict | None) -> float:
    """Qué tanto se hizo ese día, de 0 a 1 (en los de cantidad cuenta lo parcial)."""
    if not registro or registro.get("descanso"):
        return 0.0
    return max(0.0, min(1.0, (registro.get("valor") or 0) / meta(h)))


def inicio(h: dict, registros: dict[str, dict]) -> date:
    """Desde cuándo se cuenta: el día que lo creaste o el primero que marcaste, lo que sea antes."""
    creado = date.fromisoformat(str(h["creado"])[:10])
    if registros:
        creado = min(creado, date.fromisoformat(min(registros)))
    return creado


def _semana_cumplida(h: dict, registros: dict[str, dict], lunes_semana: date) -> tuple[int, bool]:
    hechos = sum(cumplido(h, registros.get((lunes_semana + timedelta(days=i)).isoformat())) for i in range(7))
    return hechos, hechos >= max(1, int(h.get("veces") or 1))


def racha(h: dict, registros: dict[str, dict], hoy: date) -> int:
    """Días (o semanas, en los semanales) seguidos cumpliendo hasta hoy.
    Hoy no rompe la racha mientras no se acabe; los descansos ni suman ni la rompen."""
    desde = inicio(h, registros)
    n = 0
    if h["frecuencia"] == "semana":
        semana = lunes(hoy)
        if not _semana_cumplida(h, registros, semana)[1]:
            semana -= timedelta(days=7)  # la semana actual todavía puede cumplirse
        while semana >= lunes(desde) and _semana_cumplida(h, registros, semana)[1]:
            n += 1
            semana -= timedelta(days=7)
        return n
    dia = hoy
    while dia >= desde:
        r = registros.get(dia.isoformat())
        if not toca(h, dia) or (r and r.get("descanso")):
            pass
        elif cumplido(h, r):
            n += 1
        elif dia != hoy:
            break
        dia -= timedelta(days=1)
    return n


def mejor_racha(h: dict, registros: dict[str, dict], hoy: date) -> int:
    desde = inicio(h, registros)
    mejor = actual = 0
    if h["frecuencia"] == "semana":
        semana = lunes(desde)
        while semana <= lunes(hoy):
            if _semana_cumplida(h, registros, semana)[1]:
                actual += 1
                mejor = max(mejor, actual)
            elif semana != lunes(hoy):
                actual = 0
            semana += timedelta(days=7)
        return mejor
    dia = desde
    while dia <= hoy:
        r = registros.get(dia.isoformat())
        if toca(h, dia) and not (r and r.get("descanso")):
            if cumplido(h, r):
                actual += 1
                mejor = max(mejor, actual)
            elif dia != hoy:
                actual = 0
        dia += timedelta(days=1)
    return mejor


def fuerza(h: dict, registros: dict[str, dict], hoy: date, vida_media_dias: float, vida_media_semanas: float) -> int:
    """De 0 a 100. Cada vez que toca, la fuerza se acerca un poco a lo que hiciste ese día.
    La vida media dice cuántas veces seguidas sin cumplir hacen falta para perder la mitad."""
    desde = inicio(h, registros)
    s = 0.0
    if h["frecuencia"] == "semana":
        m = 0.5 ** (1 / max(0.5, vida_media_semanas))
        semana = lunes(desde)
        veces = max(1, int(h.get("veces") or 1))
        while semana <= lunes(hoy):
            hechos, listo = _semana_cumplida(h, registros, semana)
            if semana == lunes(hoy) and not listo:
                break  # la semana actual solo cuenta cuando ya la cumpliste
            s = s * m + (1 - m) * min(1.0, hechos / veces)
            semana += timedelta(days=7)
        return round(100 * s)
    m = 0.5 ** (1 / max(0.5, vida_media_dias))
    dia = desde
    while dia <= hoy:
        r = registros.get(dia.isoformat())
        if toca(h, dia) and not (r and r.get("descanso")):
            v = avance(h, r)
            if dia != hoy or v >= 1:  # hoy solo suma (no castiga mientras no se acabe el día)
                s = s * m + (1 - m) * v
        dia += timedelta(days=1)
    return round(100 * s)


def semana_actual(h: dict, registros: dict[str, dict], hoy: date) -> list[dict]:
    """Los 7 cuadritos de lunes a domingo de esta semana."""
    desde = inicio(h, registros)
    dias = []
    for i in range(7):
        dia = lunes(hoy) + timedelta(days=i)
        r = registros.get(dia.isoformat())
        dias.append(
            {
                "fecha": dia.isoformat(),
                "valor": (r or {}).get("valor") or 0,
                "descanso": bool(r and r.get("descanso")),
                "hecho": cumplido(h, r),
                "avance": avance(h, r),
                "toca": toca(h, dia),
                "futuro": dia > hoy,
                "antes": dia < desde,
            }
        )
    return dias


def historial(h: dict, registros: dict[str, dict], hoy: date, semanas: int) -> list[dict]:
    """Un cuadrito por día de las últimas semanas (empieza en lunes) para el mapa de calor."""
    primero = lunes(hoy) - timedelta(days=7 * (semanas - 1))
    desde = inicio(h, registros)
    dias = []
    dia = primero
    while dia <= lunes(hoy) + timedelta(days=6):
        r = registros.get(dia.isoformat())
        dias.append(
            {
                "fecha": dia.isoformat(),
                "avance": avance(h, r),
                "descanso": bool(r and r.get("descanso")),
                "toca": toca(h, dia),
                "fuera": dia > hoy or dia < desde,
            }
        )
        dia += timedelta(days=1)
    return dias


def hechos_esta_semana(h: dict, registros: dict[str, dict], hoy: date) -> int:
    return _semana_cumplida(h, registros, lunes(hoy))[0]
