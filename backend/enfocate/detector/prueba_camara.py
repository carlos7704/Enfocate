"""Ventana de prueba: abre la cámara y marca el celular cuando lo ve.

Cómo correrlo (desde la carpeta backend, con el entorno virtual activado):

    python -m enfocate.detector.prueba_camara

Presiona la tecla q con la ventana seleccionada para salir.

Los ajustes de velocidad y precisión están en config/reglas.json, sección "camara".
"""

import sys
import time

import cv2

from enfocate.config import cargar
from enfocate.detector.celular import (
    ContadorVisible,
    DetectorCelular,
    SeguidorCaja,
    SuavizadorVisible,
)

VERDE = (0, 200, 0)
ROJO = (0, 0, 255)
BLANCO = (255, 255, 255)


def abrir_camara(indice: int = 0) -> cv2.VideoCapture:
    # En Windows, DirectShow abre la cámara más rápido que la opción por defecto.
    if sys.platform == "win32":
        return cv2.VideoCapture(indice, cv2.CAP_DSHOW)
    return cv2.VideoCapture(indice)


def main() -> None:
    reglas = cargar("reglas")
    segundos_para_contar = reglas["segundos_para_contar"]["celular_en_mano"]
    ajustes = reglas["camara"]

    print("Cargando el modelo de IA (la primera vez tarda porque lo descarga)...")
    detector = DetectorCelular(
        modelo=ajustes["modelo"],
        confianza_minima=ajustes["confianza_continuar"],
        imgsz=ajustes["imgsz"],
    )
    suavizador = SuavizadorVisible(
        ventana=ajustes["suavizado"]["ventana"],
        minimo=ajustes["suavizado"]["minimo_detecciones"],
    )
    seguidor = SeguidorCaja(
        confianza_iniciar=ajustes["confianza_iniciar"],
        confianza_continuar=ajustes["confianza_continuar"],
        max_perdidas=ajustes["revisiones_antes_de_soltar"],
    )
    contador = ContadorVisible()
    pausa_entre_revisiones = 1.0 / ajustes["revisiones_por_segundo"]

    camara = abrir_camara()
    if not camara.isOpened():
        print("No pude abrir la cámara. Revisa que esté conectada y que otra app no la use.")
        return

    print("Listo. Muestra tu celular a la cámara. Presiona q para salir.")
    visible = False
    ms_ia = 0.0
    ultima_revision = 0.0
    fps = 0.0
    anterior = time.monotonic()

    while True:
        ok, imagen = camara.read()
        if not ok:
            print("La cámara dejó de enviar imágenes.")
            break

        ahora = time.monotonic()
        fps = 0.9 * fps + 0.1 * (1.0 / max(ahora - anterior, 1e-6))
        anterior = ahora

        # La cámara da ~30 imágenes por segundo, pero la IA solo revisa unas
        # pocas por segundo. Entre revisiones se reusan los últimos recuadros.
        if ahora - ultima_revision >= pausa_entre_revisiones:
            inicio = time.monotonic()
            detectadas = detector.detectar(imagen)
            ms_ia = (time.monotonic() - inicio) * 1000
            ultima_revision = ahora
            visible = suavizador.actualizar(seguidor.revisar(detectadas))

        segundos = contador.actualizar(visible=visible, ahora=ahora)
        distraccion = segundos >= segundos_para_contar

        # El recuadro se mueve suave y se conserva unos instantes si la IA lo pierde.
        caja = seguidor.caja_para_dibujar()
        if caja is not None:
            color = ROJO if distraccion else VERDE
            cv2.rectangle(imagen, (caja.x1, caja.y1), (caja.x2, caja.y2), color, 2)
            cv2.putText(
                imagen, f"celular {caja.confianza:.0%}", (caja.x1, caja.y1 - 8),
                cv2.FONT_HERSHEY_SIMPLEX, 0.6, color, 2,
            )

        # OpenCV no dibuja acentos, por eso los textos en pantalla van sin ellos.
        if distraccion:
            texto, color = "DISTRACCION: contaria un strike", ROJO
        elif visible:
            texto, color = f"Celular visible: {segundos:.1f} s de {segundos_para_contar} s", VERDE
        else:
            texto, color = "Sin celular", BLANCO
        cv2.putText(imagen, texto, (16, 32), cv2.FONT_HERSHEY_SIMPLEX, 0.8, color, 2)
        cv2.putText(
            imagen, f"{fps:.0f} FPS | IA: {ms_ia:.0f} ms por revision",
            (16, imagen.shape[0] - 16), cv2.FONT_HERSHEY_SIMPLEX, 0.55, BLANCO, 1,
        )

        cv2.imshow("Enfocate - prueba de camara (q para salir)", imagen)
        if cv2.waitKey(1) & 0xFF == ord("q"):
            break

    camara.release()
    cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
