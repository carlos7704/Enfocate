"""«Tu screamer»: artículo con 3 niveles (estilos, sonido propio, video propio)."""

import random

import pytest

from enfocate.motor import screamer_propio
from enfocate.motor.screamer_propio import ArchivoNoValido, validar, video_tiene_audio
from enfocate.servicio.controlador import ErrorJuego
from test_controlador import avanzar, crear, dar_monedas

MP3 = b"ID3\x04\x00" + b"\x00" * 100
WAV = b"RIFF\x00\x00\x00\x00WAVEfmt " + b"\x00" * 50
MP4_SIN_AUDIO = b"\x00\x00\x00\x18ftypisom" + b"\x00" * 40 + b"hdlr\x00\x00\x00\x00\x00\x00\x00\x00vide" + b"\x00" * 20
MP4_CON_AUDIO = MP4_SIN_AUDIO + b"hdlr\x00\x00\x00\x00\x00\x00\x00\x00soun" + b"\x00" * 20
WEBM_CON_AUDIO = b"\x1aE\xdf\xa3" + b"\x00" * 30 + b"\x86\x86A_OPUS" + b"\x00" * 10


def con_screamer(mejoras=0, carpeta=None, limite=(3, 3)):
    c, reloj = crear(limite=limite)
    c._carpeta_propia = carpeta
    dar_monedas(c, 5000)  # 5000 XP: nivel 9, alcanza para todo
    c.comprar("screamer_personalizado")
    for _ in range(mejoras):
        c.mejorar("screamer_personalizado")
    return c, reloj


def ultimo_screamer(c):
    return [e for e in c.eventos_desde(0) if e["tipo"] == "screamer"][-1]


# --- validación de archivos ------------------------------------------------------

def test_valida_formato_por_extension_y_por_contenido():
    assert validar("sonido", "grito.MP3", MP3) == ".mp3"
    assert validar("sonido", "grito.wav", WAV) == ".wav"
    assert validar("video", "susto.mp4", MP4_SIN_AUDIO) == ".mp4"
    with pytest.raises(ArchivoNoValido, match="Formato no permitido"):
        validar("sonido", "virus.exe", MP3)
    with pytest.raises(ArchivoNoValido, match="de verdad"):
        validar("sonido", "falso.mp3", b"MZ\x90\x00 programa renombrado")
    with pytest.raises(ArchivoNoValido, match="Formato no permitido"):
        validar("video", "susto.mp3", MP3)
    with pytest.raises(ArchivoNoValido, match="vacío"):
        validar("video", "susto.mp4", b"")


def test_valida_tamano_maximo():
    grande = MP3 + b"\x00" * screamer_propio.TAMANO_MAXIMO["sonido"]
    with pytest.raises(ArchivoNoValido, match="máximo 5 MB"):
        validar("sonido", "grito.mp3", grande)


def test_detecta_si_el_video_trae_sonido():
    assert video_tiene_audio(MP4_CON_AUDIO)
    assert not video_tiene_audio(MP4_SIN_AUDIO)
    assert video_tiene_audio(WEBM_CON_AUDIO)


# --- tienda y niveles -------------------------------------------------------------

def test_se_compra_y_se_mejora_por_niveles():
    c, _ = crear()
    assert c.screamer_personalizado()["nivel"] == 0
    with pytest.raises(ErrorJuego, match="nivel 2"):
        c.comprar("screamer_personalizado")
    dar_monedas(c, 5000)
    c.comprar("screamer_personalizado")
    assert c.screamer_personalizado()["nivel"] == 1
    assert c.perfil()["screamer_personalizado"] is True
    c.mejorar("screamer_personalizado")
    c.mejorar("screamer_personalizado")
    assert c.screamer_personalizado()["nivel"] == 3


def test_sin_comprarlo_no_se_puede_editar():
    c, _ = crear()
    with pytest.raises(ErrorJuego, match="Primero compra"):
        c.guardar_screamer_personalizado({"estilo": "ojos"})


def test_elegir_estilo_y_volumen():
    c, _ = con_screamer()
    r = c.guardar_screamer_personalizado({"estilo": "ojos", "volumen": 0.5})
    assert r["estilo"] == "ojos" and r["volumen"] == 0.5
    with pytest.raises(ErrorJuego, match="no existe"):
        c.guardar_screamer_personalizado({"estilo": "inventado"})
    # El volumen nunca llega a 0: el screamer no se puede apagar.
    with pytest.raises(ErrorJuego):
        c.guardar_screamer_personalizado({"volumen": 0})


