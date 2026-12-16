import random
from datetime import date, datetime, timedelta

import pytest

from enfocate.config import cargar
from enfocate.db.base import BaseDatos
from enfocate.servicio import habitos as cuentas
from enfocate.servicio.controlador import Controlador, ErrorJuego


class Fecha:
    """Un reloj de calendario que podemos adelantar a mano."""

    def __init__(self, dia: date):
        self.dia = datetime.combine(dia, datetime.min.time()).replace(hour=12)

    def __call__(self):
        return self.dia

    def avanzar(self, dias: int = 1):
        self.dia += timedelta(days=dias)


LUNES = date(2026, 12, 7)


def nuevo(dia: date = LUNES):
    fecha = Fecha(dia)
    c = Controlador(cargar("reglas"), cargar("economia"), BaseDatos(":memory:"), rng=random.Random(1), ahora_dt=fecha)
    return c, fecha


def habito(datos: dict, **extra) -> dict:
    return {"id": 1, "frecuencia": "diario", "dias": "", "veces": 3, "tipo": "si_no", "meta": 1,
            "creado": LUNES.isoformat(), **datos, **extra}


def regs(*dias: date, valor: float = 1, descanso: bool = False) -> dict:
    return {d.isoformat(): {"valor": valor, "descanso": descanso} for d in dias}


def test_crear_marcar_y_desmarcar():
    c, _ = nuevo()
    r = c.crear_habito({"nombre": "  Leer 10 páginas ", "icono": "📖"})
    h = r["habitos"][0]
    assert h["nombre"] == "Leer 10 páginas" and h["frecuencia"] == "diario" and h["tipo"] == "si_no"
    assert r["tocan_hoy"] == 1 and r["hechos_hoy"] == 0
    r = c.marcar_habito(h["id"], None)
    assert r["hechos_hoy"] == 1 and r["habitos"][0]["racha"] == 1
    r = c.marcar_habito(h["id"], None, valor=0)
    assert r["hechos_hoy"] == 0 and r["habitos"][0]["racha"] == 0
    with pytest.raises(ErrorJuego):
        c.crear_habito({"nombre": "   "})


def test_no_se_marca_el_futuro_ni_muy_atras():
    c, _ = nuevo()
    h = c.crear_habito({"nombre": "Correr"})["habitos"][0]
    with pytest.raises(ErrorJuego):
        c.marcar_habito(h["id"], (LUNES + timedelta(days=1)).isoformat())
    with pytest.raises(ErrorJuego):
        c.marcar_habito(h["id"], (LUNES - timedelta(days=30)).isoformat())
    # Ayer sí se puede corregir (y cuenta aunque el hábito se creó hoy).
    r = c.marcar_habito(h["id"], (LUNES - timedelta(days=1)).isoformat())
    assert r["habitos"][0]["racha"] == 1


def test_hoy_no_rompe_la_racha_y_un_hueco_si():
    h = habito({})
    hoy = LUNES + timedelta(days=5)
    # Hice lunes a jueves; hoy (sábado) aún no, pero el viernes faltó.
    r = regs(*(LUNES + timedelta(days=i) for i in range(4)))
    assert cuentas.racha(h, r, hoy) == 0
    assert cuentas.mejor_racha(h, r, hoy) == 4
    # Si el viernes lo hice, la racha sigue viva aunque hoy todavía no.
    r.update(regs(LUNES + timedelta(days=4)))
    assert cuentas.racha(h, r, hoy) == 5


def test_descanso_no_rompe_la_racha():
    h = habito({})
    hoy = LUNES + timedelta(days=3)
    r = regs(LUNES, LUNES + timedelta(days=1), LUNES + timedelta(days=3))
    r.update(regs(LUNES + timedelta(days=2), valor=0, descanso=True))
    assert cuentas.racha(h, r, hoy) == 3


def test_dias_concretos_solo_cuentan_los_que_tocan():
    # Lunes, miércoles y viernes.
    h = habito({"frecuencia": "dias", "dias": "0,2,4"})
    hoy = LUNES + timedelta(days=6)  # domingo
    r = regs(LUNES, LUNES + timedelta(days=2), LUNES + timedelta(days=4))
    assert cuentas.racha(h, r, hoy) == 3
    semana = cuentas.semana_actual(h, r, hoy)
    assert [d["toca"] for d in semana] == [True, False, True, False, True, False, False]


def test_semanal_cuenta_semanas_y_la_actual_no_castiga():
    h = habito({"frecuencia": "semana", "veces": 2}, creado=(LUNES - timedelta(days=14)).isoformat())
    hoy = LUNES + timedelta(days=1)  # martes, esta semana aún sin nada
    hace1 = LUNES - timedelta(days=7)
    hace2 = LUNES - timedelta(days=14)
    r = regs(hace2, hace2 + timedelta(days=3), hace1 + timedelta(days=1), hace1 + timedelta(days=5))
    assert cuentas.racha(h, r, hoy) == 2
    # Con una sola vez la semana pasada, se rompe.
    del r[(hace1 + timedelta(days=5)).isoformat()]
    assert cuentas.racha(h, r, hoy) == 0


