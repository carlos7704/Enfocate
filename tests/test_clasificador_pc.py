import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from enfocate.config import cargar  # noqa: E402
from enfocate.detector.clasificador_pc import ClasificadorPC, Ventana, normalizar  # noqa: E402


def clasificador(**cambios):
    reglas = cargar("reglas")
    reglas.update(cambios)
    return ClasificadorPC(reglas)


def test_normalizar_quita_exe_y_mayusculas():
    assert normalizar("Steam.exe") == "steam"
    assert normalizar(" steam ") == "steam"


def test_programa_prohibido_abierto_aunque_no_sea_la_ventana_activa():
    c = clasificador(lista_negra_procesos=["steam"])
    motivos = c.motivos(Ventana("Word", "winword.exe"), {"chrome", "Steam.exe"})
    assert list(motivos) == ["pagina_o_juego_prohibido"]


def test_sin_distracciones():
    c = clasificador(lista_negra_procesos=["steam"], sitios_prohibidos=["tiktok"])
    assert c.motivos(Ventana("Apuntes - Word", "winword.exe"), {"winword"}) == {}
    assert c.motivos(None, set()) == {}


def test_sitio_prohibido_en_el_titulo_de_la_pestana():
    c = clasificador(lista_negra_procesos=[], sitios_prohibidos=["tiktok"], sitios_permitidos=[])
    motivos = c.motivos(Ventana("TikTok - Google Chrome", "chrome.exe"), {"chrome"})
    assert list(motivos) == ["pagina_o_juego_prohibido"]


def test_sitio_permitido_anula_el_sitio_prohibido():
    c = clasificador(
        lista_negra_procesos=[], sitios_prohibidos=["youtube"], sitios_permitidos=["tutorial"]
    )
    assert c.motivos(Ventana("Tutorial de Python - YouTube", "chrome.exe"), set()) == {}
    assert c.motivos(Ventana("Videos graciosos - YouTube", "chrome.exe"), set()) != {}


def test_el_permitido_no_anula_un_programa_prohibido():
    c = clasificador(lista_negra_procesos=["steam"], sitios_permitidos=["tutorial"])
    assert c.motivos(Ventana("Tutorial", "x"), {"steam"}) != {}
