"""Modo Pomodoro: bloques de enfoque, descansos sin vigilancia y auto-inicio configurable."""

import pytest

from enfocate.servicio.controlador import ErrorJuego
from test_controlador import avanzar, crear, tipos


def pomodoro(c, enfoque=25, corto=5, largo=15, cada=4, auto_descansos=True, auto_pomodoros=False):
    c.reglas["pomodoro"].update(
        minutos_enfoque=enfoque,
        minutos_descanso_corto=corto,
        minutos_descanso_largo=largo,
        descanso_largo_cada=cada,
        auto_iniciar_descansos=auto_descansos,
        auto_iniciar_pomodoros=auto_pomodoros,
    )


def test_bloque_descanso_y_vuelta_sola():
    c, reloj = crear()
    pomodoro(c, auto_pomodoros=True)
    c.iniciar("Mate", pomodoros=2)
    e = c.estado_publico()
    assert e["minutos_planeados"] == 50 and e["pomodoro"]["bloque"] == 1 and e["pausas_restantes"] == 1
    avanzar(c, reloj, 25 * 60)
    assert c.fase == "descanso"
    assert c.estado_publico()["pomodoro"]["bloque"] == 2
    activos = c.sesion.segundos_activos()
    avanzar(c, reloj, 5 * 60)
    assert c.sesion.segundos_activos() == activos  # el descanso no cuenta como estudio
    assert c.fase == "activa"
    avanzar(c, reloj, 25 * 60)
    assert c.fase == "por_cerrar"
    resumen = c.cerrar(True)
    assert resumen["pomodoros"] == {"hechos": 2, "bloques": 2, "limpios": 2}
    motivos = {d["motivo"]: d["monedas"] for d in resumen["desglose"]}
    assert motivos["tomate_limpio"] == 6
    assert motivos["tiempo"] >= 50


def test_en_el_descanso_no_hay_strikes_ni_monedas():
    c, reloj = crear(limite=(1, 1))
    pomodoro(c, enfoque=1, corto=10)
    c.iniciar("", pomodoros=2)
    avanzar(c, reloj, 60)
    assert c.fase == "descanso"
    monedas = c.estado_publico()["monedas_sesion"]
    avanzar(c, reloj, 5 * 60, activas={"celular_en_mano"})
    assert c.sesion.strikes == 0 and "screamer" not in tipos(c)
    assert c.estado_publico()["monedas_sesion"] == monedas


def test_descanso_largo_cada_n_bloques():
    c, reloj = crear()
    pomodoro(c, enfoque=1, corto=1, largo=3, cada=2, auto_pomodoros=True)
    c.iniciar("", pomodoros=3)
    avanzar(c, reloj, 60)
    assert not c.estado_publico()["pomodoro"]["descanso_largo"]
    avanzar(c, reloj, 60 + 60)  # descanso corto + segundo bloque
    p = c.estado_publico()["pomodoro"]
    assert c.fase == "descanso" and p["descanso_largo"] and p["segundos_descanso"] == 180


def test_esperar_clic_para_descanso_y_para_volver():
    c, reloj = crear()
    pomodoro(c, enfoque=1, corto=1, auto_descansos=False, auto_pomodoros=False)
    c.iniciar("", pomodoros=2)
    avanzar(c, reloj, 60)
    assert c.fase == "espera" and c.estado_publico()["pomodoro"]["espera"] == "descanso"
    c.continuar()
    assert c.fase == "descanso"
    avanzar(c, reloj, 60)
    assert c.fase == "espera" and c.estado_publico()["pomodoro"]["espera"] == "enfoque"
    c.continuar()
    assert c.fase == "activa"


def test_una_pausa_por_bloque_y_saltar_descanso():
    c, reloj = crear()
    pomodoro(c, enfoque=1)
    c.iniciar("", pomodoros=2)
    assert c.estado_publico()["pausas_restantes"] == 1
    c.pausar()
    avanzar(c, reloj, 30)
    assert c.fase == "pausada" and c.estado_publico()["pomodoro"]["segundos_bloque_restantes"] == 60  # el reloj se queda quieto
    c.reanudar()
    with pytest.raises(ErrorJuego, match="pausa de este bloque"):
        c.pausar()
    avanzar(c, reloj, 60)  # la pausa no se comió el bloque: termina tras 60 s activos
    assert c.fase == "descanso"
    c.continuar()
    assert c.fase == "activa" and c.estado_publico()["pausas_restantes"] == 1  # bloque nuevo, pausa nueva
    c.pausar()
    c.reanudar()
    avanzar(c, reloj, 60)
    assert c.fase == "por_cerrar"  # era el último bloque


def test_esperar_demasiado_termina_la_sesion():
    c, reloj = crear()
    pomodoro(c, enfoque=12, auto_descansos=False)
    c.iniciar("", pomodoros=2)
    avanzar(c, reloj, 12 * 60)
    assert c.fase == "espera"
    avanzar(c, reloj, c.reglas["pomodoro"]["minutos_maximos_esperando"] * 60 + 1)
    assert c.fase == "por_cerrar"  # 12 min enfocados: conserva lo ganado como "terminar antes"


def test_strike_quita_el_tomate_limpio_de_ese_bloque():
    c, reloj = crear(limite=(5, 5))
    pomodoro(c, enfoque=15, auto_pomodoros=True)
    c.reglas["enfriamiento_tras_strike_s"] = 5
    c.iniciar("", pomodoros=2)
    avanzar(c, reloj, 30, activas={"celular_en_mano"})
    avanzar(c, reloj, 15 * 60 - 30)
    avanzar(c, reloj, 5 * 60 + 15 * 60)
    resumen = c.cerrar(False)
    assert resumen["pomodoros"]["limpios"] == 1


def test_tarea_en_pomodoro_se_convierte_en_bloques_y_pregunta_al_final():
    c, reloj = crear()
    pomodoro(c, enfoque=1, auto_pomodoros=True)
    lista = c.listas_tareas()[0]["id"]
    tid = c.agregar_tarea(lista, "Leer", 3)[0]["tareas"][0]["id"]
    c.iniciar_tarea(tid, pomodoro=True)
    assert c.estado_publico()["pomodoro"]["bloques"] == 3
    avanzar(c, reloj, 3 * 60 + 2 * 5 * 60)
    # Que se acabe el tiempo no significa que la terminaste: se pregunta.
    assert c.fase == "por_cerrar"
    assert not c.listas_tareas()[0]["tareas"][0]["hecha"]
    resumen = c.cerrar(True)
    assert resumen["tarea_completada"] == "Leer"
    assert c.listas_tareas()[0]["tareas"][0]["hecha"]


def test_pomodoros_fuera_de_rango():
    c, _ = crear()
    with pytest.raises(ErrorJuego):
        c.iniciar("", pomodoros=0)
    with pytest.raises(ErrorJuego):
        c.iniciar("", pomodoros=99)
    assert c.pomodoros_para(60) == 3 and c.pomodoros_para(50) == 2


def test_ajustes_del_pomodoro_se_guardan():
    c, _ = crear()
    a = c.guardar_ajustes({"pomodoro_enfoque": 60, "pomodoro_descanso_corto": 15, "auto_iniciar_pomodoros": True})
    assert a["valores"]["pomodoro_enfoque"] == 60
    assert c.reglas["pomodoro"]["minutos_descanso_corto"] == 15
    with pytest.raises(ErrorJuego):
        c.guardar_ajustes({"pomodoro_enfoque": 0})
