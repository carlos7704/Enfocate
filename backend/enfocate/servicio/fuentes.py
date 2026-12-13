"""De dónde salen las distracciones: la cámara y la PC reales, o un simulador.

El simulador sirve para probar todo sin cámara: las distracciones se prenden y
apagan con botones en la interfaz (solo en modo --simulado).
"""

import threading
import time

from enfocate.detector.camara import camara_tapada
from enfocate.detector.clasificador_pc import ClasificadorPC
from enfocate.detector.pc import VigilantePC

MOTIVOS = ["celular_en_mano", "pagina_o_juego_prohibido", "nadie_frente_a_camara", "camara_tapada"]


class FuenteSimulada:
    def __init__(self):
        self._activas: set[str] = set()
        self._lock = threading.Lock()

    def motivos(self) -> list[str]:
        return MOTIVOS

    def fijar(self, motivo: str, activo: bool) -> None:
        if motivo not in MOTIVOS:
            raise ValueError(f"Motivo desconocido: {motivo}")
        with self._lock:
            (self._activas.add if activo else self._activas.discard)(motivo)

    def simuladas(self) -> set[str]:
        """Solo las distracciones prendidas con los botones."""
        with self._lock:
            return set(self._activas)

    def activas(self) -> set[str]:
        return self.simuladas()

    def iniciar(self) -> None:
        pass

    def detener(self) -> None:
        with self._lock:
            self._activas.clear()


class FuenteSimuladaConPC(FuenteSimulada):
    """Modo --simulado: la cámara se finge con botones, pero la computadora se vigila de verdad.

    Así puedes probar páginas y juegos prohibidos (por ejemplo, abrir YouTube) sin cámara.
    """

    def __init__(self, reglas: dict, listas=None):
        super().__init__()
        self._reglas = reglas
        self._listas = listas or (lambda: {})
        self._vigilante: VigilantePC | None = None

    def iniciar(self) -> None:
        if self._vigilante and self._vigilante.is_alive():
            return
        self._vigilante = VigilantePC(ClasificadorPC({**self._reglas, **self._listas()}))
        self._vigilante.start()

    def detener(self) -> None:
        super().detener()
        if self._vigilante:
            self._vigilante.detener()
            self._vigilante = None

    def activas(self) -> set[str]:
        pc = set(self._vigilante.motivos) if self._vigilante else set()
        return super().activas() | pc

    def descripcion_pc(self) -> str:
        """Qué ventana ve el vigilante ahora (solo para la terminal en modo depuración)."""
        v = self._vigilante
        if not v:
            return "sin vigilar"
        if v.error:
            return f"error leyendo la ventana: {v.error}"
        if v.ventana is None:
            return "no pude leer la ventana activa"
        return f"'{v.ventana.titulo[:60]}' ({v.ventana.proceso or '?'})"


class FuenteReal:
    """Cámara (en un hilo propio, sin ventana) y PC (en otro hilo)."""

    def __init__(self, reglas: dict, listas=None, usar_camara=None):
        self._reglas = reglas
        # Función que dice si Carlos tiene la cámara encendida en Ajustes (se lee al iniciar cada sesión).
        self._usar_camara = usar_camara or (lambda: True)
        # Función que da las listas de programas y sitios que Carlos editó en la app.
        self._listas = listas or (lambda: {})
        self._ajustes = reglas["camara"]
        self._vigilante: VigilantePC | None = None
        self._hilo: threading.Thread | None = None
        self._parar = threading.Event()
        self._activas_camara: set[str] = set()
        self.error_camara: str | None = None

    def iniciar(self) -> None:
        if self._hilo and self._hilo.is_alive():
            return
        self._parar.clear()
        self.error_camara = None
        self._vigilante = VigilantePC(ClasificadorPC({**self._reglas, **self._listas()}))
        self._vigilante.start()
        if not self._usar_camara():
            print("Cámara apagada en Ajustes: solo vigilo la computadora.")
            return
        self._hilo = threading.Thread(target=self._ciclo_camara, daemon=True)
        self._hilo.start()

    def detener(self) -> None:
        self._parar.set()
        if self._vigilante:
            self._vigilante.detener()
        self._activas_camara = set()

    def activas(self) -> set[str]:
        pc = set(self._vigilante.motivos) if self._vigilante else set()
        return pc | self._activas_camara

    def descripcion_pc(self) -> str:
        """Qué ventana ve el vigilante ahora (solo para la terminal en modo depuración)."""
        v = self._vigilante
        if not v:
            return "sin vigilar"
        if v.error:
            return f"error leyendo la ventana: {v.error}"
        if v.ventana is None:
            return "no pude leer la ventana activa"
        return f"'{v.ventana.titulo[:60]}' ({v.ventana.proceso or '?'})"

    def _ciclo_camara(self) -> None:
        from enfocate.detector.celular import DetectorCelular, SeguidorCaja, SuavizadorVisible
        from enfocate.detector.prueba_camara import abrir_camara

        a = self._ajustes
        try:
            detector = DetectorCelular(modelo=a["modelo"], confianza_minima=a["confianza_continuar"], imgsz=a["imgsz"])
        except Exception as error:  # sin ultralytics o sin internet para bajar el modelo
            self.error_camara = f"No pude cargar la IA: {error}"
            print(self.error_camara)
            return
        camara = abrir_camara()
        if not camara.isOpened():
            self.error_camara = "No pude abrir la cámara."
            print(self.error_camara)
            return
        por_segundo = a["revisiones_por_segundo"]
        seguidor = SeguidorCaja(a["confianza_iniciar"], a["confianza_continuar"], a["revisiones_antes_de_soltar"])
        suav_celular = SuavizadorVisible(a["suavizado"]["ventana"], a["suavizado"]["minimo_detecciones"])
        suav_persona = SuavizadorVisible(max(1, int(a["segundos_sin_persona_para_ausente"] * por_segundo)), 1)
        try:
            while not self._parar.is_set():
                inicio = time.monotonic()
                ok, imagen = camara.read()
                if not ok:
                    self.error_camara = "La cámara dejó de enviar imágenes."
                    break
                activas = set()
                if camara_tapada(imagen, a["brillo_maximo_camara_tapada"]):
                    activas.add("camara_tapada")
                    suav_celular.actualizar(seguidor.revisar([]))
                else:
                    celulares, persona = detector.detectar_con_persona(imagen)
                    if suav_celular.actualizar(seguidor.revisar(celulares)):
                        activas.add("celular_en_mano")
                    if not suav_persona.actualizar(persona):
                        activas.add("nadie_frente_a_camara")
                self._activas_camara = activas
                time.sleep(max(0.0, 1.0 / por_segundo - (time.monotonic() - inicio)))
        finally:
            camara.release()
            self._activas_camara = set()
