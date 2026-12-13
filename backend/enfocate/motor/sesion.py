"""La sesión de estudio: sus cuatro estados y sus métricas.

Estados: preparada -> activa <-> pausada -> finalizada.
Es lógica pura: quien la use le dice qué hora es (en segundos).
"""

from dataclasses import dataclass


@dataclass
class ResumenSesion:
    mision: str
    minutos_planeados: float
    segundos_activos: float
    segundos_enfocados: float
    pausas: int
    strikes: int
    screamers: int

    @property
    def porcentaje_enfocado(self) -> float:
        return 100 * self.segundos_enfocados / self.segundos_activos if self.segundos_activos else 0.0


class Sesion:
    def __init__(self, minutos_planeados: float, mision: str = ""):
        self.minutos_planeados = minutos_planeados
        self.mision = mision
        self.estado = "preparada"
        self.pausas = 0
        self.strikes = 0
        self.screamers = 0
        self._activos = 0.0
        self._enfocados = 0.0
        self._ultimo: float | None = None

    def iniciar(self, ahora: float) -> None:
        if self.estado == "preparada":
            self.estado = "activa"
            self._ultimo = ahora

    def pausar(self, ahora: float, contar: bool = True) -> None:
        """contar=False: un descanso del Pomodoro, que no gasta las pausas."""
        if self.estado == "activa":
            self.tick(ahora, distraido=False)
            self.estado = "pausada"
            if contar:
                self.pausas += 1

    def reanudar(self, ahora: float) -> None:
        if self.estado == "pausada":
            self.estado = "activa"
            self._ultimo = ahora  # el tiempo en pausa no cuenta

    def finalizar(self, ahora: float) -> None:
        if self.estado in ("activa", "pausada"):
            self.tick(ahora, distraido=False)
            self.estado = "finalizada"

    def tick(self, ahora: float, distraido: bool) -> None:
        """Llamar seguido: suma el tiempo transcurrido desde la última llamada."""
        if self.estado != "activa" or self._ultimo is None:
            return
        dt = ahora - self._ultimo
        self._ultimo = ahora
        self._activos += dt
        if not distraido:
            self._enfocados += dt

    def segundos_activos(self) -> float:
        return self._activos

    def terminada_por_tiempo(self) -> bool:
        return self._activos >= self.minutos_planeados * 60

    def resumen(self) -> ResumenSesion:
        return ResumenSesion(
            self.mision, self.minutos_planeados, self._activos, self._enfocados,
            self.pausas, self.strikes, self.screamers,
        )
