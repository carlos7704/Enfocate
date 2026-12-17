"""Enfócate: la aplicación completa.

Cómo correrla (desde la carpeta backend, con el entorno virtual activado):

    python -m enfocate.app              # con cámara y PC reales
    python -m enfocate.app --simulado   # sin cámara: botones en vez de cámara (la PC sí se vigila)
    python -m enfocate.app --navegador  # abre en tu navegador en vez de una ventana propia

Qué hace:
1. Abre la base de datos (~/.enfocate/enfocate.db; en modo simulado usa otra aparte).
2. Arranca el servidor para la interfaz en http://127.0.0.1:8765.
3. Corre el ciclo que lee la cámara y la PC y se lo pasa al controlador.
4. Abre la ventana de la app (pywebview) o tu navegador.
"""

import argparse
import os
import random
import shutil
import threading
import time
import webbrowser
from datetime import datetime
from pathlib import Path

from enfocate.config import MEDIA_DIR, cargar
from enfocate.db.base import RUTA_POR_DEFECTO, BaseDatos
from enfocate.motor.depuracion import linea_depuracion
from enfocate.servicio.controlador import Controlador
from enfocate.detector.vista_previa import VistaPrevia
from enfocate.servicio.fuentes import FuenteReal, FuenteSimuladaConPC
from enfocate.sistema.notificaciones import notificar

FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"


class Ventana:
    """Controla la ventana de la app para que el screamer aparezca encima de todo."""

    def __init__(self):
        self.ventana = None
        self.pantalla_completa = False  # pywebview no lo informa: se lleva la cuenta aquí
        self._en_screamer = False
        self._screamer_puso_completa = False
        self.encima = False  # ajuste «Siempre encima de otras ventanas»

    def cerrar(self) -> None:
        """Botón "Salir": cierra la ventana; sin ventana propia, detiene el programa."""
        if self.ventana:
            self.ventana.destroy()  # webview.start() termina y main() hace la limpieza
        else:
            import _thread

            _thread.interrupt_main()  # como un Ctrl+C

    def alternar_pantalla_completa(self) -> bool:
        if self.ventana:
            self.ventana.toggle_fullscreen()
            self.pantalla_completa = not self.pantalla_completa
        return self.pantalla_completa

    def fijar_encima(self, si: bool) -> None:
        self.encima = si
        if self.ventana and not self._en_screamer:
            try:
                self.ventana.on_top = si
            except Exception as error:
                print("No pude cambiar «siempre encima»:", error)

    def poner_modo(self, modo: str) -> None:
        """completa = pantalla completa; maximizada = ventana que llena la pantalla; ventana = tamaño normal."""
        if not self.ventana:
            return
        quiere_completa = modo == "completa"
        if quiere_completa != self.pantalla_completa:
            self.alternar_pantalla_completa()
        try:
            if modo == "maximizada":
                self.ventana.maximize()
            elif modo == "ventana":
                self.ventana.restore()
        except Exception as error:
            print("No pude cambiar el tamaño de la ventana:", error)

    def screamer(self) -> None:
        if not self.ventana or self._en_screamer:
            return
        self._en_screamer = True
        try:
            self.ventana.restore()
            self.ventana.on_top = True
            # Si ya estaba en pantalla completa no se toca (alternar la quitaría).
            self._screamer_puso_completa = not self.pantalla_completa
            if self._screamer_puso_completa:
                self.alternar_pantalla_completa()
        except Exception as error:
            print("No pude poner la ventana al frente:", error)

    def fin_screamer(self) -> None:
        if not self.ventana or not self._en_screamer:
            return
        self._en_screamer = False
        try:
            if self._screamer_puso_completa:
                self.alternar_pantalla_completa()
            self.ventana.on_top = self.encima
        except Exception:
            pass


def ciclo(controlador: Controlador, fuente, parar: threading.Event, vista_previa=None) -> None:
    """Varias veces por segundo: lee las distracciones y se las pasa al controlador."""
    corriendo = False
    ultimo_debug = 0.0
    while not parar.is_set():
        en_sesion = controlador.fase in ("activa", "pausada", "descanso", "espera")
        if en_sesion and not corriendo:
            if vista_previa:
                vista_previa.detener(esperar=3)  # la cámara no se puede usar dos veces a la vez
            fuente.iniciar()
            corriendo = True
        elif not en_sesion and corriendo:
            fuente.detener()
            corriendo = False
        controlador.tick(fuente.activas() if controlador.fase == "activa" else set())
        if not en_sesion:
            controlador.revisar_recordatorio()

        ahora = time.monotonic()
        # Se lee cada vez porque se puede cambiar desde la pantalla Ajustes.
        depurar = controlador.reglas["depuracion"]["mostrar_datos_secretos"]
        if depurar and controlador.motor and controlador.fase == "activa" and ahora - ultimo_debug >= 5:
            ultimo_debug = ahora
            print(linea_depuracion(controlador.motor, ahora), "| distracciones:", sorted(fuente.activas()) or "ninguna")
            if hasattr(fuente, "descripcion_pc"):
                print("      ventana activa:", fuente.descripcion_pc())
        time.sleep(0.2)
    fuente.detener()


