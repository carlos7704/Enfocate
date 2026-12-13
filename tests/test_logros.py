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


def test_niveles_suben_y_no_bajan():
    defs = [{"id": "r", "estadistica": "racha", "metas": [3, 7, 14]}]
    p = progreso(defs, {"racha": 8})[0]
    assert p["nivel"] == 2 and p["meta"] == 14 and not p["completo"]
    # Se rompió la racha, pero la plata ya ganada se queda.
    p = progreso(defs, {"racha": 1}, {"r": 2})[0]
    assert p["nivel"] == 2 and p["cumplido"]
    antes = progreso(defs, {"racha": 3})
    despues = progreso(defs, {"racha": 20})
    subio = nuevos(antes, despues)
    assert subio[0]["nivel_antes"] == 1 and subio[0]["nivel"] == 3 and subio[0]["completo"]


def test_cada_nivel_paga_una_sola_vez():
    c, reloj = crear()
    c.iniciar("x", 50)
    avanzar(c, reloj, 50 * 60, paso=5)
    r = c.cerrar(mision_cumplida=True)
    desglose = dict((d["motivo"], d["monedas"]) for d in r["desglose"])
    # Primer paso (bronce) y Mente limpia (bronce): 5 + 5.
    assert desglose["logros"] == 10
    limpia = next(l for l in r["logros_nuevos"] if l["id"] == "limpia")
    assert limpia["medalla"] == "bronce" and limpia["monedas"] == 5
    c.iniciar("y", 20)
    avanzar(c, reloj, 20 * 60, paso=5)
    r2 = c.cerrar(mision_cumplida=False)
    assert "logros" not in {d["motivo"] for d in r2["desglose"]}


def test_terminar_antes_no_cobra_niveles_pero_se_cobran_despues():
    c, reloj = crear()
    c.iniciar("x", 30)
    avanzar(c, reloj, 12 * 60, paso=5)
    c.terminar()
    r = c.cerrar(mision_cumplida=True)
    assert "logros" not in {d["motivo"] for d in r["desglose"]}
    assert any(l["id"] == "primera_sesion" for l in r["logros_nuevos"])
    c.iniciar("y", 20)
    avanzar(c, reloj, 20 * 60, paso=5)
    r2 = c.cerrar(mision_cumplida=False)
    assert dict((d["motivo"], d["monedas"]) for d in r2["desglose"])["logros"] == 10  # primer paso + limpia


def test_logros_viejos_se_vuelven_niveles():
    c, _ = crear()
    c.db.guardar_ajuste("logros_fechas", '{"limpia": "2026-12-01", "limpias_10": "2026-12-05", "horas_10": "2026-12-03"}')
    por_id = {l["id"]: l for l in c.logros()}
    assert por_id["limpia"]["nivel"] == 2 and por_id["limpia"]["medalla"] == "plata"
    assert por_id["limpia"]["fecha"] == "2026-12-05"
    assert por_id["horas"]["nivel"] == 1 and por_id["horas"]["siguiente"]["medalla"] == "plata"


def test_pendientes_y_pasos_cuentan_una_vez_por_dia():
    c, _ = crear()
    lista = c.listas_tareas()[0]["id"]
    tarea = c.agregar_tarea(lista, "Leer", 25)[0]["tareas"][0]["id"]
    c.editar_tarea(tarea, {"hoy": True})
    c.agregar_pasos(tarea, "uno\ndos")
    paso = c.listas_tareas()[0]["tareas"][0]["pasos"][0]["id"]
    for _ in range(3):  # marcar y desmarcar no suma de más
        c.editar_tarea(tarea, {"hecha": True})
        c.editar_tarea(tarea, {"hecha": False})
        c.editar_paso(paso, {"hecho": True})
        c.editar_paso(paso, {"hecho": False})
    e = c._estadisticas()
    assert e["tareas_hechas"] == 1 and e["pasos_hechos"] == 1
    assert e["dias_hoy_completo"] == 1  # en ese momento todo lo de Hoy estaba hecho
