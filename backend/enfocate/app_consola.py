"""Versión funcional de Enfócate para probar en una sesión real (sin interfaz React todavía).

Cómo correrla (desde la carpeta backend, con el entorno virtual activado):

    python -m enfocate.app_consola

Junta todo lo construido: cámara (celular, cámara tapada, nadie frente a la
cámara), PC (programas y sitios prohibidos), motor de strikes y screamer.

En la ventana de la cámara:
    p = pausar / reanudar        q = terminar la sesión
    s = activar escudo (atajo de prueba)   r = radar: ver strikes (atajo de prueba)
"""

import time

import cv2

from enfocate.config import MEDIA_DIR, cargar
from enfocate.detector.camara import camara_tapada
from enfocate.detector.celular import DetectorCelular, SeguidorCaja, SuavizadorVisible
from enfocate.detector.clasificador_pc import ClasificadorPC
from enfocate.detector.prueba_camara import abrir_camara
from enfocate.detector.pc import MonitorInactividad, VigilantePC
from enfocate.motor.depuracion import linea_depuracion
from enfocate.motor.reproductor import listar_screamers, pitido, reproducir
from enfocate.motor.screamers import elegir_screamer
from enfocate.motor.sesion import Sesion
from enfocate.motor.strikes import MotorStrikes

VERDE, ROJO, BLANCO, AMARILLO = (0, 200, 0), (0, 0, 255), (255, 255, 255), (0, 220, 255)


def pedir_minutos() -> float:
    while True:
        texto = input("Cuantos minutos vas a estudiar? (Enter = 25): ").strip()
        if not texto:
            return 25.0
        try:
            minutos = float(texto)
            if minutos > 0:
                return minutos
        except ValueError:
            pass
        print("Escribe un numero mayor que 0, por ejemplo 25.")


def tiempo(segundos: float) -> str:
    return f"{int(segundos) // 60:02d}:{int(segundos) % 60:02d}"


def texto(imagen, linea: str, x: int, y: int, color=BLANCO, escala: float = 0.6) -> None:
    cv2.putText(imagen, linea, (x, y), cv2.FONT_HERSHEY_SIMPLEX, escala, color, 2)


def mostrar_resumen(sesion: Sesion) -> None:
    r = sesion.resumen()
    print("\n" + "=" * 50)
    print("SESION FINALIZADA")
    print(f"  Mision:          {r.mision}")
    print(f"  Tiempo activo:   {tiempo(r.segundos_activos)} de {r.minutos_planeados:g} min planeados")
    print(f"  Tiempo enfocado: {tiempo(r.segundos_enfocados)} ({r.porcentaje_enfocado:.0f}%)")
    print(f"  Pausas:          {r.pausas}")
    print(f"  Strikes:         {r.strikes}")
    print(f"  Screamers:       {r.screamers}")
    print("=" * 50)


