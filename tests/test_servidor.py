import random

import pytest

fastapi = pytest.importorskip("fastapi")
pytest.importorskip("httpx")
from fastapi.testclient import TestClient  # noqa: E402

from enfocate.api.servidor import crear_app  # noqa: E402
from enfocate.config import cargar  # noqa: E402
from enfocate.db.base import BaseDatos  # noqa: E402
from enfocate.servicio.controlador import Controlador  # noqa: E402
from enfocate.servicio.fuentes import FuenteSimulada  # noqa: E402


@pytest.fixture
def cliente(tmp_path):
    (tmp_path / "media").mkdir()
    (tmp_path / "media" / "susto.mp4").write_bytes(b"video")
    reglas = cargar("reglas")
    reglas["modo_experimento"]["modo"] = "completo"
    c = Controlador(reglas, cargar("economia"), BaseDatos(":memory:"), tmp_path / "media", rng=random.Random(1))
    sim = FuenteSimulada()
    fin = []
    app = crear_app(c, tmp_path / "media", tmp_path / "sin_frontend", sim, lambda: fin.append(1))
    cliente = TestClient(app)
    cliente.controlador, cliente.sim, cliente.fin = c, sim, fin
    return cliente


def test_flujo_basico_por_http(cliente):
    assert cliente.get("/api/estado").json()["fase"] == "inicio"
    r = cliente.post("/api/sesion/iniciar", json={"mision": "3 ejercicios", "minutos": 25})
    assert r.status_code == 200 and r.json()["fase"] == "activa"
    assert cliente.post("/api/sesion/pausar").json()["fase"] == "pausada"
    assert cliente.post("/api/sesion/reanudar").json()["fase"] == "activa"
    r = cliente.post("/api/sesion/terminar", json={"forzar": False})
    assert r.status_code == 400 and "10" in r.json()["detail"]
    r = cliente.post("/api/sesion/terminar", json={"forzar": True})
    assert r.json()["resumen"]["resultado"] == "abandonada"
    assert cliente.get("/api/historial").json()[0]["mision"] == "3 ejercicios"


def test_errores_de_reglas_salen_como_400(cliente):
    assert cliente.post("/api/sesion/pausar").status_code == 400
    assert cliente.post("/api/tienda/comprar", json={"articulo": "radar"}).status_code == 400
    assert cliente.post("/api/sesion/iniciar", json={"mision": "", "minutos": 0}).status_code == 400


def test_perfil_y_meta_semanal(cliente):
    perfil = cliente.post("/api/jefe-semanal", json={"dificultad": "normal"}).json()
    assert perfil["jefe"]["dificultad"] == "normal" and perfil["jefe"]["horas"] == 6
    assert cliente.post("/api/jefe-semanal", json={"dificultad": "facil"}).status_code == 400
    assert len(perfil["tienda"]) == 7


def test_simulador_y_media(cliente):
    assert cliente.get("/api/simulador").json()["activo"] is True
    assert cliente.post("/api/simulador", json={"motivo": "celular_en_mano", "activo": True}).json()["activas"] == ["celular_en_mano"]
    assert cliente.get("/media/susto.mp4").content == b"video"
    assert "Falta compilar" in cliente.get("/").text


def test_websocket_envia_estado_y_eventos_sin_secretos(cliente):
    with cliente.websocket_connect("/ws") as ws:
        assert ws.receive_json()["tipo"] == "estado"
        cliente.post("/api/sesion/iniciar", json={"mision": "x", "minutos": 25})
        tipos = set()
        for _ in range(6):
            mensaje = ws.receive_json()
            tipos.add(mensaje.get("evento", {}).get("tipo") if mensaje["tipo"] == "evento" else mensaje["estado"]["fase"])
            assert "limite" not in str(mensaje)
        assert "sesion_iniciada" in tipos and "activa" in tipos


def test_screamer_terminado_avisa_a_la_ventana(cliente):
    cliente.post("/api/screamer/terminado")
    assert cliente.fin == [1]


def test_listas_por_api(cliente):
    r = cliente.get("/api/listas")
    assert r.status_code == 200 and "sitios_prohibidos" in r.json()
    r = cliente.post("/api/listas", json={"sitios_prohibidos": ["YouTube"], "sitios_permitidos": [],
                                          "lista_negra_procesos": ["discord"]})
    assert r.json()["sitios_prohibidos"] == ["youtube"]
    assert cliente.get("/api/listas").json()["lista_negra_procesos"] == ["discord"]
    cliente.post("/api/sesion/iniciar", json={"mision": "x", "minutos": 25})
    r = cliente.post("/api/listas", json={"sitios_prohibidos": []})
    assert r.status_code == 400
    assert cliente.get("/api/listas").json()["sitios_prohibidos"] == ["youtube"]


def test_ajustes_por_api(cliente):
    r = cliente.get("/api/ajustes").json()
    assert r["valores"]["pagina_o_juego_prohibido"] == r["de_fabrica"]["pagina_o_juego_prohibido"]
    r = cliente.post("/api/ajustes", json={"pagina_o_juego_prohibido": 4, "modo": "linea_base"}).json()
    assert r["valores"]["pagina_o_juego_prohibido"] == 4
    assert cliente.get("/api/estado").json()["modo"] == "linea_base"
    assert cliente.post("/api/ajustes", json={"camara_tapada": 9999}).status_code == 400
    assert cliente.post("/api/ajustes", json={"inventado": 1}).status_code == 400
    r = cliente.post("/api/ajustes/restablecer").json()
    assert r["valores"] == r["de_fabrica"]


def test_prueba_camara_en_simulado_avisa(cliente):
    assert cliente.get("/api/camara/prueba").status_code == 409
