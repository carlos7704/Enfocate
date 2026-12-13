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
