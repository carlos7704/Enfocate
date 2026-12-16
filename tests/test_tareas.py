import random

from enfocate.config import cargar
from enfocate.db.base import BaseDatos
from enfocate.servicio.controlador import Controlador, ErrorJuego

import pytest


class Reloj:
    def __init__(self):
        self.t = 0.0

    def __call__(self):
        return self.t


def nuevo():
    reglas = cargar("reglas")
    reglas["modo_experimento"]["modo"] = "completo"
    reloj = Reloj()
    c = Controlador(reglas, cargar("economia"), BaseDatos(":memory:"), rng=random.Random(1), reloj=reloj)
    return c, reloj


def test_lista_por_defecto_y_agregar():
    c, _ = nuevo()
    listas = c.listas_tareas()
    assert [l["nombre"] for l in listas] == ["Mis pendientes"]
    lista = listas[0]["id"]
    listas = c.agregar_tarea(lista, "  Leer capítulo 3 ", 30)
    t = listas[0]["tareas"][0]
    assert t["texto"] == "Leer capítulo 3" and t["minutos"] == 30 and t["hecha"] is False
    with pytest.raises(ErrorJuego):
        c.agregar_tarea(lista, "   ", 30)
    with pytest.raises(ErrorJuego):
        c.agregar_tarea(lista, "algo", 0)


def test_mover_editar_y_borrar():
    c, _ = nuevo()
    lista = c.listas_tareas()[0]["id"]
    c.agregar_tarea(lista, "a", 10)
    listas = c.agregar_tarea(lista, "b", 10)
    b = listas[0]["tareas"][1]["id"]
    listas = c.mover_tarea(b, -1)
    assert [t["texto"] for t in listas[0]["tareas"]] == ["b", "a"]
    listas = c.editar_tarea(b, {"hecha": True, "minutos": 45})
    # Con "hechas al final" encendido, la tachada baja al final de la lista.
    assert [t["texto"] for t in listas[0]["tareas"]] == ["a", "b"]
    assert listas[0]["tareas"][1]["hecha"] and listas[0]["tareas"][1]["minutos"] == 45
    listas = c.borrar_hechas(lista)
    assert [t["texto"] for t in listas[0]["tareas"]] == ["a"]
    otra = c.crear_lista("Escuela")[-1]["id"]
    c.agregar_tarea(otra, "x", 5)
    listas = c.borrar_lista(otra)
    assert len(listas) == 1


def test_iniciar_tarea_y_tacharla_al_cumplir():
    c, reloj = nuevo()
    lista = c.listas_tareas()[0]["id"]
    tid = c.agregar_tarea(lista, "Resolver 3 ejercicios", 1)[0]["tareas"][0]["id"]
    c.iniciar_tarea(tid)
    assert c.fase == "activa" and c.estado_publico()["mision"] == "Resolver 3 ejercicios"
    with pytest.raises(ErrorJuego):
        c.borrar_tarea(tid)
    for _ in range(70):
        reloj.t += 1
        c.tick(set())
    assert c.fase == "por_cerrar"
    resumen = c.cerrar(True)
    assert resumen["tarea_completada"] == "Resolver 3 ejercicios"
    t = c.listas_tareas()[0]["tareas"][0]
    assert t["hecha"] and t["sesiones"] == 1 and t["minutos_estudiados"] >= 1
    with pytest.raises(ErrorJuego):
        c.iniciar_tarea(tid)


# --- Pasos, "Hoy", fechas límite, repetición y tomates por tarea --------------

from datetime import datetime, timedelta


class Fecha:
    """Reloj de calendario que la prueba puede adelantar."""

    def __init__(self, inicio=datetime(2026, 12, 14, 10, 0)):  # lunes
        self.ahora = inicio

    def __call__(self):
        return self.ahora


def con_fecha():
    reglas = cargar("reglas")
    reglas["modo_experimento"]["modo"] = "completo"
    reloj, fecha = Reloj(), Fecha()
    c = Controlador(
        reglas, cargar("economia"), BaseDatos(":memory:"), rng=random.Random(1), reloj=reloj, ahora_dt=fecha
    )
    lista = c.listas_tareas()[0]["id"]
    return c, reloj, fecha, lista


def la_tarea(c):
    return c.listas_tareas()[0]["tareas"][0]


