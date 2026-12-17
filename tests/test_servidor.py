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
    assert len(perfil["tienda"]) == 10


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


def test_tu_screamer_sube_y_entrega_archivos_locales(cliente, tmp_path):
    c = cliente.controlador
    c._carpeta_propia = tmp_path / "mi_screamer"
    c.db.agregar_movimiento(__import__("datetime").datetime(2026, 12, 1), 5000, 5000, "prueba")
    assert cliente.post("/api/tienda/comprar", json={"articulo": "screamer_personalizado"}).status_code == 200
    cliente.post("/api/tienda/mejorar", json={"articulo": "screamer_personalizado"})
    mp3 = b"ID3\x04\x00" + b"\x00" * 100
    r = cliente.post("/api/screamer-propio/archivo/sonido?nombre=grito.mp3", content=mp3)
    assert r.status_code == 200 and r.json()["usar_sonido"]
    archivo = cliente.get("/api/screamer-propio/archivo/sonido")
    assert archivo.content == mp3 and archivo.headers["content-type"] == "audio/mpeg"
    # Un programa renombrado no pasa.
    r = cliente.post("/api/screamer-propio/archivo/sonido?nombre=x.mp3", content=b"MZ programa")
    assert r.status_code == 400
    # Demasiado grande: se corta antes de guardarlo.
    grande = b"ID3" + b"\x00" * (5 * 1024 * 1024 + 10)
    assert cliente.post("/api/screamer-propio/archivo/sonido?nombre=g.mp3", content=grande).status_code == 413
    # El video pide la siguiente mejora.
    r = cliente.post("/api/screamer-propio/archivo/video?nombre=v.mp4", content=b"\x00\x00\x00\x18ftypisom")
    assert r.status_code == 400
    assert cliente.get("/api/screamer-propio/archivo/video").status_code == 404


def test_mascota_por_la_api(cliente):
    m = cliente.get("/api/mascota").json()
    assert m["elegida"] == "foco" and len(m["mascotas"]) == 5
    assert cliente.post("/api/mascota/vestir", json={"elegida": "bit"}).status_code == 400
    assert cliente.post("/api/mascota/comprar", json={"tipo": "cosmetico", "id": "corona"}).status_code == 400


def test_termine_la_tarea_y_que_sigue_por_http(cliente):
    lista = cliente.get("/api/tareas").json()[0]["id"]
    tareas = cliente.post("/api/tareas", json={"lista_id": lista, "texto": "Leer", "minutos": 25}).json()
    cliente.post("/api/tareas", json={"lista_id": lista, "texto": "Resumir", "minutos": 25})
    a = tareas[0]["tareas"][0]["id"]
    assert cliente.post("/api/sesion/terminar-tarea").status_code == 400  # no hay sesión
    cliente.post(f"/api/tareas/{a}/iniciar", json={"pomodoro": False})
    e = cliente.post("/api/sesion/terminar-tarea").json()
    assert e["tarea"] is None and e["tareas_hechas"] == ["Leer"]
    assert cliente.post("/api/sesion/cambiar-tarea", json={"tarea_id": "x"}).status_code == 400
    b = next(t["id"] for t in cliente.get("/api/tareas").json()[0]["tareas"] if t["texto"] == "Resumir")
    e = cliente.post("/api/sesion/cambiar-tarea", json={"tarea_id": b}).json()
    assert e["mision"] == "Resumir" and e["tarea"]["id"] == b


def test_frases_de_mascota_por_api(cliente):
    from test_controlador import dar_monedas
    assert cliente.post("/api/mascota/frases/espacio").status_code == 400
    dar_monedas(cliente.controlador, 500)
    assert cliente.post("/api/mascota/frases/espacio").status_code == 200
    r = cliente.post("/api/mascota/frases", json={"frases": [{"texto": "¡Vamos!", "momento": "feliz"}], "solo_mias": True})
    assert r.status_code == 200
    f = cliente.get("/api/mascota").json()["frases"]
    assert f["lista"][0]["texto"] == "¡Vamos!" and f["solo_mias"]
