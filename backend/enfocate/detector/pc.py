"""Lectura del sistema: ventana activa, programas abiertos e inactividad.

Todo es multiplataforma (Windows, macOS y Linux) y se importa solo cuando se
usa. Si algo no está disponible en tu sistema, devuelve None o un valor vacío
en vez de romper el programa.
"""

import threading
import time

from enfocate.detector.clasificador_pc import Ventana, normalizar


def ventana_activa() -> Ventana | None:
    try:
        import pywinctl

        ventana = pywinctl.getActiveWindow()
    except Exception:
        return None
    if ventana is None:
        return None

    proceso = ""
    try:
        import psutil

        proceso = psutil.Process(ventana.getPID()).name()
    except Exception:
        pass  # sin el nombre del programa igual sirve el título
    return Ventana(titulo=ventana.title or "", proceso=proceso)


def procesos_abiertos() -> set[str]:
    try:
        import psutil

        return {normalizar(p.info["name"] or "") for p in psutil.process_iter(["name"])} - {""}
    except Exception:
        return set()


class MonitorInactividad:
    """Cuenta cuántos segundos llevas sin tocar teclado ni mouse.

    Solo es una señal de apoyo: leer en pantalla no genera actividad, así que
    por sí sola nunca cuenta como distracción.
    """

    def __init__(self):
        self._ultimo = time.monotonic()
        self._escuchas = []
        self.disponible = False

    def iniciar(self) -> None:
        try:
            from pynput import keyboard, mouse

            marcar = self._marcar
            self._escuchas = [
                keyboard.Listener(on_press=marcar),
                mouse.Listener(on_move=marcar, on_click=marcar, on_scroll=marcar),
            ]
            for escucha in self._escuchas:
                escucha.start()
            self.disponible = True
        except Exception:
            self.disponible = False

    def _marcar(self, *_args) -> None:
        self._ultimo = time.monotonic()

    def segundos_inactivo(self) -> float:
        return time.monotonic() - self._ultimo

    def detener(self) -> None:
        for escucha in self._escuchas:
            escucha.stop()


class VigilantePC(threading.Thread):
    """Mira la computadora cada segundo en segundo plano, para no frenar la cámara."""

    def __init__(self, clasificador, cada_s: float = 1.0):
        super().__init__(daemon=True)
        self._clasificador = clasificador
        self._cada_s = cada_s
        self._parar = threading.Event()
        self.ventana: Ventana | None = None
        self.motivos: dict[str, str] = {}
        self.error: str | None = None

    def run(self) -> None:
        while not self._parar.is_set():
            # Un error raro (por ejemplo, una ventana que se cerró justo al leerla)
            # no debe apagar la vigilancia para el resto de la sesión.
            try:
                ventana = ventana_activa()
                self.motivos = self._clasificador.motivos(ventana, procesos_abiertos())
                self.ventana = ventana
                self.error = None
            except Exception as error:
                self.error = str(error)
            self._parar.wait(self._cada_s)

    def detener(self) -> None:
        self._parar.set()
