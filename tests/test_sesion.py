import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from enfocate.motor.sesion import Sesion  # noqa: E402


def test_estados_basicos():
    s = Sesion(25, "ejercicios")
    assert s.estado == "preparada"
    s.iniciar(0)
    assert s.estado == "activa"
    s.pausar(10)
    assert s.estado == "pausada" and s.pausas == 1
    s.reanudar(50)
    assert s.estado == "activa"
    s.finalizar(60)
    assert s.estado == "finalizada"


def test_el_tiempo_en_pausa_no_cuenta():
    s = Sesion(25)
    s.iniciar(0)
    s.pausar(10)  # 10 s activos
    s.reanudar(100)  # 90 s en pausa
    s.finalizar(120)  # 20 s activos más
    assert s.segundos_activos() == 30


def test_tiempo_enfocado_descuenta_las_distracciones():
    s = Sesion(25)
    s.iniciar(0)
    s.tick(10, distraido=False)
    s.tick(15, distraido=True)
    s.tick(20, distraido=False)
    r = s.resumen()
    assert (r.segundos_activos, r.segundos_enfocados) == (20, 15)
    assert r.porcentaje_enfocado == 75


def test_termina_por_tiempo():
    s = Sesion(1)
    s.iniciar(0)
    s.tick(59, False)
    assert not s.terminada_por_tiempo()
    s.tick(60, False)
    assert s.terminada_por_tiempo()


def test_sin_iniciar_no_acumula():
    s = Sesion(25)
    s.tick(100, False)
    assert s.segundos_activos() == 0
    assert s.resumen().porcentaje_enfocado == 0


def test_camara_tapada():
    np = pytest.importorskip("numpy")
    from enfocate.detector.camara import camara_tapada

    assert camara_tapada(np.zeros((480, 640, 3), dtype=np.uint8))
    assert not camara_tapada(np.full((480, 640, 3), 120, dtype=np.uint8))


def test_mejor_tramo_se_corta_al_distraerte():
    s = Sesion(25)
    s.iniciar(0)
    s.tick(600, distraido=False)  # 10 min seguidos
    s.tick(660, distraido=True)  # 1 min distraído: el tramo vuelve a cero
    s.tick(900, distraido=False)  # 4 min
    s.finalizar(900)
    assert s.resumen().segundos_mejor_tramo == 600
