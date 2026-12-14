"""Reglas de la economía: combo, niveles, racha y bonos.

Todo es lógica pura con los valores de config/economia.json, así se prueba
sin base de datos ni cámara.
"""

import random
from dataclasses import dataclass, field
from datetime import date, timedelta


class Combo:
    """Multiplicador que sube con los minutos enfocados seguidos sin strike."""

    def __init__(self, escalones: list[dict]):
        self._escalones = sorted(escalones, key=lambda e: e["desde_min"])
        self.minutos = 0.0

    def _indice(self) -> int:
        indice = 0
        for i, escalon in enumerate(self._escalones):
            if self.minutos >= escalon["desde_min"]:
                indice = i
        return indice

    def multiplicador(self) -> float:
        return self._escalones[self._indice()]["multiplicador"]

    def minutos_para_siguiente(self) -> float | None:
        i = self._indice()
        if i + 1 >= len(self._escalones):
            return None
        return self._escalones[i + 1]["desde_min"] - self.minutos

    def progreso(self) -> float:
        """Qué tan lleno está el escalón actual (0 a 1). En el último escalón es 1."""
        i = self._indice()
        if i + 1 >= len(self._escalones):
            return 1.0
        desde = self._escalones[i]["desde_min"]
        hasta = self._escalones[i + 1]["desde_min"]
        return max(0.0, min(1.0, (self.minutos - desde) / (hasta - desde)))

    def avanzar(self, segundos_enfocados: float) -> None:
        self.minutos += segundos_enfocados / 60

    def strike(self) -> None:
        """Baja un escalón y vuelve al inicio de ese escalón."""
        i = self._indice()
        self.minutos = self._escalones[i - 1]["desde_min"] if i > 0 else 0.0

    def screamer(self) -> None:
        self.minutos = 0.0


def xp_para_nivel(nivel: int) -> int:
    return 50 * nivel * (nivel + 1)


def nivel_para_xp(xp: int) -> int:
    nivel = 0
    while xp_para_nivel(nivel + 1) <= xp:
        nivel += 1
    return nivel


def calcular_racha(dias_validos: set[date], hoy: date) -> int:
    """Días seguidos con estudio. Si hoy todavía no cuenta, la racha sigue viva desde ayer."""
    dia = hoy if hoy in dias_validos else hoy - timedelta(days=1)
    racha = 0
    while dia in dias_validos:
        racha += 1
        dia -= timedelta(days=1)
    return racha


def dias_a_congelar(dias_validos: set[date], hoy: date, disponibles: int) -> list[date]:
    """Días que faltan entre tu último día de estudio y ayer, si te alcanzan los congeladores."""
    anteriores = [d for d in dias_validos if d < hoy]
    if not anteriores or disponibles <= 0:
        return []
    ultimo = max(anteriores)
    faltan = [ultimo + timedelta(days=i) for i in range(1, (hoy - ultimo).days)]
    return faltan if 0 < len(faltan) <= disponibles else []


def bono_racha(dias: int, cfg: dict) -> float:
    return min(dias * cfg["bono_por_dia"], cfg["bono_maximo"])


@dataclass
class Bonos:
    lista: list[tuple[str, int]] = field(default_factory=list)
    radar_del_cofre: bool = False

    @property
    def total(self) -> int:
        return sum(m for _, m in self.lista)


def calcular_bonos(
    cfg: dict,
    resultado: str,
    mision_cumplida: bool,
    segundos_enfocados: float,
    minutos_planeados: float,
    strikes: int,
    rng: random.Random,
    mision_antes: bool = False,
) -> Bonos:
    """Bonos al cerrar la sesión. Terminar antes o abandonar no da bonos, salvo el de misión
    al terminar antes si tachaste un pendiente en la sesión (mision_antes): terminar rápido no castiga."""
    bonos = Bonos()
    minutos_enfocados = segundos_enfocados / 60
    if resultado != "completa":
        if resultado == "antes" and mision_antes and mision_cumplida and minutos_enfocados >= cfg["mision_cumplida"]["min_enfocados"]:
            bonos.lista.append(("bono_mision", cfg["mision_cumplida"]["monedas"]))
        return bonos
    larga = minutos_planeados >= cfg["duracion_minima_min"]

    if mision_cumplida and minutos_enfocados >= cfg["mision_cumplida"]["min_enfocados"]:
        bonos.lista.append(("bono_mision", cfg["mision_cumplida"]["monedas"]))
    if larga:
        bonos.lista.append(("bono_duracion", cfg["duracion_completa"]["monedas"]))
    if larga and strikes == 0:
        bonos.lista.append(("bono_limpia", cfg["sesion_limpia"]["monedas"]))
        cofre = cfg["cofre"]
        if minutos_enfocados >= cofre["min_enfocados"]:
            if rng.random() < cofre["probabilidad_radar"]:
                bonos.radar_del_cofre = True
            else:
                bonos.lista.append(("cofre", rng.randint(cofre["monedas_min"], cofre["monedas_max"])))
    return bonos
