import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from enfocate.detector.celular import ContadorVisible  # noqa: E402


def test_cuenta_segundos_seguidos():
    contador = ContadorVisible()
    assert contador.actualizar(True, ahora=10.0) == 0.0
    assert contador.actualizar(True, ahora=13.5) == 3.5


def test_se_reinicia_si_desaparece():
    contador = ContadorVisible()
    contador.actualizar(True, ahora=0.0)
    contador.actualizar(True, ahora=4.0)
    assert contador.actualizar(False, ahora=4.5) == 0.0
    assert contador.actualizar(True, ahora=6.0) == 0.0
    assert contador.actualizar(True, ahora=8.0) == 2.0


def test_sin_celular_siempre_cero():
    contador = ContadorVisible()
    assert contador.actualizar(False, ahora=1.0) == 0.0
    assert contador.actualizar(False, ahora=100.0) == 0.0


from enfocate.detector.celular import SuavizadorVisible  # noqa: E402


def test_suavizador_ignora_un_fallo_suelto():
    s = SuavizadorVisible(ventana=5, minimo=3)
    resultados = [s.actualizar(x) for x in [True, True, True, False, True]]
    assert resultados == [False, False, True, True, True]


def test_suavizador_ignora_una_falsa_deteccion_aislada():
    s = SuavizadorVisible(ventana=5, minimo=3)
    assert [s.actualizar(x) for x in [False, False, True, False, False]] == [False] * 5


def test_suavizador_se_apaga_cuando_desaparece():
    s = SuavizadorVisible(ventana=5, minimo=3)
    for _ in range(5):
        s.actualizar(True)
    resultados = [s.actualizar(False) for _ in range(3)]
    assert resultados == [True, True, False]


from enfocate.detector.celular import Caja, SeguidorCaja  # noqa: E402


def caja(x=100, conf=0.6):
    return Caja(x, 100, x + 50, 200, conf)


def test_seguidor_pide_confianza_alta_para_empezar():
    s = SeguidorCaja(confianza_iniciar=0.45, confianza_continuar=0.25)
    assert s.revisar([caja(conf=0.3)]) is False
    assert s.caja_para_dibujar() is None
    assert s.revisar([caja(conf=0.6)]) is True


def test_seguidor_acepta_confianza_baja_si_ya_lo_sigue():
    s = SeguidorCaja(confianza_iniciar=0.45, confianza_continuar=0.25)
    s.revisar([caja(conf=0.6)])
    assert s.revisar([caja(x=105, conf=0.3)]) is True


def test_seguidor_conserva_el_recuadro_unas_revisiones_y_luego_lo_suelta():
    s = SeguidorCaja(max_perdidas=2)
    s.revisar([caja()])
    for _ in range(2):
        assert s.revisar([]) is False
        assert s.caja_para_dibujar() is not None
    s.revisar([])
    assert s.caja_para_dibujar() is None


def test_seguidor_mueve_el_recuadro_poco_a_poco():
    s = SeguidorCaja(factor_movimiento=0.5)
    s.revisar([caja(x=100)])
    s.revisar([caja(x=200)])
    primera = s.caja_para_dibujar().x1
    segunda = s.caja_para_dibujar().x1
    assert 100 < primera < segunda < 200


def test_seguidor_prefiere_la_caja_que_se_encima_con_la_actual():
    s = SeguidorCaja()
    s.revisar([caja(x=100, conf=0.6)])
    s.revisar([caja(x=500, conf=0.9), caja(x=104, conf=0.4)])
    assert s._objetivo.x1 == 104