def test_pasos_se_agregan_por_lineas_y_se_tachan():
    c, _, _, lista = con_fecha()
    tid = c.agregar_tarea(lista, "Física", 25)[0]["tareas"][0]["id"]
    c.agregar_pasos(tid, "Abrir el libro\n- Leer pág. 40\n\n• Hacer el ejercicio 1")
    pasos = la_tarea(c)["pasos"]
    assert [p["texto"] for p in pasos] == ["Abrir el libro", "Leer pág. 40", "Hacer el ejercicio 1"]
    c.editar_paso(pasos[0]["id"], {"hecho": True})
    assert [p["hecho"] for p in la_tarea(c)["pasos"]] == [True, False, False]
    c.borrar_paso(pasos[2]["id"])
    assert len(la_tarea(c)["pasos"]) == 2
    with pytest.raises(ErrorJuego):
        c.agregar_pasos(tid, "   ")
    with pytest.raises(ErrorJuego):
        c.agregar_pasos(tid, "\n".join(f"paso {i}" for i in range(40)))
    c.borrar_tarea(tid)
    assert c.db.pasos(tid) == []


def test_la_sesion_muestra_el_paso_en_que_vas():
    c, _, _, lista = con_fecha()
    tid = c.agregar_tarea(lista, "Física", 25)[0]["tareas"][0]["id"]
    c.agregar_pasos(tid, "Abrir el libro\nLeer pág. 40")
    c.iniciar_tarea(tid)
    p = c.estado_publico()["pasos"]
    assert p["actual"]["texto"] == "Abrir el libro" and p["hechos"] == 0 and p["total"] == 2
    c.editar_paso(p["actual"]["id"], {"hecho": True})
    assert c.estado_publico()["pasos"]["actual"]["texto"] == "Leer pág. 40"


def test_hoy_se_vacia_al_dia_siguiente_y_se_sugiere():
    c, _, fecha, lista = con_fecha()
    tid = c.agregar_tarea(lista, "Física", 25)[0]["tareas"][0]["id"]
    c.editar_tarea(tid, {"hoy": True})
    t = la_tarea(c)
    assert t["en_hoy"] and t["sugerida"] is None
    fecha.ahora += timedelta(days=1)
    t = la_tarea(c)
    assert not t["en_hoy"] and t["sugerida"] == "quedó pendiente"
    c.editar_tarea(tid, {"hoy": False})
    assert la_tarea(c)["sugerida"] is None


def test_fecha_limite_cuenta_dias_y_avisa():
    c, _, fecha, lista = con_fecha()
    tid = c.agregar_tarea(lista, "Examen de mate", 50)[0]["tareas"][0]["id"]
    c.editar_tarea(tid, {"fecha_limite": "2026-12-18"})
    assert la_tarea(c)["dias_para_limite"] == 4 and la_tarea(c)["sugerida"] is None
    fecha.ahora = datetime(2026, 12, 17, 9, 0)
    assert la_tarea(c)["sugerida"] == "vence mañana"
    fecha.ahora = datetime(2026, 12, 19, 9, 0)
    assert la_tarea(c)["sugerida"] == "vencida" and la_tarea(c)["dias_para_limite"] == -1
    with pytest.raises(ErrorJuego):
        c.editar_tarea(tid, {"fecha_limite": "mañana"})
    c.editar_tarea(tid, {"fecha_limite": None})
    assert la_tarea(c)["dias_para_limite"] is None


def test_tarea_diaria_vuelve_al_otro_dia_con_pasos_limpios():
    c, _, fecha, lista = con_fecha()
    tid = c.agregar_tarea(lista, "Vocabulario", 15)[0]["tareas"][0]["id"]
    c.agregar_pasos(tid, "10 palabras")
    c.editar_tarea(tid, {"repetir": "diario"})
    c.editar_paso(la_tarea(c)["pasos"][0]["id"], {"hecho": True})
    c.editar_tarea(tid, {"hecha": True})
    assert la_tarea(c)["hecha"]  # mismo día: sigue hecha
    fecha.ahora += timedelta(days=1)
    t = la_tarea(c)
    assert not t["hecha"] and t["en_hoy"] and not t["pasos"][0]["hecho"]
    with pytest.raises(ErrorJuego):
        c.editar_tarea(tid, {"repetir": "cada hora"})


def test_laborables_esperan_al_lunes_y_semanal_mueve_la_fecha():
    c, _, fecha, lista = con_fecha()
    fecha.ahora = datetime(2026, 12, 18, 18, 0)  # viernes
    tid = c.agregar_tarea(lista, "Repaso", 15)[0]["tareas"][0]["id"]
    c.editar_tarea(tid, {"repetir": "laborables", "hecha": True})
    fecha.ahora = datetime(2026, 12, 19, 10, 0)  # sábado
    assert la_tarea(c)["hecha"]
    fecha.ahora = datetime(2026, 12, 21, 10, 0)  # lunes
    assert not la_tarea(c)["hecha"]

    otra = c.agregar_tarea(lista, "Entregar reporte", 25)[0]["tareas"][-1]["id"]
    c.editar_tarea(otra, {"repetir": "semanal", "fecha_limite": "2026-12-25", "hecha": True})
    fecha.ahora = datetime(2026, 12, 27, 10, 0)
    t = next(t for t in c.listas_tareas()[0]["tareas"] if t["id"] == otra)
    assert t["hecha"]  # aún no pasa una semana desde que la hiciste
    fecha.ahora = datetime(2026, 12, 28, 10, 0)
    t = next(t for t in c.listas_tareas()[0]["tareas"] if t["id"] == otra)
    assert not t["hecha"] and t["fecha_limite"] == "2027-01-01"