def main() -> None:
    reglas = cargar("reglas")
    ajustes = reglas["camara"]
    depurar = reglas["depuracion"]["mostrar_datos_secretos"]

    # --- Estado "preparada": misión y duración --------------------------------
    print("=== ENFOCATE: sesion de estudio ===\n")
    mision = input("Mision de esta sesion (ej: resolver 3 ejercicios): ").strip() or "(sin mision)"
    sesion = Sesion(pedir_minutos(), mision)
    screamers = listar_screamers(MEDIA_DIR)
    if screamers:
        print(f"\nScreamers encontrados: {len(screamers)}")
    else:
        print(f"\nNo hay videos en {MEDIA_DIR}.")
        print("Se usara un aviso rojo con pitido. Pon tus videos ahi para probar el screamer real.")
    if depurar:
        print("Modo depuracion: veras los datos secretos en esta terminal.")
    input("\nPresiona Enter para iniciar (se abre la camara)... ")

    print("Cargando la IA (la primera vez descarga el modelo)...")
    detector = DetectorCelular(
        modelo=ajustes["modelo"], confianza_minima=ajustes["confianza_continuar"], imgsz=ajustes["imgsz"]
    )
    por_segundo = ajustes["revisiones_por_segundo"]
    seguidor = SeguidorCaja(
        confianza_iniciar=ajustes["confianza_iniciar"],
        confianza_continuar=ajustes["confianza_continuar"],
        max_perdidas=ajustes["revisiones_antes_de_soltar"],
    )
    suav_celular = SuavizadorVisible(ajustes["suavizado"]["ventana"], ajustes["suavizado"]["minimo_detecciones"])
    suav_persona = SuavizadorVisible(
        ventana=max(1, int(ajustes["segundos_sin_persona_para_ausente"] * por_segundo)), minimo=1
    )
    motor = MotorStrikes(reglas)
    vigilante = VigilantePC(ClasificadorPC(reglas))
    inactividad = MonitorInactividad()

    camara = abrir_camara()
    if not camara.isOpened():
        print("No pude abrir la camara. Revisa que este conectada y que otra app no la use.")
        return
    vigilante.start()
    inactividad.iniciar()

    ahora = time.monotonic()
    sesion.iniciar(ahora)
    print("\nSesion ACTIVA. En la ventana de la camara: p pausa, q terminar, s escudo, r radar.\n")

    pausa_entre_revisiones = 1.0 / por_segundo
    ultima_revision = ultimo_estado = 0.0
    celular_visible = tapada = ausente = False
    persona_presente = True
    aviso, aviso_hasta, aviso_color = "", 0.0, ROJO
    ultimo_screamer = None

    try:
        while True:
            ok, imagen = camara.read()
            if not ok:
                print("La camara dejo de enviar imagenes.")
                break
            ahora = time.monotonic()

            if sesion.estado == "activa":
                # --- La IA revisa unas pocas veces por segundo ---
                if ahora - ultima_revision >= pausa_entre_revisiones:
                    ultima_revision = ahora
                    tapada = camara_tapada(imagen, ajustes["brillo_maximo_camara_tapada"])
                    if tapada:
                        celular_visible = suav_celular.actualizar(seguidor.revisar([]))
                    else:
                        celulares, hay_persona = detector.detectar_con_persona(imagen)
                        celular_visible = suav_celular.actualizar(seguidor.revisar(celulares))
                        persona_presente = suav_persona.actualizar(hay_persona)
                    ausente = not tapada and not persona_presente

                # --- Qué distracciones hay ahora ---
                activas = set(vigilante.motivos)
                if celular_visible:
                    activas.add("celular_en_mano")
                if tapada:
                    activas.add("camara_tapada")
                if ausente:
                    activas.add("nadie_frente_a_camara")

                for evento in motor.actualizar(ahora, activas):
                    if evento.tipo == "strike":
                        sesion.strikes += 1
                        aviso, aviso_hasta, aviso_color = f"STRIKE: {evento.motivo}", ahora + 2, AMARILLO
                        print(f"[{tiempo(sesion.segundos_activos())}] STRIKE ({evento.motivo})")
                    elif evento.tipo == "escudo_absorbio":
                        aviso, aviso_hasta, aviso_color = "ESCUDO: strike absorbido", ahora + 2, VERDE
                        print(f"[{tiempo(sesion.segundos_activos())}] ESCUDO absorbio un strike")
                    elif evento.tipo == "screamer":
                        sesion.screamers += 1
                        ultimo_screamer = elegir_screamer(screamers, ultimo_screamer)
                        print(f"[{tiempo(sesion.segundos_activos())}] SCREAMER -> {ultimo_screamer or '(aviso de prueba)'}")
                        if ultimo_screamer is None or not reproducir(ultimo_screamer):
                            pitido()
                            aviso, aviso_hasta, aviso_color = "!!! SCREAMER !!!", ahora + 3, ROJO
                sesion.tick(ahora, distraido=bool(activas))

                if sesion.terminada_por_tiempo():
                    print("\nSe acabo el tiempo planeado.")
                    break

            # --- Estado en la terminal cada 5 s (con datos secretos si se pidio) ---
            if sesion.estado == "activa" and ahora - ultimo_estado >= 5:
                ultimo_estado = ahora
                v = vigilante.ventana
                print(
                    f"[{tiempo(sesion.segundos_activos())}] ventana: {(v.titulo[:40] if v else '?')} | "
                    f"inactivo {inactividad.segundos_inactivo():.0f}s | distracciones: {sorted(activas) or 'ninguna'}"
                )
                if depurar:
                    print(linea_depuracion(motor, ahora))

            # --- Dibujo ---
            caja = seguidor.caja_para_dibujar()
            if caja is not None and sesion.estado == "activa":
                cv2.rectangle(imagen, (caja.x1, caja.y1), (caja.x2, caja.y2), ROJO if celular_visible else VERDE, 2)
            if ahora < aviso_hasta:
                if aviso_color == ROJO and "SCREAMER" in aviso:
                    cv2.rectangle(imagen, (0, 0), (imagen.shape[1] - 1, imagen.shape[0] - 1), ROJO, 40)
                texto(imagen, aviso, 16, 90, aviso_color, 0.9)
            restante = max(0.0, sesion.minutos_planeados * 60 - sesion.segundos_activos())
            texto(imagen, f"{sesion.estado.upper()}  quedan {tiempo(restante)}", 16, 28)
            texto(imagen, f"Mision: {sesion.mision[:40]}", 16, 56, BLANCO, 0.5)
            if sesion.estado == "activa" and activas:
                texto(imagen, "Distraccion: " + ", ".join(sorted(activas)), 16, imagen.shape[0] - 36, ROJO, 0.5)
            texto(imagen, "p pausa | q terminar | s escudo | r radar", 16, imagen.shape[0] - 12, BLANCO, 0.45)
            cv2.imshow("Enfocate", imagen)

            tecla = cv2.waitKey(1) & 0xFF
            if tecla == ord("q"):
                break
            if tecla == ord("p"):
                if sesion.estado == "activa":
                    sesion.pausar(ahora)
                    motor.pausar()
                    print("PAUSADA")
                elif sesion.estado == "pausada":
                    sesion.reanudar(ahora)
                    motor.reanudar()
                    print("ACTIVA de nuevo")
            elif tecla == ord("s"):
                print("Escudo activado." if motor.activar_escudo() else "Ya tenias un escudo.")
            elif tecla == ord("r"):
                print(f"RADAR: llevas {motor.consultar_radar()} strikes.")
    except KeyboardInterrupt:
        pass
    finally:
        sesion.finalizar(time.monotonic())
        camara.release()
        cv2.destroyAllWindows()
        vigilante.detener()
        inactividad.detener()

    mostrar_resumen(sesion)


if __name__ == "__main__":
    main()
