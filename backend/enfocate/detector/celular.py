"""Detección del celular con YOLO.

YOLO es una red neuronal que encuentra objetos en una imagen. El modelo
"yolo11n" ya viene entrenado con COCO, un conjunto de fotos que incluye la
clase "cell phone" (celular), así que no hay que entrenar nada.
"""

from collections import deque
from dataclasses import dataclass

NOMBRE_CLASE_CELULAR = "cell phone"
NOMBRE_CLASE_PERSONA = "person"


@dataclass
class Caja:
    """Un recuadro donde YOLO cree que hay un celular."""

    x1: int
    y1: int
    x2: int
    y2: int
    confianza: float  # de 0 a 1: qué tan seguro está el modelo
    clase: str = NOMBRE_CLASE_CELULAR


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
        self.id_persona = next(
            i for i, nombre in self.modelo.names.items() if nombre == NOMBRE_CLASE_PERSONA
        )

    def detectar(self, imagen) -> list[Caja]:
        """Solo celulares."""
        return self._inferir(imagen, [self.id_celular])

    def detectar_con_persona(self, imagen) -> tuple[list[Caja], bool]:
        """Celulares y, en la misma pasada de la IA, si hay alguien frente a la cámara."""
        cajas = self._inferir(imagen, [self.id_celular, self.id_persona], con_clase=True)
        celulares = [c for c in cajas if c.clase == NOMBRE_CLASE_CELULAR]
        hay_persona = any(c.clase == NOMBRE_CLASE_PERSONA and c.confianza >= 0.5 for c in cajas)
        return celulares, hay_persona

    def _inferir(self, imagen, clases: list[int], con_clase: bool = False) -> list[Caja]:
        resultado = self.modelo(
            imagen,
            classes=clases,
            conf=self.confianza_minima,
            imgsz=self.imgsz,
            verbose=False,
        )[0]
        cajas = []
        for caja in resultado.boxes:
            x1, y1, x2, y2 = (int(v) for v in caja.xyxy[0].tolist())
            clase = self.modelo.names[int(caja.cls[0])] if con_clase else NOMBRE_CLASE_CELULAR
            cajas.append(Caja(x1, y1, x2, y2, float(caja.conf[0]), clase))
        return cajas


def _iou(a: Caja, b: Caja) -> float:
    """Qué tanto se encima un recuadro con otro (0 = nada, 1 = idénticos)."""
    ancho = min(a.x2, b.x2) - max(a.x1, b.x1)
    alto = min(a.y2, b.y2) - max(a.y1, b.y1)
    if ancho <= 0 or alto <= 0:
        return 0.0
    interseccion = ancho * alto
    union = (a.x2 - a.x1) * (a.y2 - a.y1) + (b.x2 - b.x1) * (b.y2 - b.y1) - interseccion
    return interseccion / union


class SeguidorCaja:
    """Sigue UN celular entre revisiones para que el recuadro no parpadee.

    - Histéresis: para empezar a seguir un celular pide confianza alta
      (`confianza_iniciar`); una vez que lo sigue, acepta detecciones más
      débiles (`confianza_continuar`), que son las que suelen fallar cuando
      el celular se mueve o se ve de canto.
    - Memoria: si YOLO lo pierde, conserva el recuadro `max_perdidas`
      revisiones antes de soltarlo.
    - Suavizado de movimiento: el recuadro dibujado se acerca poco a poco
      al último detectado, en vez de saltar entre revisiones.
    """

    def __init__(
        self,
        confianza_iniciar: float = 0.45,
        confianza_continuar: float = 0.25,
        max_perdidas: int = 4,
        factor_movimiento: float = 0.35,
    ):
        self.confianza_iniciar = confianza_iniciar
        self.confianza_continuar = confianza_continuar
        self.max_perdidas = max_perdidas
        self.factor_movimiento = factor_movimiento
        self._objetivo: Caja | None = None
        self._dibujada: list[float] | None = None
        self._perdidas = 0

    def revisar(self, cajas: list[Caja]) -> bool:
        """Recibe las detecciones de una revisión; devuelve si se confirmó el celular."""
        elegida = self._elegir(cajas)
        if elegida is not None:
            self._objetivo = elegida
            self._perdidas = 0
            if self._dibujada is None:
                self._dibujada = [elegida.x1, elegida.y1, elegida.x2, elegida.y2]
            return True
        if self._objetivo is not None:
            self._perdidas += 1
            if self._perdidas > self.max_perdidas:
                self._objetivo = None
                self._dibujada = None
        return False

    def _elegir(self, cajas: list[Caja]) -> Caja | None:
        if self._objetivo is None:
            fuertes = [c for c in cajas if c.confianza >= self.confianza_iniciar]
            return max(fuertes, key=lambda c: c.confianza) if fuertes else None
        candidatas = [c for c in cajas if c.confianza >= self.confianza_continuar]
        if not candidatas:
            return None
        # Entre varias, la que más se encima con el celular que ya seguimos.
        mejor = max(candidatas, key=lambda c: _iou(c, self._objetivo))
        return mejor if _iou(mejor, self._objetivo) > 0 else max(candidatas, key=lambda c: c.confianza)

    def caja_para_dibujar(self) -> Caja | None:
        """Llamar en cada cuadro: mueve el recuadro un poco hacia el objetivo."""
        if self._objetivo is None or self._dibujada is None:
            return None
        meta = (self._objetivo.x1, self._objetivo.y1, self._objetivo.x2, self._objetivo.y2)
        for i in range(4):
            self._dibujada[i] += (meta[i] - self._dibujada[i]) * self.factor_movimiento
        x1, y1, x2, y2 = (int(v) for v in self._dibujada)
        return Caja(x1, y1, x2, y2, self._objetivo.confianza)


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