def test_tomates_estimados_y_hechos():
    from test_pomodoro import pomodoro
    from test_controlador import avanzar

    c, reloj, _, lista = con_fecha()
    pomodoro(c, auto_pomodoros=True)
    tid = c.agregar_tarea(lista, "Física", 50)[0]["tareas"][0]["id"]
    t = la_tarea(c)
    assert t["tomates_estimados"] == 2 and t["tomates"] == 0
    c.iniciar_tarea(tid, pomodoro=True)
    avanzar(c, reloj, 25 * 60)
    assert c.fase == "descanso"
    c.terminar(forzar=True)  # terminar antes: el bloque hecho cuenta igual
    if c.fase == "por_cerrar":
        c.cerrar(False)
    assert la_tarea(c)["tomates"] == 1


def test_agregar_con_todas_las_opciones():
    c, _, _, lista = con_fecha()
    c.agregar_tarea(lista, "Examen", 50, hoy=True, fecha_limite="2026-12-20", repetir="semanal", pasos="Repasar tema 1\n- Tema 2")
    t = la_tarea(c)
    assert t["en_hoy"] and t["fecha_limite"] == "2026-12-20" and t["repetir"] == "semanal"
    assert [p["texto"] for p in t["pasos"]] == ["Repasar tema 1", "Tema 2"]
    # Si algo está mal no se crea nada a medias.
    with pytest.raises(ErrorJuego):
        c.agregar_tarea(lista, "Otra", 25, fecha_limite="nunca")
    with pytest.raises(ErrorJuego):
        c.agregar_tarea(lista, "Otra", 25, repetir="cada hora")
    assert len(c.listas_tareas()[0]["tareas"]) == 1


def test_notas_se_guardan_y_salen_en_la_sesion():
    c, _ = nuevo()
    lista = c.listas_tareas()[0]["id"]
    listas = c.agregar_tarea(lista, "Leer artículo", 25)
    tid = listas[0]["tareas"][0]["id"]
    listas = c.editar_tarea(tid, {"notas": "  Pág. 12-30 del PDF  "})
    assert listas[0]["tareas"][0]["notas"] == "Pág. 12-30 del PDF"
    with pytest.raises(ErrorJuego):
        c.editar_tarea(tid, {"notas": "x" * 2001})
    c.iniciar_tarea(tid)
    assert c.estado_publico()["tarea"]["notas"] == "Pág. 12-30 del PDF"


def test_arrastrar_ordena_y_cambia_de_lista():
    c, _ = nuevo()
    a = c.listas_tareas()[0]["id"]
    b = c.crear_lista("Hobbies")[-1]["id"]
    for texto in ("uno", "dos", "tres"):
        c.agregar_tarea(a, texto, 25)
    ids = {t["texto"]: t["id"] for t in c.listas_tareas()[0]["tareas"]}
    # "tres" antes de "uno"
    listas = c.colocar_tarea(ids["tres"], a, ids["uno"])
    assert [t["texto"] for t in listas[0]["tareas"]] == ["tres", "uno", "dos"]
    # "uno" a la otra lista (al final)
    listas = c.colocar_tarea(ids["uno"], b)
    assert [t["texto"] for t in listas[0]["tareas"]] == ["tres", "dos"]
    assert [t["texto"] for t in listas[1]["tareas"]] == ["uno"]
    # antes_de de otra lista se ignora: queda al final
    listas = c.colocar_tarea(ids["dos"], b, ids["tres"])
    assert [t["texto"] for t in listas[1]["tareas"]] == ["uno", "dos"]
    with pytest.raises(ErrorJuego):
        c.colocar_tarea(ids["dos"], 999)
    # Cambiar de lista desde el panel también la manda al final
    listas = c.editar_tarea(ids["tres"], {"lista_id": b})
    assert [t["texto"] for t in listas[1]["tareas"]] == ["uno", "dos", "tres"]
    with pytest.raises(ErrorJuego):
        c.editar_tarea(ids["tres"], {"lista_id": 999, "texto": "no cambia"})
    assert c.listas_tareas()[1]["tareas"][2]["texto"] == "tres"


