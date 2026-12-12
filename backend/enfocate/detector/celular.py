"""Detección del celular con YOLO.

YOLO es una red neuronal que encuentra objetos en una imagen. El modelo
"yolo11n" ya viene entrenado con COCO, un conjunto de fotos que incluye la
clase "cell phone" (celular), así que no hay que entrenar nada.
"""

from collections import deque
from dataclasses import dataclass

NOMBRE_CLASE_CELULAR = "cell phone"


@dataclass
class Caja:
    """Un recuadro donde YOLO cree que hay un celular."""

    x1: int
    y1: int
    x2: int
    y2: int
    confianza: float  # de 0 a 1: qué tan seguro está el modelo


class DetectorCelular:
    """Recibe imágenes de la cámara y devuelve dónde hay celulares."""

    def __init__(
        self,
        modelo: str = "yolo11n.pt",
        confianza_minima: float = 0.35,
        imgsz: int = 480,
    ):
        # Se importa aquí para que las pruebas no necesiten instalar YOLO.
        from ultralytics import YOLO

        # La primera vez descarga el modelo (unos 5 MB) en la carpeta actual.
        self.modelo = YOLO(modelo)
        self.confianza_minima = confianza_minima
        # Tamaño al que YOLO reduce la imagen: más chico = más rápido, menos preciso.
        self.imgsz = imgsz
        # Buscamos el número de la clase por su nombre, en vez de escribirlo fijo.
        self.id_celular = next(
            i for i, nombre in self.modelo.names.items() if nombre == NOMBRE_CLASE_CELULAR
        )

    def detectar(self, imagen) -> list[Caja]:
        resultado = self.modelo(
            imagen,
            classes=[self.id_celular],
            conf=self.confianza_minima,
            imgsz=self.imgsz,
            verbose=False,
        )[0]
        cajas = []
        for caja in resultado.boxes:
            x1, y1, x2, y2 = (int(v) for v in caja.xyxy[0].tolist())
            cajas.append(Caja(x1, y1, x2, y2, float(caja.conf[0])))
        return cajas


class SuavizadorVisible:
    """Evita el parpadeo: el objeto cuenta como visible si se detectó en
    al menos `minimo` de las últimas `ventana` revisiones.

    Así, un fallo suelto de YOLO no reinicia el contador, y una falsa
    detección aislada tampoco lo activa.
    """

    def __init__(self, ventana: int = 5, minimo: int = 3):
        self._historial: deque[bool] = deque(maxlen=ventana)
        self._minimo = minimo

    def actualizar(self, detectado: bool) -> bool:
        """Registra una revisión y devuelve si el objeto cuenta como visible."""
        self._historial.append(detectado)
        return sum(self._historial) >= self._minimo


class ContadorVisible:
    """Cuenta cuántos segundos seguidos lleva algo a la vista.

    Si el celular desaparece, el contador vuelve a cero. Más adelante el motor
    de strikes usará esto: si el celular lleva 5 s visible, cuenta una distracción.
    """

    def __init__(self):
        self._desde: float | None = None

    def actualizar(self, visible: bool, ahora: float) -> float:
        """Recibe si se ve el objeto y la hora actual; devuelve los segundos seguidos."""
        if not visible:
            self._desde = None
            return 0.0
        if self._desde is None:
            self._desde = ahora
        return ahora - self._desde
