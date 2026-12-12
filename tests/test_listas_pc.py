"""Listas de páginas y programas prohibidos editables desde la app."""

import pytest

from enfocate.detector.clasificador_pc import ClasificadorPC, Ventana
from enfocate.servicio.fuentes import FuenteReal
from test_controlador import crear


def test_por_defecto_usa_las_de_fabrica():
    c, _ = crear()
    assert c.listas_pc()["sitios_prohibidos"] == c.reglas["sitios_prohibidos"]


def test_guardar_limpia_y_persiste():
    c, _ = crear()
    c.guardar_listas_pc({
        "sitios_prohibidos": [" YouTube ", "youtube", "", "reddit"],
        "sitios_permitidos": ["Tutorial"],
        "lista_negra_procesos": ["discord"],
    })
    listas = c.listas_pc()
    assert listas["sitios_prohibidos"] == ["youtube", "reddit"]
    assert listas["sitios_permitidos"] == ["tutorial"]
    assert listas["lista_negra_procesos"] == ["discord"]


def test_lista_vacia_se_respeta():
    c, _ = crear()
    c.guardar_listas_pc({"sitios_prohibidos": [], "sitios_permitidos": [], "lista_negra_procesos": []})
    assert c.listas_pc()["sitios_prohibidos"] == []


def test_restablecer_vuelve_a_fabrica():
    c, _ = crear()
    c.guardar_listas_pc({"sitios_prohibidos": ["x"]})
    assert c.restablecer_listas_pc()["sitios_prohibidos"] == c.reglas["sitios_prohibidos"]


def test_no_se_puede_cambiar_durante_la_sesion():
    from enfocate.servicio.controlador import ErrorJuego

    c, _ = crear()
    c.iniciar("estudiar", 25)
    with pytest.raises(ErrorJuego):
        c.guardar_listas_pc({"sitios_prohibidos": []})
    with pytest.raises(ErrorJuego):
        c.restablecer_listas_pc()


def test_texto_demasiado_largo():
    from enfocate.servicio.controlador import ErrorJuego

    c, _ = crear()
    with pytest.raises(ErrorJuego):
        c.guardar_listas_pc({"sitios_prohibidos": ["a" * 101]})


def test_el_clasificador_usa_las_listas_guardadas():
    c, _ = crear()
    c.guardar_listas_pc({"sitios_prohibidos": ["youtube"], "sitios_permitidos": ["tutorial"],
                         "lista_negra_procesos": ["discord"]})
    clasificador = ClasificadorPC({**c.reglas, **c.listas_pc()})
    assert clasificador.motivos(Ventana("Gatos - YouTube - Chrome", "chrome.exe"), set())
    assert not clasificador.motivos(Ventana("Tutorial de React - YouTube", "chrome.exe"), set())
    assert clasificador.motivos(None, {"Discord.exe"})
    # instagram ya no está en la lista personalizada
    assert not clasificador.motivos(Ventana("Instagram", "chrome.exe"), set())


def test_fuente_real_recibe_las_listas():
    llamadas = []
    fuente = FuenteReal({"camara": {}}, listas=lambda: llamadas.append(1) or {})
    assert fuente._listas() == {} and llamadas == [1]


def test_simulado_tambien_vigila_la_pc(monkeypatch):
    from enfocate.servicio import fuentes

    class VigilanteFalso:
        def __init__(self, clasificador):
            self.motivos = clasificador.motivos(Ventana("Gatos - YouTube", "chrome.exe"), set())

        def start(self):
            pass

        def is_alive(self):
            return True

        def detener(self):
            pass

    monkeypatch.setattr(fuentes, "VigilantePC", VigilanteFalso)
    c, _ = crear()
    c.guardar_listas_pc({"sitios_prohibidos": ["youtube"]})
    fuente = fuentes.FuenteSimuladaConPC(c.reglas, listas=c.listas_pc)
    fuente.iniciar()
    fuente.fijar("camara_tapada", True)
    assert fuente.activas() == {"camara_tapada", "pagina_o_juego_prohibido"}
    assert fuente.simuladas() == {"camara_tapada"}
    fuente.detener()
    assert fuente.activas() == set()