def test_la_fuerza_sube_poco_a_poco_y_no_se_desploma():
    h = habito({}, creado=(LUNES - timedelta(days=60)).isoformat())
    hoy = LUNES
    todos = regs(*(LUNES - timedelta(days=i) for i in range(1, 61)))
    alta = cuentas.fuerza(h, todos, hoy, 14, 3)
    assert alta >= 90
    # Fallar 3 días después de 2 meses solo la baja un poco.
    for i in range(1, 4):
        del todos[(LUNES - timedelta(days=i)).isoformat()]
    baja = cuentas.fuerza(h, todos, hoy, 14, 3)
    assert 70 <= baja < alta
    # Empezar de cero: una semana perfecta todavía no es un hábito fuerte.
    h2 = habito({}, creado=(LUNES - timedelta(days=6)).isoformat())
    semana = regs(*(LUNES - timedelta(days=i) for i in range(0, 7)))
    assert 20 <= cuentas.fuerza(h2, semana, hoy, 14, 3) <= 35


def test_cantidad_cuenta_lo_parcial_en_la_fuerza():
    h = habito({"tipo": "cantidad", "meta": 20}, creado=(LUNES - timedelta(days=10)).isoformat())
    medio = regs(*(LUNES - timedelta(days=i) for i in range(1, 11)), valor=10)
    entero = regs(*(LUNES - timedelta(days=i) for i in range(1, 11)), valor=20)
    assert 0 < cuentas.fuerza(h, medio, LUNES, 14, 3) < cuentas.fuerza(h, entero, LUNES, 14, 3)
    assert cuentas.racha(h, medio, LUNES) == 0 and cuentas.racha(h, entero, LUNES) == 10


def test_cantidad_pide_meta_y_valida():
    c, _ = nuevo()
    with pytest.raises(ErrorJuego):
        c.crear_habito({"nombre": "Agua", "tipo": "cantidad"})
    r = c.crear_habito({"nombre": "Agua", "tipo": "cantidad", "meta": 8, "unidad": "vasos"})
    h = r["habitos"][0]
    r = c.marcar_habito(h["id"], None, valor=5)
    assert r["habitos"][0]["hoy"]["valor"] == 5 and not r["habitos"][0]["hoy"]["hecho"]
    r = c.marcar_habito(h["id"], None, valor=8)
    assert r["habitos"][0]["hoy"]["hecho"]
    with pytest.raises(ErrorJuego):
        c.crear_habito({"nombre": "Mal", "frecuencia": "dias", "dias": []})
    with pytest.raises(ErrorJuego):
        c.crear_habito({"nombre": "Mal", "frecuencia": "semana", "veces": 9})


def test_habito_automatico_con_minutos_enfocados():
    c, fecha = nuevo()
    r = c.crear_habito({"nombre": "Estudiar 30 min", "auto": "minutos", "meta": 30})
    h = r["habitos"][0]
    assert h["tipo"] == "cantidad" and h["unidad"] == "min" and h["meta"] == 30
    with pytest.raises(ErrorJuego):
        c.marcar_habito(h["id"], None)  # se marca solo
    # Una sesión de hoy con 35 min enfocados lo cumple.
    inicio = fecha().isoformat(timespec="seconds")
    c.db._ejecutar(
        "INSERT INTO sesiones (inicio, fin, mision, minutos_planeados, modo, resultado, segundos_enfocados) "
        "VALUES (?, ?, 'x', 35, 'completo', 'completada', ?)",
        (inicio, inicio, 35 * 60),
    )
    r = c.habitos()
    assert r["habitos"][0]["hoy"]["hecho"] and r["habitos"][0]["hoy"]["valor"] == 35
    # Descanso sí se puede marcar a mano.
    fecha.avanzar()
    r = c.marcar_habito(h["id"], None, valor=0, descanso=True)
    assert r["habitos"][0]["hoy"]["descanso"] and r["habitos"][0]["racha"] == 1


def test_semanal_ya_cumplido_no_toca_hoy():
    c, fecha = nuevo()
    h = c.crear_habito({"nombre": "Guitarra", "frecuencia": "semana", "veces": 1})["habitos"][0]
    assert c.habitos()["tocan_hoy"] == 1
    c.marcar_habito(h["id"], None)
    fecha.avanzar()
    r = c.habitos()
    assert r["tocan_hoy"] == 0 and r["habitos"][0]["hechos_semana"] == 1


def test_editar_ordenar_y_borrar():
    c, _ = nuevo()
    c.crear_habito({"nombre": "A"})
    r = c.crear_habito({"nombre": "B"})
    a, b = (h["id"] for h in r["habitos"])
    r = c.editar_habito(a, {"nombre": "A2", "frecuencia": "dias", "dias": [0, 3]})
    assert r["habitos"][0]["nombre"] == "A2" and r["habitos"][0]["dias"] == [0, 3]
    r = c.ordenar_habitos([b, a])
    assert [h["nombre"] for h in r["habitos"]] == ["B", "A2"]
    r = c.borrar_habito(b)
    assert [h["nombre"] for h in r["habitos"]] == ["A2"]
    with pytest.raises(ErrorJuego):
        c.marcar_habito(b, None)
