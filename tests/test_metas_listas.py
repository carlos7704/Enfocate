"""Metas dentro de las listas y el tiempo de cada sesión que va a un pendiente."""

import random
from datetime import date, datetime, timedelta

import pytest

from enfocate.config import cargar
from enfocate.db.base import BaseDatos
from enfocate.servicio import metas as cuentas
from enfocate.servicio.controlador import Controlador, ErrorJuego

HOY = date(2026, 12, 7)


class Reloj:
    def __init__(self):
        self.t = 0.0

    def __call__(self):
        return self.t


class Fecha:
    def __init__(self, dia: date):
        self.dia = datetime.combine(dia, datetime.min.time()).replace(hour=12)

    def __call__(self):
        return self.dia


def nuevo():
    reglas = cargar("reglas")
    reglas["modo_experimento"]["modo"] = "completo"
    reloj, fecha = Reloj(), Fecha(HOY)
    c = Controlador(reglas, cargar("economia"), BaseDatos(":memory:"), rng=random.Random(1), reloj=reloj, ahora_dt=fecha)
    c.fecha_prueba = fecha
    return c, reloj


def estudiar(c, reloj, minutos):
    """Avanza el reloj de una sesión ya empezada y la termina."""
    for _ in range(int(minutos * 60 // 5)):
        reloj.t += 5
        c.tick(set())
    if c.fase == "por_cerrar":
        return c.cerrar(False)
    c.terminar(forzar=True)
    return c.cerrar(False)


def test_ritmo():
    inicio, limite = HOY, HOY + timedelta(days=9)
    hoy = HOY + timedelta(days=5)
    assert cuentas.ritmo(5, 10, inicio, limite, hoy)["estado"] == "al_dia"
    atrasada = cuentas.ritmo(2, 10, inicio, limite, hoy)
    assert atrasada["estado"] == "atrasada" and atrasada["por_dia"] == pytest.approx(8 / 5)
    assert cuentas.ritmo(8, 10, inicio, limite, hoy)["estado"] == "adelantada"
    assert cuentas.ritmo(3, 10, inicio, None, hoy)["estado"] == "sin_fecha"
    assert cuentas.ritmo(3, 10, inicio, limite, limite + timedelta(days=1))["estado"] == "vencida"


def test_meta_terminar_todo_en_la_lista():
    c, _ = nuevo()
    lista = c.crear_lista("Videojuego")[-1]["id"]
    l = next(x for x in c.fijar_meta_lista(lista, {"meta": "todo", "fecha": (HOY + timedelta(days=6)).isoformat()}) if x["id"] == lista)
    assert l["meta_info"]["ritmo"]["estado"] == "sin_pendientes"
    c.agregar_tarea(lista, "Idea", 25)
    listas = c.agregar_tarea(lista, "Prototipo", 25)
    l = next(x for x in listas if x["id"] == lista)
    assert (l["meta_info"]["actual"], l["meta_info"]["objetivo"]) == (0, 2)
    for t in l["tareas"]:
        listas = c.editar_tarea(t["id"], {"hecha": True})
    l = next(x for x in listas if x["id"] == lista)
    assert l["meta_info"]["lograda"] == HOY.isoformat() and l["meta_info"]["ritmo"]["estado"] == "lograda"
    assert c._estadisticas()["metas_logradas"] == 1
    # Quitar la meta.
    l = next(x for x in c.fijar_meta_lista(lista, {"meta": ""}) if x["id"] == lista)
    assert l["meta_info"] is None
    with pytest.raises(ErrorJuego):
        c.fijar_meta_lista(lista, {"meta": "semana", "horas": 0})
    with pytest.raises(ErrorJuego):
        c.fijar_meta_lista(lista, {"meta": "todo", "fecha": (HOY - timedelta(days=1)).isoformat()})


def test_sesion_con_pendiente_suma_tiempo_a_su_lista_y_meta_semanal():
    c, reloj = nuevo()
    lista = c.crear_lista("Inglés")[-1]["id"]
    c.fijar_meta_lista(lista, {"meta": "semana", "horas": 1})
    tarea = c.agregar_tarea(lista, "Unidad 3", 30)[-1]["tareas"][0]["id"]
    c.iniciar_tarea(tarea, minutos=30)
    r = estudiar(c, reloj, 30)
    assert r["minutos_libres"] == 0
    avance = r["avance_listas"][0]
    assert avance["lista"] == "Inglés" and avance["minutos"] == 30
    assert avance["meta_antes"]["porcentaje"] == 0 and avance["meta"]["porcentaje"] == 50
    l = next(x for x in c.listas_tareas() if x["id"] == lista)
    assert l["minutos"] == 30 and l["meta_info"]["actual"] == 0.5


def test_meta_semanal_se_reinicia_cada_lunes_y_cuenta_semanas_seguidas():
    c, reloj = nuevo()  # HOY es lunes
    lista = c.crear_lista("Escuela")[-1]["id"]
    c.fijar_meta_lista(lista, {"meta": "semana", "horas": 1, "fecha": "2030-01-01"})
    tarea = c.agregar_tarea(lista, "Tarea", 60)[-1]["tareas"][0]["id"]

    def meta():
        return next(x for x in c.listas_tareas() if x["id"] == lista)["meta_info"]

    assert meta()["fecha"] is None and meta()["semanas_seguidas"] == 0
    c.iniciar_tarea(tarea, minutos=60)
    estudiar(c, reloj, 60)
    m = meta()
    assert m["actual"] == 1 and m["ritmo"]["estado"] == "lograda" and m["semanas_seguidas"] == 1
    c.fecha_prueba.dia += timedelta(days=7)  # lunes siguiente: se vacía, la racha sigue
    m = meta()
    assert m["actual"] == 0 and m["semanas_seguidas"] == 1 and m["ritmo"]["estado"] != "lograda"
    c.fecha_prueba.dia += timedelta(days=7)  # una semana sin cumplir rompe la racha
    assert meta()["semanas_seguidas"] == 0
    with pytest.raises(ErrorJuego):
        c.fijar_meta_lista(lista, {"meta": "semana", "horas": 500})
    with pytest.raises(ErrorJuego):
        c.fijar_meta_lista(lista, {"meta": "horas", "horas": 5})


def test_sesion_libre_se_anota_despues_una_sola_vez():
    c, reloj = nuevo()
    lista = c.crear_lista("Guitarra")[-1]["id"]
    tarea = c.agregar_tarea(lista, "Escalas", 20)[-1]["tareas"][0]["id"]
    c.iniciar("", 20)
    r = estudiar(c, reloj, 20)
    assert r["minutos_libres"] == 20 and r["avance_listas"] == []
    r = c.asignar_sesion(tarea)
    assert r["minutos_libres"] == 0 and r["avance_listas"][0]["minutos"] == 20
    l = next(x for x in c.listas_tareas() if x["id"] == lista)
    assert l["minutos"] == 20 and round(l["tareas"][0]["minutos_estudiados"]) == 20
    with pytest.raises(ErrorJuego):
        c.asignar_sesion(tarea)


def test_empezar_pendiente_con_tus_minutos():
    c, _ = nuevo()
    lista = c.listas_tareas()[0]["id"]
    tarea = c.agregar_tarea(lista, "Leer", 90)[0]["tareas"][0]["id"]
    c.iniciar_tarea(tarea, minutos=15)
    assert c.estado_publico()["minutos_planeados"] == 15


def test_metricas_de_planear():
    c, reloj = nuevo()
    lista = c.crear_lista("Inglés")[-1]["id"]
    c.fijar_meta_lista(lista, {"meta": "semana", "horas": 2})
    tarea = c.agregar_tarea(lista, "Unidad 3", 30)[-1]["tareas"][0]["id"]
    c.iniciar_tarea(tarea, minutos=30)
    estudiar(c, reloj, 30)
    c.iniciar("", 20)
    estudiar(c, reloj, 20)
    c.crear_habito({"nombre": "Leer"})
    m = c.metricas_planear()
    assert m["tiempo_por_lista"][0] == {"nombre": "Inglés", "minutos": 30, "minutos_semana": 30}
    assert m["minutos_total"] == 50 and m["minutos_ligados"] == 30
    assert m["top_pendientes"][0]["texto"] == "Unidad 3"
    assert m["metas"][0]["lista"] == "Inglés" and m["metas"][0]["porcentaje"] == 25
    assert len(m["pendientes_por_semana"]) == 8 and m["habitos"][0]["nombre"] == "Leer"
