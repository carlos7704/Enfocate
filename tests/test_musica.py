"""«Tu música»: artículo permanente con espacio para canciones que se mejora."""

from test_mascota import rico


def test_tu_musica_se_compra_una_vez_y_se_mejora():
    c = rico()
    assert c.perfil()["musica_propia"] is False
    r = c.comprar("musica_propia")
    assert "componer" in r["mensaje"]
    perfil = c.perfil()
    assert perfil["musica_propia"] is True
    articulo = next(a for a in perfil["tienda"] if a["id"] == "musica_propia")
    assert articulo["tuyo"] and articulo["capacidad"] == 1
    c.mejorar("musica_propia")
    articulo = next(a for a in c.perfil()["tienda"] if a["id"] == "musica_propia")
    assert articulo["capacidad"] == 3
