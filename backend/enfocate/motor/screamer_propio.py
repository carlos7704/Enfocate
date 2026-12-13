"""Archivos propios del screamer (sonido y video que sube el usuario).

Los archivos se quedan en la computadora, en una carpeta junto a la base de datos.
Nunca se suben a internet. Antes de guardarlos se revisa:
- la extensión (solo formatos que el navegador sabe reproducir),
- los primeros bytes del archivo (que de verdad sea ese formato y no otra cosa renombrada),
- el tamaño máximo.
"""

import re
from pathlib import Path

MB = 1024 * 1024

# tipo -> extensión -> tipo MIME
FORMATOS = {
    "sonido": {".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".m4a": "audio/mp4"},
    "video": {".mp4": "video/mp4", ".webm": "video/webm"},
}
TAMANO_MAXIMO = {"sonido": 5 * MB, "video": 50 * MB}


class ArchivoNoValido(Exception):
    """El archivo no se puede usar. El mensaje se muestra tal cual."""


def _formato_real(datos: bytes) -> str | None:
    """Reconoce el formato por sus primeros bytes ("firma" del archivo)."""
    if datos[:3] == b"ID3" or (len(datos) > 1 and datos[0] == 0xFF and datos[1] & 0xE0 == 0xE0):
        return ".mp3"
    if datos[:4] == b"RIFF" and datos[8:12] == b"WAVE":
        return ".wav"
    if datos[:4] == b"OggS":
        return ".ogg"
    if datos[:4] == b"\x1aE\xdf\xa3":
        return ".webm"
    if datos[4:8] == b"ftyp":
        marca = datos[8:12]
        return ".m4a" if marca in (b"M4A ", b"M4B ") else ".mp4"
    return None


def validar(tipo: str, nombre: str, datos: bytes) -> str:
    """Revisa el archivo y devuelve la extensión con la que se guardará."""
    if tipo not in FORMATOS:
        raise ArchivoNoValido("Tipo de archivo desconocido.")
    permitidas = FORMATOS[tipo]
    lista = ", ".join(e[1:].upper() for e in permitidas)
    extension = Path(nombre or "").suffix.lower()
    if extension not in permitidas:
        raise ArchivoNoValido(f"Formato no permitido. Usa {lista}.")
    if not datos:
        raise ArchivoNoValido("El archivo está vacío.")
    maximo = TAMANO_MAXIMO[tipo]
    if len(datos) > maximo:
        raise ArchivoNoValido(f"El archivo pesa demasiado (máximo {maximo // MB} MB).")
    real = _formato_real(datos[:64])
    # Un .m4a y un .mp4 comparten la misma "caja" ftyp; para el sonido se acepta cualquiera de los dos.
    if tipo == "sonido" and extension == ".m4a" and real in (".m4a", ".mp4"):
        return extension
    if real != extension:
        raise ArchivoNoValido(f"El archivo no es un {extension[1:].upper()} de verdad. Usa {lista}.")
    return extension


def video_tiene_audio(datos: bytes) -> bool:
    """¿El video trae pista de sonido? Busca la pista de audio dentro del archivo."""
    # MP4: cada pista tiene una caja "hdlr" con su tipo; las de audio dicen "soun".
    if re.search(rb"hdlr.{8}soun", datos, re.S):
        return True
    # WebM: las pistas de audio declaran un códec que empieza con "A_" (A_OPUS, A_VORBIS...).
    return bool(re.search(rb"\x86.A_(OPUS|VORBIS|AAC|MPEG)", datos, re.S))


def ruta_guardada(carpeta: Path, tipo: str) -> Path | None:
    for extension in FORMATOS.get(tipo, {}):
        ruta = carpeta / f"{tipo}{extension}"
        if ruta.is_file():
            return ruta
    return None


def guardar(carpeta: Path, tipo: str, extension: str, datos: bytes) -> Path:
    """Guarda el archivo (reemplaza el anterior del mismo tipo)."""
    carpeta.mkdir(parents=True, exist_ok=True)
    borrar(carpeta, tipo)
    destino = carpeta / f"{tipo}{extension}"
    temporal = destino.with_suffix(destino.suffix + ".tmp")
    temporal.write_bytes(datos)
    temporal.replace(destino)
    return destino


def borrar(carpeta: Path, tipo: str) -> None:
    for extension in FORMATOS.get(tipo, {}):
        (carpeta / f"{tipo}{extension}").unlink(missing_ok=True)


def tipo_mime(ruta: Path) -> str:
    for formatos in FORMATOS.values():
        if ruta.suffix.lower() in formatos:
            return formatos[ruta.suffix.lower()]
    return "application/octet-stream"
