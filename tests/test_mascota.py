"""Mascotas y cosméticos: solo visuales, se compran con monedas y se guardan en la DB."""

import pytest

from enfocate.servicio.controlador import ErrorJuego
from test_controlador import crear, dar_monedas


def rico(monedas=5000):
    c, _ = crear()
    dar_monedas(c, monedas)  # 5000 XP: nivel 9, alcanza para todo
    return c


def item(estado, tipo, id_):
    return next(x for x in estado[tipo] if x["id"] == id_)


def test_foco_es_gratis_y_viene_elegido():
    c, _ = crear()
    m = c.mascota()
    assert m["elegida"] == "foco"
    assert item(m, "mascotas", "foco")["tuyo"]
    assert not item(m, "mascotas", "michi")["tuyo"]
    assert m["puesto"] == {} and m["nivel_temas"] == 0


def test_la_medalla_ya_no_existe():
    c, _ = crear()
    assert "medalla" not in [x["id"] for x in c.mascota()["cosmeticos"]]


def test_comprar_cosmetico_cobra_y_te_lo_pone():
    c = rico()
    antes = c.db.saldo()
    c.comprar_mascota("cosmetico", "birrete")
    assert c.db.saldo() == antes - 150
    m = c.mascota()
    assert item(m, "cosmeticos", "birrete")["tuyo"]
    assert m["puesto"]["cabeza"] == "birrete"
    with pytest.raises(ErrorJuego, match="Ya es tuyo"):
        c.comprar_mascota("cosmetico", "birrete")


def test_comprar_no_da_xp_ni_bonos():
    c = rico()
    xp = c.db.xp_total()
    c.comprar_mascota("mascota", "michi")
    assert c.db.xp_total() == xp
    assert c.mascota()["elegida"] == "michi"


def test_pide_nivel_y_monedas():
    c, _ = crear()
    with pytest.raises(ErrorJuego, match="nivel"):
        c.comprar_mascota("cosmetico", "corona")
    dar_monedas(c, 120)  # nivel 1
    c.comprar_mascota("cosmetico", "lentes")  # quedan 60
    with pytest.raises(ErrorJuego, match="Te faltan"):
        c.comprar_mascota("cosmetico", "gorro")


def test_solo_te_pones_lo_que_es_tuyo():
    c = rico()
    with pytest.raises(ErrorJuego, match="no es tuyo"):
        c.vestir_mascota({"puesto": {"cabeza": "corona"}})
    with pytest.raises(ErrorJuego, match="no es tuya"):
        c.vestir_mascota({"elegida": "bit"})
    with pytest.raises(ErrorJuego, match="no es tuyo"):
        c.comprar_mascota("cosmetico", "lentes")
        c.vestir_mascota({"puesto": {"cabeza": "lentes"}})  # unos lentes no van en la cabeza


def test_quitarse_un_cosmetico():
    c = rico()
    c.comprar_mascota("cosmetico", "bufanda")
    c.vestir_mascota({"puesto": {"cuello": None}})
    assert "cuello" not in c.mascota()["puesto"]
    c.vestir_mascota({"puesto": {"cuello": "bufanda"}})
    assert c.mascota()["puesto"]["cuello"] == "bufanda"


def test_temas_piden_el_articulo_y_los_colores_la_mejora():
    c = rico()
    with pytest.raises(ErrorJuego, match="Temas de mascota"):
        c.vestir_mascota({"tema": "menta"})
    c.comprar("temas_mascota")
    c.vestir_mascota({"tema": "menta"})
    assert c.mascota()["temas"]["foco"] == "menta"
    with pytest.raises(ErrorJuego, match="no existe"):
        c.vestir_mascota({"tema": "inventado"})
    with pytest.raises(ErrorJuego, match="mejora"):
        c.vestir_mascota({"colores": {"cuerpo": "#ff00aa"}})
    c.mejorar("temas_mascota")
    c.vestir_mascota({"colores": {"cuerpo": "#ff00aa"}})
    m = c.mascota()
    assert m["nivel_temas"] == 2
    assert m["colores"]["foco"] == {"cuerpo": "#ff00aa"}
    assert m["temas"]["foco"] == "propio"


def test_colores_invalidos_se_rechazan():
    c = rico()
    c.comprar("temas_mascota")
    c.mejorar("temas_mascota")
    for malo in ({"cuerpo": "rojo"}, {"cuerpo": "#12345"}, {"ojos": "#ffffff"}):
        with pytest.raises(ErrorJuego, match="color"):
            c.vestir_mascota({"colores": malo})


def test_lo_puesto_sobrevive_a_reiniciar_la_app():
    c = rico()
    c.comprar_mascota("cosmetico", "gorro")
    otro, _ = crear(db=c.db)
    assert otro.mascota()["puesto"]["cabeza"] == "gorro"
