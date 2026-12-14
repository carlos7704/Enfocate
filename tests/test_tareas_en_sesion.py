"""Pendientes dentro de la sesión: el tiempo no tacha por ti, «Terminé la tarea»,
seguir con otro pendiente y retomar con lo que falta."""

import pytest

from enfocate.servicio.controlador import ErrorJuego
from test_controlador import avanzar, crear
from test_pomodoro import pomodoro


def tarea(c, texto="Leer", minutos=25, pasos=""):
    lista = c.listas_tareas()[0]["id"]
    listas = c.agregar_tarea(lista, texto, minutos, pasos=pasos)
    return next(t for t in listas[0]["tareas"] if t["texto"] == texto)["id"]


def la(c, tid):
    return next(t for lista in c.listas_tareas() for t in lista["tareas"] if t["id"] == tid)


def bono_mision(resumen):
    return any(d["motivo"] == "bono_mision" for d in resumen["desglose"])


def test_me_falta_deja_la_tarea_pendiente_con_sus_tomates_y_sin_bono_de_mision():
    c, reloj = crear()
    pomodoro(c, auto_pomodoros=True)
    tid = tarea(c, minutos=50)
    c.iniciar_tarea(tid, pomodoro=True)
    avanzar(c, reloj, 2 * 25 * 60 + 5 * 60)
    assert c.fase == "por_cerrar"
    resumen = c.cerrar(False)
    assert not bono_mision(resumen) and resumen["tarea_completada"] is None
    t = la(c, tid)
    assert not t["hecha"] and t["tomates"] == 2


def test_con_todos_los_pasos_hechos_se_tacha_sola():
    c, reloj = crear()
    pomodoro(c, enfoque=1, auto_pomodoros=True)
    tid = tarea(c, minutos=2, pasos="Uno\nDos")
    c.iniciar_tarea(tid, pomodoro=True)
    for p in c.db.pasos(tid):
        c.editar_paso(p["id"], {"hecho": True})
    avanzar(c, reloj, 2 * 60 + 5 * 60)
    assert c.fase == "inicio" and la(c, tid)["hecha"]
    # Con el ajuste apagado, siempre se pregunta.
    c2, reloj2 = crear()
    pomodoro(c2, enfoque=1, auto_pomodoros=True)
    c2.reglas["pomodoro"]["tachar_tareas_solas"] = False
    tid2 = tarea(c2, minutos=1, pasos="Uno")
    c2.iniciar_tarea(tid2, pomodoro=True)
    c2.editar_paso(c2.db.pasos(tid2)[0]["id"], {"hecho": True})
    avanzar(c2, reloj2, 60)
    assert c2.fase == "por_cerrar"


def test_sesion_normal_con_pasos_incompletos_pregunta():
    c, reloj = crear()
    tid = tarea(c, minutos=15, pasos="Uno\nDos")
    c.iniciar_tarea(tid)
    c.editar_paso(c.db.pasos(tid)[0]["id"], {"hecho": True})
    avanzar(c, reloj, 15 * 60)
    assert c.fase == "por_cerrar"


def test_termine_la_tarea_y_sigo_con_la_siguiente_en_la_misma_sesion():
    c, reloj = crear()
    a = tarea(c, "Leer", 25)
    b = tarea(c, "Resumir", 25)
    c.iniciar_tarea(a)
    avanzar(c, reloj, 10 * 60)
    e = c.terminar_tarea()
    assert e["tarea"] is None and e["tareas_hechas"] == ["Leer"] and e["fase"] == "activa"
    assert la(c, a)["hecha"] and la(c, a)["minutos_estudiados"] == pytest.approx(10)
    with pytest.raises(ErrorJuego):
        c.terminar_tarea()  # ya no hay pendiente en curso
    with pytest.raises(ErrorJuego):
        c.cambiar_tarea(a)  # ya está hecha
    e = c.cambiar_tarea(b)
    assert e["mision"] == "Resumir" and e["tarea"]["id"] == b
    with pytest.raises(ErrorJuego):
        c.cambiar_tarea(a)  # primero termina la que llevas
    avanzar(c, reloj, 15 * 60)
    assert c.fase == "por_cerrar"
    resumen = c.cerrar(False)  # la segunda no la terminé
    # Ya tachaste una: la sesión cuenta como misión cumplida (bono una sola vez).
    assert resumen["tareas_completadas"] == ["Leer"] and resumen["mision_cumplida"]
    assert [d["motivo"] for d in resumen["desglose"]].count("bono_mision") == 1
    t = la(c, b)
    assert not t["hecha"] and t["minutos_estudiados"] == pytest.approx(15)