def main() -> None:
    parser = argparse.ArgumentParser(description="Enfocate")
    parser.add_argument("--simulado", action="store_true", help="sin camara: la camara se simula con botones; la PC se vigila de verdad")
    parser.add_argument("--navegador", action="store_true", help="abrir en el navegador en vez de una ventana")
    parser.add_argument("--sin-ventana", action="store_true", help="solo el servidor (para pruebas)")
    parser.add_argument("--semilla", type=int, default=None, help="hace repetible el limite secreto")
    parser.add_argument("--db", type=str, default=None, help="ruta de la base de datos")
    parser.add_argument("--demo", action="store_true", help="usa una base aparte con un mes de datos inventados (para ver cómo se ve)")
    args = parser.parse_args()

    reglas = cargar("reglas")
    economia = cargar("economia")
    puerto = reglas["servidor"]["puerto"]

    if args.demo:
        args.simulado = True  # en demo la cámara se simula con botones
    ruta_db = Path(args.db) if args.db else (
        RUTA_POR_DEFECTO.with_name("enfocate_demo.db") if args.demo
        else RUTA_POR_DEFECTO.with_name("enfocate_simulado.db") if args.simulado
        else RUTA_POR_DEFECTO
    )
    if args.demo and not args.db:
        # La demo se rehace cada vez: borra solo la base de demo y la vuelve a llenar
        # con fechas al día de hoy. La base real (enfocate.db) no se toca.
        for extra in ("", "-wal", "-shm"):
            Path(str(ruta_db) + extra).unlink(missing_ok=True)
    db = BaseDatos(ruta_db)
    if args.demo:
        from enfocate.demo import sembrar

        if sembrar(db):
            print("Modo demo: llené una base aparte con un mes de datos inventados.")
    abandonadas = db.marcar_abandonadas(datetime.now())
    if abandonadas:
        print(f"Aviso: {abandonadas} sesion(es) quedaron abiertas la ultima vez y se perdieron sus monedas.")

    # El sonido y el video de «Tu screamer» se quedan en tu computadora, junto a la base de datos.
    carpeta_propia = ruta_db.with_name(ruta_db.stem + "_screamer")
    if args.demo and not args.db:
        shutil.rmtree(carpeta_propia, ignore_errors=True)  # la demo empieza sin archivos propios
    controlador = Controlador(
        reglas, economia, db, MEDIA_DIR, rng=random.Random(args.semilla), carpeta_screamer_propio=carpeta_propia
    )
    simulador = FuenteSimuladaConPC(reglas, listas=controlador.listas_pc) if args.simulado else None
    fuente = simulador or FuenteReal(
        reglas, listas=controlador.listas_pc,
        usar_camara=lambda: controlador.reglas["camara"].get("usar_camara", True),
    )
    ventana = Ventana()
    controlador.al_screamer = ventana.screamer
    controlador.al_detectar = notificar

    import uvicorn

    from enfocate.api.servidor import crear_app

    vista_previa = None if args.simulado else VistaPrevia(reglas)
    app = crear_app(
        controlador, MEDIA_DIR, FRONTEND_DIST, simulador, ventana.fin_screamer, fuente, vista_previa,
        ventana=ventana,
    )
    servidor = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=puerto, log_level="warning"))
    threading.Thread(target=servidor.run, daemon=True).start()

    parar = threading.Event()
    threading.Thread(target=ciclo, args=(controlador, fuente, parar, vista_previa), daemon=True).start()

    url = f"http://127.0.0.1:{puerto}"
    print(f"Enfocate corriendo en {url}  (base de datos: {ruta_db})")
    print(f"Modo: {controlador.modo}{' | DEMO' if args.demo else ' | SIMULADO' if args.simulado else ''}")
    if not FRONTEND_DIST.joinpath("index.html").is_file():
        print("Aviso: falta compilar la interfaz (cd frontend; npm install; npm run build).")

    try:
        if args.sin_ventana or args.navegador:
            if args.navegador:
                webbrowser.open(url)
            print("Ctrl+C para salir.")
            while True:
                time.sleep(1)
        else:
            try:
                import webview
            except ImportError:
                print("pywebview no esta instalado; abro tu navegador.")
                webbrowser.open(url)
                while True:
                    time.sleep(1)
            # Permite que el screamer suene sin que tengas que hacer clic antes (WebView2 en Windows).
            os.environ.setdefault("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", "--autoplay-policy=no-user-gesture-required")
            cfg_ventana = controlador.reglas.get("ventana", {})
            modo = cfg_ventana.get("modo_al_abrir", "completa")
            completa = modo == "completa"
            ventana.encima = bool(cfg_ventana.get("siempre_encima", False))
            ventana.ventana = webview.create_window(
                "Enfocate", url, width=1100, height=780, min_size=(800, 600), fullscreen=completa,
                maximized=modo == "maximizada", on_top=ventana.encima,
            )
            ventana.pantalla_completa = completa
            webview.start()
    except KeyboardInterrupt:
        pass
    finally:
        controlador.abandonar_por_salida()
        parar.set()
        servidor.should_exit = True
        print("Enfocate cerrado.")


if __name__ == "__main__":
    main()
