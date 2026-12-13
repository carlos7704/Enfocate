"""Idiomas: los diccionarios cubren todos los textos de la interfaz y Python avisa en tu idioma."""

import json
import random
import re
from pathlib import Path

import pytest

from enfocate.config import CONFIG_DIR, cargar
from enfocate.db.base import BaseDatos
from enfocate.idioma import IDIOMAS, tr
from enfocate.servicio.controlador import Controlador, ErrorJuego

RAIZ = Path(__file__).resolve().parents[1]
OTROS = [i for i in IDIOMAS if i != "es"]
HUECO = re.compile(r"\{\w+\}")


def diccionario(codigo):
    with open(CONFIG_DIR / "idiomas" / f"{codigo}.json", encoding="utf-8") as archivo:
        return json.load(archivo)


def textos_de_la_interfaz():
    """Cada t('...') o tr('...') escrito en el código de React."""
    textos = set()
    for archivo in (RAIZ / "frontend" / "src").rglob("*.js*"):
        if archivo.name == "idioma.js":  # ahí solo hay ejemplos en los comentarios
            continue
        codigo = archivo.read_text(encoding="utf-8")
        for m in re.finditer(r"\b(?:t|tr)\(\s*'((?:[^'\\]|\\.)*)'", codigo):
            textos.add(m.group(1).replace("\\'", "'"))
    return textos


@pytest.mark.parametrize("codigo", OTROS)
def test_cada_texto_de_la_interfaz_tiene_traduccion(codigo):
    dic = diccionario(codigo)
    faltan = sorted(t for t in textos_de_la_interfaz() if t not in dic)
    assert not faltan, f"Faltan en {codigo}.json: {faltan[:10]}"


@pytest.mark.parametrize("codigo", OTROS)
def test_las_traducciones_respetan_los_huecos(codigo):
    for original, traduccion in diccionario(codigo).items():
        assert traduccion.strip(), original
        sobran = set(HUECO.findall(traduccion)) - set(HUECO.findall(original))
        assert not sobran, f"{codigo}: «{traduccion}» usa {sobran}, que no existe en «{original}»"


@pytest.mark.parametrize("codigo", OTROS)
def test_tienda_logros_y_misiones_traducidos(codigo):
    dic = diccionario(codigo)
    economia = cargar("economia")
    textos = []

    def juntar(x, clave=None):
        if isinstance(x, dict):
            for k, v in x.items():
                juntar(v, k)
        elif isinstance(x, list):
            for v in x:
                juntar(v, clave)
        elif isinstance(x, str) and clave in ("nombre", "efecto", "descripcion"):
            textos.append(x)

    juntar(economia)
    faltan = [t for t in textos if t not in dic]
    assert not faltan, f"Faltan en {codigo}.json: {faltan[:10]}"


def test_tr_rellena_y_cae_al_espanol():
    assert tr("Pomodoro {n} de {total}. Ya te estoy vigilando.", "en", n=2, total=4) == "Pomodoro 2 of 4. I'm watching you now."
    assert tr("Pomodoro {n} de {total}. Ya te estoy vigilando.", "es", n=2, total=4).startswith("Pomodoro 2 de 4")
    assert tr("Un texto que nadie tradujo", "fr") == "Un texto que nadie tradujo"
    assert tr("Celular en la mano", "xx") == "Celular en la mano"


def test_el_idioma_se_guarda_y_traduce_las_notificaciones():
    reglas = cargar("reglas")
    reglas["modo_experimento"]["modo"] = "completo"
    db = BaseDatos(":memory:")
    c = Controlador(reglas, cargar("economia"), db, Path("."), rng=random.Random(1))
    avisos = []
    c.al_detectar = lambda titulo, mensaje: avisos.append((titulo, mensaje))
    with pytest.raises(ErrorJuego):
        c.fijar_idioma("klingon")
    c.fijar_idioma("en")
    assert db.ajuste("idioma") == "en"
    c.iniciar("x", 25)
    c.tick({"celular_en_mano"})
    assert avisos == [("Enfócate: I caught you", "Phone in hand. Get back to studying before a strike comes.")]
    # Al volver a abrir la app recuerda el idioma.
    assert Controlador(reglas, cargar("economia"), db, Path(".")).idioma == "en"