def test_termine_y_sigo_sin_tarea_cierra_sin_preguntar():
    c, reloj = crear()
    a = tarea(c, "Leer", 25)
    c.iniciar_tarea(a)
    avanzar(c, reloj, 5 * 60)
    c.terminar_tarea()
    assert c.estado_publico()["mision"] == "(estudio libre)"
    avanzar(c, reloj, 20 * 60)
    assert c.fase == "inicio"
    assert bono_mision(c.ultimo_resumen) and c.ultimo_resumen["tareas_completadas"] == ["Leer"]


def test_terminar_antes_tras_tachar_conserva_el_bono_de_mision():
    c, reloj = crear()
    a = tarea(c, "Ensayo", 50)
    c.iniciar_tarea(a)
    avanzar(c, reloj, 22 * 60)
    c.terminar_tarea()
    resumen = c.terminar()  # «Terminar aquí»: no pregunta, ya sabe que la cumpliste
    assert c.fase == "inicio" and resumen["resultado"] == "antes"
    motivos = [d["motivo"] for d in resumen["desglose"]]
    assert "bono_mision" in motivos and "bono_duracion" not in motivos


def test_terminar_antes_sin_tachar_sigue_sin_bonos():
    c, reloj = crear()
    a = tarea(c, "Ensayo", 50)
    c.iniciar_tarea(a)
    avanzar(c, reloj, 22 * 60)
    c.terminar()
    assert c.fase == "por_cerrar"
    assert not bono_mision(c.cerrar(True))


def test_retomar_una_tarea_a_medias_usa_lo_que_falta():
    c, reloj = crear()
    pomodoro(c, auto_pomodoros=True)
    tid = tarea(c, minutos=90)  # 4 pomodoros
    assert la(c, tid)["tomates_faltan"] == 4
    c.iniciar_tarea(tid, pomodoro=True)
    avanzar(c, reloj, 2 * 25 * 60 + 5 * 60)
    c.terminar()
    c.cerrar(False)
    assert la(c, tid)["tomates"] == 2 and la(c, tid)["tomates_faltan"] == 2
    c.iniciar_tarea(tid, pomodoro=True)
    assert c.estado_publico()["pomodoro"]["bloques"] == 2
    assert not c.estado_publico()["tarea"]["excedida"]


def test_retomar_en_normal_usa_los_minutos_que_faltan_con_un_minimo():
    c, reloj = crear()
    tid = tarea(c, minutos=50)
    c.iniciar_tarea(tid)
    avanzar(c, reloj, 30 * 60)
    c.terminar()
    c.cerrar(False)
    assert la(c, tid)["minutos_faltan"] == 20
    c.iniciar_tarea(tid)
    assert c.estado_publico()["minutos_planeados"] == 20
    avanzar(c, reloj, 15 * 60)
    c.terminar()
    c.cerrar(False)
    # Faltan 5: se redondea al mínimo (15).
    assert la(c, tid)["minutos_faltan"] == 15
    c.iniciar_tarea(tid)
    assert c.estado_publico()["minutos_planeados"] == 15
    assert not c.estado_publico()["tarea"]["excedida"]
    avanzar(c, reloj, 15 * 60)
    c.cerrar(False)
    # Ya te pasaste de lo estimado: otra ronda mínima y la sesión lo avisa.
    assert la(c, tid)["minutos_faltan"] == 15
    c.iniciar_tarea(tid)
    assert c.estado_publico()["tarea"]["excedida"]
