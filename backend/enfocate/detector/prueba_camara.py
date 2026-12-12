"""Ventana de prueba: abre la cámara y marca el celular cuando lo ve.

Cómo correrlo (desde la carpeta backend, con el entorno virtual activado):

    python -m enfocate.detector.prueba_camara

Presiona la tecla q con la ventana seleccionada para salir.
"""

import sys
import time

import cv2

from enfocate.config import cargar
from enfocate.detector.celular import ContadorVisible, DetectorCelular

VERDE = (0, 200, 0)
ROJO = (0, 0, 255)
BLANCO = (255, 255, 255)


def abrir_camara(indice: int = 0) -> cv2.VideoCapture:
    # En Windows, DirectShow abre la cámara más rápido que la opción por defecto.
    if sys.platform == "win32":
        return cv2.VideoCapture(indice, cv2.CAP_DSHOW)
    return cv2.VideoCapture(indice)


def main() -> None:
    segundos_para_contar = cargar("reglas")["segundos_para_contar"]["celular_en_mano"]

    print("Cargando el modelo de IA (la primera vez tarda porque lo descarga)...")
    detector = DetectorCelular()
    contador = ContadorVisible()

    camara = abrir_camara()
    if not camara.isOpened():
        print("No pude abrir la cámara. Revisa que esté conectada y que otra app no la use.")
        return

    print("Listo. Muestra tu celular a la cámara. Presiona q para salir.")
    while True:
        ok, imagen = camara.read()
        if not ok:
            print("La cámara dejó de enviar imágenes.")
            break

        cajas = detector.detectar(imagen)
        segundos = contador.actualizar(visible=bool(cajas), ahora=time.monotonic())
        distraccion = segundos >= segundos_para_contar

        for caja in cajas:
            color = ROJO if distraccion else VERDE
            cv2.rectangle(imagen, (caja.x1, caja.y1), (caja.x2, caja.y2), color, 2)
            cv2.putText(
                imagen, f"celular {caja.confianza:.0%}", (caja.x1, caja.y1 - 8),
                cv2.FONT_HERSHEY_SIMPLEX, 0.6, color, 2,
            )

        # OpenCV no dibuja acentos, por eso los textos en pantalla van sin ellos.
        if distraccion:
            texto, color = "DISTRACCION: contaria un strike", ROJO
        elif cajas:
            texto, color = f"Celular visible: {segundos:.1f} s de {segundos_para_contar} s", VERDE
        else:
            texto, color = "Sin celular", BLANCO
        cv2.putText(imagen, texto, (16, 32), cv2.FONT_HERSHEY_SIMPLEX, 0.8, color, 2)

        cv2.imshow("Enfocate - prueba de camara (q para salir)", imagen)
        if cv2.waitKey(1) & 0xFF == ord("q"):
            break

    camara.release()
    cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
