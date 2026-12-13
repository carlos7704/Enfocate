import random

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
from enfocate.sistema.notificaciones import comando  # noqa: E402


class VentanaFalsa:
    def __init__(self):
        self.alternadas = 0
        self.on_top = False

    def toggle_fullscreen(self):
        self.alternadas += 1

    def restore(self):
        pass


@pytest.fixture
def cliente(tmp_path):
    reglas = cargar("reglas")
    reglas["modo_experimento"]["modo"] = "completo"
    c = Controlador(reglas, cargar("economia"), BaseDatos(":memory:"), tmp_path, rng=random.Random(1))
    avisos = []
    ventana = Ventana()
    ventana.ventana = VentanaFalsa()
    app = crear_app(c, tmp_path, tmp_path / "x", FuenteSimulada(), ventana=ventana, notificar=lambda t, m: avisos.append((t, m)))
    cli = TestClient(app)
    cli.avisos, cli.ventana = avisos, ventana
    return cli


def test_solo_notifica_en_sesion_y_una_vez_por_minuto(cliente):
    assert cliente.post("/api/ventana/fuera").json()["notificado"] is False  # sin sesión
    cliente.post("/api/sesion/iniciar", json={"mision": "x", "minutos": 25})
    assert cliente.post("/api/ventana/fuera").json()["notificado"] is True
    assert cliente.post("/api/ventana/fuera").json()["notificado"] is False  # espera entre avisos
    assert len(cliente.avisos) == 1


def test_se_puede_apagar_el_aviso(cliente):
    cliente.post("/api/ajustes", json={"avisar_si_sales": False})
    cliente.post("/api/sesion/iniciar", json={"mision": "x", "minutos": 25})
    assert cliente.post("/api/ventana/fuera").json()["notificado"] is False


def test_screamer_no_quita_la_pantalla_completa():
    v = Ventana()
    v.ventana = VentanaFalsa()
    v.pantalla_completa = True
    v.screamer()
    v.fin_screamer()
    assert v.ventana.alternadas == 0 and v.pantalla_completa
    v.pantalla_completa = False
    v.screamer()
    assert v.pantalla_completa
    v.fin_screamer()
    assert not v.pantalla_completa and v.ventana.alternadas == 2


def test_f11_alterna(cliente):
    assert cliente.post("/api/ventana/pantalla-completa").json()["pantalla_completa"] is True
    assert cliente.post("/api/ventana/pantalla-completa").json()["pantalla_completa"] is False


def test_comando_por_sistema():
    args, entorno = comando("Hola", "mundo", "win32")
    assert args[0] == "powershell" and entorno["ENFOCATE_TITULO"] == "Hola"
    assert "Hola" not in " ".join(args)  # el texto viaja por variables, no dentro del código
    args, _ = comando("Hola", "mundo", "darwin")
    assert args[0] == "osascript"


def test_demo_llena_una_base_vacia_y_solo_una_vez(tmp_path):
    from datetime import date

    from enfocate.demo import sembrar

    db = BaseDatos(tmp_path / "demo.db")
    assert sembrar(db, hoy=date(2026, 12, 13)) is True
    assert sembrar(db, hoy=date(2026, 12, 13)) is False  # no duplica
    c = Controlador(cargar("reglas"), cargar("economia"), db, tmp_path, rng=random.Random(1))
    dias = c.metricas()
    assert len(dias) >= 10
    assert dias[0]["modo"] == "linea_base" and dias[-1]["modo"] == "completo"
    assert c.modo == "completo" and db.saldo() > 0


def test_salir_cierra_la_ventana_pero_no_a_media_sesion(cliente):
    import time as _t

    cerradas = []
    cliente.ventana.cerrar = lambda: cerradas.append(1)
    cliente.post("/api/sesion/iniciar", json={"mision": "x", "minutos": 25})
    assert cliente.post("/api/salir").status_code == 409
    cliente.post("/api/sesion/terminar", json={"forzar": True})
    assert cliente.post("/api/salir").status_code == 200
    _t.sleep(0.5)
    assert cerradas == [1]