def test_sonido_propio_pide_la_mejora(tmp_path):
    c, _ = con_screamer(mejoras=0, carpeta=tmp_path)
    with pytest.raises(ErrorJuego, match="mejora 2"):
        c.subir_archivo_screamer("sonido", "grito.mp3", MP3)
    c.mejorar("screamer_personalizado")
    r = c.subir_archivo_screamer("sonido", "grito.mp3", MP3)
    assert r["usar_sonido"] and r["sonido"].startswith("/api/screamer-propio/archivo/sonido")
    assert (tmp_path / "sonido.mp3").read_bytes() == MP3
    with pytest.raises(ErrorJuego, match="mejora 3"):
        c.subir_archivo_screamer("video", "susto.mp4", MP4_CON_AUDIO)


def test_subir_otro_reemplaza_el_anterior_y_borrar_lo_quita(tmp_path):
    c, _ = con_screamer(mejoras=1, carpeta=tmp_path)
    c.subir_archivo_screamer("sonido", "grito.mp3", MP3)
    c.subir_archivo_screamer("sonido", "grito.wav", WAV)
    assert not (tmp_path / "sonido.mp3").exists() and (tmp_path / "sonido.wav").exists()
    r = c.borrar_archivo_screamer("sonido")
    assert r["sonido"] is None and not r["usar_sonido"]
    with pytest.raises(ErrorJuego, match="Primero sube"):
        c.guardar_screamer_personalizado({"usar_sonido": True})


def test_no_se_cambia_a_mitad_de_sesion():
    c, _ = con_screamer()
    c.iniciar("x", 30)
    with pytest.raises(ErrorJuego, match="no estés en una sesión"):
        c.guardar_screamer_personalizado({"estilo": "ojos"})


# --- lo que llega a la pantalla ----------------------------------------------------

def test_screamer_usa_el_estilo_elegido():
    c, reloj = con_screamer(limite=(1, 1))
    c.guardar_screamer_personalizado({"estilo": "alarma"})
    c.iniciar("x", 30)
    avanzar(c, reloj, 6, {"celular_en_mano"})
    s = ultimo_screamer(c)
    assert s["estilo"] == "alarma" and s["sonido"] is None and s["video"] is None
    assert "_detalle" not in s
    texto = str(s)
    assert "strike" not in texto and "limite" not in texto  # nunca revela los secretos


def test_al_azar_elige_un_estilo_de_verdad():
    c, reloj = con_screamer(limite=(1, 1))
    c._rng = random.Random(3)
    c.iniciar("x", 30)
    avanzar(c, reloj, 6, {"celular_en_mano"})
    estilos = {e["id"] for e in c.screamer_personalizado()["estilos"]} - {"azar"}
    assert ultimo_screamer(c)["estilo"] in estilos


def test_video_con_sonido_calla_el_sonido_del_estilo(tmp_path):
    c, reloj = con_screamer(mejoras=2, carpeta=tmp_path, limite=(1, 1))
    c.subir_archivo_screamer("sonido", "grito.mp3", MP3)
    r = c.subir_archivo_screamer("video", "susto.mp4", MP4_CON_AUDIO)
    assert r["video_con_audio"] is True
    c.iniciar("x", 30)
    avanzar(c, reloj, 6, {"celular_en_mano"})
    s = ultimo_screamer(c)
    assert s["video"].startswith("/api/screamer-propio/archivo/video")
    assert s["video_con_audio"] is True


def test_video_sin_sonido_deja_sonar_tu_sonido(tmp_path):
    c, reloj = con_screamer(mejoras=2, carpeta=tmp_path, limite=(1, 1))
    c.subir_archivo_screamer("sonido", "grito.mp3", MP3)
    c.subir_archivo_screamer("video", "susto.mp4", MP4_SIN_AUDIO)
    c.iniciar("x", 30)
    avanzar(c, reloj, 6, {"celular_en_mano"})
    s = ultimo_screamer(c)
    assert s["video"] and s["sonido"] and s["video_con_audio"] is False
