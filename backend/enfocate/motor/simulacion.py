"""Simulación en consola del motor de strikes, sin cámara.

Cómo correrla (desde la carpeta backend, con el entorno virtual activado):

    python -m enfocate.motor.simulacion
    python -m enfocate.motor.simulacion --semilla 7

Simula 10 minutos de estudio con distracciones inventadas y muestra qué pasa.
Con la misma semilla sale siempre lo mismo; sin ella, cada vez es distinto.
"""

import argparse
import random

from enfocate.config import cargar
from enfocate.motor.screamers import elegir_screamer
from enfocate.motor.strikes import MotorStrikes

# (segundo en que empieza, segundo en que termina, motivo)
ESCENARIO = [
    (30, 33, "celular_en_mano"),  # muy corta: NO cuenta
    (60, 80, "celular_en_mano"),  # cuenta a los 5 s
    (95, 125, "pagina_o_juego_prohibido"),  # cae en enfriamiento, cuenta al salir
    (200, 290, "mirada_fuera"),  # larga: puede contar varias veces
    (400, 420, "celular_en_mano"),
    (450, 470, "camara_tapada"),
    (520, 560, "celular_en_mano"),
]
DURACION = 600
SCREAMERS = ["susto_1.mp4", "susto_2.mp4", "susto_3.mp4"]


def formato(segundos: float) -> str:
    return f"{int(segundos) // 60:02d}:{int(segundos) % 60:02d}"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--semilla", type=int, default=None)
    args = parser.parse_args()

    rng = random.Random(args.semilla)
    reglas = cargar("reglas")
    motor = MotorStrikes(reglas, rng=rng)
    ultimo = None

    print(f"Simulando {DURACION // 60} minutos (semilla: {args.semilla}).\n")
    for segundo in range(DURACION):
        activas = {m for ini, fin, m in ESCENARIO if ini <= segundo < fin}
        for evento in motor.actualizar(float(segundo), activas):
            if evento.tipo == "screamer":
                ultimo = elegir_screamer(SCREAMERS, ultimo, rng)
                print(f"[{formato(segundo)}] SCREAMER -> {ultimo}")
            else:
                print(f"[{formato(segundo)}] {evento.tipo} ({evento.motivo})")
    print("\nFin. El contador y el límite secretos nunca se muestran.")


if __name__ == "__main__":
    main()
