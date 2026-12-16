import random
from datetime import date, datetime, timedelta

import pytest

from enfocate.config import cargar
from enfocate.db.base import BaseDatos
from enfocate.servicio import metas as cuentas
from enfocate.servicio.controlador import Controlador, ErrorJuego

HOY = date(2026, 12, 7)


class Fecha:
    def __init__(self, dia: date):
        self.dia = datetime.combine(dia, datetime.min.time()).replace(hour=12)

    def __call__(self):
        return self.dia

    def avanzar(self, dias: int = 1):
        self.dia += timedelta(days=dias)


def nuevo():
    fecha = Fecha(HOY)
    c = Controlador(cargar("reglas"), cargar("economia"), BaseDatos(":memory:"), rng=random.Random(1), ahora_dt=fecha)
    return c, fecha


def sesion(c, dia: datetime, minutos: float):
    momento = dia.isoformat(timespec="seconds")
    c.db._ejecutar(
        "INSERT INTO sesiones (inicio, fin, mision, minutos_planeados, modo, resultado, segundos_enfocados) "
        "VALUES (?, ?, 'x', ?, 'completo', 'completa', ?)",
        (momento, momento, minutos, minutos * 60),
    )


def test_ritmo_al_dia_atrasada_y_adelantada():
    inicio, limite = HOY, HOY + timedelta(days=9)  # 10 días para 10 horas
    hoy = HOY + timedelta(days=5)  # ya pasaron 5 días: se esperan 5 h
    assert cuentas.ritmo(5, 10, inicio, limite, hoy)["estado"] == "al_dia"
    atrasada = cuentas.ritmo(2, 10, inicio, limite, hoy)
    assert atrasada["estado"] == "atrasada" and atrasada["por_dia"] == pytest.approx(8 / 5)
    assert cuentas.ritmo(8, 10, inicio, limite, hoy)["estado"] == "adelantada"
    assert cuentas.ritmo(10, 10, inicio, limite, hoy)["estado"] == "lograda"
    assert cuentas.ritmo(3, 10, inicio, None, hoy)["estado"] == "sin_fecha"
    assert cuentas.ritmo(3, 10, inicio, limite, limite + timedelta(days=1))["estado"] == "vencida"
    # El primer día no se te exige nada todavía.
    assert cuentas.ritmo(0, 10, inicio, limite, inicio)["estado"] == "al_dia"


def test_meta_de_horas_cuenta_tus_sesiones_desde_que_la_creas():
    c, fecha = nuevo()
    sesion(c, fecha() - timedelta(days=1), 120)  # antes de crearla: no cuenta
    r = c.crear_meta({"nombre": "Estudiar para el final", "tipo": "horas", "objetivo": 3, "fecha_limite": (HOY + timedelta(days=6)).isoformat()})
    m = r["metas"][0]
    assert m["actual"] == 0 and m["objetivo"] == 3 and m["unidad"] == "h"
    sesion(c, fecha(), 90)
    m = c.metas()["metas"][0]
    assert m["actual"] == 1.5 and m["porcentaje"] == 50
    assert m["ritmo"]["por_dia"] == pytest.approx(1.5 / 7)
    with pytest.raises(ErrorJuego):
        c.avanzar_meta(m["id"], sumar=1)  # avanza sola


def test_meta_de_proyecto_sigue_su_lista_y_da_logro():
    c, _ = nuevo()
    lista = c.crear_lista("Videojuego")[-1]["id"]
    for texto in ("Idea", "Prototipo"):
        c.agregar_tarea(lista, texto, 25)
    r = c.crear_meta({"nombre": "Terminar mi videojuego", "tipo": "proyecto", "lista_id": lista})
    m = r["metas"][0]
    assert (m["actual"], m["objetivo"], m["lista"]) == (0, 2, "Videojuego")
    assert c._estadisticas()["metas_logradas"] == 0
    for t in c.listas_tareas()[-1]["tareas"]:
        c.editar_tarea(t["id"], {"hecha": True})
    m = c.metas()["metas"][0]
    assert m["lograda"] == HOY.isoformat() and m["ritmo"]["estado"] == "lograda"
    assert c._estadisticas()["metas_logradas"] == 1
    # Si agregas otra tarea, la meta ya lograda no se pierde.
    c.agregar_tarea(lista, "Extra", 25)
    assert c.metas()["metas"][0]["lograda"]
    with pytest.raises(ErrorJuego):
        c.crear_meta({"nombre": "x", "tipo": "proyecto", "lista_id": 999})


def test_meta_de_habito_cuenta_dias_cumplidos():
    c, fecha = nuevo()
    h = c.crear_habito({"nombre": "Leer"})["habitos"][0]
    m = c.crear_meta({"nombre": "Leer 3 días", "tipo": "habito", "habito_id": h["id"], "objetivo": 3})["metas"][0]
    assert m["habito"] == "Leer" and m["unidad"] == "días"
    for _ in range(3):
        c.marcar_habito(h["id"], None)
        fecha.avanzar()
    m = c.metas()["metas"][0]
    assert m["actual"] == 3 and m["lograda"]
    # No es comprobable: no cuenta para el logro.
    assert c._estadisticas()["metas_logradas"] == 0


def test_meta_a_mano_suma_resta_y_se_puede_deslograr():
    c, _ = nuevo()
    m = c.crear_meta({"nombre": "Ahorrar", "tipo": "manual", "objetivo": 500, "unidad": "pesos"})["metas"][0]
    r = c.avanzar_meta(m["id"], sumar=200)
    assert r["metas"][0]["actual"] == 200 and r["metas"][0]["porcentaje"] == 40
    r = c.avanzar_meta(m["id"], valor=500)
    assert r["metas"][0]["lograda"]
    r = c.avanzar_meta(m["id"], sumar=-100)
    assert not r["metas"][0]["lograda"]
    with pytest.raises(ErrorJuego):
        c.avanzar_meta(m["id"], sumar=-1000)


def test_validaciones_editar_y_borrar():
    c, _ = nuevo()
    with pytest.raises(ErrorJuego):
        c.crear_meta({"nombre": "x", "tipo": "otra"})
    with pytest.raises(ErrorJuego):
        c.crear_meta({"nombre": "x", "tipo": "horas"})  # falta a cuánto
    with pytest.raises(ErrorJuego):
        c.crear_meta({"nombre": "x", "tipo": "horas", "objetivo": 5, "fecha_limite": (HOY - timedelta(days=1)).isoformat()})
    m = c.crear_meta({"nombre": "x", "tipo": "horas", "objetivo": 5})["metas"][0]
    r = c.editar_meta(m["id"], {"nombre": "Horas de inglés", "objetivo": 8, "fecha_limite": (HOY + timedelta(days=30)).isoformat()})
    assert r["metas"][0]["nombre"] == "Horas de inglés" and r["metas"][0]["objetivo"] == 8
    r = c.borrar_meta(m["id"])
    assert r["metas"] == [] and r["activas"] == 0
