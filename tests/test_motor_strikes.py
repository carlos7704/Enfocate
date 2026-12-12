import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from enfocate.config import cargar  # noqa: E402
from enfocate.motor.screamers import elegir_screamer  # noqa: E402
from enfocate.motor.strikes import MotorStrikes  # noqa: E402


def reglas(limite_min=3, limite_max=3):
    r = cargar("reglas")
    r["limite_secreto"] = {"tipo": "uniforme", "min": limite_min, "max": limite_max}
    return r


def correr(motor, desde, hasta, activas):
    """Avanza el reloj de segundo en segundo y junta los eventos."""
    eventos = []
    for t in range(desde, hasta):
        eventos += motor.actualizar(float(t), activas)
    return eventos


def tipos(eventos):
    return [e.tipo for e in eventos]


def test_distraccion_corta_no_cuenta():
    motor = MotorStrikes(reglas())
    assert correr(motor, 0, 4, {"celular_en_mano"}) == []  # umbral: 5 s


def test_distraccion_que_dura_el_umbral_cuenta_un_strike():
    motor = MotorStrikes(reglas())
    eventos = correr(motor, 0, 10, {"celular_en_mano"})
    assert tipos(eventos) == ["strike"]
    assert eventos[0].ahora == 5.0


def test_si_se_corta_el_tiempo_empieza_de_cero():
    motor = MotorStrikes(reglas())
    correr(motor, 0, 4, {"celular_en_mano"})
    correr(motor, 4, 6, set())
    assert correr(motor, 6, 10, {"celular_en_mano"}) == []


def test_enfriamiento_bloquea_strikes_y_luego_vuelve_a_contar():
    motor = MotorStrikes(reglas(limite_min=5, limite_max=5))
    eventos = correr(motor, 0, 5 + 30, {"celular_en_mano"})
    assert tipos(eventos) == ["strike"]  # durante 30 s no cuenta más
    eventos = correr(motor, 35, 41, {"celular_en_mano"})
    assert tipos(eventos) == ["strike"]  # al terminar el enfriamiento empieza de cero


def test_screamer_al_llegar_al_limite_y_el_contador_se_reinicia():
    motor = MotorStrikes(reglas(3, 3))
    # Con la distracción siempre activa hay un strike a los 5 s, 40 s y 75 s
    # (5 s para contar + 30 s de enfriamiento); el tercero llega al límite.
    todos = correr(motor, 0, 100, {"celular_en_mano"})
    assert tipos(todos) == ["strike", "strike", "strike", "screamer"]
    assert motor.consultar_radar() == 0


def test_el_limite_secreto_se_sortea_dentro_del_rango():
    for semilla in range(20):
        motor = MotorStrikes(reglas(1, 5), rng=random.Random(semilla))
        assert 1 <= motor._limite <= 5


def test_escudo_absorbe_un_strike_sin_contarlo():
    motor = MotorStrikes(reglas())
    assert motor.activar_escudo() is True
    assert motor.activar_escudo() is False  # solo uno a la vez
    eventos = correr(motor, 0, 10, {"celular_en_mano"})
    assert tipos(eventos) == ["escudo_absorbio"]
    assert motor.consultar_radar() == 0
    eventos = correr(motor, 40, 50, {"celular_en_mano"})
    assert tipos(eventos) == ["strike"]  # el escudo ya se gastó


def test_pausa_congela_y_olvida_la_distraccion():
    motor = MotorStrikes(reglas())
    correr(motor, 0, 4, {"celular_en_mano"})
    motor.pausar()
    assert correr(motor, 4, 100, {"celular_en_mano"}) == []
    motor.reanudar()
    assert correr(motor, 100, 104, {"celular_en_mano"}) == []  # empieza de cero


def test_cada_motivo_tiene_su_propio_tiempo():
    # La página prohibida pide 10 s y el celular 5 s.
    assert correr(MotorStrikes(reglas()), 0, 9, {"pagina_o_juego_prohibido"}) == []
    eventos = correr(MotorStrikes(reglas()), 0, 9, {"celular_en_mano"})
    assert tipos(eventos) == ["strike"]


def test_probabilidad_creciente_termina_en_screamer_seguro():
    r = reglas()
    motor = MotorStrikes(r, rng=random.Random(1), modo_probabilidad_creciente=True)
    todos = correr(motor, 0, 200, {"celular_en_mano"})  # unos 6 strikes
    assert "screamer" in tipos(todos)  # al 5.º strike la probabilidad es 100 %


def test_elegir_screamer_no_repite_el_ultimo():
    archivos = ["a.mp4", "b.mp4", "c.mp4"]
    rng = random.Random(0)
    ultimo = None
    for _ in range(200):
        nuevo = elegir_screamer(archivos, ultimo, rng)
        assert nuevo != ultimo
        ultimo = nuevo


def test_elegir_screamer_con_un_solo_archivo_o_ninguno():
    assert elegir_screamer([]) is None
    assert elegir_screamer(["a.mp4"], ultimo="a.mp4") == "a.mp4"
