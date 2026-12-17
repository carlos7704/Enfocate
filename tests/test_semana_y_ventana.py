"""Tu semana en historias, modo de ventana, «siempre encima» y recordatorio diario."""

import json
import random
from datetime import datetime

import pytest

pytest.importorskip("fastapi")
pytest.importorskip("httpx")
from fastapi.testclient import TestClient  # noqa: E402

from enfocate.api.servidor import crear_app  # noqa: E402
from enfocate.app import Ventana  # noqa: E402
from enfocate.config import cargar  # noqa: E402
from enfocate.db.base import BaseDatos  # noqa: E402
from enfocate.servicio.controlador import Controlador  # noqa: E402
from enfocate.servicio.fuentes import FuenteSimulada  # noqa: E402


class VentanaFalsa:
    def __init__(self):
        self.alternadas = 0
        self.on_top = False
        self.maximizada = False

    def toggle_fullscreen(self):
        self.alternadas += 1

    def restore(self):
        self.maximizada = False

    def maximize(self):
        self.maximizada = True


class Reloj:
    def __init__(self, cuando):
        self.cuando = cuando

    def __call__(self):
        return self.cuando


def crear(tmp_path, cuando=datetime(2026, 12, 16, 10, 0)):
    reglas = cargar("reglas")
    reglas["modo_experimento"]["modo"] = "completo"
    db = BaseDatos(":memory:")
    reloj = Reloj(cuando)
    c = Controlador(reglas, cargar("economia"), db, tmp_path, rng=random.Random(1), ahora_dt=reloj)
    return c, db, reloj


def sesion_en(db, cuando, minutos, mision="x"):
    sid = db.crear_sesion(cuando, mision, minutos, "completo")
    db.cerrar_sesion(sid, cuando, resultado="completa", segundos_activos=minutos * 60,
                     segundos_enfocados=minutos * 60, pausas=0, strikes=0, screamers=0, mision_cumplida=1, monedas=minutos)
    db.agregar_movimiento(cuando, minutos, minutos, "tiempo", sid)
    return sid


def test_semana_junta_lo_de_lunes_a_domingo(tmp_path):
    c, db, _ = crear(tmp_path)  # miércoles 16 de diciembre
    sesion_en(db, datetime(2026, 12, 14, 9, 0), 30)  # lunes
    sesion_en(db, datetime(2026, 12, 16, 10, 0), 50)  # miércoles
    sesion_en(db, datetime(2026, 12, 16, 18, 0), 10)
    sesion_en(db, datetime(2026, 12, 9, 9, 0), 40)  # semana pasada
    db.registrar_evento(None, datetime(2026, 12, 15, 9, 0), "strike", "celular_en_mano")
    db.registrar_evento(None, datetime(2026, 12, 15, 9, 5), "strike", "celular_en_mano")
    db.registrar_evento(None, datetime(2026, 12, 15, 9, 0), "pomodoro", "", "limpio")
    s = c.semana(0)
    assert s["desde"] == "2026-12-14" and s["hasta"] == "2026-12-20" and not s["completa"]
    assert s["minutos"] == 90 and s["minutos_pasada"] == 40
    assert s["por_dia"] == [30, 0, 60, 0, 0, 0, 0] and s["dias_estudiados"] == 2
    assert s["mejor_dia"] == {"fecha": "2026-12-16", "dia_semana": 2, "minutos": 60}
    assert s["hora_dorada"]["hora"] == 10
    assert s["distractor"]["motivo"] == "celular_en_mano" and s["distractor"]["veces"] == 2
    assert s["tomates"] == {"total": 1, "limpios": 1}
    assert s["monedas"] == 90 and s["sesiones"] == 3
    lista = db.crear_lista("Escuela", datetime(2026, 12, 14, 8, 0))
    for i, texto in enumerate(["Leer cap 3", "Tarea de mate"]):
        tid = db.agregar_tarea(lista, texto, 25, datetime(2026, 12, 14, 8, 0))
        db.anotar_hito(f"tarea:{tid}:2026-12-1{5 + i}", "tarea", datetime(2026, 12, 15 + i, 9, 0))
    t = c.semana(0)["tachados"]
    assert t["tareas"] == 2 and t["nombres"] == ["Tarea de mate", "Leer cap 3"]
    pasada = c.semana(1)
    assert pasada["desde"] == "2026-12-07" and pasada["completa"] and pasada["minutos"] == 40


