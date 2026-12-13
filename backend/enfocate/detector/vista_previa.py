"""Prueba de cámara dentro de la app (pantalla Ajustes).

Abre la cámara y la IA en un hilo aparte, dibuja lo que ve (celulares en rojo,
personas en verde) y guarda la última imagen como JPEG para que la interfaz la
muestre. Si nadie pide imágenes por unos segundos, suelta la cámara sola.
"""

import threading
import time

ESPERA_PARA_SOLTAR_S = 4.0


class VistaPrevia:
    def __init__(self, reglas: dict):
        self._reglas = reglas
        self._lock = threading.Lock()
        self._hilo: threading.Thread | None = None
        self._ultimo_pedido = 0.0
        self._parar = threading.Event()
        self.estado = "apagada"  # apagada, cargando, lista, error
        self.error: str | None = None
        self.jpeg: bytes | None = None
        self.datos = {"celular": False, "persona": False, "tapada": False}

    def pedir(self) -> dict:
        """La interfaz llama esto varias veces por segundo mientras la prueba está abierta."""
        with self._lock:
            self._ultimo_pedido = time.monotonic()
            if not (self._hilo and self._hilo.is_alive()):
                self._parar.clear()
                self.estado, self.error, self.jpeg = "cargando", None, None
                self._hilo = threading.Thread(target=self._ciclo, daemon=True)
                self._hilo.start()
            return {"estado": self.estado, "error": self.error, **self.datos}

    def detener(self, esperar: float = 0.0) -> None:
        """Suelta la cámara. Con esperar > 0 espera a que el hilo termine (antes de una sesión)."""
        self._parar.set()
        hilo = self._hilo
        if esperar and hilo and hilo.is_alive() and hilo is not threading.current_thread():
            hilo.join(esperar)

    def _ciclo(self) -> None:
        try:
            import cv2

            from enfocate.detector.camara import camara_tapada
            from enfocate.detector.celular import DetectorCelular
            from enfocate.detector.prueba_camara import abrir_camara
        except Exception as error:  # falta opencv o ultralytics
            self.estado, self.error = "error", f"Faltan librerías de la cámara: {error}"
            return

        a = self._reglas["camara"]
        try:
            detector = DetectorCelular(modelo=a["modelo"], confianza_minima=a["confianza_continuar"], imgsz=a["imgsz"])
        except Exception as error:
            self.estado, self.error = "error", f"No pude cargar la IA: {error}"
            return
        camara = abrir_camara()
        if not camara.isOpened():
            self.estado, self.error = "error", "No pude abrir la cámara. ¿La está usando otra app?"
            return
        try:
            while not self._parar.is_set() and time.monotonic() - self._ultimo_pedido < ESPERA_PARA_SOLTAR_S:
                ok, imagen = camara.read()
                if not ok:
                    self.estado, self.error = "error", "La cámara dejó de enviar imágenes."
                    return
                tapada = camara_tapada(imagen, a["brillo_maximo_camara_tapada"])
                celular = persona = False
                if not tapada:
                    cajas = detector._inferir(imagen, [detector.id_celular, detector.id_persona], con_clase=True)
                    for c in cajas:
                        es_celular = c.clase == "cell phone"
                        if es_celular and c.confianza < a["confianza_iniciar"]:
                            continue
                        if not es_celular and c.confianza < 0.5:
                            continue
                        celular |= es_celular
                        persona |= not es_celular
                        color = (60, 60, 255) if es_celular else (120, 220, 90)
                        nombre = "celular" if es_celular else "persona"
                        cv2.rectangle(imagen, (c.x1, c.y1), (c.x2, c.y2), color, 3)
                        cv2.putText(imagen, f"{nombre} {c.confianza:.0%}", (c.x1 + 4, max(20, c.y1 - 8)),
                                    cv2.FONT_HERSHEY_SIMPLEX, 0.7, color, 2)
                ok, jpeg = cv2.imencode(".jpg", imagen, [cv2.IMWRITE_JPEG_QUALITY, 70])
                if ok:
                    self.jpeg = jpeg.tobytes()
                self.datos = {"celular": celular, "persona": persona, "tapada": tapada}
                self.estado = "lista"
                time.sleep(0.12)
        finally:
            camara.release()
            if self.estado != "error":
                self.estado = "apagada"
            self.jpeg = None
