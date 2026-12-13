import random
from datetime import date

from enfocate.config import cargar
from enfocate.economia.reglas import (
    Combo,
    bono_racha,
    calcular_bonos,
    calcular_racha,
    dias_a_congelar,
    nivel_para_xp,
    xp_para_nivel,
)

ECO = cargar("economia")


def test_combo_sube_por_escalones():
    c = Combo(ECO["combo"])
    assert c.multiplicador() == 1.0
    c.avanzar(15 * 60)
    assert c.multiplicador() == 1.25
    c.avanzar(10 * 60)
    assert c.multiplicador() == 1.5
    c.avanzar(15 * 60)
    assert c.multiplicador() == 1.75
    assert c.minutos_para_siguiente() is None


def test_strike_baja_un_escalon_y_screamer_reinicia():
    c = Combo(ECO["combo"])
    c.avanzar(30 * 60)  # x1.5
    c.strike()
    assert c.multiplicador() == 1.25 and c.minutos == 15
    c.strike()
    assert c.multiplicador() == 1.0 and c.minutos == 0
    c.strike()  # no baja de x1
    assert c.minutos == 0
    c.avanzar(45 * 60)
    c.screamer()
    assert c.multiplicador() == 1.0


def test_niveles():
    assert [xp_para_nivel(n) for n in range(1, 6)] == [100, 300, 600, 1000, 1500]
    assert nivel_para_xp(0) == 0
    assert nivel_para_xp(99) == 0
    assert nivel_para_xp(100) == 1
    assert nivel_para_xp(1499) == 4
    assert nivel_para_xp(1500) == 5


def test_racha_cuenta_dias_seguidos_y_sigue_viva_desde_ayer():
    hoy = date(2026, 12, 12)
    dias = {date(2026, 12, 9), date(2026, 12, 10), date(2026, 12, 11)}
    assert calcular_racha(dias, hoy) == 3  # hoy aún no estudia: sigue viva
    assert calcular_racha(dias | {hoy}, hoy) == 4
    assert calcular_racha({date(2026, 12, 9)}, hoy) == 0  # se rompió


def test_bono_racha_tiene_tope():
    assert bono_racha(5, ECO["racha"]) == 0.15
    assert bono_racha(20, ECO["racha"]) == 0.30


def test_congelador_rellena_huecos_si_alcanzan():
    hoy = date(2026, 12, 12)
    dias = {date(2026, 12, 9), hoy}
    assert dias_a_congelar(dias, hoy, disponibles=2) == [date(2026, 12, 10), date(2026, 12, 11)]
    assert dias_a_congelar(dias, hoy, disponibles=1) == []  # no alcanzan
    assert dias_a_congelar({date(2026, 12, 11), hoy}, hoy, disponibles=2) == []  # no hay hueco


def bonos(**k):
    datos = dict(resultado="completa", mision_cumplida=True, segundos_enfocados=50 * 60,
                 minutos_planeados=50, strikes=0, rng=random.Random(3))
    datos.update(k)
    return calcular_bonos(ECO["bonos"], **datos)


def test_sesion_perfecta_da_todos_los_bonos():
    b = bonos()
    motivos = [m for m, _ in b.lista]
    assert {"bono_mision", "bono_duracion", "bono_limpia"} <= set(motivos)
    assert "cofre" in motivos or b.radar_del_cofre


def test_terminar_antes_no_da_bonos():
    assert bonos(resultado="antes").total == 0


def test_mision_requiere_20_min_enfocados():
    assert "bono_mision" not in [m for m, _ in bonos(segundos_enfocados=19 * 60).lista]


def test_con_strikes_no_hay_limpia_ni_cofre():
    motivos = [m for m, _ in bonos(strikes=1).lista]
    assert "bono_limpia" not in motivos and "cofre" not in motivos


def test_sesiones_cortas_no_dan_bonos_de_duracion():
    motivos = [m for m, _ in bonos(minutos_planeados=5, segundos_enfocados=5 * 60).lista]
    assert motivos == []


def test_combo_progreso_llena_el_escalon():
    c = Combo(ECO["combo"])
    assert c.progreso() == 0
    c.avanzar(7.5 * 60)  # mitad del camino de 0 a 15 min
    assert abs(c.progreso() - 0.5) < 1e-9
    c.avanzar(60 * 60)  # último escalón
    assert c.progreso() == 1.0
