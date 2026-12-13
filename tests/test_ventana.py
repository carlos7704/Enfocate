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
    c.al_detectar = lambda t, m: avisos.append((t, m))
    app = crear_app(c, tmp_path, tmp_path / "x", FuenteSimulada(), ventana=ventana)
    cli = TestClient(app)
    cli.avisos, cli.ventana, cli.controlador = avisos, ventana, c
    return cli


def test_notifica_al_detectar_y_espera_entre_avisos(cliente):
    c = cliente.controlador
    c.tick({"celular_en_mano"})  # sin sesión: nada
    assert cliente.avisos == []
    cliente.post("/api/sesion/iniciar", json={"mision": "x", "minutos": 25})
    c.tick({"celular_en_mano"})
    assert len(cliente.avisos) == 1 and "Celular" in cliente.avisos[0][1]
    assert "strike" not in cliente.avisos[0][0]
    c.tick({"celular_en_mano"})  # sigue igual: no repite
    c.tick(set())
    c.tick({"celular_en_mano"})  # vuelve enseguida: espera entre avisos
    assert len(cliente.avisos) == 1
    c.tick({"celular_en_mano", "pagina_o_juego_prohibido"})  # otra distracción distinta sí avisa
    assert len(cliente.avisos) == 2 and "prohibid" in cliente.avisos[1][1]


def test_se_puede_apagar_el_aviso(cliente):
    cliente.post("/api/ajustes", json={"avisar_al_detectar": False})
    cliente.post("/api/sesion/iniciar", json={"mision": "x", "minutos": 25})
    cliente.controlador.tick({"celular_en_mano"})
    assert cliente.avisos == []


def test_camara_apagada_solo_vigila_la_pc(cliente, monkeypatch):
    from enfocate.servicio import fuentes

    cliente.post("/api/ajustes", json={"usar_camara": False})
    c = cliente.controlador
    assert c.reglas["camara"]["usar_camara"] is False

    class VigilanteFalso:
        motivos = ()

        def __init__(self, *a):
            pass

        def start(self):
            pass

        def detener(self):
            pass

    monkeypatch.setattr(fuentes, "VigilantePC", VigilanteFalso)
    monkeypatch.setattr(fuentes, "ClasificadorPC", lambda *a: None)
    f = fuentes.FuenteReal(c.reglas, usar_camara=lambda: c.reglas["camara"]["usar_camara"])
    f.iniciar()
    assert f._hilo is None  # no abrió la cámara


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