def columnas(listas, i=0):
    return {c["nombre"]: c for c in listas[i]["columnas"]}


def test_cada_lista_trae_su_tablero():
    c, _ = nuevo()
    listas = c.listas_tareas()
    cols = listas[0]["columnas"]
    assert [x["nombre"] for x in cols] == ["Por hacer", "Haciendo", "Hecho"]
    assert [x["tipo"] for x in cols] == ["", "haciendo", "hecho"]
    assert cols[1]["limite"] == 2
    listas = c.crear_lista("Guitarra")
    assert [x["nombre"] for x in listas[1]["columnas"]] == ["Por hacer", "Haciendo", "Hecho"]


def test_mover_cartas_entre_columnas_tacha_y_respeta_el_limite():
    c, _ = nuevo()
    lista = c.listas_tareas()[0]["id"]
    for texto in ("a", "b", "c"):
        listas = c.agregar_tarea(lista, texto, 25)
    cols = columnas(listas)
    ids = {t["texto"]: t["id"] for t in listas[0]["tareas"]}
    assert all(t["columna"] == cols["Por hacer"]["id"] for t in listas[0]["tareas"])
    c.mover_a_columna(ids["a"], cols["Haciendo"]["id"])
    c.mover_a_columna(ids["b"], cols["Haciendo"]["id"])
    with pytest.raises(ErrorJuego):
        c.mover_a_columna(ids["c"], cols["Haciendo"]["id"])
    # Reordenar dentro de la columna llena sí se puede
    c.mover_a_columna(ids["b"], cols["Haciendo"]["id"], ids["a"])
    # Soltar en Hecho la tacha; regresarla la destacha
    listas = c.mover_a_columna(ids["a"], cols["Hecho"]["id"])
    a = next(t for t in listas[0]["tareas"] if t["id"] == ids["a"])
    assert a["hecha"] and a["columna"] == cols["Hecho"]["id"]
    listas = c.mover_a_columna(ids["a"], cols["Por hacer"]["id"])
    a = next(t for t in listas[0]["tareas"] if t["id"] == ids["a"])
    assert not a["hecha"] and a["columna"] == cols["Por hacer"]["id"]
    # Tachar con la casilla también la manda a Hecho y desmarcar la regresa a donde estaba
    listas = c.editar_tarea(ids["b"], {"hecha": True})
    assert next(t for t in listas[0]["tareas"] if t["id"] == ids["b"])["columna"] == cols["Hecho"]["id"]
    listas = c.editar_tarea(ids["b"], {"hecha": False})
    assert next(t for t in listas[0]["tareas"] if t["id"] == ids["b"])["columna"] == cols["Haciendo"]["id"]


def test_columnas_se_agregan_antes_de_hecho_y_se_editan():
    c, _ = nuevo()
    listas = c.listas_tareas()
    lista = listas[0]["id"]
    listas = c.agregar_columna(lista, "Repasar")
    assert [x["nombre"] for x in listas[0]["columnas"]] == ["Por hacer", "Haciendo", "Repasar", "Hecho"]
    cols = columnas(listas)
    listas = c.editar_columna(cols["Haciendo"]["id"], {"limite": 0, "nombre": "En curso"})
    cols = columnas(listas)
    assert cols["En curso"]["limite"] is None
    with pytest.raises(ErrorJuego):
        c.borrar_columna(cols["Hecho"]["id"])
    listas = c.agregar_tarea(lista, "x", 25)
    tid = listas[0]["tareas"][0]["id"]
    c.mover_a_columna(tid, cols["Repasar"]["id"])
    listas = c.borrar_columna(cols["Repasar"]["id"])
    assert listas[0]["tareas"][0]["columna"] == cols["Por hacer"]["id"]
    c.borrar_columna(cols["En curso"]["id"])
    with pytest.raises(ErrorJuego):
        c.borrar_columna(cols["Por hacer"]["id"])
    otra = c.crear_lista("Otra")[1]
    with pytest.raises(ErrorJuego):
        c.mover_a_columna(tid, otra["columnas"][0]["id"])


def test_empezar_una_tarea_la_pasa_a_haciendo():
    c, _ = nuevo()
    lista = c.listas_tareas()[0]["id"]
    listas = c.agregar_tarea(lista, "Leer", 25)
    tid = listas[0]["tareas"][0]["id"]
    c.iniciar_tarea(tid)
    listas = c.listas_tareas()
    assert listas[0]["tareas"][0]["columna"] == columnas(listas)["Haciendo"]["id"]
