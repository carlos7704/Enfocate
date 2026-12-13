"""Logros, misiones diarias y semana de racha."""

from enfocate.economia.logros import nuevos, progreso
from test_controlador import avanzar, crear


def test_progreso_y_nuevos():
    defs = [{"id": "a", "estadistica": "x", "meta": 2}, {"id": "b", "estadistica": "y", "meta": 1}]
    antes = progreso(defs, {"x": 1, "y": 0})
    despues = progreso(defs, {"x": 3, "y": 0})
    assert antes[0]["porcentaje"] == 50 and not antes[0]["cumplido"]
    assert despues[0]["valor"] == 2 and despues[0]["cumplido"]
    assert [d["id"] for d in nuevos(antes, despues)] == ["a"]


def test_sesion_limpia_desbloquea_logros_y_paga_misiones_una_vez():
    c, reloj = crear()
    c.iniciar("x", 50)
    avanzar(c, reloj, 50 * 60, paso=5)
    r = c.cerrar(mision_cumplida=True)
    ids = {l["id"] for l in r["logros_nuevos"]}
    assert {"primera_sesion", "limpia"} <= ids
    cumplidas = {m["id"] for m in r["misiones_cumplidas"]}
    assert cumplidas == {"minutos_50", "limpia_1"}
    assert dict((d["motivo"], d["monedas"]) for d in r["desglose"])["mision_diaria"] == 25
    assert r["xp_despues"] - r["xp_antes"] == r["monedas"]
    assert all(l["fecha"] for l in c.logros() if l["id"] == "primera_sesion")

    # Segunda sesión el mismo día: las misiones ya cobradas no pagan otra vez,
    # pero "2 sesiones completas" sí se cumple ahora.
    c.iniciar("y", 20)
    avanzar(c, reloj, 20 * 60, paso=5)
    r2 = c.cerrar(mision_cumplida=False)
    assert {m["id"] for m in r2["misiones_cumplidas"]} == {"sesiones_2"}
    assert not r2["logros_nuevos"] or "primera_sesion" not in {l["id"] for l in r2["logros_nuevos"]}


def test_linea_base_no_paga_misiones():
    c, reloj = crear(modo="linea_base")
    c.iniciar("x", 50)
    avanzar(c, reloj, 50 * 60, paso=5)
    r = c.cerrar(mision_cumplida=True)
    assert r["misiones_cumplidas"] == [] and r["monedas"] == 0


def test_perfil_trae_semana_y_racha_en_peligro():
    c, reloj = crear()
    p = c.perfil()
    assert len(p["semana"]) == 7 and p["semana"][-1]["hoy"]
    assert p["racha_en_peligro"] is False  # sin racha no hay nada que perder
    assert len(p["misiones_diarias"]) == 3 and p["logros_total"] >= 10
    c.iniciar("x", 30)
    avanzar(c, reloj, 30 * 60, paso=5)
    c.cerrar(mision_cumplida=True)
    p = c.perfil()
    assert p["semana"][-1]["estudiado"] and p["racha"] == 1
