"""Prueba del detector de PC con el motor de strikes, en la terminal.

Cómo correrlo (desde la carpeta backend, con el entorno virtual activado):

    pip install pywinctl psutil pynput
    python -m enfocate.detector.prueba_pc

Cada segundo muestra la ventana activa, las distracciones que detecta y, si
"depuracion.mostrar_datos_secretos" está en true, los datos secretos del motor.
Abre una página o programa de las listas de config/reglas.json y espera.
Presiona Ctrl+C para salir.
"""

import time

from enfocate.config import cargar
from enfocate.detector.clasificador_pc import ClasificadorPC
from enfocate.detector.pc import MonitorInactividad, procesos_abiertos, ventana_activa
from enfocate.motor.depuracion import linea_depuracion
from enfocate.motor.strikes import MotorStrikes


def main() -> None:
    reglas = cargar("reglas")
    clasificador = ClasificadorPC(reglas)
    motor = MotorStrikes(reglas)
    inactividad = MonitorInactividad()
    inactividad.iniciar()
    depurar = reglas["depuracion"]["mostrar_datos_secretos"]

    if not inactividad.disponible:
        print("Aviso: no pude leer teclado y mouse (en macOS pide permiso de accesibilidad).")
    print("Mirando tu computadora cada segundo. Ctrl+C para salir.\n")

    inicio = time.monotonic()
    try:
        while True:
            ahora = time.monotonic() - inicio
            ventana = ventana_activa()
            motivos = clasificador.motivos(ventana, procesos_abiertos())

            titulo = (ventana.titulo[:50] if ventana else "(sin ventana)")
            programa = ventana.proceso if ventana else "?"
            estado = f"ventana: {titulo} [{programa}] | inactivo: {inactividad.segundos_inactivo():.0f}s"
            if motivos:
                estado += f" | DISTRACCION: {list(motivos.values())[0]}"
            print(f"[{ahora:5.0f}s] {estado}")

            for evento in motor.actualizar(ahora, set(motivos)):
                print(f"          >>> {evento.tipo.upper()} ({evento.motivo})")
            if depurar:
                print(linea_depuracion(motor, ahora))
            time.sleep(1)
    except KeyboardInterrupt:
        print("\nListo.")
    finally:
        inactividad.detener()


if __name__ == "__main__":
    main()