def test_semana_vacia_no_falla(tmp_path):
    c, _, _ = crear(tmp_path)
    s = c.semana(0)
    assert s["minutos"] == 0 and s["mejor_dia"] is None and s["hora_dorada"] is None and s["distractor"] is None


def test_endpoint_semana_y_modo_de_ventana(tmp_path):
    c, _, _ = crear(tmp_path)
    ventana = Ventana()
    ventana.ventana = VentanaFalsa()
    cli = TestClient(crear_app(c, tmp_path, tmp_path / "x", FuenteSimulada(), ventana=ventana))
    assert cli.get("/api/semana?hace=1").json()["desde"] == "2026-12-07"

    assert cli.post("/api/ventana/modo", json={"modo": "completa"}).status_code == 200
    assert ventana.pantalla_completa and ventana.ventana.alternadas == 1
    cli.post("/api/ventana/modo", json={"modo": "maximizada"})
    assert not ventana.pantalla_completa and ventana.ventana.maximizada
    cli.post("/api/ventana/modo", json={"modo": "ventana"})
    assert not ventana.ventana.maximizada
    assert cli.post("/api/ventana/modo", json={"modo": "gigante"}).status_code == 400

    # «Siempre encima» se aplica al guardar y el screamer lo respeta al terminar.
    assert cli.post("/api/ajustes", json={"siempre_encima": True}).status_code == 200
    assert ventana.ventana.on_top is True
    ventana.screamer()
    ventana.fin_screamer()
    assert ventana.ventana.on_top is True
    cli.post("/api/ajustes", json={"siempre_encima": False})
    assert ventana.ventana.on_top is False


def test_el_ajuste_viejo_de_pantalla_completa_se_traduce(tmp_path):
    c, db, _ = crear(tmp_path)
    db.guardar_ajuste("ajustes", json.dumps({"pantalla_completa": False}))
    c._aplicar_ajustes()
    assert c.ajustes()["valores"]["modo_ventana"] == "ventana"
    c.guardar_ajustes({"modo_ventana": "maximizada"})
    assert c.reglas["ventana"]["modo_al_abrir"] == "maximizada"


def test_recordatorio_una_vez_al_dia_y_solo_si_no_estudiaste(tmp_path):
    c, db, reloj = crear(tmp_path, datetime(2026, 12, 16, 18, 0))
    avisos = []
    c.al_detectar = lambda titulo, mensaje: avisos.append((titulo, mensaje))
    assert not c.revisar_recordatorio()  # antes de las 19:00
    reloj.cuando = datetime(2026, 12, 16, 19, 5)
    assert c.revisar_recordatorio() and len(avisos) == 1
    assert not c.revisar_recordatorio()  # ya avisó hoy
    # Al día siguiente ya estudiaste: no avisa.
    reloj.cuando = datetime(2026, 12, 17, 9, 0)
    sesion_en(db, reloj.cuando, 25)
    reloj.cuando = datetime(2026, 12, 17, 20, 0)
    assert not c.revisar_recordatorio() and len(avisos) == 1
    # Con racha, el mensaje la menciona.
    reloj.cuando = datetime(2026, 12, 18, 20, 0)
    assert c.revisar_recordatorio() and "racha" in avisos[-1][1]
    # Apagado, no avisa.
    c.guardar_ajustes({"recordatorio_activo": False})
    reloj.cuando = datetime(2026, 12, 19, 21, 0)
    assert not c.revisar_recordatorio()
