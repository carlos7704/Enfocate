import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from enfocate.config import cargar  # noqa: E402


def test_combo_ordenado_y_creciente():
    combo = cargar("economia")["combo"]
    minutos = [escalon["desde_min"] for escalon in combo]
    multiplicadores = [escalon["multiplicador"] for escalon in combo]
    assert minutos[0] == 0
    assert minutos == sorted(minutos)
    assert multiplicadores == sorted(multiplicadores)


def test_tienda_sin_ids_repetidos_y_precios_positivos():
    tienda = cargar("economia")["tienda"]
    ids = [articulo["id"] for articulo in tienda]
    assert len(ids) == len(set(ids))
    assert all(articulo["precio"] > 0 for articulo in tienda)


def test_escudo_absorbe_strike_no_screamer():
    escudo = next(a for a in cargar("economia")["tienda"] if a["id"] == "escudo")
    assert "strike" in escudo["efecto"]
    assert "screamer" not in escudo["efecto"].lower()


def test_probabilidades_alternativas_terminan_en_certeza():
    probabilidades = cargar("reglas")["limite_secreto_alternativo"]["probabilidades"]
    assert probabilidades == sorted(probabilidades)
    assert probabilidades[-1] == 1.0
