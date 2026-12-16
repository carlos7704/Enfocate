"""Cuentas de las metas: cuánto llevas, dónde deberías ir y cuánto te toca al día.

Funciones puras: reciben lo que llevas y las fechas, y no tocan la base de datos.
"""

from datetime import date

TIPOS = ("horas", "proyecto", "habito", "manual")
# Solo estas se pueden comprobar con datos de la app; son las únicas que cuentan para logros.
COMPROBABLES = ("horas", "proyecto")


def ritmo(actual: float, objetivo: float, inicio: date, limite: date | None, hoy: date, margen: float = 0.1) -> dict:
    """Si vas al día, adelantado o atrasado, y cuánto te falta por día hasta la fecha límite.

    - esperado: lo que llevarías hoy si avanzaras parejo desde el inicio hasta el límite.
    - por_dia: lo que falta repartido entre los días que quedan (hoy incluido).
    """
    falta = max(0.0, objetivo - actual)
    datos = {"falta": falta, "esperado": None, "por_dia": None, "dias_quedan": None, "estado": "sin_fecha"}
    if actual >= objetivo:
        datos["estado"] = "lograda"
        return datos
    if not limite:
        return datos
    dias_quedan = (limite - hoy).days + 1
    datos["dias_quedan"] = dias_quedan
    if dias_quedan <= 0:
        datos["estado"] = "vencida"
        return datos
    total = max(1, (limite - inicio).days + 1)
    # Hasta ayer: hoy todavía puedes avanzar, así que no se te exige el día de hoy.
    pasados = min(total, max(0, (hoy - inicio).days))
    esperado = objetivo * pasados / total
    datos["esperado"] = esperado
    datos["por_dia"] = falta / dias_quedan
    if actual >= esperado + margen * objetivo:
        datos["estado"] = "adelantada"
    elif actual >= esperado - margen * objetivo:
        datos["estado"] = "al_dia"
    else:
        datos["estado"] = "atrasada"
    return datos
