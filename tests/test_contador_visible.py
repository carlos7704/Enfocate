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
