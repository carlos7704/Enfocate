"""Pantalla final: datos que te comparan contigo mismo (sin revelar los strikes secretos)."""

from test_controlador import avanzar, crear
from test_pomodoro import pomodoro


def test_primera_sesion_no_tiene_con_que_compararse():
    c, reloj = crear()
    c.iniciar("Leer", 20)
    avanzar(c, reloj, 20 * 60, paso=5)
    r = c.cerrar(True)
    assert r["comparacion"] == {"sesiones": 0, "promedio_s": None, "record_anterior_s": None, "es_record": False}
    assert r["segundos_enfocados_hoy"] == r["segundos_enfocados"] == 20 * 60
    assert r["segundos_mejor_tramo"] == 20 * 60
    assert r["distractor"] is None
    assert "limite" not in str(r) and "contador" not in str(r)


def test_record_promedio_y_distractor():
    c, reloj = crear(limite=(9, 9))
    c.iniciar("Uno", 20)
    avanzar(c, reloj, 20 * 60, paso=5)
    c.cerrar(True)

    c.iniciar("Dos", 30)
    avanzar(c, reloj, 10 * 60, paso=5)
    avanzar(c, reloj, 30, {"celular_en_mano"}, paso=5)  # una distracción a la mitad
    avanzar(c, reloj, 20 * 60, paso=5)
    r = c.cerrar(True)
    assert r["comparacion"]["sesiones"] == 1
    assert r["comparacion"]["promedio_s"] == 20 * 60
    assert r["comparacion"]["es_record"] is True
    assert r["distractor"]["motivo"] == "celular_en_mano" and r["distractor"]["veces"] >= 1
    assert r["segundos_mejor_tramo"] < r["segundos_enfocados"]
    assert r["segundos_enfocados_hoy"] == 20 * 60 + r["segundos_enfocados"]


def test_tomates_limpios_y_con_strike():
    c, reloj = crear(limite=(9, 9))
    pomodoro(c, enfoque=15, corto=1, auto_pomodoros=True)
    c.iniciar("Mate", pomodoros=2)
    avanzar(c, reloj, 15 * 60, paso=5)
    avanzar(c, reloj, 60, paso=5)  # descanso
    avanzar(c, reloj, 60, {"celular_en_mano"}, paso=5)
    avanzar(c, reloj, 15 * 60, paso=5)
    r = c.cerrar(True)
    assert r["tomates"] == [True, False]
