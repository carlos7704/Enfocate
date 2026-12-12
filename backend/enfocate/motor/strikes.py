"""Motor de strikes: decide cuándo una distracción cuenta y cuándo suena el screamer.

Es lógica pura: no abre la cámara, no mira el reloj ni usa archivos. Quien lo
use (más adelante, el servidor) le dice qué hora es y qué distracciones hay
activas en este momento. Gracias a eso se puede probar con eventos falsos.

Reglas (valores en config/reglas.json):
- Una distracción cuenta como strike si dura seguida su tiempo mínimo
  ("segundos_para_contar").
- Después de cada strike hay un enfriamiento: nada cuenta durante ese tiempo.
- Hay un límite secreto de strikes. Al llegar a él suena el screamer, el
  contador vuelve a 0 y se sortea un límite nuevo.
- El contador y el límite son privados: nadie fuera de este archivo los lee,
  salvo que se use el radar de la tienda.
"""

import random
from dataclasses import dataclass


@dataclass(frozen=True)
class Evento:
    """Algo que pasó en la sesión y que otras partes del programa deben saber."""

    tipo: str  # "strike", "escudo_absorbio" o "screamer"
    motivo: str  # por ejemplo "celular_en_mano"
    ahora: float


class MotorStrikes:
    def __init__(
        self,
        reglas: dict,
        rng: random.Random | None = None,
        modo_probabilidad_creciente: bool = False,
    ):
        self._umbrales: dict[str, float] = reglas["segundos_para_contar"]
        self._enfriamiento: float = reglas["enfriamiento_tras_strike_s"]
        self._limite_config: dict = reglas["limite_secreto"]
        self._probabilidades: list[float] = reglas["limite_secreto_alternativo"]["probabilidades"]
        self._creciente = modo_probabilidad_creciente
        self._rng = rng or random.Random()

        self._contador = 0  # strikes acumulados desde el último screamer (secreto)
        self._limite = self._sortear_limite()  # secreto
        self._desde: dict[str, float] = {}  # motivo -> desde cuándo está activo
        self._fin_enfriamiento = float("-inf")
        self._corriendo = True
        self._escudo = False

    # --- Control de la sesión -------------------------------------------------

    def pausar(self) -> None:
        """En pausa no cuenta nada y se olvidan las distracciones a medias."""
        self._corriendo = False
        self._desde.clear()

    def reanudar(self) -> None:
        self._corriendo = True

    def activar_escudo(self) -> bool:
        """Compra de la tienda: absorbe el siguiente strike. Devuelve False si ya había uno."""
        if self._escudo:
            return False
        self._escudo = True
        return True

    def escudo_activo(self) -> bool:
        return self._escudo

    def consultar_radar(self) -> int:
        """Compra de la tienda: cuántos strikes lleva el contador secreto."""
        return self._contador

    def estado_depuracion(self, ahora: float) -> dict:
        """SOLO PARA DESARROLLO: revela los datos secretos para comprobar que todo funciona.

        Quien la llame debe respetar "depuracion.mostrar_datos_secretos" de
        config/reglas.json. Nunca debe llegar a la interfaz React.
        """
        estado = {
            "strikes": self._contador,
            "limite": None if self._creciente else self._limite,
            "enfriamiento_restante_s": max(0.0, self._fin_enfriamiento - ahora),
            "acumulando_s": {m: round(ahora - d, 1) for m, d in self._desde.items()},
            "escudo": self._escudo,
        }
        if self._creciente:
            posicion = min(self._contador, len(self._probabilidades) - 1)
            estado["probabilidad_del_siguiente_strike"] = self._probabilidades[posicion]
        return estado

    # --- Corazón del motor ----------------------------------------------------

    def actualizar(self, ahora: float, activas: set[str]) -> list[Evento]:
        """Llamar seguido con la hora (en segundos) y las distracciones activas ahora.

        Devuelve los eventos que ocurrieron en este momento (casi siempre vacío).
        """
        if not self._corriendo:
            return []
        if ahora < self._fin_enfriamiento:
            self._desde.clear()  # durante el enfriamiento no se acumula tiempo
            return []

        for motivo in list(self._desde):
            if motivo not in activas:
                del self._desde[motivo]  # la distracción se cortó: empieza de cero
        for motivo in activas:
            self._desde.setdefault(motivo, ahora)

        listos = [m for m in activas if ahora - self._desde[m] >= self._umbrales[m]]
        if not listos:
            return []
        # Si dos cumplen a la vez, cuenta la que lleva más tiempo activa.
        motivo = min(listos, key=lambda m: self._desde[m])
        return self._registrar_strike(motivo, ahora)

    # --- Internos -------------------------------------------------------------

    def _registrar_strike(self, motivo: str, ahora: float) -> list[Evento]:
        self._desde.clear()
        self._fin_enfriamiento = ahora + self._enfriamiento

        if self._escudo:
            self._escudo = False
            return [Evento("escudo_absorbio", motivo, ahora)]

        self._contador += 1
        eventos = [Evento("strike", motivo, ahora)]
        if self._toca_screamer():
            eventos.append(Evento("screamer", motivo, ahora))
            self._contador = 0
            self._limite = self._sortear_limite()
        return eventos

    def _toca_screamer(self) -> bool:
        if self._creciente:
            posicion = min(self._contador, len(self._probabilidades)) - 1
            return self._rng.random() < self._probabilidades[posicion]
        return self._contador >= self._limite

    def _sortear_limite(self) -> int:
        return self._rng.randint(self._limite_config["min"], self._limite_config["max"])
