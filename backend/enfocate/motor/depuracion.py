"""Formato de los datos secretos para mostrarlos en la terminal durante el desarrollo."""

from enfocate.motor.strikes import MotorStrikes


def linea_depuracion(motor: MotorStrikes, ahora: float) -> str:
    e = motor.estado_depuracion(ahora)
    limite = e["limite"] if e["limite"] is not None else "(probabilidad creciente)"
    partes = [f"strikes={e['strikes']}", f"limite_secreto={limite}"]
    if "probabilidad_del_siguiente_strike" in e:
        partes.append(f"prob_screamer_siguiente={e['probabilidad_del_siguiente_strike']:.0%}")
    if e["enfriamiento_restante_s"] > 0:
        partes.append(f"enfriamiento={e['enfriamiento_restante_s']:.0f}s")
    if e["acumulando_s"]:
        acumulando = ", ".join(f"{m}:{s}s" for m, s in e["acumulando_s"].items())
        partes.append(f"acumulando=[{acumulando}]")
    if e["escudo"]:
        partes.append("escudo=activo")
    return "   [DEBUG secreto] " + " | ".join(partes)
