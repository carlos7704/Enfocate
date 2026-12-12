from datetime import date, datetime

from enfocate.db.base import BaseDatos

T = datetime(2026, 12, 12, 10, 0, 0)


def test_sesion_y_historial():
    db = BaseDatos(":memory:")
    sid = db.crear_sesion(T, "ejercicios", 25, "completo")
    db.cerrar_sesion(sid, T, resultado="completa", segundos_enfocados=1500, monedas=30)
    historial = db.historial()
    assert historial[0]["mision"] == "ejercicios" and historial[0]["monedas"] == 30
    assert db.segundos_enfocados_por_dia() == {"2026-12-12": 1500}


def test_abandonadas_al_reabrir():
    db = BaseDatos(":memory:")
    db.crear_sesion(T, "x", 25, "completo")
    assert db.marcar_abandonadas(T) == 1
    assert db.historial()[0]["resultado"] == "abandonada"
    assert db.segundos_enfocados_por_dia() == {}  # no cuenta para la racha


def test_saldo_es_la_suma_de_movimientos():
    db = BaseDatos(":memory:")
    db.agregar_movimiento(T, 100, 100, "tiempo")
    db.agregar_movimiento(T, -70, 0, "compra:escudo")
    assert db.saldo() == 30
    assert db.xp_total() == 100  # gastar no quita XP


def test_inventario_y_compras():
    db = BaseDatos(":memory:")
    db.agregar_articulo("congelador_racha", T, None)
    db.agregar_articulo("radar", T, 1, usado=True)
    db.agregar_articulo("radar", T, 1, origen="cofre")
    assert len(db.articulos("congelador_racha", sin_usar=True)) == 1
    assert db.compras("radar", sesion_id=1) == 1  # el del cofre no cuenta como compra
    assert db.compras("radar", dia=date(2026, 12, 12)) == 1


def test_ajustes_y_congelados(tmp_path):
    db = BaseDatos(tmp_path / "sub" / "prueba.db")  # crea la carpeta
    db.guardar_ajuste("meta_semanal_horas", "10")
    assert db.ajuste("meta_semanal_horas") == "10"
    db.congelar_dia(date(2026, 12, 11))
    assert db.dias_congelados() == {"2026-12-11"}
