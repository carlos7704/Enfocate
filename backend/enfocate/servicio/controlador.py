"""El controlador de la sesión: une el motor de strikes, la economía y la base de datos.

Es el único lugar donde vive el estado del juego. El servidor (para React) y el
ciclo de detección (cámara y PC) le hablan, y él decide qué pasa. No abre la
cámara ni la red, así que se prueba con distracciones inventadas.

Fases: inicio -> activa <-> pausada -> por_cerrar -> inicio
- por_cerrar: se acabó el tiempo o terminaste antes; falta decir si cumpliste la misión.
Modo Pomodoro: activa (un bloque de enfoque) -> descanso -> activa ... -> por_cerrar.
- descanso: no se vigila nada, no hay strikes ni monedas, el combo se congela.
- espera: terminó un bloque o un descanso y el siguiente espera tu clic
  (si no está encendido "empezar solo"). Si tardas demasiado, la sesión termina.
"""

import math

import copy
import json
import re
import random
import threading
import time
from datetime import date, datetime, timedelta
from pathlib import Path

from enfocate.db.base import BaseDatos
from enfocate.economia.reglas import (
    Combo,
    bono_racha,
    calcular_bonos,
    calcular_racha,
    dias_a_congelar,
    nivel_para_xp,
    xp_para_nivel,
)
from enfocate.economia.logros import nuevos, premio_nivel, progreso
from enfocate.idioma import IDIOMAS, tr
from enfocate.motor import screamer_propio
from enfocate.servicio import habitos as cuentas_habitos
from enfocate.servicio import metas as cuentas_metas
from enfocate.motor.reproductor import listar_screamers
from enfocate.motor.screamers import elegir_screamer
from enfocate.motor.sesion import Sesion
from enfocate.motor.strikes import MotorStrikes

ARTICULOS_DE_SESION = {"1_por_sesion", "1_por_dia"}

# Listas de distracciones de la computadora que Carlos puede editar desde la app.
# Los valores de config/reglas.json son los de fábrica; los cambios se guardan en la base de datos.
# Ajustes que Carlos puede cambiar desde la pantalla Ajustes: (ruta en reglas, mínimo, máximo).
AJUSTES_NUMERICOS = {
    "celular_en_mano": (("segundos_para_contar", "celular_en_mano"), 2, 300),
    "pagina_o_juego_prohibido": (("segundos_para_contar", "pagina_o_juego_prohibido"), 2, 300),
    "mirada_fuera": (("segundos_para_contar", "mirada_fuera"), 2, 300),
    "nadie_frente_a_camara": (("segundos_para_contar", "nadie_frente_a_camara"), 5, 600),
    "camara_tapada": (("segundos_para_contar", "camara_tapada"), 2, 300),
    "enfriamiento_tras_strike_s": (("enfriamiento_tras_strike_s",), 5, 300),
    "volumen_screamer": (("screamer", "volumen_maximo"), 0.1, 1.0),
    "pomodoro_enfoque": (("pomodoro", "minutos_enfoque"), 1, 180),
    "pomodoro_descanso_corto": (("pomodoro", "minutos_descanso_corto"), 1, 60),
    "pomodoro_descanso_largo": (("pomodoro", "minutos_descanso_largo"), 1, 120),
    "pomodoro_largo_cada": (("pomodoro", "descanso_largo_cada"), 1, 12),
    "recordatorio_hora": (("ventana", "recordatorio_hora"), 5, 23),
}
AJUSTES_OTROS = {
    "modo": (("modo_experimento", "modo"), ("linea_base", "completo")),
    "mostrar_datos_secretos": (("depuracion", "mostrar_datos_secretos"), (True, False)),
    "modo_ventana": (("ventana", "modo_al_abrir"), ("completa", "maximizada", "ventana")),
    "siempre_encima": (("ventana", "siempre_encima"), (True, False)),
    "recordatorio_activo": (("ventana", "recordatorio_activo"), (True, False)),
    "avisar_al_detectar": (("ventana", "avisar_al_detectar"), (True, False)),
    "usar_camara": (("camara", "usar_camara"), (True, False)),
    "auto_iniciar_descansos": (("pomodoro", "auto_iniciar_descansos"), (True, False)),
    "auto_iniciar_pomodoros": (("pomodoro", "auto_iniciar_pomodoros"), (True, False)),
    "tachar_tareas_solas": (("pomodoro", "tachar_tareas_solas"), (True, False)),
    "hechas_al_final": (("pomodoro", "hechas_al_final"), (True, False)),
}

LISTAS_PC = ("lista_negra_procesos", "sitios_prohibidos", "sitios_permitidos")
MAXIMO_POR_LISTA = 200


# Cómo se llama cada distracción en las notificaciones del sistema.
NOMBRES_DISTRACCION = {
    "celular_en_mano": "Celular en la mano",
    "pagina_o_juego_prohibido": "Página o juego prohibido",
    "nadie_frente_a_camara": "No hay nadie frente a la cámara",
    "camara_tapada": "Cámara tapada",
    "mirada_fuera": "Mirada fuera",
}


class ErrorJuego(Exception):
    """Una acción que las reglas no permiten. El mensaje se muestra a Carlos."""


class Controlador:
    def __init__(
        self,
        reglas: dict,
        economia: dict,
        db: BaseDatos,
        carpeta_screamers: Path | None = None,
        rng: random.Random | None = None,
        reloj=time.monotonic,
        ahora_dt=datetime.now,
        carpeta_screamer_propio: Path | None = None,
    ):
        # Las reglas de fábrica (config/reglas.json) más lo que Carlos cambió en Ajustes.
        # self.reglas se actualiza "en su lugar" para que quien la tenga guardada vea los cambios.
        self._reglas_base = copy.deepcopy(reglas)
        self.reglas = reglas
        self.economia = economia
        self.db = db
        # Idioma de las notificaciones del sistema (la interfaz lo elige en Ajustes → Idioma).
        self.idioma = self.db.ajuste("idioma") or "es"
        self._aplicar_ajustes()
        self._carpeta_screamers = carpeta_screamers
        # Donde se guardan el sonido y el video que sube el usuario (junto a la base de datos).
        self._carpeta_propia = carpeta_screamer_propio
        self._ultimo_estilo: str | None = None
        self._rng = rng or random.Random()
        self._reloj = reloj
        self._ahora_dt = ahora_dt
        self._lock = threading.RLock()
        self._recordado_hoy: str | None = None
        self._articulos = {a["id"]: a for a in economia["tienda"]}
        self._eventos: list[dict] = []
        self._id_evento = 0
        self._ultimo_screamer: str | None = None
        self.ultimo_resumen: dict | None = None
        # Funciones opcionales que la app conecta (por ejemplo, poner la ventana al frente).
        self.al_screamer = None
        self.al_detectar = None  # función (titulo, mensaje) para notificaciones del sistema
        self._ultimo_aviso: dict[str, float] = {}
        self._limpiar_sesion()

    # ------------------------------------------------------------------ utilidades

    @property
    def modo(self) -> str:
        return self.reglas["modo_experimento"]["modo"]

    @property
    def linea_base(self) -> bool:
        return self.modo == "linea_base"

    def _emitir(self, tipo: str, **datos) -> None:
        self._id_evento += 1
        self._eventos.append({"id": self._id_evento, "tipo": tipo, **datos})
        del self._eventos[:-200]

    def eventos_desde(self, id_evento: int) -> list[dict]:
        with self._lock:
            return [e for e in self._eventos if e["id"] > id_evento]

    def ultimo_id_evento(self) -> int:
        return self._id_evento

    def _limpiar_sesion(self) -> None:
        self.fase = "inicio"
        self.sesion: Sesion | None = None
        self.sesion_id: int | None = None
        self.motor: MotorStrikes | None = None
        self.combo: Combo | None = None
        self._monedas_tiempo = 0.0
        self._potenciador_hasta: float | None = None  # en segundos activos de la sesión
        self._activas: set[str] = set()
        self._ultimo_tick: float | None = None
        self._pausa_inicio = 0.0
        self._pausa_limite_s = 0.0
        self._extra_pausa_min = 0.0
        self._resultado: str | None = None
        self._ultimo_strike: str | None = None
        self._radar_usado = False
        self._tarea_id: int | None = None
        # Pendientes tachados con «Terminé la tarea» en esta sesión ({"id", "texto"}).
        self._tareas_hechas: list[dict] = []
        self._metas_inicio: dict = {}
        # Desde dónde cuenta la tarea en curso (al cambiar de tarea a media sesión).
        self._tarea_base = {"activos": 0.0, "tomates": 0}
        self._pomo: dict | None = None  # datos del Pomodoro; None = sesión normal

    def _requiere(self, *fases: str) -> None:
        if self.fase not in fases:
            raise ErrorJuego(f"No se puede hacer eso ahora (la sesión está en '{self.fase}').")

    # ------------------------------------------------------------------ sesión

    def iniciar(
        self, mision: str, minutos: float = 25, tarea_id: int | None = None, pomodoros: int | None = None
    ) -> None:
        """pomodoros: cuántos bloques de enfoque (modo Pomodoro). Sin él, sesión normal de `minutos`."""
        with self._lock:
            self._requiere("inicio")
            pomo = None
            if pomodoros is not None:
                cfg = self.reglas["pomodoro"]
                maximo = cfg.get("maximo_bloques", 12)
                if isinstance(pomodoros, bool) or not isinstance(pomodoros, int) or not 1 <= pomodoros <= maximo:
                    raise ErrorJuego(f"Elige entre 1 y {maximo} pomodoros.")
                minutos = pomodoros * cfg["minutos_enfoque"]
                pomo = {
                    "bloques": pomodoros,
                    "bloque": 1,
                    "enfoque_s": cfg["minutos_enfoque"] * 60,
                    "corto_s": cfg["minutos_descanso_corto"] * 60,
                    "largo_s": cfg["minutos_descanso_largo"] * 60,
                    "largo_cada": cfg["descanso_largo_cada"],
                    "auto_descansos": cfg["auto_iniciar_descansos"],
                    "auto_pomodoros": cfg["auto_iniciar_pomodoros"],
                    "espera_max_s": cfg.get("minutos_maximos_esperando", 10) * 60,
                    "tachar": cfg.get("tachar_tareas_solas", True),
                    "strikes_al_empezar": 0,
                    "limpios": 0,
                    "tomates": [],  # cada bloque terminado: True si fue limpio
                    "descanso_largo": False,
                    "descanso_fin": 0.0,
                    "espera": None,  # "descanso" o "enfoque": lo que empieza con tu clic
                    "espera_desde": 0.0,
                    "pausas_por_bloque": cfg.get("pausas_por_bloque", 1),
                    "pausas_bloque": 0,  # pausas usadas en el bloque actual
                }
            if not 1 <= minutos <= 600:
                raise ErrorJuego("La sesión debe durar entre 1 y 600 minutos.")
            # Cómo iban las metas de tus listas al empezar (para decirte cuánto avanzaste).
            self._metas_inicio = self._info_listas()
            t = self._reloj()
            self.sesion = Sesion(minutos, mision.strip() or "(sin misión)")
            self.sesion_id = self.db.crear_sesion(self._ahora_dt(), self.sesion.mision, minutos, self.modo)
            self.motor = MotorStrikes(self.reglas, rng=self._rng)
            self.combo = Combo(self.economia["combo"])
            self.sesion.iniciar(t)
            self._ultimo_tick = t
            self.fase = "activa"
            self.ultimo_resumen = None
            self._tarea_id = tarea_id
            self._tareas_hechas = []
            self._tarea_base = {"activos": 0.0, "tomates": 0}
            self._pomo = pomo
            self._emitir("sesion_iniciada")

    def pausar(self) -> None:
        with self._lock:
            self._requiere("activa")
            if self._pomo:
                # Pomodoro: una pausa corta por bloque, para emergencias (el bloque no avanza mientras tanto).
                maximo = self._pomo["pausas_por_bloque"]
                if self._pomo["pausas_bloque"] >= maximo:
                    raise ErrorJuego("Ya usaste la pausa de este bloque. Descansas al terminarlo.")
                self._pomo["pausas_bloque"] += 1
            else:
                maximo = self.reglas["pausa"]["maximo_por_sesion"]
                if self.sesion.pausas >= maximo:
                    raise ErrorJuego(f"Ya usaste tus {maximo} pausas de esta sesión.")
            t = self._reloj()
            self.tick_interno(t, self._activas)  # suma el tiempo hasta este instante
            self.sesion.pausar(t)
            self.motor.pausar()
            self._pausa_inicio = t
            self._pausa_limite_s = (self.reglas["pausa"]["minutos"] + self._extra_pausa_min) * 60
            self._extra_pausa_min = 0.0
            self.fase = "pausada"
            self.db.registrar_evento(self.sesion_id, self._ahora_dt(), "pausa")
            self._emitir("pausa")

    def reanudar(self) -> None:
        with self._lock:
            self._requiere("pausada")
            t = self._reloj()
            self.sesion.reanudar(t)
            self.motor.reanudar()
            self._ultimo_tick = t
            self.fase = "activa"
            self._emitir("reanudada")

    def terminar(self, forzar: bool = False) -> dict | None:
        """Terminar antes de tiempo. Con 10 min enfocados conservas monedas por tiempo."""
        with self._lock:
            self._requiere("activa", "pausada", "descanso", "espera")
            if self.fase == "activa":
                self.tick_interno(self._reloj(), self._activas)
            minimo = self.economia["terminar_antes"]["min_enfocados"]
            enfocados_min = self.sesion.resumen().segundos_enfocados / 60
            if enfocados_min >= minimo:
                self._pasar_a_por_cerrar("antes")
                if self._cierre_automatico():
                    return self._cerrar(mision_cumplida=True)
                return None
            if not forzar:
                raise ErrorJuego(
                    f"Llevas {enfocados_min:.0f} min enfocados y para terminar antes necesitas {minimo}. "
                    "Si sales ahora pierdes las monedas de esta sesión."
                )
            self._resultado = "abandonada"
            return self._cerrar(mision_cumplida=False)

    def cerrar(self, mision_cumplida: bool) -> dict:
        """Último paso: dices si cumpliste la misión y se cobran monedas y bonos."""
        with self._lock:
            self._requiere("por_cerrar")
            return self._cerrar(mision_cumplida)

    def abandonar_por_salida(self) -> None:
        """Se cerró el programa. A media sesión se pierden las monedas; si ya había
        terminado (solo faltaba responder la misión), se cobra sin el bono de misión."""
        with self._lock:
            if self.fase == "por_cerrar":
                self._cerrar(mision_cumplida=False)
            elif self.fase in ("activa", "pausada", "descanso", "espera"):
                self._resultado = "abandonada"
                self._cerrar(mision_cumplida=False)

    def _pasar_a_por_cerrar(self, resultado: str) -> None:
        # El tiempo deja de correr mientras decides si cumpliste la misión.
        self.sesion.finalizar(self._reloj())
        self.motor.pausar()
        self._resultado = resultado
        self.fase = "por_cerrar"
        self._emitir("por_cerrar", resultado=resultado)

    # ------------------------------------------------------------------ pomodoro

    def _notificar(self, titulo: str, mensaje: str, **datos) -> None:
        """Notificación del sistema (por si estás en otra ventana), en el idioma elegido."""
        if not self.al_detectar or not self.reglas.get("ventana", {}).get("avisar_al_detectar", True):
            return
        try:
            self.al_detectar(tr(titulo, self.idioma), tr(mensaje, self.idioma, **datos))
        except Exception as error:
            print("No pude mandar la notificación:", error)

    def revisar_recordatorio(self) -> bool:
        """Recordatorio diario: si ya pasó la hora elegida y hoy aún no estudias, avisa una vez."""
        cfg = self.reglas.get("ventana", {})
        if not cfg.get("recordatorio_activo") or not self.al_detectar or self.fase != "inicio" or self.linea_base:
            return False
        ahora = self._ahora_dt()
        hoy = ahora.date().isoformat()
        if ahora.hour < int(cfg.get("recordatorio_hora", 19)) or self._recordado_hoy == hoy:
            return False
        self._recordado_hoy = hoy
        if self.db.ajuste("ultimo_recordatorio") == hoy:
            return False
        if self.db.segundos_enfocados_por_dia().get(hoy, 0) > 0:
            return False
        self.db.guardar_ajuste("ultimo_recordatorio", hoy)
        racha = calcular_racha(self._dias_validos(), ahora.date() - timedelta(days=1))
        try:
            if racha:
                self.al_detectar(tr("¿Estudiamos un rato?", self.idioma),
                                 tr("Tu racha de {n} días sigue viva: un tomate hoy la salva.", self.idioma, n=racha))
            else:
                self.al_detectar(tr("¿Estudiamos un rato?", self.idioma),
                                 tr("Aún no estudias hoy. Con 2 minutos ya empezaste.", self.idioma))
        except Exception as error:
            print("No pude mandar el recordatorio:", error)
        return True

    def _terminar_bloque(self, t: float) -> None:
        p = self._pomo
        limpio = self.sesion.strikes == p["strikes_al_empezar"]
        if limpio:
            p["limpios"] += 1
        p["tomates"].append(limpio)
        hecho = p["bloque"]
        self.db.registrar_evento(self.sesion_id, self._ahora_dt(), "pomodoro", str(hecho), "limpio" if limpio else None)
        if hecho >= p["bloques"]:
            self._pasar_a_por_cerrar("completa")
            if self._cierre_automatico():
                self._cerrar(mision_cumplida=True)
            return
        p["bloque"] = hecho + 1
        p["descanso_largo"] = hecho % p["largo_cada"] == 0
        self._emitir("bloque_terminado", bloque=hecho, limpio=limpio)
        if p["auto_descansos"]:
            self._empezar_descanso(t)
        else:
            self._esperar("descanso", t)

    def _esperar(self, que: str, t: float) -> None:
        if self.fase == "activa":
            self.sesion.pausar(t, contar=False)
            self.motor.pausar()
        self._activas = set()
        self._pomo["espera"] = que
        self._pomo["espera_desde"] = t
        self.fase = "espera"
        self._emitir("espera", siguiente=que)
        if que == "enfoque":
            self._notificar("Enfócate: se acabó el descanso", "Vuelve y dale clic para empezar el siguiente pomodoro.")
        else:
            self._notificar("Enfócate: ¡pomodoro terminado!", "Dale clic para empezar tu descanso.")

    def _empezar_descanso(self, t: float) -> None:
        p = self._pomo
        if self.fase == "activa":
            self.sesion.pausar(t, contar=False)
            self.motor.pausar()
        self._activas = set()
        duracion = (p["largo_s"] if p["descanso_largo"] else p["corto_s"]) + self._extra_pausa_min * 60
        self._extra_pausa_min = 0.0
        p["descanso_fin"] = t + duracion
        p["espera"] = None
        self.fase = "descanso"
        self.db.registrar_evento(self.sesion_id, self._ahora_dt(), "descanso", "largo" if p["descanso_largo"] else "corto")
        self._emitir("descanso", largo=p["descanso_largo"], segundos=round(duracion))
        self._notificar(
            "Enfócate: ¡a descansar!",
            "Descanso largo de {n} min. Aquí no te vigilo." if p["descanso_largo"] else "Descanso corto de {n} min. Aquí no te vigilo.",
            n=round(duracion / 60),
        )

    def _empezar_bloque(self, t: float, solo: bool = False) -> None:
        p = self._pomo
        self.sesion.reanudar(t)
        self.motor.reanudar()
        self._ultimo_tick = t
        p["strikes_al_empezar"] = self.sesion.strikes
        p["pausas_bloque"] = 0
        p["espera"] = None
        self.fase = "activa"
        self._emitir("bloque", bloque=p["bloque"], solo=solo)
        self._notificar("Enfócate: a estudiar", "Pomodoro {n} de {total}. Ya te estoy vigilando.", n=p["bloque"], total=p["bloques"])

    def continuar(self) -> None:
        """El botón del Pomodoro: empieza lo que estaba esperando o se salta el descanso."""
        with self._lock:
            self._requiere("descanso", "espera")
            t = self._reloj()
            if self.fase == "espera" and self._pomo["espera"] == "descanso":
                self._empezar_descanso(t)
            else:
                self._empezar_bloque(t)

    def _tick_pomodoro(self, t: float) -> None:
        p = self._pomo
        if self.fase == "descanso" and t >= p["descanso_fin"]:
            if p["auto_pomodoros"]:
                self._empezar_bloque(t, solo=True)
            else:
                self._esperar("enfoque", t)
        elif self.fase == "espera" and t - p["espera_desde"] >= p["espera_max_s"]:
            # Nadie regresó: la sesión termina como si le hubieras dado "Terminar antes".
            minimo = self.economia["terminar_antes"]["min_enfocados"]
            if self.sesion.resumen().segundos_enfocados / 60 >= minimo:
                self._pasar_a_por_cerrar("antes")
            else:
                self._resultado = "abandonada"
                self._cerrar(mision_cumplida=False)

    # ------------------------------------------------------------------ ciclo

    def tick(self, activas: set[str]) -> None:
        """Lo llama el ciclo de detección varias veces por segundo."""
        with self._lock:
            t = self._reloj()
            if self.fase == "pausada" and t - self._pausa_inicio >= self._pausa_limite_s:
                self.reanudar()
                self._emitir("aviso", texto="Se acabó la pausa: la sesión sigue.")
            if self._pomo and self.fase in ("descanso", "espera"):
                self._tick_pomodoro(t)
            if self.fase == "activa":
                self.tick_interno(t, activas)

    def tick_interno(self, t: float, activas: set[str]) -> None:
        dt = max(0.0, t - (self._ultimo_tick if self._ultimo_tick is not None else t))
        self._ultimo_tick = t
        nuevas = set(activas) - self._activas
        self._activas = set(activas)
        if nuevas:
            self._avisar_deteccion(nuevas, t)
        distraido = bool(activas)
        self.sesion.tick(t, distraido)

        if not distraido and dt > 0:
            self.combo.avanzar(dt)
            if not self.linea_base:
                self._monedas_tiempo += dt / 60 * self.economia["monedas_por_minuto"] * self._multiplicador()
        if self._potenciador_hasta is not None and self.sesion.segundos_activos() >= self._potenciador_hasta:
            self._potenciador_hasta = None
            self._emitir("aviso", texto="Se terminó el potenciador.")

        for evento in self.motor.actualizar(t, activas):
            self._manejar_evento(evento)

        if self._pomo and self.fase == "activa":
            if self.sesion.segundos_activos() >= self._pomo["bloque"] * self._pomo["enfoque_s"]:
                self._terminar_bloque(t)
            return
        if self.fase == "activa" and self.sesion.terminada_por_tiempo():
            self._pasar_a_por_cerrar("completa")
            if self._cierre_automatico():
                self._cerrar(mision_cumplida=True)

    def _avisar_deteccion(self, nuevas: set[str], t: float) -> None:
        """Notificación del sistema cuando empieza una distracción (no dice cuántos strikes llevas)."""
        conf = self.reglas.get("ventana", {})
        if self.linea_base or not self.al_detectar or not conf.get("avisar_al_detectar", True):
            return
        espera = conf.get("segundos_entre_avisos", 30)
        for motivo in sorted(nuevas):
            if t - self._ultimo_aviso.get(motivo, float("-inf")) < espera:
                continue
            self._ultimo_aviso[motivo] = t
            nombre = tr(NOMBRES_DISTRACCION.get(motivo, motivo), self.idioma)
            try:
                self.al_detectar(
                    tr("Enfócate: te detecté", self.idioma),
                    tr("{nombre}. Regresa a estudiar antes de que llegue un strike.", self.idioma, nombre=nombre),
                )
            except Exception as error:  # una notificación nunca debe tumbar la sesión
                print("No pude mandar la notificación:", error)

    def _multiplicador(self) -> float:
        extra = self._articulos["potenciador"]["multiplicador"] if self._potenciador_hasta is not None else 1
        return self.combo.multiplicador() * extra

    def _manejar_evento(self, evento) -> None:
        ahora = self._ahora_dt()
        if evento.tipo == "strike":
            self.sesion.strikes += 1
            self._ultimo_strike = evento.motivo
            self.combo.strike()
            self.db.registrar_evento(self.sesion_id, ahora, "strike", evento.motivo)
            if self._potenciador_hasta is not None:
                self._potenciador_hasta = None
                if not self.linea_base:
                    self._emitir("aviso", texto="Perdiste el potenciador por el strike.")
            if not self.linea_base:
                self._emitir("strike", motivo=evento.motivo)
        elif evento.tipo == "escudo_absorbio":
            self._ultimo_strike = evento.motivo
            self.db.registrar_evento(self.sesion_id, ahora, "escudo_absorbio", evento.motivo)
            self._emitir("escudo_absorbio", motivo=evento.motivo)
        elif evento.tipo == "screamer":
            self.sesion.screamers += 1
            self.combo.screamer()
            if self.linea_base:
                self.db.registrar_evento(self.sesion_id, ahora, "screamer_silenciado", evento.motivo)
                return
            datos = self._datos_screamer()
            self.db.registrar_evento(self.sesion_id, ahora, "screamer", evento.motivo, datos.pop("_detalle"))
            self._emitir("screamer", **datos)
            if self.al_screamer:
                try:
                    self.al_screamer()
                except Exception:
                    pass

    # ------------------------------------------------------------------ cierre y monedas

    def _cerrar(self, mision_cumplida: bool) -> dict:
        ahora = self._ahora_dt()
        logros_antes = self.logros()
        xp_antes = self.db.xp_total()
        racha_antes = calcular_racha(self._dias_validos(), ahora.date())
        self.sesion.finalizar(self._reloj())
        r = self.sesion.resumen()
        sin_premio = self._resultado == "abandonada" or self.linea_base
        cfg_racha = self.economia["racha"]
        # mision_cumplida habla de la misión (o el pendiente) en curso; si ya tachaste
        # pendientes a media sesión, la sesión cuenta como misión cumplida igual.
        tarea_en_curso_hecha = mision_cumplida and self._tarea_id is not None
        mision_cumplida = mision_cumplida or bool(self._tareas_hechas)

        self.db.cerrar_sesion(
            self.sesion_id, ahora,
            resultado=self._resultado, segundos_activos=r.segundos_activos,
            segundos_enfocados=r.segundos_enfocados, pausas=r.pausas, strikes=r.strikes,
            screamers=r.screamers, mision_cumplida=int(mision_cumplida), monedas=0,
        )

        ganadas: list[tuple[str, int]] = []
        radar_cofre = False
        if not sin_premio:
            ganadas.append(("tiempo", int(self._monedas_tiempo)))
            bonos = calcular_bonos(
                self.economia["bonos"], self._resultado, mision_cumplida,
                r.segundos_enfocados, r.minutos_planeados, r.strikes, self._rng,
                mision_antes=bool(self._tareas_hechas)
                and self.economia["terminar_antes"].get("conserva_bono_mision_si_tachaste", True),
            )
            ganadas += bonos.lista
            radar_cofre = bonos.radar_del_cofre
            cfg_tomate = self.economia["bonos"].get("tomate_limpio")
            if self._pomo and cfg_tomate and self._pomo["enfoque_s"] >= cfg_tomate["min_minutos_bloque"] * 60:
                ganadas.append(("tomate_limpio", self._pomo["limpios"] * cfg_tomate["monedas"]))

        # Racha (cuenta todos los días con estudio, también la línea base).
        hoy = ahora.date()
        dias_validos = self._dias_validos()
        congelados_ahora = []
        if hoy in dias_validos:
            disponibles = self.db.articulos("congelador_racha", sin_usar=True)
            congelados_ahora = dias_a_congelar(dias_validos, hoy, len(disponibles))
            for dia, articulo in zip(congelados_ahora, disponibles):
                self.db.congelar_dia(dia)
                self.db.usar_articulo(articulo["id"])
            dias_validos |= set(congelados_ahora)
        racha = calcular_racha(dias_validos, hoy)
        porcentaje_racha = 0.0 if sin_premio else bono_racha(racha, cfg_racha)
        subtotal = sum(m for _, m in ganadas)
        if porcentaje_racha and subtotal:
            ganadas.append(("bono_racha", round(subtotal * porcentaje_racha)))

        xp_por_moneda = self.economia["xp_por_moneda"]
        for motivo, monedas in ganadas:
            if monedas:
                self.db.agregar_movimiento(ahora, monedas, monedas * xp_por_moneda, motivo, self.sesion_id)
        if radar_cofre:
            self.db.agregar_articulo("radar", ahora, self.sesion_id, origen="cofre")

        jefe = None if sin_premio else self._revisar_jefe_semanal(ahora)
        if jefe:
            ganadas.append(("jefe_semanal", jefe))

        misiones_ganadas = []
        if not sin_premio:
            for m in self.misiones_diarias():
                if m["cumplido"] and not m["cobrada"]:
                    self.db.agregar_movimiento(ahora, m["monedas"], m["monedas"] * xp_por_moneda, m["clave"], self.sesion_id)
                    misiones_ganadas.append(m)
            if misiones_ganadas:
                ganadas.append(("mision_diaria", sum(m["monedas"] for m in misiones_ganadas)))

        # Si la sesión salió de una lista de pendientes, se anota ahí (y se tacha si la cumpliste).
        tareas_completadas = [x["texto"] for x in self._tareas_hechas]
        tarea_pendiente = None  # el pendiente que quedó a medias (para «Otra ronda»)
        if self._tarea_id is not None and self.db.tarea(self._tarea_id):
            completada = tarea_en_curso_hecha and self._resultado != "abandonada"
            minutos, tomates = self._aporte_tarea()
            self.db.sumar_sesion_a_tarea(self._tarea_id, minutos, completada, ahora, tomates, self.sesion_id)
            if completada:
                tareas_completadas.append(self.db.tarea(self._tarea_id)["texto"])
                self._anotar_tarea_hecha(self._tarea_id)
            elif self._resultado != "abandonada":
                tarea_pendiente = self._tarea_id

        # Cuánto avanzó cada lista (y su meta) con esta sesión, y los minutos que no fueron de ningún pendiente.
        por_lista: dict[int, list] = {}
        for fila in self.db.tiempo_tareas():
            if fila["sesion_id"] == self.sesion_id:
                por_lista.setdefault(fila["lista_id"], []).append(fila)
        despues = self._info_listas() if por_lista else {}
        textos = {}
        for filas in por_lista.values():
            for f in filas:
                tarea = self.db.tarea(f["tarea_id"])
                textos[f["lista_id"]] = tarea["texto"] if tarea else ""
        avance_listas = [
            self._avance_lista(self._metas_inicio.get(lid), despues.get(lid), sum(f["minutos"] for f in filas), textos.get(lid, ""))
            for lid, filas in por_lista.items()
        ]
        minutos_libres = 0 if self._resultado == "abandonada" else max(
            0, round(r.segundos_activos / 60 - self.db.minutos_de_sesion_asignados(self.sesion_id))
        )

        logros_despues = self.logros()
        logros_nuevos = nuevos(logros_antes, logros_despues)
        self._guardar_fechas_logros(logros_despues, ahora)
        # Los niveles de logros son un bono: solo se cobran al terminar una sesión completa
        # (terminar antes conserva solo las monedas por tiempo). Lo pendiente se cobra en la siguiente.
        if not sin_premio and self._resultado == "completa":
            pagadas = self._pagar_niveles_logros(logros_despues, ahora, xp_por_moneda)
            for logro in logros_nuevos:
                logro["monedas"] = pagadas.get(logro["id"], 0)
            if pagadas:
                ganadas.append(("logros", sum(pagadas.values())))
        xp_despues = self.db.xp_total()

        total = sum(m for _, m in ganadas)
        self.db.cerrar_sesion(self.sesion_id, ahora, monedas=total)
        progreso = self._progreso_sesion(hoy, r.segundos_enfocados)
        self.ultimo_resumen = {
            "sesion_id": self.sesion_id,
            "mision": r.mision,
            "resultado": self._resultado,
            "modo": self.modo,
            "minutos_planeados": r.minutos_planeados,
            "segundos_activos": round(r.segundos_activos),
            "segundos_enfocados": round(r.segundos_enfocados),
            "porcentaje_enfocado": round(r.porcentaje_enfocado),
            "pausas": r.pausas,
            "strikes": r.strikes,
            "screamers": r.screamers,
            "mision_cumplida": mision_cumplida,
            "desglose": [{"motivo": m, "monedas": v} for m, v in ganadas if v],
            "monedas": total,
            "radar_del_cofre": radar_cofre,
            "racha": racha,
            "dias_congelados": [d.isoformat() for d in congelados_ahora],
            "racha_antes": racha_antes,
            "xp_antes": xp_antes,
            "xp_despues": xp_despues,
            "nivel_antes": nivel_para_xp(xp_antes),
            "nivel_despues": nivel_para_xp(xp_despues),
            "logros_nuevos": logros_nuevos,
            "misiones_cumplidas": [{"id": m["id"], "nombre": m["nombre"], "icono": m["icono"], "monedas": m["monedas"]} for m in misiones_ganadas],
            "tarea_completada": tareas_completadas[0] if tareas_completadas else None,
            "tareas_completadas": tareas_completadas,
            "tarea_pendiente": tarea_pendiente,
            "pomodoros": {"hechos": self._pomodoros_hechos(), "bloques": self._pomo["bloques"], "limpios": self._pomo["limpios"]}
            if self._pomo else None,
            "tomates": list(self._pomo["tomates"]) if self._pomo else None,
            "segundos_mejor_tramo": round(r.segundos_mejor_tramo),
            "avance_listas": avance_listas,
            "minutos_libres": minutos_libres,
            **progreso,
        }
        self._emitir("sesion_cerrada", resumen=self.ultimo_resumen)
        self._limpiar_sesion()
        return self.ultimo_resumen

    def _progreso_sesion(self, hoy: date, segundos_enfocados: float) -> dict:
        """Lo que te compara contigo mismo en el resumen (nunca dice nada de los strikes secretos)."""
        comparacion = self.db.comparacion_enfocado(self.sesion_id)
        record = comparacion["record_s"]
        conteo: dict[str, int] = {}
        for e in self.db.eventos(self.sesion_id):
            if e["tipo"] in ("strike", "escudo_absorbio") and e["motivo"]:
                conteo[e["motivo"]] = conteo.get(e["motivo"], 0) + 1
        distractor = None
        if conteo:
            motivo, veces = max(conteo.items(), key=lambda kv: kv[1])
            distractor = {"motivo": motivo, "nombre": NOMBRES_DISTRACCION.get(motivo, motivo), "veces": veces}
        return {
            "comparacion": {
                "sesiones": comparacion["sesiones"],
                "promedio_s": round(comparacion["promedio_s"]) if comparacion["promedio_s"] is not None else None,
                "record_anterior_s": round(record) if record is not None else None,
                "es_record": self._resultado != "abandonada" and record is not None and segundos_enfocados > record + 30,
            },
            "segundos_enfocados_hoy": round(self.db.segundos_enfocados_por_dia().get(hoy.isoformat(), 0.0)),
            "distractor": distractor,
        }

    # ------------------------------------------------------------------ pendientes dentro de la sesión

    def _aporte_tarea(self) -> tuple[float, int]:
        """Minutos y pomodoros que lleva la tarea en curso (desde que la empezaste en esta sesión)."""
        minutos = max(0.0, self.sesion.segundos_activos() - self._tarea_base["activos"]) / 60
        tomates = len(self._pomo["tomates"]) - self._tarea_base["tomates"] if self._pomo else 0
        return minutos, max(0, tomates)

    def _pasos_todos_hechos(self, tarea_id: int) -> bool:
        pasos = self.db.pasos(tarea_id)
        return bool(pasos) and all(p["hecho"] for p in pasos)

    def _cierre_automatico(self) -> bool:
        """Al acabar el tiempo, ¿hace falta preguntarte si terminaste? Solo se cierra sin preguntar
        si no hay tarea en curso pero ya tachaste alguna, o si la tarea en curso tiene todos sus
        pasos hechos (y está encendido «tachar tareas solas»). Que se acabe el tiempo no basta."""
        if self._tarea_id is None:
            return bool(self._tareas_hechas)
        tachar = self.reglas["pomodoro"].get("tachar_tareas_solas", True)
        return tachar and self._pasos_todos_hechos(self._tarea_id)

    def terminar_tarea(self) -> dict:
        """«Terminé la tarea»: tacha el pendiente en curso sin acabar la sesión. El reloj, el combo
        y los strikes siguen igual; luego eliges qué sigue (otro pendiente, estudio libre o terminar)."""
        with self._lock:
            self._requiere("activa", "pausada", "descanso", "espera")
            if self._tarea_id is None:
                raise ErrorJuego("Esta sesión no tiene un pendiente en curso.")
            if self.fase == "activa":
                self.tick_interno(self._reloj(), self._activas)
            tarea = self.db.tarea(self._tarea_id)
            if tarea:
                minutos, tomates = self._aporte_tarea()
                self.db.sumar_sesion_a_tarea(self._tarea_id, minutos, True, self._ahora_dt(), tomates, self.sesion_id)
                self._anotar_tarea_hecha(self._tarea_id)
                self._tareas_hechas.append({"id": tarea["id"], "texto": tarea["texto"]})
                self.db.registrar_evento(self.sesion_id, self._ahora_dt(), "tarea_hecha", str(tarea["id"]))
            self._tarea_id = None
            self.sesion.mision = "(estudio libre)"
            self._emitir("tarea_terminada", texto=tarea["texto"] if tarea else "")
            return self.estado_publico()

    def cambiar_tarea(self, tarea_id: int) -> dict:
        """Después de «Terminé la tarea»: sigues con otro pendiente en la misma sesión."""
        with self._lock:
            self._requiere("activa", "pausada", "descanso", "espera")
            if self._tarea_id is not None:
                raise ErrorJuego("Primero termina el pendiente en curso.")
            t = self._tarea_existe(tarea_id)
            if t["hecha"]:
                raise ErrorJuego("Esa tarea ya está hecha. Desmárcala si quieres repetirla.")
            if self.fase == "activa":
                self.tick_interno(self._reloj(), self._activas)
            self._tarea_id = tarea_id
            self._tarea_base = {
                "activos": self.sesion.segundos_activos(),
                "tomates": len(self._pomo["tomates"]) if self._pomo else 0,
            }
            self.sesion.mision = t["texto"]
            self._emitir("tarea_cambiada")
            return self.estado_publico()

    def _pomodoros_hechos(self) -> int:
        p = self._pomo
        if self._resultado == "completa":
            return p["bloques"]
        return p["bloque"] - 1  # el bloque en curso aún no se termina

    def _dias_validos(self) -> set[date]:
        minimo_s = self.economia["racha"]["min_enfocados_por_dia"] * 60
        dias = {date.fromisoformat(d) for d, s in self.db.segundos_enfocados_por_dia().items() if s >= minimo_s}
        return dias | {date.fromisoformat(d) for d in self.db.dias_congelados()}

    def _semana(self, dia: date) -> str:
        anio, semana, _ = dia.isocalendar()
        return f"{anio}-W{semana:02d}"

    def _horas_semana(self, dia: date) -> float:
        semana = self._semana(dia)
        segundos = sum(s for d, s in self.db.segundos_enfocados_por_dia().items() if self._semana(date.fromisoformat(d)) == semana)
        return segundos / 3600

    def fijar_idioma(self, codigo: str) -> dict:
        """Guarda el idioma elegido en la interfaz para que las notificaciones salgan igual."""
        if codigo not in IDIOMAS:
            raise ErrorJuego("Ese idioma no está disponible.")
        with self._lock:
            self.idioma = codigo
            self.db.guardar_ajuste("idioma", codigo)
        return {"idioma": codigo}

    def jefe_semanal(self, hoy: date | None = None) -> dict:
        """Jefe de la semana: una dificultad con horas mínimas y su premio (de economia.json)."""
        hoy = hoy or self._ahora_dt().date()
        opciones = self.economia["jefe_semanal"]["dificultades"]
        guardado = json.loads(self.db.ajuste("jefe_semanal", "{}") or "{}")
        elegida = next((o for o in opciones if o["id"] == guardado.get("dificultad")), None)
        semana = self._semana(hoy)
        return {
            "opciones": opciones,
            "dificultad": elegida["id"] if elegida else None,
            "horas": elegida["horas"] if elegida else 0,
            "monedas": elegida["monedas"] if elegida else 0,
            "horas_semana": round(self._horas_semana(hoy), 2),
            "cobrado": self.db.existe_movimiento(f"jefe_semanal:{semana}"),
            # Si ya la elegiste esta semana, solo puedes subirla (así no se baja la meta para cobrar fácil).
            "fijada_esta_semana": guardado.get("semana") == semana,
        }

    def _revisar_jefe_semanal(self, ahora: datetime) -> int | None:
        jefe = self.jefe_semanal(ahora.date())
        clave = f"jefe_semanal:{self._semana(ahora.date())}"
        if not jefe["dificultad"] or jefe["cobrado"] or jefe["horas_semana"] < jefe["horas"]:
            return None
        monedas = jefe["monedas"]
        self.db.agregar_movimiento(ahora, monedas, monedas * self.economia["xp_por_moneda"], clave, self.sesion_id)
        return monedas

    def fijar_jefe_semanal(self, dificultad: str) -> None:
        with self._lock:
            jefe = self.jefe_semanal()
            ids = [o["id"] for o in jefe["opciones"]]
            if dificultad not in ids:
                raise ErrorJuego("Esa dificultad no existe.")
            if jefe["cobrado"]:
                raise ErrorJuego("Ya derrotaste al jefe de esta semana. Elige otra dificultad la semana que viene.")
            if jefe["fijada_esta_semana"] and jefe["dificultad"] and ids.index(dificultad) < ids.index(jefe["dificultad"]):
                raise ErrorJuego("Esta semana ya elegiste la dificultad: solo puedes subirla.")
            semana = self._semana(self._ahora_dt().date())
            self.db.guardar_ajuste("jefe_semanal", json.dumps({"dificultad": dificultad, "semana": semana}))

    # ------------------------------------------------------------------ listas de la PC

    def listas_pc(self) -> dict[str, list[str]]:
        """Programas y sitios prohibidos/permitidos: los guardados por Carlos o los de fábrica."""
        guardadas = json.loads(self.db.ajuste("listas_pc", "{}") or "{}")
        return {nombre: list(guardadas.get(nombre, self.reglas[nombre])) for nombre in LISTAS_PC}

    def guardar_listas_pc(self, listas: dict[str, list[str]]) -> dict[str, list[str]]:
        with self._lock:
            # Durante una sesión no se vale quitar sitios para hacer trampa.
            self._requiere("inicio")
            limpias = {}
            for nombre in LISTAS_PC:
                vistos: list[str] = []
                for texto in listas.get(nombre, []):
                    texto = str(texto).strip().lower()
                    if not texto:
                        continue
                    if len(texto) > 100:
                        raise ErrorJuego(f"'{texto[:20]}...' es demasiado largo (máximo 100 letras).")
                    if texto not in vistos:
                        vistos.append(texto)
                if len(vistos) > MAXIMO_POR_LISTA:
                    raise ErrorJuego(f"Cada lista admite como máximo {MAXIMO_POR_LISTA} elementos.")
                limpias[nombre] = vistos
            self.db.guardar_ajuste("listas_pc", json.dumps(limpias, ensure_ascii=False))
            return limpias

    def restablecer_listas_pc(self) -> dict[str, list[str]]:
        with self._lock:
            self._requiere("inicio")
            self.db.guardar_ajuste("listas_pc", "{}")
            return self.listas_pc()

    # ------------------------------------------------------------------ listas de pendientes

    MAX_LISTAS = 30
    MAX_TAREAS_POR_LISTA = 300
    MAX_PASOS = 30
    REPETICIONES = ("", "diario", "laborables", "semanal")

    @staticmethod
    def _texto(texto: str, maximo: int, que: str) -> str:
        texto = str(texto or "").strip()
        if not texto:
            raise ErrorJuego(f"Escribe {que}.")
        if len(texto) > maximo:
            raise ErrorJuego(f"{que.capitalize()} es demasiado largo (máximo {maximo} letras).")
        return texto

    @staticmethod
    def _minutos(minutos) -> float:
        if isinstance(minutos, bool) or not isinstance(minutos, (int, float)) or not 1 <= minutos <= 600:
            raise ErrorJuego("Los minutos deben estar entre 1 y 600.")
        return float(minutos)

    def _lista_existe(self, lista_id: int) -> None:
        if not self.db.contar("listas_tareas", "id = ?", (lista_id,)):
            raise ErrorJuego("Esa lista ya no existe.")

    def _tarea_existe(self, tarea_id: int) -> dict:
        t = self.db.tarea(tarea_id)
        if not t:
            raise ErrorJuego("Esa tarea ya no existe.")
        return t

    @staticmethod
    def _toca_repetir(repetir: str, hecha_el: date, hoy: date) -> bool:
        """Si una tarea que se repite y ya hiciste debe volver a aparecer hoy."""
        if repetir == "diario":
            return hecha_el < hoy
        if repetir == "laborables":
            return hecha_el < hoy and hoy.weekday() < 5
        if repetir == "semanal":
            return (hoy - hecha_el).days >= 7
        return False

    def _renovar_repetidas(self, hoy: date) -> None:
        """Las tareas que se repiten vuelven a estar pendientes (y en "Hoy") cuando les toca,
        con sus pasos sin tachar y su fecha límite movida al siguiente turno."""
        for lista in self.db.listas_tareas():
            for t in lista["tareas"]:
                if not (t["repetir"] and t["hecha"] and t["completada_en"]):
                    continue
                if t["id"] == self._tarea_id and self.fase != "inicio":
                    continue
                hecha_el = datetime.fromisoformat(t["completada_en"]).date()
                if not self._toca_repetir(t["repetir"], hecha_el, hoy):
                    continue
                campos = {"hecha": 0, "completada_en": None, "hoy": hoy.isoformat()}
                if t["fecha_limite"]:
                    limite = date.fromisoformat(t["fecha_limite"])
                    paso = timedelta(days=7 if t["repetir"] == "semanal" else 1)
                    while limite < hoy or (t["repetir"] == "laborables" and limite.weekday() >= 5):
                        limite += paso
                    campos["fecha_limite"] = limite.isoformat()
                self.db.actualizar_tarea(t["id"], **campos)
                self.db.reiniciar_pasos(t["id"])

    @staticmethod
    def _sugerencia(t: dict, hoy: date) -> str | None:
        """Por qué conviene meter esta tarea en "Hoy" (o None si no hace falta)."""
        if t["hecha"] or t["hoy"] == hoy.isoformat():
            return None
        if t["fecha_limite"]:
            dias = (date.fromisoformat(t["fecha_limite"]) - hoy).days
            if dias < 0:
                return "vencida"
            if dias == 0:
                return "vence hoy"
            if dias == 1:
                return "vence mañana"
        if t["hoy"] and t["hoy"] < hoy.isoformat():
            return "quedó pendiente"
        return None

    def listas_tareas(self) -> list[dict]:
        with self._lock:
            if not self.db.contar("listas_tareas"):
                self.db.crear_lista("Mis pendientes", self._ahora_dt())
            hoy = self._ahora_dt().date()
            self._renovar_repetidas(hoy)
            self._asegurar_columnas()
            listas = self.db.listas_tareas()
            al_final = self.reglas["pomodoro"].get("hechas_al_final", False)
            minutos_total = self.db.minutos_por_lista()
            for lista in listas:
                lista["minutos"] = round(minutos_total.get(lista["id"], 0))
                lista["meta_info"] = self._meta_lista(lista, hoy)
                for t in lista["tareas"]:
                    t["en_curso"] = t["id"] == self._tarea_id and self.fase != "inicio"
                    t["en_hoy"] = t["hoy"] == hoy.isoformat()
                    t["sugerida"] = self._sugerencia(t, hoy)
                    t["dias_para_limite"] = (
                        (date.fromisoformat(t["fecha_limite"]) - hoy).days if t["fecha_limite"] else None
                    )
                    t["tomates"] = t["tomates"] or 0
                    t["tomates_estimados"] = self.pomodoros_para(t["minutos"])
                    t["tomates_faltan"] = self._tomates_faltan(t)
                    t["minutos_faltan"] = self._minutos_faltan(t)
                    t["columna"] = self._columna_efectiva(t, lista["columnas"])
                if al_final:  # las tachadas bajan al final (sort estable: el resto conserva su orden)
                    lista["tareas"].sort(key=lambda t: bool(t["hecha"]))
            return listas

    # --- tablero: columnas de cada lista

    def _asegurar_columnas(self) -> None:
        """Cada lista empieza con Por hacer, Haciendo (con límite) y Hecho."""
        cfg = self.reglas.get("tareas", {})
        nombres = cfg.get("columnas_iniciales") or ["Por hacer", "Haciendo", "Hecho"]
        limite = cfg.get("limite_haciendo", 2) or None
        for lista_id in self.db.listas_sin_columnas():
            for i, nombre in enumerate(nombres):
                if i == len(nombres) - 1:
                    self.db.agregar_columna(lista_id, nombre, "hecho")
                elif i == 1:
                    self.db.agregar_columna(lista_id, nombre, "haciendo", limite)
                else:
                    self.db.agregar_columna(lista_id, nombre)

    @staticmethod
    def _columna_efectiva(t: dict, columnas: list[dict]) -> int | None:
        """Hecha = columna Hecho; si no, la suya (si existe y no es Hecho) o la primera."""
        if not columnas:
            return None
        hecho = next((c["id"] for c in columnas if c["tipo"] == "hecho"), None)
        if t["hecha"] and hecho is not None:
            return hecho
        abiertas = [c["id"] for c in columnas if c["tipo"] != "hecho"]
        if t.get("columna_id") in abiertas:
            return t["columna_id"]
        return abiertas[0] if abiertas else hecho

    def _columna_existe(self, columna_id: int) -> dict:
        col = self.db.columna(columna_id)
        if not col:
            raise ErrorJuego("Esa columna ya no existe.")
        return col

    def _en_columna(self, lista_id: int, columna_id: int, sin: int | None = None) -> int:
        lista = next(l for l in self.listas_tareas() if l["id"] == lista_id)
        return sum(1 for t in lista["tareas"] if t["columna"] == columna_id and t["id"] != sin)

    def mover_a_columna(self, tarea_id: int, columna_id: int, antes_de: int | None = None) -> list[dict]:
        """Arrastrar una carta del tablero: a Hecho la tacha; de Hecho a otra la destacha."""
        with self._lock:
            t = self._tarea_existe(tarea_id)
            col = self._columna_existe(columna_id)
            if col["lista_id"] != t["lista_id"]:
                raise ErrorJuego("Esa columna es de otra lista.")
            if col["tipo"] == "hecho":
                if not t["hecha"]:
                    self.editar_tarea(tarea_id, {"hecha": True})
            else:
                limite = col["limite"]
                if limite and self._en_columna(t["lista_id"], columna_id, sin=tarea_id) >= limite:
                    raise ErrorJuego(f"«{col['nombre']}» ya está lleno. Termina algo antes de empezar otra cosa.")
                if t["hecha"]:
                    self.editar_tarea(tarea_id, {"hecha": False})
            self.db.actualizar_tarea(tarea_id, columna_id=columna_id)
            if antes_de is not None:
                otra = self.db.tarea(antes_de)
                if otra and otra["lista_id"] == t["lista_id"] and otra["id"] != tarea_id:
                    self.db.colocar_tarea(tarea_id, t["lista_id"], antes_de)
            return self.listas_tareas()

    def agregar_columna(self, lista_id: int, nombre: str) -> list[dict]:
        with self._lock:
            self._lista_existe(lista_id)
            self._asegurar_columnas()
            columnas = self.db.columnas(lista_id)
            maximo = self.reglas.get("tareas", {}).get("max_columnas", 8)
            if len(columnas) >= maximo:
                raise ErrorJuego(f"Un tablero puede tener como máximo {maximo} columnas.")
            nueva = self.db.agregar_columna(lista_id, self._texto(nombre, 30, "el nombre de la columna"))
            # Las columnas nuevas van antes de Hecho, que siempre queda al final.
            ids = [c["id"] for c in columnas if c["tipo"] != "hecho"] + [nueva]
            ids += [c["id"] for c in columnas if c["tipo"] == "hecho"]
            self.db.ordenar_columnas(ids)
            return self.listas_tareas()

    def editar_columna(self, columna_id: int, cambios: dict) -> list[dict]:
        with self._lock:
            self._columna_existe(columna_id)
            campos = {}
            if "nombre" in cambios:
                campos["nombre"] = self._texto(cambios["nombre"], 30, "el nombre de la columna")
            if "limite" in cambios:
                try:
                    limite = int(cambios["limite"] or 0)
                except (TypeError, ValueError):
                    raise ErrorJuego("El límite debe ser un número.") from None
                if not 0 <= limite <= 20:
                    raise ErrorJuego("El límite va de 0 (sin límite) a 20.")
                campos["limite"] = limite or None
            self.db.actualizar_columna(columna_id, **campos)
            return self.listas_tareas()

    def borrar_columna(self, columna_id: int) -> list[dict]:
        with self._lock:
            col = self._columna_existe(columna_id)
            if col["tipo"] == "hecho":
                raise ErrorJuego("La columna Hecho no se puede borrar.")
            abiertas = [c for c in self.db.columnas(col["lista_id"]) if c["tipo"] != "hecho"]
            if len(abiertas) <= 1:
                raise ErrorJuego("El tablero necesita al menos una columna antes de Hecho.")
            self.db.borrar_columna(columna_id)
            return self.listas_tareas()

    def crear_lista(self, nombre: str) -> list[dict]:
        with self._lock:
            if self.db.contar("listas_tareas") >= self.MAX_LISTAS:
                raise ErrorJuego(f"Puedes tener como máximo {self.MAX_LISTAS} listas.")
            self.db.crear_lista(self._texto(nombre, 60, "el nombre de la lista"), self._ahora_dt())
            return self.listas_tareas()

    def renombrar_lista(self, lista_id: int, nombre: str) -> list[dict]:
        with self._lock:
            self._lista_existe(lista_id)
            self.db.renombrar_lista(lista_id, self._texto(nombre, 60, "el nombre de la lista"))
            return self.listas_tareas()

    def borrar_lista(self, lista_id: int) -> list[dict]:
        with self._lock:
            self._lista_existe(lista_id)
            if self._tarea_id is not None and self.fase != "inicio":
                t = self.db.tarea(self._tarea_id)
                if t and t["lista_id"] == lista_id:
                    raise ErrorJuego("Esa lista tiene la tarea que estás haciendo ahora.")
            self.db.borrar_lista(lista_id)
            return self.listas_tareas()

    def borrar_hechas(self, lista_id: int) -> list[dict]:
        with self._lock:
            self._lista_existe(lista_id)
            self.db.borrar_hechas(lista_id)
            return self.listas_tareas()

    def agregar_tarea(
        self,
        lista_id: int,
        texto: str,
        minutos: float = 25,
        hoy: bool = False,
        fecha_limite: str | None = None,
        repetir: str = "",
        pasos: str = "",
    ) -> list[dict]:
        """Crea un pendiente; opcionalmente ya en "Hoy", con fecha límite, repetición y pasos."""
        with self._lock:
            self._lista_existe(lista_id)
            if self.db.contar("tareas", "lista_id = ?", (lista_id,)) >= self.MAX_TAREAS_POR_LISTA:
                raise ErrorJuego(f"Cada lista admite como máximo {self.MAX_TAREAS_POR_LISTA} tareas.")
            # Primero se valida todo, para no dejar un pendiente a medias si algo está mal.
            texto = self._texto(texto, 200, "la tarea")
            minutos = self._minutos(minutos)
            limite = self._fecha(fecha_limite)
            if repetir not in self.REPETICIONES:
                raise ErrorJuego("Esa forma de repetir no existe.")
            lineas = self._lineas_pasos(pasos)
            ahora = self._ahora_dt()
            tid = self.db.agregar_tarea(lista_id, texto, minutos, ahora)
            self.db.actualizar_tarea(
                tid, hoy=ahora.date().isoformat() if hoy else None, fecha_limite=limite, repetir=repetir
            )
            for linea in lineas:
                self.db.agregar_paso(tid, linea)
            return self.listas_tareas()

    def _lineas_pasos(self, texto: str, ya_hay: int = 0) -> list[str]:
        """Una línea = un paso (quita viñetas como "-" o "•")."""
        lineas = [l.strip(" -•*\t") for l in str(texto or "").splitlines()]
        lineas = [self._texto(l, 120, "el paso") for l in lineas if l]
        if ya_hay + len(lineas) > self.MAX_PASOS:
            raise ErrorJuego(f"Cada pendiente admite como máximo {self.MAX_PASOS} pasos.")
        return lineas

    def editar_tarea(self, tarea_id: int, cambios: dict) -> list[dict]:
        with self._lock:
            self._tarea_existe(tarea_id)
            if "lista_id" in cambios:
                self._lista_existe(cambios["lista_id"])
            campos = {}
            if "texto" in cambios:
                campos["texto"] = self._texto(cambios["texto"], 200, "la tarea")
            if "minutos" in cambios:
                campos["minutos"] = self._minutos(cambios["minutos"])
            if "hecha" in cambios:
                hecha = bool(cambios["hecha"])
                campos["hecha"] = int(hecha)
                campos["completada_en"] = self._ahora_dt().isoformat(timespec="seconds") if hecha else None
            if "notas" in cambios:
                notas = str(cambios["notas"] or "").strip()
                if len(notas) > 2000:
                    raise ErrorJuego("Las notas son muy largas (máximo 2000 letras).")
                campos["notas"] = notas
            if "hoy" in cambios:
                campos["hoy"] = self._ahora_dt().date().isoformat() if cambios["hoy"] else None
            if "fecha_limite" in cambios:
                campos["fecha_limite"] = self._fecha(cambios["fecha_limite"])
            if "repetir" in cambios:
                if cambios["repetir"] not in self.REPETICIONES:
                    raise ErrorJuego("Esa forma de repetir no existe.")
                campos["repetir"] = cambios["repetir"]
            self.db.actualizar_tarea(tarea_id, **campos)
            if "lista_id" in cambios:
                # Cambiar de lista la manda al final de la nueva.
                self.db.colocar_tarea(tarea_id, int(cambios["lista_id"]), None)
            if campos.get("hecha"):
                self._anotar_tarea_hecha(tarea_id)
            return self.listas_tareas()

    def _anotar_tarea_hecha(self, tarea_id: int) -> None:
        """Para los logros: cada pendiente cuenta una vez por día, aunque lo marques y desmarques."""
        ahora = self._ahora_dt()
        hoy = ahora.date().isoformat()
        self.db.anotar_hito(f"tarea:{tarea_id}:{hoy}", "tarea", ahora)
        total, hechas = self.db.tareas_de_hoy(ahora.date())
        if total and hechas >= total:
            self.db.anotar_hito(f"hoy:{hoy}", "hoy_completo", ahora)

    @staticmethod
    def _fecha(valor) -> str | None:
        if valor in (None, ""):
            return None
        try:
            return date.fromisoformat(str(valor)).isoformat()
        except ValueError:
            raise ErrorJuego("Esa fecha no es válida.") from None

    # --- pasos pequeños dentro de un pendiente

    def agregar_pasos(self, tarea_id: int, texto: str) -> list[dict]:
        """Agrega uno o varios pasos (una línea = un paso)."""
        with self._lock:
            self._tarea_existe(tarea_id)
            lineas = self._lineas_pasos(texto, len(self.db.pasos(tarea_id)))
            if not lineas:
                raise ErrorJuego("Escribe el paso.")
            for linea in lineas:
                self.db.agregar_paso(tarea_id, linea)
            return self.listas_tareas()

    def _paso_existe(self, paso_id: int) -> dict:
        p = self.db.paso(paso_id)
        if not p:
            raise ErrorJuego("Ese paso ya no existe.")
        return p

    def editar_paso(self, paso_id: int, cambios: dict) -> list[dict]:
        with self._lock:
            self._paso_existe(paso_id)
            campos = {}
            if "texto" in cambios:
                campos["texto"] = self._texto(cambios["texto"], 120, "el paso")
            if "hecho" in cambios:
                campos["hecho"] = int(bool(cambios["hecho"]))
            self.db.actualizar_paso(paso_id, **campos)
            if campos.get("hecho"):
                ahora = self._ahora_dt()
                self.db.anotar_hito(f"paso:{paso_id}:{ahora.date().isoformat()}", "paso", ahora)
            return self.listas_tareas()

    def borrar_paso(self, paso_id: int) -> list[dict]:
        with self._lock:
            self._paso_existe(paso_id)
            self.db.borrar_paso(paso_id)
            return self.listas_tareas()

    def _pasos_en_curso(self) -> dict | None:
        """El paso en el que vas de la tarea de esta sesión (para mostrarlo en el reloj)."""
        if self._tarea_id is None:
            return None
        pasos = self.db.pasos(self._tarea_id)
        if not pasos:
            return None
        actual = next((p for p in pasos if not p["hecho"]), None)
        return {
            "actual": {"id": actual["id"], "texto": actual["texto"]} if actual else None,
            "hechos": sum(p["hecho"] for p in pasos),
            "total": len(pasos),
        }

    def borrar_tarea(self, tarea_id: int) -> list[dict]:
        with self._lock:
            self._tarea_existe(tarea_id)
            if tarea_id == self._tarea_id and self.fase != "inicio":
                raise ErrorJuego("Es la tarea que estás haciendo ahora.")
            self.db.borrar_tarea(tarea_id)
            return self.listas_tareas()

    def mover_tarea(self, tarea_id: int, direccion: int) -> list[dict]:
        with self._lock:
            self._tarea_existe(tarea_id)
            self.db.mover_tarea(tarea_id, -1 if direccion < 0 else 1)
            return self.listas_tareas()

    def colocar_tarea(self, tarea_id: int, lista_id: int, antes_de: int | None = None) -> list[dict]:
        """Arrastrar y soltar: la tarea queda en esa lista, antes de otra o al final."""
        with self._lock:
            self._tarea_existe(tarea_id)
            self._lista_existe(lista_id)
            if antes_de is not None:
                otra = self.db.tarea(antes_de)
                if not otra or otra["lista_id"] != lista_id:
                    antes_de = None
            self.db.colocar_tarea(tarea_id, lista_id, antes_de)
            return self.listas_tareas()

    # --- hábitos (Planear → Hábitos)

    def _cfg_habitos(self) -> dict:
        return self.reglas.get("habitos", {})

    def _habito_existe(self, habito_id: int) -> dict:
        h = self.db.habito(habito_id)
        if not h:
            raise ErrorJuego("Ese hábito ya no existe.")
        return h

    def _limpiar_habito(self, datos: dict, actual: dict | None = None) -> dict:
        """Revisa lo que llega de la pantalla y deja solo valores válidos."""
        limpio: dict = {}
        if "nombre" in datos or actual is None:
            limpio["nombre"] = self._texto(datos.get("nombre"), 40, "el nombre del hábito")
        if "icono" in datos:
            limpio["icono"] = str(datos["icono"] or "✅").strip()[:8] or "✅"
        if "frecuencia" in datos:
            if datos["frecuencia"] not in cuentas_habitos.FRECUENCIAS:
                raise ErrorJuego("Esa frecuencia no existe.")
            limpio["frecuencia"] = datos["frecuencia"]
        if "dias" in datos:
            dias = datos["dias"]
            if isinstance(dias, str):
                dias = [d for d in dias.split(",") if d.strip()]
            try:
                dias = sorted({int(d) for d in dias})
            except (TypeError, ValueError):
                raise ErrorJuego("Elige al menos un día de la semana.") from None
            if any(not 0 <= d <= 6 for d in dias):
                raise ErrorJuego("Elige al menos un día de la semana.")
            limpio["dias"] = ",".join(str(d) for d in dias)
        if "veces" in datos:
            veces = datos["veces"]
            if isinstance(veces, bool) or not isinstance(veces, int) or not 1 <= veces <= 7:
                raise ErrorJuego("Las veces por semana deben estar entre 1 y 7.")
            limpio["veces"] = veces
        if "tipo" in datos:
            if datos["tipo"] not in cuentas_habitos.TIPOS:
                raise ErrorJuego("Ese tipo de hábito no existe.")
            limpio["tipo"] = datos["tipo"]
        if "meta" in datos:
            meta = datos["meta"]
            if isinstance(meta, bool) or not isinstance(meta, (int, float)) or not 0 < meta <= 10000:
                raise ErrorJuego("La meta diaria debe estar entre 1 y 10000.")
            limpio["meta"] = float(meta)
        if "unidad" in datos:
            limpio["unidad"] = str(datos["unidad"] or "").strip()[:12]
        if "auto" in datos:
            if datos["auto"] not in ("", "minutos"):
                raise ErrorJuego("Ese hábito automático no existe.")
            limpio["auto"] = datos["auto"]

        final = {**(actual or {}), **limpio}
        if final.get("frecuencia") == "dias" and not final.get("dias"):
            raise ErrorJuego("Elige al menos un día de la semana.")
        if final.get("auto") == "minutos":
            # Se llena solo con los minutos que estudiaste ese día en Enfócate.
            limpio["tipo"] = "cantidad"
            limpio["unidad"] = "min"
            if "meta" not in limpio and (actual or {}).get("tipo") != "cantidad":
                limpio["meta"] = 60.0
        elif final.get("tipo") == "si_no":
            limpio["meta"] = 1.0
        elif final.get("tipo") == "cantidad" and "meta" not in limpio and (actual or {}).get("tipo") != "cantidad":
            raise ErrorJuego("Escribe cuánto quieres hacer al día.")
        return limpio

    def _registros_con_auto(self, h: dict, registros: dict[str, dict]) -> dict[str, dict]:
        if h["auto"] != "minutos":
            return registros
        # Los minutos vienen de tus sesiones; los descansos que marques se respetan.
        juntos = {f: r for f, r in registros.items() if r.get("descanso")}
        for dia, segundos in self.db.segundos_enfocados_por_dia().items():
            if dia not in juntos and segundos >= 60:
                juntos[dia] = {"valor": round(segundos / 60), "descanso": False}
        return juntos

    def habitos(self) -> dict:
        with self._lock:
            cfg = self._cfg_habitos()
            hoy = self._ahora_dt().date()
            todos = self.db.registros_habitos()
            lista = []
            for h in self.db.habitos():
                regs = self._registros_con_auto(h, todos.get(h["id"], {}))
                r_hoy = regs.get(hoy.isoformat())
                lista.append(
                    {
                        **h,
                        "dias": [int(d) for d in h["dias"].split(",") if d.strip()],
                        "meta": cuentas_habitos.meta(h),
                        "toca_hoy": cuentas_habitos.toca(h, hoy),
                        "hoy": {
                            "valor": (r_hoy or {}).get("valor") or 0,
                            "descanso": bool(r_hoy and r_hoy.get("descanso")),
                            "hecho": cuentas_habitos.cumplido(h, r_hoy),
                        },
                        "semana": cuentas_habitos.semana_actual(h, regs, hoy),
                        "hechos_semana": cuentas_habitos.hechos_esta_semana(h, regs, hoy),
                        "racha": cuentas_habitos.racha(h, regs, hoy),
                        "mejor_racha": cuentas_habitos.mejor_racha(h, regs, hoy),
                        "fuerza": cuentas_habitos.fuerza(
                            h, regs, hoy, cfg.get("vida_media_dias", 14), cfg.get("vida_media_semanas", 3)
                        ),
                        "historial": cuentas_habitos.historial(h, regs, hoy, cfg.get("semanas_historial", 26)),
                    }
                )
            # En los semanales "toca hoy" si todavía no cumpliste la semana.
            for h in lista:
                if h["frecuencia"] == "semana":
                    h["toca_hoy"] = h["hechos_semana"] < h["veces"] or h["hoy"]["hecho"]
            tocan = [h for h in lista if h["toca_hoy"] and not h["hoy"]["descanso"]]
            return {
                "hoy": hoy.isoformat(),
                "habitos": lista,
                "tocan_hoy": len(tocan),
                "hechos_hoy": sum(h["hoy"]["hecho"] for h in tocan),
                "dias_para_corregir": cfg.get("dias_para_corregir", 7),
            }

    def crear_habito(self, datos: dict) -> dict:
        with self._lock:
            maximo = self._cfg_habitos().get("max_habitos", 20)
            if len(self.db.habitos()) >= maximo:
                raise ErrorJuego(f"Puedes tener como máximo {maximo} hábitos.")
            base = {"frecuencia": "diario", "tipo": "si_no", "dias": "", "veces": 3, "meta": 1, "unidad": "", "auto": ""}
            limpio = self._limpiar_habito({**datos}, None)
            self.db.crear_habito({**base, **{k: v for k, v in limpio.items()}}, self._ahora_dt())
            return self.habitos()

    def editar_habito(self, habito_id: int, cambios: dict) -> dict:
        with self._lock:
            actual = self._habito_existe(habito_id)
            self.db.editar_habito(habito_id, self._limpiar_habito(cambios, actual))
            return self.habitos()

    def borrar_habito(self, habito_id: int) -> dict:
        with self._lock:
            self._habito_existe(habito_id)
            self.db.borrar_habito(habito_id)
            return self.habitos()

    def ordenar_habitos(self, ids: list[int]) -> dict:
        with self._lock:
            existentes = {h["id"] for h in self.db.habitos()}
            self.db.ordenar_habitos([i for i in ids if i in existentes])
            return self.habitos()

    def marcar_habito(self, habito_id: int, fecha: str | None, valor: float = 1, descanso: bool = False) -> dict:
        """Marca (o desmarca con valor 0) un día. Se puede corregir hasta unos días atrás, nunca el futuro."""
        with self._lock:
            h = self._habito_existe(habito_id)
            hoy = self._ahora_dt().date()
            dia = date.fromisoformat(self._fecha(fecha) or hoy.isoformat())
            if dia > hoy:
                raise ErrorJuego("No puedes marcar días que todavía no llegan.")
            if (hoy - dia).days > self._cfg_habitos().get("dias_para_corregir", 7):
                raise ErrorJuego("Ese día ya quedó atrás; solo se corrige la última semana.")
            if h["auto"] and not descanso and valor:
                raise ErrorJuego("Este hábito se marca solo con tus sesiones.")
            if isinstance(valor, bool) or not isinstance(valor, (int, float)) or not 0 <= valor <= 10000:
                raise ErrorJuego("Ese valor no es válido.")
            self.db.marcar_habito(habito_id, dia.isoformat(), 0.0 if descanso else float(valor), bool(descanso))
            return self.habitos()

    # --- meta de cada lista: proyecto (terminarlo para una fecha) o área (horas por semana)

    def _meta_lista(self, lista: dict, hoy: date) -> dict | None:
        """Cuánto llevas de la meta de una lista y si vas a tiempo."""
        if lista.get("meta") == "semana":
            return self._meta_semana(lista, hoy)
        if lista.get("meta") != "todo":
            return None
        actual = sum(1 for t in lista["tareas"] if t["hecha"])
        objetivo = len(lista["tareas"])
        if not objetivo:  # proyecto sin pendientes: aún no hay qué medir
            return {"tipo": "todo", "actual": 0, "objetivo": 0, "porcentaje": 0, "fecha": lista["meta_fecha"],
                    "desde": lista["meta_desde"], "lograda": lista["meta_lograda"],
                    "ritmo": {"estado": "lograda" if lista["meta_lograda"] else "sin_pendientes", "falta": 0,
                              "esperado": None, "por_dia": None, "dias_quedan": None}}
        if actual >= objetivo and not lista["meta_lograda"]:
            lista["meta_lograda"] = hoy.isoformat()
            self.db.editar_meta_lista(lista["id"], {"meta_lograda": lista["meta_lograda"]})
        desde = date.fromisoformat(lista["meta_desde"] or hoy.isoformat())
        limite = date.fromisoformat(lista["meta_fecha"]) if lista["meta_fecha"] else None
        ritmo = cuentas_metas.ritmo(actual, objetivo, desde, limite, hoy, self._margen_metas())
        if lista["meta_lograda"]:
            ritmo["estado"] = "lograda"
        return {
            "tipo": "todo",
            "actual": actual,
            "objetivo": objetivo,
            "porcentaje": round(100 * min(1.0, actual / objetivo)),
            "fecha": lista["meta_fecha"],
            "desde": lista["meta_desde"],
            "lograda": lista["meta_lograda"],
            "ritmo": ritmo,
        }

    def _margen_metas(self) -> float:
        return self.reglas.get("metas", {}).get("margen_ritmo", 0.05)

    def _meta_semana(self, lista: dict, hoy: date) -> dict:
        """Área: X horas por semana (de lunes a domingo). Se vuelve a llenar cada lunes y
        cuenta cuántas semanas seguidas la has cumplido."""
        objetivo = float(lista["meta_horas"] or 1)
        lunes = hoy - timedelta(days=hoy.weekday())
        desde = date.fromisoformat(lista["meta_desde"] or hoy.isoformat())
        primer_lunes = desde - timedelta(days=desde.weekday())
        por_semana: dict[date, float] = {}
        for momento, minutos in self.db.minutos_de_lista(lista["id"], primer_lunes.isoformat()):
            d = date.fromisoformat(momento[:10])
            inicio = d - timedelta(days=d.weekday())
            por_semana[inicio] = por_semana.get(inicio, 0.0) + minutos
        actual = round(por_semana.get(lunes, 0.0) / 60, 2)
        # Semanas seguidas cumplidas: la de ahora cuenta si ya la cumpliste; si no, no rompe la racha.
        seguidas = 1 if actual >= objetivo else 0
        semana = lunes - timedelta(days=7)
        while semana >= primer_lunes and por_semana.get(semana, 0.0) / 60 >= objetivo:
            seguidas += 1
            semana -= timedelta(days=7)
        # Si pusiste la meta a media semana, el ritmo de esta semana se mide desde ese día.
        ritmo = cuentas_metas.ritmo(actual, objetivo, max(lunes, desde), lunes + timedelta(days=6), hoy, self._margen_metas())
        return {
            "tipo": "semana",
            "actual": actual,
            "objetivo": objetivo,
            "porcentaje": round(100 * min(1.0, actual / objetivo)),
            "fecha": None,
            "desde": lista["meta_desde"],
            "lograda": None,
            "semanas_seguidas": seguidas,
            "ritmo": ritmo,
        }

    def fijar_meta_lista(self, lista_id: int, datos: dict) -> list[dict]:
        """Pone, cambia o quita (meta = '') la meta de una lista.
        todo = proyecto: terminar todos sus pendientes (fecha opcional).
        semana = área: X horas por semana (sin fecha)."""
        with self._lock:
            self._lista_existe(lista_id)
            hoy = self._ahora_dt().date()
            tipo = datos.get("meta", "")
            if tipo not in ("", "todo", "semana"):
                raise ErrorJuego("Ese tipo de meta no existe.")
            if not tipo:
                self.db.editar_meta_lista(lista_id, {"meta": "", "meta_horas": None, "meta_fecha": None, "meta_desde": None, "meta_lograda": None})
                return self.listas_tareas()
            horas = fecha = None
            if tipo == "semana":
                horas = datos.get("horas")
                tope = self.reglas.get("metas", {}).get("max_horas_semana", 80)
                if isinstance(horas, bool) or not isinstance(horas, (int, float)) or not 0 < horas <= tope:
                    raise ErrorJuego(f"Las horas por semana deben estar entre 1 y {tope:g}.")
                horas = float(horas)
            else:
                fecha = self._fecha(datos.get("fecha"))
                if fecha and fecha < hoy.isoformat():
                    raise ErrorJuego("La fecha límite tiene que ser de hoy en adelante.")
            actual = next(l for l in self.db.listas_tareas() if l["id"] == lista_id)
            # Cambiar la fecha o las horas no reinicia la meta; cambiar de tipo sí (empieza hoy).
            cambios = {"meta": tipo, "meta_horas": horas, "meta_fecha": fecha}
            if actual["meta"] != tipo:
                cambios.update(meta_desde=hoy.isoformat(), meta_lograda=None)
            self.db.editar_meta_lista(lista_id, cambios)
            return self.listas_tareas()

    def _metas_logradas(self) -> int:
        self.listas_tareas()  # marca las metas que se cumplieron desde la última vez
        return self.db.contar("listas_tareas", "meta_lograda IS NOT NULL") + self.db.contar_metas_logradas(
            cuentas_metas.COMPROBABLES
        )

    def _info_listas(self) -> dict[int, dict]:
        """Nombre y meta de cada lista (para el arranque y el resumen)."""
        return {l["id"]: {"id": l["id"], "nombre": l["nombre"], "meta": l["meta_info"]} for l in self.listas_tareas()}

    def asignar_sesion(self, tarea_id: int) -> dict:
        """Al terminar una sesión libre: «¿A qué lo sumo?». Los minutos que no eran de ningún
        pendiente pasan a ese pendiente (y a su lista y su meta). Solo la última sesión y una vez."""
        with self._lock:
            self._requiere("inicio")
            r = self.ultimo_resumen
            if not r or r.get("resultado") == "abandonada":
                raise ErrorJuego("No hay una sesión que anotar.")
            t = self._tarea_existe(tarea_id)
            libres = r["segundos_activos"] / 60 - self.db.minutos_de_sesion_asignados(r["sesion_id"])
            if libres < 1:
                raise ErrorJuego("Esa sesión ya está anotada.")
            antes = self._info_listas().get(t["lista_id"])
            self.db.sumar_sesion_a_tarea(tarea_id, libres, False, self._ahora_dt(), 0, r["sesion_id"])
            despues = self._info_listas().get(t["lista_id"])
            r["minutos_libres"] = 0
            r["avance_listas"] = [self._avance_lista(antes, despues, libres, t["texto"])]
            return r

    @staticmethod
    def _avance_lista(antes: dict | None, despues: dict | None, minutos: float, tarea: str) -> dict:
        return {
            "lista": (despues or antes or {}).get("nombre"),
            "tarea": tarea,
            "minutos": round(minutos),
            "meta_antes": (antes or {}).get("meta"),
            "meta": (despues or {}).get("meta"),
        }

    def pomodoros_para(self, minutos: float) -> int:
        """Cuántos pomodoros cubren esos minutos (60 min de tarea con bloques de 25 = 3)."""
        cfg = self.reglas["pomodoro"]
        return max(1, min(cfg.get("maximo_bloques", 12), math.ceil(minutos / cfg["minutos_enfoque"] - 1e-9)))

    def iniciar_tarea(
        self, tarea_id: int, pomodoro: bool = False, minutos: float | None = None, pomodoros: int | None = None
    ) -> None:
        """Empieza una sesión de estudio con la tarea como misión y sus minutos
        (en modo Pomodoro, sus minutos se convierten en bloques). Desde Estudiar puedes
        elegir tú los minutos o los pomodoros."""
        with self._lock:
            t = self._tarea_existe(tarea_id)
            if t["hecha"]:
                raise ErrorJuego("Esa tarea ya está hecha. Desmárcala si quieres repetirla.")
            # Se retoma donde te quedaste: solo lo que falta, no el total otra vez.
            if pomodoro or pomodoros:
                self.iniciar(t["texto"], tarea_id=tarea_id, pomodoros=pomodoros or self._tomates_faltan(t))
            else:
                self.iniciar(t["texto"], minutos or self._minutos_faltan(t), tarea_id=tarea_id)
            # En el tablero, empezarla la pasa a Haciendo (aunque esté lleno: estudiar nunca se bloquea).
            haciendo = next((c for c in self.db.columnas(t["lista_id"]) if c["tipo"] == "haciendo"), None)
            if haciendo:
                self.db.actualizar_tarea(tarea_id, columna_id=haciendo["id"])

    def _tomates_faltan(self, t: dict) -> int:
        """Pomodoros que faltan según lo estimado (al menos 1, aunque ya te hayas pasado)."""
        return max(1, self.pomodoros_para(t["minutos"]) - (t["tomates"] or 0))

    def _minutos_faltan(self, t: dict) -> float:
        """Minutos que faltan de la tarea, nunca menos de los minutos mínimos al retomar."""
        minimo = self.reglas.get("tareas", {}).get("minutos_minimos_al_retomar", 15)
        falta = t["minutos"] - (t["minutos_estudiados"] or 0)
        return float(min(t["minutos"], max(minimo, math.ceil(falta - 1e-9))))

    # ------------------------------------------------------------------ ajustes

    @staticmethod
    def _leer(reglas: dict, ruta: tuple):
        valor = reglas
        for clave in ruta:
            valor = valor[clave]
        return valor

    @staticmethod
    def _escribir(reglas: dict, ruta: tuple, valor) -> None:
        for clave in ruta[:-1]:
            reglas = reglas[clave]
        reglas[ruta[-1]] = valor

    def _ajustes_guardados(self) -> dict:
        try:
            guardados = json.loads(self.db.ajuste("ajustes", "{}") or "{}")
        except ValueError:
            return {}
        # Antes solo había «pantalla completa: sí/no»; «no» abría una ventana normal.
        viejo = guardados.pop("pantalla_completa", None)
        if viejo is not None and "modo_ventana" not in guardados:
            guardados["modo_ventana"] = "completa" if viejo else "ventana"
        return guardados

    def _aplicar_ajustes(self) -> None:
        nuevas = copy.deepcopy(self._reglas_base)
        rutas = {k: v[0] for k, v in {**AJUSTES_NUMERICOS, **AJUSTES_OTROS}.items()}
        for clave, valor in self._ajustes_guardados().items():
            if clave in rutas:
                self._escribir(nuevas, rutas[clave], valor)
        self.reglas.clear()
        self.reglas.update(nuevas)

    def ajustes(self) -> dict:
        """Valores actuales, los de fábrica y los límites de cada ajuste."""
        todos = {**AJUSTES_NUMERICOS, **AJUSTES_OTROS}
        return {
            "valores": {k: self._leer(self.reglas, v[0]) for k, v in todos.items()},
            "de_fabrica": {k: self._leer(self._reglas_base, v[0]) for k, v in todos.items()},
            "limites": {k: {"min": v[1], "max": v[2]} for k, v in AJUSTES_NUMERICOS.items()},
            "opciones": {k: list(v[1]) for k, v in AJUSTES_OTROS.items()},
        }

    def guardar_ajustes(self, cambios: dict) -> dict:
        with self._lock:
            # Igual que las listas: no se cambian las reglas a mitad de una sesión.
            self._requiere("inicio")
            guardados = self._ajustes_guardados()
            for clave, valor in cambios.items():
                if clave in AJUSTES_NUMERICOS:
                    _, minimo, maximo = AJUSTES_NUMERICOS[clave]
                    if isinstance(valor, bool) or not isinstance(valor, (int, float)):
                        raise ErrorJuego(f"El ajuste '{clave}' debe ser un número.")
                    if not minimo <= valor <= maximo:
                        raise ErrorJuego(f"El ajuste '{clave}' debe estar entre {minimo} y {maximo}.")
                    guardados[clave] = valor
                elif clave in AJUSTES_OTROS:
                    if valor not in AJUSTES_OTROS[clave][1]:
                        raise ErrorJuego(f"Valor no válido para '{clave}'.")
                    guardados[clave] = valor
                else:
                    raise ErrorJuego(f"No existe el ajuste '{clave}'.")
            # Solo se guarda lo que es distinto de fábrica.
            todos = {**AJUSTES_NUMERICOS, **AJUSTES_OTROS}
            guardados = {
                k: v for k, v in guardados.items() if k in todos and v != self._leer(self._reglas_base, todos[k][0])
            }
            self.db.guardar_ajuste("ajustes", json.dumps(guardados))
            self._aplicar_ajustes()
            return self.ajustes()

    def restablecer_ajustes(self) -> dict:
        with self._lock:
            self._requiere("inicio")
            self.db.guardar_ajuste("ajustes", "{}")
            self._aplicar_ajustes()
            return self.ajustes()

    # ------------------------------------------------------------------ logros y misiones

    def _estadisticas(self) -> dict:
        hoy = self._ahora_dt().date()
        total = self.db.estadisticas_sesiones()
        de_hoy = self.db.estadisticas_sesiones(hoy)
        minimo_s = self.economia["racha"]["min_enfocados_por_dia"] * 60
        dias_estudio = [date.fromisoformat(d) for d, s in self.db.segundos_enfocados_por_dia().items() if s >= minimo_s]
        por_semana: dict[str, int] = {}
        for dia in dias_estudio:
            por_semana[self._semana(dia)] = por_semana.get(self._semana(dia), 0) + 1
        return {
            "sesiones_terminadas": total["terminadas"],
            "sesiones_limpias": total["limpias"],
            "maratones": total["maratones"],
            "horas_totales": total["segundos"] / 3600,
            "screamers": total["screamers"],
            "racha": calcular_racha(self._dias_validos(), hoy),
            "compras": self.db.contar_compras(),
            "jefes": self.db.contar_movimientos("jefe_semanal:"),
            "nivel": nivel_para_xp(self.db.xp_total()),
            "dias_estudio": len(dias_estudio),
            "semanas_solidas": sum(1 for n in por_semana.values() if n >= 5),
            **self.db.estadisticas_logros(),
            "metas_logradas": self._metas_logradas(),
            "minutos_hoy": de_hoy["segundos"] / 60,
            "sesiones_completas_hoy": de_hoy["completas"],
            "sesiones_limpias_hoy": de_hoy["limpias"],
        }

    def _fechas_logros(self) -> dict:
        return json.loads(self.db.ajuste("logros_fechas", "{}") or "{}")

    def _niveles_guardados(self, fechas: dict) -> dict:
        """Nivel ya ganado de cada logro, también con los ids viejos (antes de que hubiera niveles)."""
        guardados = {}
        for d in self.economia.get("logros", []):
            antes = d.get("antes", [])
            n = len(d.get("metas") or [d.get("meta")])
            nivel = 0
            for k in range(1, n + 1):
                if f"{d['id']}:{k}" in fechas or (k <= len(antes) and antes[k - 1] in fechas):
                    nivel = k
            guardados[d["id"]] = nivel
        return guardados

    def _fecha_nivel(self, fechas: dict, logro: dict, nivel: int) -> str | None:
        if f"{logro['id']}:{nivel}" in fechas:
            return fechas[f"{logro['id']}:{nivel}"]
        antes = logro.get("antes", [])
        return fechas.get(antes[nivel - 1]) if nivel <= len(antes) else None

    def _guardar_fechas_logros(self, logros: list[dict], ahora: datetime) -> None:
        fechas = self._fechas_logros()
        cambio = False
        for logro in logros:
            for k in range(1, logro["nivel"] + 1):
                if f"{logro['id']}:{k}" not in fechas:
                    fechas[f"{logro['id']}:{k}"] = self._fecha_nivel(fechas, logro, k) or ahora.date().isoformat()
                    cambio = True
        if cambio:
            self.db.guardar_ajuste("logros_fechas", json.dumps(fechas))

    def _pagar_niveles_logros(self, logros: list[dict], ahora: datetime, xp_por_moneda: int) -> dict[str, int]:
        """Cada nivel de cada logro paga una sola vez (movimiento logro:<id>:<nivel>). Devuelve {id: monedas}."""
        niveles = self.economia.get("niveles_logros", [])
        pagadas: dict[str, int] = {}
        for logro in logros:
            for k in range(1, logro["nivel"] + 1):
                motivo = f"logro:{logro['id']}:{k}"
                monedas = premio_nivel(niveles, k)
                if monedas and not self.db.existe_movimiento(motivo):
                    self.db.agregar_movimiento(ahora, monedas, monedas * xp_por_moneda, motivo, self.sesion_id)
                    pagadas[logro["id"]] = pagadas.get(logro["id"], 0) + monedas
        return pagadas

    def logros(self) -> list[dict]:
        fechas = self._fechas_logros()
        niveles = self.economia.get("niveles_logros", [])
        lista = progreso(self.economia.get("logros", []), self._estadisticas(), self._niveles_guardados(fechas))
        for logro in lista:
            nivel = logro["nivel"]
            logro["fecha"] = self._fecha_nivel(fechas, logro, nivel) if nivel else None
            medalla = niveles[min(nivel, len(niveles)) - 1] if nivel and niveles else None
            logro["medalla"] = medalla["id"] if medalla else None
            logro["nombre_nivel"] = medalla["nombre"] if medalla else None
            siguiente = None if logro["completo"] else niveles[min(nivel, len(niveles) - 1)] if niveles else None
            logro["siguiente"] = {
                "medalla": siguiente["id"], "nombre": siguiente["nombre"], "monedas": premio_nivel(niveles, nivel + 1),
            } if siguiente else None
        return lista

    def misiones_diarias(self) -> list[dict]:
        hoy = self._ahora_dt().date().isoformat()
        lista = progreso(self.economia.get("misiones_diarias", {}).get("lista", []), self._estadisticas())
        for m in lista:
            m["clave"] = f"mision_diaria:{m['id']}:{hoy}"
            m["cobrada"] = self.db.existe_movimiento(m["clave"])
        return lista

    def semana_racha(self) -> list[dict]:
        """Los últimos 7 días (terminando hoy): si estudiaste, si se congeló y cuál es hoy."""
        hoy = self._ahora_dt().date()
        minimo_s = self.economia["racha"]["min_enfocados_por_dia"] * 60
        por_dia = self.db.segundos_enfocados_por_dia()
        congelados = self.db.dias_congelados()
        dias = []
        for atras in range(6, -1, -1):
            d = hoy - timedelta(days=atras)
            clave = d.isoformat()
            dias.append({
                "dia": clave,
                "semana": d.weekday(),
                "estudiado": por_dia.get(clave, 0) >= minimo_s,
                "congelado": clave in congelados,
                "hoy": atras == 0,
                "minutos": round(por_dia.get(clave, 0) / 60),
            })
        return dias

    # ------------------------------------------------------------------ tienda

    def _nivel_mejora(self, articulo_id: str) -> int:
        """Cuántas mejoras compraste de un artículo (0 = como viene de fábrica)."""
        return len(self.db.articulos(f"mejora:{articulo_id}"))

    def _capacidad(self, articulo: dict) -> int | None:
        """Cuántos puedes tener a la vez (congeladores guardados, recompensas de tu tienda)."""
        capacidad = articulo.get("capacidad")
        for mejora in articulo.get("mejoras", [])[: self._nivel_mejora(articulo["id"])]:
            capacidad = mejora.get("capacidad", capacidad)
        return capacidad

    def _oferta_del_dia(self) -> tuple[str | None, float]:
        """Cada día un artículo distinto sale con descuento. Sale igual todo el día."""
        descuento = float(self.economia.get("oferta_del_dia", {}).get("descuento", 0) or 0)
        if descuento <= 0:
            return None, 0.0
        ids = sorted(self._articulos)
        elegido = random.Random(self._ahora_dt().date().toordinal()).choice(ids)
        return elegido, descuento

    def _precio(self, articulo: dict) -> int:
        oferta, descuento = self._oferta_del_dia()
        if articulo["id"] == oferta:
            return max(1, round(articulo["precio"] * (1 - descuento)))
        return articulo["precio"]

    def _motivo_no_mejorable(self, articulo: dict, nivel: int, saldo: int) -> str | None:
        mejoras = articulo.get("mejoras", [])
        hechas = self._nivel_mejora(articulo["id"])
        if hechas >= len(mejoras):
            return "Ya está al máximo"
        if articulo["limite"] == "permanente" and not self.db.articulos(articulo["id"]):
            return "Primero cómpralo"
        if articulo["limite"] != "permanente" and not self.db.compras(articulo["id"]):
            return "Primero compra uno"
        siguiente = mejoras[hechas]
        if nivel < siguiente.get("nivel", 0):
            return f"La mejora se desbloquea en nivel {siguiente['nivel']}"
        if saldo < siguiente["precio"]:
            return f"Te faltan {siguiente['precio'] - saldo} monedas"
        return None

    def mejorar(self, articulo_id: str) -> dict:
        with self._lock:
            articulo = self._articulos.get(articulo_id)
            if articulo is None or not articulo.get("mejoras"):
                raise ErrorJuego("Ese artículo no se puede mejorar.")
            motivo = self._motivo_no_mejorable(articulo, nivel_para_xp(self.db.xp_total()), self.db.saldo())
            if motivo:
                raise ErrorJuego(motivo + ".")
            mejora = articulo["mejoras"][self._nivel_mejora(articulo_id)]
            ahora = self._ahora_dt()
            self.db.agregar_movimiento(ahora, -mejora["precio"], 0, f"mejora:{articulo_id}", self.sesion_id)
            self.db.agregar_articulo(f"mejora:{articulo_id}", ahora, self.sesion_id, usado=True)
            self.db.registrar_evento(self.sesion_id, ahora, "mejora", articulo_id)
            return {"articulo": articulo_id, "nivel": self._nivel_mejora(articulo_id), "mensaje": f"¡Mejorado! {mejora['efecto']}."}

    def _motivo_no_comprable(self, articulo: dict, nivel: int, saldo: int) -> str | None:
        if nivel < articulo["nivel"]:
            return f"Se desbloquea en nivel {articulo['nivel']}"
        limite = articulo["limite"]
        en_sesion = self.fase in ("activa", "pausada", "descanso", "espera")
        if limite in ARTICULOS_DE_SESION and not en_sesion:
            return "Solo durante una sesión"
        if limite == "1_por_sesion" and self.db.compras(articulo["id"], sesion_id=self.sesion_id) >= 1:
            return "Ya lo usaste en esta sesión"
        if limite == "1_por_dia" and self.db.compras(articulo["id"], dia=self._ahora_dt().date()) >= 1:
            return "Ya lo usaste hoy"
        if limite == "guardados":
            capacidad = self._capacidad(articulo) or 1
            if len(self.db.articulos(articulo["id"], sin_usar=True)) >= capacidad:
                return f"Ya tienes {capacidad} guardado{'s' if capacidad > 1 else ''}: mejóralo para guardar más"
        if limite == "fuera_de_sesion" and self.fase != "inicio":
            return "Canjéalo fuera de la sesión"
        if limite == "permanente" and self.db.articulos(articulo["id"]):
            return "Ya es tuyo"
        if articulo["id"] == "escudo" and self.motor and self.motor.escudo_activo():
            return "Ya tienes un escudo activo"
        if articulo["id"] == "potenciador" and self._potenciador_hasta is not None:
            return "El potenciador ya está activo"
        gratis = articulo["id"] == "radar" and self._radar_gratis_disponible()
        if not gratis and saldo < self._precio(articulo):
            return f"Te faltan {self._precio(articulo) - saldo} monedas"
        return None

    def _radar_gratis_disponible(self) -> bool:
        return not self._radar_usado and bool(self.db.articulos("radar", sin_usar=True))

    def comprar(self, articulo_id: str) -> dict:
        with self._lock:
            articulo = self._articulos.get(articulo_id)
            if articulo is None:
                raise ErrorJuego("Ese artículo no existe.")
            motivo = self._motivo_no_comprable(articulo, nivel_para_xp(self.db.xp_total()), self.db.saldo())
            if motivo:
                raise ErrorJuego(motivo)

            ahora = self._ahora_dt()
            respuesta = {"articulo": articulo_id, "mensaje": "Comprado."}
            if articulo_id == "radar" and self._radar_gratis_disponible():
                self.db.usar_articulo(self.db.articulos("radar", sin_usar=True)[0]["id"])
                self._radar_usado = True
                respuesta.update(mensaje="Usaste el radar del cofre.", strikes=self.motor.consultar_radar())
                self.db.registrar_evento(self.sesion_id, ahora, "radar")
                return respuesta

            usado_al_comprar = articulo_id not in ("congelador_racha", "skin", "tienda_personalizada", "screamer_personalizado", "temas_mascota", "musica_propia")
            self.db.agregar_movimiento(ahora, -self._precio(articulo), 0, f"compra:{articulo_id}", self.sesion_id)
            self.db.agregar_articulo(articulo_id, ahora, self.sesion_id, usado=usado_al_comprar)
            self.db.registrar_evento(self.sesion_id, ahora, "compra", articulo_id)

            if articulo_id == "radar":
                self._radar_usado = True
                respuesta.update(mensaje="Radar usado.", strikes=self.motor.consultar_radar())
            elif articulo_id == "escudo":
                self.motor.activar_escudo()
                respuesta["mensaje"] = "Escudo activo: absorberá tu siguiente strike."
            elif articulo_id == "potenciador":
                self._potenciador_hasta = self.sesion.segundos_activos() + articulo["minutos"] * 60
                respuesta["mensaje"] = f"Potenciador x{articulo['multiplicador']} por {articulo['minutos']} min. Un strike lo apaga."
            elif articulo_id == "pausa_extra":
                if self.fase == "pausada":
                    self._pausa_limite_s += articulo["minutos"] * 60
                elif self.fase == "descanso":
                    self._pomo["descanso_fin"] += articulo["minutos"] * 60
                else:
                    self._extra_pausa_min += articulo["minutos"]
                respuesta["mensaje"] = f"+{articulo['minutos']} min de pausa."
            elif articulo_id == "congelador_racha":
                respuesta["mensaje"] = "Congelador guardado: salvará tu racha si fallas un día."
            elif articulo_id == "tienda_personalizada":
                respuesta["mensaje"] = "¡Tu tienda está abierta! Crea tu primera recompensa abajo."
            elif articulo_id == "skin":
                respuesta["mensaje"] = "¡Colores desbloqueados! Personalízalos en Ajustes → Colores."
            elif articulo_id == "temas_mascota":
                respuesta["mensaje"] = "¡Temas desbloqueados! Cámbiale los colores a tu mascota en «Mascota»."
            elif articulo_id == "musica_propia":
                respuesta["mensaje"] = "¡Ya puedes componer! Arma tu canción en Ajustes → Música → «Tu música»."
            elif articulo_id == "screamer_personalizado":
                respuesta["mensaje"] = "¡Tu screamer es tuyo! Elige cómo se ve y cómo suena abajo, en «Tu screamer»."
            else:
                respuesta["mensaje"] = f"Canjeado: {articulo['efecto']}. Disfrútalo."
            return respuesta

    # ------------------------------------------------------------------ mascotas y cosméticos
    # Todo es SOLO visual: nada de esto da monedas, bonos ni cambia los strikes.
    # Comprar una mascota o un cosmético es un movimiento del ledger y un artículo
    # "mascota:<id>" o "cosmetico:<id>" en el inventario. Lo que traes puesto vive en
    # el ajuste "mascota" de la DB.

    ARTICULO_TEMAS = "temas_mascota"
    RANURAS_MASCOTA = ("cabeza", "ojos", "cuello")
    PARTES_COLOR = ("cuerpo", "detalle")
    _HEX = re.compile(r"^#[0-9a-fA-F]{6}$")

    def _catalogo_mascotas(self) -> dict:
        return self.economia.get("mascotas", {"mascotas": [], "cosmeticos": []})

    def _nivel_temas(self) -> int:
        """0 = sin comprar; 1 = temas de fábrica; 2 = + colores a tu gusto."""
        if not self.db.articulos(self.ARTICULO_TEMAS):
            return 0
        return 1 + self._nivel_mejora(self.ARTICULO_TEMAS)

    def _es_tuya(self, tipo: str, item: dict) -> bool:
        return item.get("precio", 0) <= 0 or bool(self.db.articulos(f"{tipo}:{item['id']}"))

    def _config_mascota(self) -> dict:
        try:
            guardada = json.loads(self.db.ajuste("mascota", "{}") or "{}")
        except ValueError:
            guardada = {}
        lista = self._catalogo_mascotas()["mascotas"]
        base = {"elegida": lista[0]["id"] if lista else "foco", "puesto": {}, "temas": {}, "colores": {}}
        return {**base, **guardada}

    def _motivo_mascota(self, tipo: str, item: dict, nivel: int, saldo: int) -> str | None:
        if self._es_tuya(tipo, item):
            return "Ya es tuyo"
        if nivel < item.get("nivel", 1):
            return f"Se desbloquea en nivel {item['nivel']}"
        if saldo < item["precio"]:
            return f"Te faltan {item['precio'] - saldo} monedas"
        return None

    def mascota(self) -> dict:
        """Lo que necesitan el vestidor y la tienda de cosméticos."""
        with self._lock:
            nivel = nivel_para_xp(self.db.xp_total())
            saldo = self.db.saldo()
            catalogo = self._catalogo_mascotas()

            def con_estado(tipo: str, item: dict) -> dict:
                motivo = self._motivo_mascota(tipo, item, nivel, saldo)
                return {**item, "tuyo": self._es_tuya(tipo, item), "disponible": motivo is None,
                        "motivo": motivo, "desbloqueado": nivel >= item.get("nivel", 1)}

            return {
                **self._config_mascota(),
                "mascotas": [con_estado("mascota", m) for m in catalogo["mascotas"]],
                "cosmeticos": [con_estado("cosmetico", c) for c in catalogo["cosmeticos"]],
                "nivel_temas": self._nivel_temas(),
                "frases": self._estado_frases(nivel, saldo),
            }

    def comprar_mascota(self, tipo: str, item_id: str) -> dict:
        with self._lock:
            if tipo not in ("mascota", "cosmetico"):
                raise ErrorJuego("Eso no se vende aquí.")
            lista = self._catalogo_mascotas()["mascotas" if tipo == "mascota" else "cosmeticos"]
            item = next((x for x in lista if x["id"] == item_id), None)
            if item is None:
                raise ErrorJuego("Ese artículo no existe.")
            motivo = self._motivo_mascota(tipo, item, nivel_para_xp(self.db.xp_total()), self.db.saldo())
            if motivo:
                raise ErrorJuego(motivo + ".")
            ahora = self._ahora_dt()
            self.db.agregar_movimiento(ahora, -item["precio"], 0, f"compra:{tipo}:{item_id}", self.sesion_id)
            self.db.agregar_articulo(f"{tipo}:{item_id}", ahora, self.sesion_id, usado=False)
            self.db.registrar_evento(self.sesion_id, ahora, "compra", f"{tipo}:{item_id}")
            # Lo que compras te lo pones de una vez.
            config = self._config_mascota()
            if tipo == "mascota":
                config["elegida"] = item_id
            else:
                config["puesto"] = {**config["puesto"], item["ranura"]: item_id}
            self.db.guardar_ajuste("mascota", json.dumps(config))
            return {"mensaje": f"¡{item['nombre']} es tuyo!"}

    def vestir_mascota(self, cambios: dict) -> dict:
        """Cambia la mascota elegida, lo que trae puesto, su tema o sus colores propios."""
        with self._lock:
            catalogo = self._catalogo_mascotas()
            mascotas = {m["id"]: m for m in catalogo["mascotas"]}
            cosmeticos = {c["id"]: c for c in catalogo["cosmeticos"]}
            config = self._config_mascota()

            if "elegida" in cambios:
                m = mascotas.get(cambios["elegida"])
                if m is None or not self._es_tuya("mascota", m):
                    raise ErrorJuego("Esa mascota no es tuya todavía.")
                config["elegida"] = m["id"]

            for ranura, cid in (cambios.get("puesto") or {}).items():
                if ranura not in self.RANURAS_MASCOTA:
                    raise ErrorJuego("Esa ranura no existe.")
                if cid is None:
                    config["puesto"] = {k: v for k, v in config["puesto"].items() if k != ranura}
                    continue
                c = cosmeticos.get(cid)
                if c is None or c["ranura"] != ranura or not self._es_tuya("cosmetico", c):
                    raise ErrorJuego("Ese cosmético no es tuyo todavía.")
                config["puesto"] = {**config["puesto"], ranura: cid}

            if "tema" in cambios:
                if self._nivel_temas() < 1:
                    raise ErrorJuego("Primero compra «Temas de mascota» en la tienda.")
                m = mascotas[config["elegida"]]
                tema = cambios["tema"]
                if tema not in m.get("temas", []) and not (tema == "propio" and self._nivel_temas() >= 2):
                    raise ErrorJuego("Ese tema no existe.")
                config["temas"] = {**config["temas"], m["id"]: tema}

            if "colores" in cambios:
                if self._nivel_temas() < 2:
                    raise ErrorJuego("Los colores a tu gusto se desbloquean con la mejora de «Temas de mascota».")
                colores = cambios["colores"] or {}
                if set(colores) - set(self.PARTES_COLOR) or not all(
                    isinstance(v, str) and self._HEX.match(v) for v in colores.values()
                ):
                    raise ErrorJuego("Ese color no es válido.")
                m_id = config["elegida"]
                config["colores"] = {**config["colores"], m_id: {**config["colores"].get(m_id, {}), **colores}}
                config["temas"] = {**config["temas"], m_id: "propio"}

            self.db.guardar_ajuste("mascota", json.dumps(config))
            return {"mensaje": "Listo."}

    # ------------------------------------------------------------------ frases de la mascota
    # Espacios para frases propias que la mascota dice en la sesión. Cada espacio se
    # compra aparte (artículo "frase_mascota", movimiento "compra:frase:<n>") y cada uno
    # cuesta más que el anterior. Las frases viven en el ajuste "mascota" (clave "frases").

    ARTICULO_FRASE = "frase_mascota"
    _CONTROL = re.compile(r"[\x00-\x1f\x7f]")

    def _config_frases(self) -> dict:
        base = {"precios_espacios": [], "nivel_minimo": 1, "max_caracteres": 60, "momentos": ["concentrado"]}
        return {**base, **self._catalogo_mascotas().get("frases", {})}

    def _espacios_frases(self) -> int:
        return min(len(self.db.articulos(self.ARTICULO_FRASE)), len(self._config_frases()["precios_espacios"]))

    def _estado_frases(self, nivel: int, saldo: int) -> dict:
        cfg = self._config_frases()
        espacios = self._espacios_frases()
        precios = cfg["precios_espacios"]
        siguiente = precios[espacios] if espacios < len(precios) else None
        motivo = None
        if siguiente is None:
            motivo = "Ya tienes todos los espacios"
        elif nivel < cfg["nivel_minimo"]:
            motivo = f"Se desbloquea en nivel {cfg['nivel_minimo']}"
        elif saldo < siguiente:
            motivo = f"Te faltan {siguiente - saldo} monedas"
        config = self._config_mascota()
        guardadas = config.get("lista_frases", [])[:espacios]
        lista = guardadas + [{"texto": "", "momento": cfg["momentos"][0]} for _ in range(espacios - len(guardadas))]
        return {
            "espacios": espacios,
            "maximo": len(precios),
            "precios": precios,
            "siguiente": siguiente,
            "disponible": motivo is None,
            "motivo": motivo,
            "max_caracteres": cfg["max_caracteres"],
            "momentos": cfg["momentos"],
            "lista": lista,
            "solo_mias": bool(config.get("solo_mis_frases", False)),
        }

    def comprar_espacio_frase(self) -> dict:
        with self._lock:
            estado = self._estado_frases(nivel_para_xp(self.db.xp_total()), self.db.saldo())
            if estado["motivo"]:
                raise ErrorJuego(estado["motivo"] + ".")
            ahora = self._ahora_dt()
            n = estado["espacios"] + 1
            self.db.agregar_movimiento(ahora, -estado["siguiente"], 0, f"compra:frase:{n}", self.sesion_id)
            self.db.agregar_articulo(self.ARTICULO_FRASE, ahora, self.sesion_id, usado=False)
            self.db.registrar_evento(self.sesion_id, ahora, "compra", f"frase:{n}")
            return {"mensaje": "¡Nuevo espacio para una frase! Escríbela abajo."}

    def guardar_frases(self, frases: list, solo_mias: bool | None = None) -> dict:
        """Guarda el texto y el momento de cada espacio comprado."""
        with self._lock:
            cfg = self._config_frases()
            espacios = self._espacios_frases()
            if len(frases) > espacios:
                raise ErrorJuego("Primero desbloquea más espacios para frases.")
            limpias = []
            for f in frases:
                f = f if isinstance(f, dict) else {}
                texto = self._CONTROL.sub("", str(f.get("texto", ""))).strip()
                if len(texto) > cfg["max_caracteres"]:
                    raise ErrorJuego(f"Cada frase puede tener hasta {cfg['max_caracteres']} letras.")
                momento = f.get("momento")
                if momento not in cfg["momentos"]:
                    raise ErrorJuego("Ese momento no existe.")
                limpias.append({"texto": texto, "momento": momento})
            config = self._config_mascota()
            config["lista_frases"] = limpias
            if solo_mias is not None:
                config["solo_mis_frases"] = bool(solo_mias)
            self.db.guardar_ajuste("mascota", json.dumps(config))
            return {"mensaje": "Frases guardadas."}

    # ------------------------------------------------------------------ screamer personalizado
    # Nivel 1 (comprarlo): elegir un estilo de fábrica (cómo se ve y cómo suena).
    # Nivel 2 (mejora): subir tu propio sonido. Nivel 3 (mejora): subir tu propio video.
    # Nada de esto apaga el screamer: siempre aparece al llegar al límite secreto.

    ARTICULO_SCREAMER = "screamer_personalizado"
    URL_ARCHIVO = "/api/screamer-propio/archivo/"

    def _nivel_screamer(self) -> int:
        """0 = no lo has comprado; 1 = estilos; 2 = + sonido propio; 3 = + video propio."""
        if not self.db.articulos(self.ARTICULO_SCREAMER):
            return 0
        return 1 + self._nivel_mejora(self.ARTICULO_SCREAMER)

    def _estilos_screamer(self) -> list[dict]:
        return self._articulos.get(self.ARTICULO_SCREAMER, {}).get("estilos", [])

    def _config_screamer(self) -> dict:
        try:
            guardada = json.loads(self.db.ajuste("screamer_propio", "{}") or "{}")
        except ValueError:
            guardada = {}
        return {"estilo": "azar", "usar_sonido": False, "usar_video": False, "video_con_audio": False, "version": 0, **guardada}

    def _guardar_config_screamer(self, config: dict) -> None:
        self.db.guardar_ajuste("screamer_propio", json.dumps(config))

    def _archivo_screamer(self, tipo: str) -> Path | None:
        if self._carpeta_propia is None:
            return None
        return screamer_propio.ruta_guardada(self._carpeta_propia, tipo)

    def screamer_personalizado(self) -> dict:
        """Lo que necesita el editor de «Tu screamer» en la tienda."""
        with self._lock:
            nivel = self._nivel_screamer()
            config = self._config_screamer()
            v = config["version"]
            return {
                "tuyo": nivel > 0,
                "nivel": nivel,
                "estilos": self._estilos_screamer(),
                "estilo": config["estilo"],
                "usar_sonido": config["usar_sonido"],
                "usar_video": config["usar_video"],
                "video_con_audio": config["video_con_audio"],
                "sonido": f"{self.URL_ARCHIVO}sonido?v={v}" if self._archivo_screamer("sonido") else None,
                "video": f"{self.URL_ARCHIVO}video?v={v}" if self._archivo_screamer("video") else None,
                "volumen": self.reglas["screamer"]["volumen_maximo"],
                "volumen_minimo": AJUSTES_NUMERICOS["volumen_screamer"][1],
                "formatos": {t: sorted(f) for t, f in screamer_propio.FORMATOS.items()},
                "tamano_maximo_mb": {t: m // screamer_propio.MB for t, m in screamer_propio.TAMANO_MAXIMO.items()},
                "editable": self.fase == "inicio",
            }

    def _requiere_screamer(self, nivel: int) -> None:
        if self._nivel_screamer() < 1:
            raise ErrorJuego("Primero compra «Tu screamer» en la tienda.")
        if self._nivel_screamer() < nivel:
            raise ErrorJuego(f"Eso se desbloquea con la mejora {nivel} de «Tu screamer».")
        # No se cambia el screamer a mitad de una sesión (igual que los ajustes).
        if self.fase != "inicio":
            raise ErrorJuego("Cambia tu screamer cuando no estés en una sesión.")

    def guardar_screamer_personalizado(self, cambios: dict) -> dict:
        with self._lock:
            self._requiere_screamer(1)
            if "volumen" in cambios:  # el mismo ajuste de Ajustes, con su mínimo (nunca se apaga)
                self.guardar_ajustes({"volumen_screamer": cambios["volumen"]})
            config = self._config_screamer()
            if "estilo" in cambios:
                if cambios["estilo"] not in {e["id"] for e in self._estilos_screamer()}:
                    raise ErrorJuego("Ese estilo no existe.")
                config["estilo"] = cambios["estilo"]
            for clave, tipo, nivel in (("usar_sonido", "sonido", 2), ("usar_video", "video", 3)):
                if clave not in cambios:
                    continue
                if not isinstance(cambios[clave], bool):
                    raise ErrorJuego(f"'{clave}' debe ser sí o no.")
                if cambios[clave]:
                    self._requiere_screamer(nivel)
                    if not self._archivo_screamer(tipo):
                        raise ErrorJuego(f"Primero sube tu {tipo}.")
                config[clave] = cambios[clave]
            self._guardar_config_screamer(config)
        return self.screamer_personalizado()

    def subir_archivo_screamer(self, tipo: str, nombre: str, datos: bytes) -> dict:
        with self._lock:
            if tipo not in screamer_propio.FORMATOS:
                raise ErrorJuego("Tipo de archivo desconocido.")
            self._requiere_screamer(2 if tipo == "sonido" else 3)
            if self._carpeta_propia is None:
                raise ErrorJuego("No hay carpeta para guardar archivos.")
            try:
                extension = screamer_propio.validar(tipo, nombre, datos)
            except screamer_propio.ArchivoNoValido as error:
                raise ErrorJuego(str(error)) from None
            screamer_propio.guardar(self._carpeta_propia, tipo, extension, datos)
            config = self._config_screamer()
            config["version"] += 1
            config[f"usar_{tipo}"] = True  # al subirlo, se usa de una vez
            if tipo == "video":
                config["video_con_audio"] = screamer_propio.video_tiene_audio(datos)
            self._guardar_config_screamer(config)
        return self.screamer_personalizado()

    def borrar_archivo_screamer(self, tipo: str) -> dict:
        with self._lock:
            if tipo not in screamer_propio.FORMATOS:
                raise ErrorJuego("Tipo de archivo desconocido.")
            self._requiere_screamer(1)
            if self._carpeta_propia is not None:
                screamer_propio.borrar(self._carpeta_propia, tipo)
            config = self._config_screamer()
            config[f"usar_{tipo}"] = False
            if tipo == "video":
                config["video_con_audio"] = False
            self._guardar_config_screamer(config)
        return self.screamer_personalizado()

    def archivo_screamer(self, tipo: str) -> tuple[Path, str] | None:
        """Ruta y tipo MIME del archivo propio, para que el servidor lo entregue."""
        ruta = self._archivo_screamer(tipo) if tipo in screamer_propio.FORMATOS else None
        return (ruta, screamer_propio.tipo_mime(ruta)) if ruta else None

    def _datos_screamer(self) -> dict:
        """Qué mostrar y qué sonar cuando llega el screamer. Nunca lleva strikes ni el límite."""
        volumen = self.reglas["screamer"]["volumen_maximo"]
        nivel = self._nivel_screamer()
        if nivel == 0:
            # Sin el artículo: un video al azar de media/screamers o, si no hay, el clásico.
            archivos = listar_screamers(self._carpeta_screamers) if self._carpeta_screamers else []
            ruta = elegir_screamer(archivos, self._ultimo_screamer, self._rng)
            self._ultimo_screamer = ruta
            nombre = Path(ruta).name if ruta else None
            return {
                "video": f"/media/{nombre}" if nombre else None, "estilo": "clasico", "sonido": None,
                "video_con_audio": True, "volumen": volumen, "_detalle": nombre or "(aviso de prueba)",
            }
        config = self._config_screamer()
        estilo = config["estilo"]
        if estilo == "azar":
            fijos = [e["id"] for e in self._estilos_screamer() if e["id"] != "azar"] or ["clasico"]
            estilo = elegir_screamer(fijos, self._ultimo_estilo, self._rng)
            self._ultimo_estilo = estilo
        v = config["version"]
        usar_sonido = nivel >= 2 and config["usar_sonido"] and self._archivo_screamer("sonido") is not None
        usar_video = nivel >= 3 and config["usar_video"] and self._archivo_screamer("video") is not None
        return {
            "estilo": estilo,
            "sonido": f"{self.URL_ARCHIVO}sonido?v={v}" if usar_sonido else None,
            "video": f"{self.URL_ARCHIVO}video?v={v}" if usar_video else None,
            # Si el video trae sonido, suena el del video y se calla el sonido del estilo.
            "video_con_audio": bool(usar_video and config["video_con_audio"]),
            "volumen": volumen,
            "_detalle": "+".join([estilo] + (["sonido propio"] if usar_sonido else []) + (["video propio"] if usar_video else [])),
        }

    # ------------------------------------------------------------------ tienda personalizada

    PERIODOS = {"dia": "hoy", "semana": "esta semana", "mes": "este mes"}
    MAX_IMAGEN = 1_500_000  # caracteres del data URL (~1 MB de imagen)

    def _requiere_tienda_propia(self) -> None:
        if not self.db.articulos("tienda_personalizada"):
            raise ErrorJuego("Primero compra la Tienda personalizada.")

    def _inicio_periodo(self, periodo: str) -> datetime:
        hoy = self._ahora_dt().date()
        if periodo == "semana":
            hoy -= timedelta(days=hoy.weekday())
        elif periodo == "mes":
            hoy = hoy.replace(day=1)
        return datetime.combine(hoy, datetime.min.time())

    def _limpiar_recompensa(self, datos: dict, nueva: bool) -> dict:
        limpio = {}
        if "nombre" in datos or nueva:
            nombre = str(datos.get("nombre", "")).strip()
            if not 1 <= len(nombre) <= 60:
                raise ErrorJuego("Ponle un nombre (máximo 60 letras).")
            limpio["nombre"] = nombre
        if "descripcion" in datos:
            limpio["descripcion"] = str(datos["descripcion"] or "").strip()[:200]
        if "icono" in datos:
            icono = str(datos["icono"] or "🎁").strip()
            if not 1 <= len(icono) <= 16:
                raise ErrorJuego("Ese icono no es válido.")
            limpio["icono"] = icono
        if "imagen" in datos:
            imagen = datos["imagen"] or None
            if imagen is not None:
                if not isinstance(imagen, str) or not re.match(r"^data:image/(png|jpeg|webp|gif);base64,", imagen):
                    raise ErrorJuego("La imagen debe ser PNG, JPG, WEBP o GIF.")
                if len(imagen) > self.MAX_IMAGEN:
                    raise ErrorJuego("La imagen es muy pesada (máximo 1 MB).")
            limpio["imagen"] = imagen
        if "precio" in datos or nueva:
            try:
                precio = int(datos.get("precio"))
            except (TypeError, ValueError):
                raise ErrorJuego("El precio debe ser un número.") from None
            if not 1 <= precio <= 100_000:
                raise ErrorJuego("El precio va de 1 a 100,000 monedas.")
            limpio["precio"] = precio
        if "limite" in datos or "periodo" in datos or nueva:
            limite, periodo = datos.get("limite"), datos.get("periodo")
            if limite in (None, "", 0) or periodo in (None, ""):
                limpio["limite"], limpio["periodo"] = None, None
            else:
                try:
                    limite = int(limite)
                except (TypeError, ValueError):
                    raise ErrorJuego("El límite debe ser un número.") from None
                if not 1 <= limite <= 99 or periodo not in self.PERIODOS:
                    raise ErrorJuego("El límite va de 1 a 99 por día, semana o mes.")
                limpio["limite"], limpio["periodo"] = limite, periodo
        return limpio

    def _con_estado(self, r: dict, saldo: int) -> dict:
        motivo = None
        usadas = None
        if r["limite"]:
            usadas = self.db.canjes_desde(r["id"], self._inicio_periodo(r["periodo"]))
            if usadas >= r["limite"]:
                motivo = f"Ya lo canjeaste {r['limite']} vez/veces {self.PERIODOS[r['periodo']]}"
        if motivo is None and self.fase != "inicio":
            motivo = "Canjéalo al terminar la sesión"
        if motivo is None and saldo < r["precio"]:
            motivo = f"Te faltan {r['precio'] - saldo} monedas"
        return {**r, "usadas": usadas, "canjes": self.db.canjes_totales(r["id"]), "disponible": motivo is None, "motivo": motivo}

    def recompensas(self) -> dict:
        with self._lock:
            abierta = bool(self.db.articulos("tienda_personalizada"))
            saldo = self.db.saldo()
            articulo = self._articulos.get("tienda_personalizada", {"id": "tienda_personalizada"})
            return {
                "abierta": abierta,
                "espacio": self._capacidad(articulo),
                "reglas": self._reglas_tienda(),
                "recompensas": [self._con_estado(r, saldo) for r in self.db.recompensas()] if abierta else [],
            }

    def _reglas_tienda(self) -> dict:
        return {"precio_minimo": 30, "costo_crear": 20, "dias_candado": 7, "costo_cambio_limite": 20, **self.economia.get("tienda_propia", {})}

    @staticmethod
    def _por_semana(limite, periodo) -> float:
        """Cuántas veces por semana se puede canjear (para saber si un cambio la hace más fácil)."""
        if not limite:
            return float("inf")
        return limite * {"dia": 7, "semana": 1, "mes": 7 / 30}[periodo]

    def costo_cambio(self, recompensa_id: int, datos: dict) -> dict:
        """Lo que cuesta un cambio. Subir el precio o endurecer el límite es gratis;
        hacerla más fácil (bajar precio o aflojar límite) cuesta monedas y solo se
        puede una vez cada N días: así no tiene chiste ponerla gratis."""
        r = self.db.recompensa(recompensa_id)
        if not r:
            raise ErrorJuego("Esa recompensa no existe.")
        reglas = self._reglas_tienda()
        nuevo = {**r, **self._limpiar_recompensa(datos, nueva=False)}
        costo = 0
        if nuevo["precio"] < r["precio"]:
            costo += r["precio"] - nuevo["precio"]
        if self._por_semana(nuevo["limite"], nuevo["periodo"]) > self._por_semana(r["limite"], r["periodo"]):
            costo += reglas["costo_cambio_limite"]
        espera = None
        if costo and r.get("precio_cambiado"):
            libre = datetime.fromisoformat(r["precio_cambiado"]) + timedelta(days=reglas["dias_candado"])
            if libre > self._ahora_dt():
                espera = libre
        return {"costo": costo, "facilita": costo > 0, "libre_desde": espera.isoformat(timespec="minutes") if espera else None}

    def crear_recompensa(self, datos: dict) -> dict:
        with self._lock:
            self._requiere_tienda_propia()
            reglas = self._reglas_tienda()
            limpio = self._limpiar_recompensa(datos, nueva=True)
            if limpio["precio"] < reglas["precio_minimo"]:
                raise ErrorJuego(f"El precio mínimo es {reglas['precio_minimo']} monedas.")
            espacio = self._capacidad(self._articulos["tienda_personalizada"]) or 60
            if len(self.db.recompensas()) >= min(espacio, 60):
                raise ErrorJuego(
                    f"Tu tienda tiene espacio para {espacio} recompensa{'s' if espacio > 1 else ''}. "
                    "Mejórala en la tienda para tener más, o borra alguna."
                )
            if self.db.saldo() < reglas["costo_crear"]:
                raise ErrorJuego(f"Crear una recompensa cuesta {reglas['costo_crear']} monedas.")
            ahora = self._ahora_dt()
            rid = self.db.crear_recompensa(limpio, ahora)
            self.db.agregar_movimiento(ahora, -reglas["costo_crear"], 0, f"crear_recompensa:{rid}")
        return self.recompensas()

    def editar_recompensa(self, recompensa_id: int, datos: dict) -> dict:
        with self._lock:
            self._requiere_tienda_propia()
            reglas = self._reglas_tienda()
            cambio = self.costo_cambio(recompensa_id, datos)
            limpio = self._limpiar_recompensa(datos, nueva=False)
            if "precio" in limpio and limpio["precio"] < reglas["precio_minimo"]:
                raise ErrorJuego(f"El precio mínimo es {reglas['precio_minimo']} monedas.")
            if cambio["facilita"]:
                if cambio["libre_desde"]:
                    fecha = datetime.fromisoformat(cambio["libre_desde"])
                    raise ErrorJuego(f"🔒 Candado: podrás hacerla más fácil otra vez el {fecha.day}/{fecha.month} a las {fecha:%H:%M}.")
                if self.db.saldo() < cambio["costo"]:
                    raise ErrorJuego(f"Este cambio cuesta {cambio['costo']} monedas y no te alcanzan.")
                ahora = self._ahora_dt()
                self.db.agregar_movimiento(ahora, -cambio["costo"], 0, f"abaratar_recompensa:{recompensa_id}")
                limpio["precio_cambiado"] = ahora.isoformat(timespec="seconds")
            self.db.editar_recompensa(recompensa_id, limpio)
        return self.recompensas()

    def borrar_recompensa(self, recompensa_id: int) -> dict:
        with self._lock:
            self._requiere_tienda_propia()
            self.db.borrar_recompensa(recompensa_id)
        return self.recompensas()

    def canjear_recompensa(self, recompensa_id: int) -> dict:
        with self._lock:
            self._requiere_tienda_propia()
            r = self.db.recompensa(recompensa_id)
            if not r:
                raise ErrorJuego("Esa recompensa no existe.")
            estado = self._con_estado(r, self.db.saldo())
            if estado["motivo"]:
                raise ErrorJuego(estado["motivo"] + ".")
            self.db.agregar_movimiento(self._ahora_dt(), -r["precio"], 0, f"recompensa:{recompensa_id}")
            mensaje = f"¡Canjeado: {r['nombre']}! Disfrútalo, te lo ganaste."
        return {**self.recompensas(), "mensaje": mensaje}

    def marcar_falso_positivo(self) -> None:
        with self._lock:
            self._requiere("activa", "pausada", "por_cerrar")
            if not self._ultimo_strike:
                raise ErrorJuego("Todavía no hay ningún strike que marcar.")
            self.db.registrar_evento(self.sesion_id, self._ahora_dt(), "falso_positivo", self._ultimo_strike)
            self._ultimo_strike = None

    # ------------------------------------------------------------------ lo que ve React

    def estado_publico(self) -> dict:
        """Estado para la interfaz. NUNCA incluye el contador ni el límite secretos."""
        with self._lock:
            if self.sesion is None:
                return {"fase": self.fase, "modo": self.modo, "ultimo_resumen": self.ultimo_resumen}
            t = self._reloj()
            r = self.sesion.resumen()
            restante = max(0.0, r.minutos_planeados * 60 - r.segundos_activos)
            potenciador = (
                max(0.0, self._potenciador_hasta - r.segundos_activos) if self._potenciador_hasta is not None else 0
            )
            return {
                "fase": self.fase,
                "modo": self.modo,
                "mision": r.mision,
                "minutos_planeados": r.minutos_planeados,
                "segundos_activos": round(r.segundos_activos),
                "segundos_restantes": round(restante),
                "segundos_enfocados": round(r.segundos_enfocados),
                "porcentaje_enfocado": round(r.porcentaje_enfocado),
                "multiplicador": 1.0 if self.linea_base else round(self._multiplicador(), 2),
                "minutos_para_siguiente_combo": None if self.linea_base else self.combo.minutos_para_siguiente(),
                "combo_progreso": 0.0 if self.linea_base else round(self.combo.progreso(), 3),
                "monedas_sesion": int(self._monedas_tiempo),
                "potenciador_restante_s": round(potenciador),
                "escudo_activo": self.motor.escudo_activo(),
                "distracciones": [] if self.linea_base else sorted(self._activas),
                "pausas_restantes": (self._pomo["pausas_por_bloque"] - self._pomo["pausas_bloque"]) if self._pomo
                else self.reglas["pausa"]["maximo_por_sesion"] - r.pausas,
                "pausa_restante_s": round(max(0.0, self._pausa_limite_s - (t - self._pausa_inicio)))
                if self.fase == "pausada" else 0,
                "puede_terminar_antes": r.segundos_enfocados / 60 >= self.economia["terminar_antes"]["min_enfocados"],
                "resultado": self._resultado,
                "pomodoro": self._estado_pomodoro(t, r.segundos_activos),
                "pasos": self._pasos_en_curso(),
                "tarea": self._tarea_en_curso(),
                "tareas_hechas": [x["texto"] for x in self._tareas_hechas],
            }

    def _tarea_en_curso(self) -> dict | None:
        """El pendiente de esta sesión (para «Terminé la tarea»); excedida = ya pasaste lo estimado."""
        if self._tarea_id is None:
            return None
        t = self.db.tarea(self._tarea_id)
        if not t:
            return None
        # En la DB aún está solo lo de sesiones anteriores (esta se suma al cerrar).
        if self._pomo:
            excedida = (t["tomates"] or 0) >= self.pomodoros_para(t["minutos"])
        else:
            excedida = (t["minutos_estudiados"] or 0) >= t["minutos"]
        return {"id": t["id"], "texto": t["texto"], "excedida": excedida, "notas": t.get("notas") or ""}

    def _estado_pomodoro(self, t: float, activos: float) -> dict | None:
        p = self._pomo
        if not p:
            return None
        fin_bloque = p["bloque"] * p["enfoque_s"]
        return {
            "bloque": p["bloque"],
            "bloques": p["bloques"],
            "limpios": p["limpios"],
            "segundos_enfoque": p["enfoque_s"],
            "segundos_bloque_restantes": round(max(0.0, fin_bloque - activos)) if self.fase in ("activa", "pausada") else 0,
            "descanso_largo": p["descanso_largo"],
            "segundos_descanso": p["largo_s"] if p["descanso_largo"] else p["corto_s"],
            "descanso_restante_s": round(max(0.0, p["descanso_fin"] - t)) if self.fase == "descanso" else 0,
            "espera": p["espera"] if self.fase == "espera" else None,
            "espera_restante_s": round(max(0.0, p["espera_max_s"] - (t - p["espera_desde"]))) if self.fase == "espera" else 0,
        }

    def perfil(self) -> dict:
        with self._lock:
            xp = self.db.xp_total()
            saldo = self.db.saldo()
            nivel = nivel_para_xp(xp)
            hoy = self._ahora_dt().date()
            tienda = []
            oferta, descuento = self._oferta_del_dia()
            for a in self.economia["tienda"]:
                motivo = self._motivo_no_comprable(a, nivel, saldo)
                mejoras = a.get("mejoras", [])
                hechas = self._nivel_mejora(a["id"])
                siguiente = None
                if hechas < len(mejoras):
                    motivo_mejora = self._motivo_no_mejorable(a, nivel, saldo)
                    siguiente = {**mejoras[hechas], "disponible": motivo_mejora is None, "motivo": motivo_mejora}
                tienda.append({
                    **a,
                    "precio_original": a["precio"],
                    "precio": self._precio(a),
                    "oferta": a["id"] == oferta,
                    "descuento": descuento if a["id"] == oferta else 0,
                    "desbloqueado": nivel >= a["nivel"],
                    "disponible": motivo is None,
                    "motivo": motivo,
                    "tuyo": a["limite"] == "permanente" and bool(self.db.articulos(a["id"])),
                    "guardados": len(self.db.articulos(a["id"], sin_usar=True)) if a["limite"] == "guardados" else None,
                    "capacidad": self._capacidad(a),
                    "nivel_mejora": hechas,
                    "mejoras_total": len(mejoras),
                    "siguiente_mejora": siguiente,
                })
            return {
                "saldo": saldo,
                "xp": xp,
                "nivel": nivel,
                "xp_nivel_actual": xp_para_nivel(nivel),
                "xp_siguiente_nivel": xp_para_nivel(nivel + 1),
                "racha": calcular_racha(self._dias_validos(), hoy),
                "bono_racha": bono_racha(calcular_racha(self._dias_validos(), hoy), self.economia["racha"]),
                "congeladores": len(self.db.articulos("congelador_racha", sin_usar=True)),
                "radares_gratis": len(self.db.articulos("radar", sin_usar=True)),
                "skin": bool(self.db.articulos("skin")),
                "colores_libres": self._nivel_mejora("skin") >= 1,
                "tienda_personalizada": bool(self.db.articulos("tienda_personalizada")),
                "screamer_personalizado": bool(self.db.articulos("screamer_personalizado")),
                "musica_propia": bool(self.db.articulos("musica_propia")),
                "jefe": self.jefe_semanal(hoy),
                "modo": self.modo,
                "tienda": tienda,
                "semana": (semana := self.semana_racha()),
                "racha_en_peligro": not semana[-1]["estudiado"] and not semana[-1]["congelado"]
                and calcular_racha(self._dias_validos(), hoy) > 0,
                "minutos_para_racha": self.economia["racha"]["min_enfocados_por_dia"],
                "misiones_diarias": self.misiones_diarias(),
                "logros_obtenidos": sum(1 for l in self.logros() if l["cumplido"]),
                "logros_total": len(self.economia.get("logros", [])),
            }

    def patrones(self) -> dict:
        """Tus patrones de estudio: cuándo y cómo te enfocas mejor (para la pantalla de Métricas)."""
        with self._lock:
            hoy = self._ahora_dt().date()
            sesiones = [s for s in self.db.historial(limite=10_000)
                        if s["resultado"] != "abandonada" and (s["segundos_activos"] or 0) > 0]

            def grupo(clave_de) -> dict:
                grupos: dict = {}
                for s in sesiones:
                    g = grupos.setdefault(clave_de(s), {"sesiones": 0, "activos": 0.0, "enfocados": 0.0, "dias": set()})
                    g["sesiones"] += 1
                    g["activos"] += s["segundos_activos"] or 0
                    g["enfocados"] += s["segundos_enfocados"] or 0
                    g["dias"].add(s["inicio"][:10])
                return grupos

            def fila(g: dict) -> dict:
                return {
                    "sesiones": g["sesiones"],
                    "minutos_enfocados": round(g["enfocados"] / 60),
                    "porcentaje": round(100 * g["enfocados"] / g["activos"]) if g["activos"] else 0,
                    "minutos_por_dia": round(g["enfocados"] / 60 / len(g["dias"])) if g["dias"] else 0,
                }

            def mejor(filas: list[dict], clave: str) -> dict | None:
                # Solo cuenta lo que tiene al menos 2 sesiones, para que una sola no engañe.
                candidatas = [f for f in filas if f["sesiones"] >= 2] or filas
                return max(candidatas, key=lambda f: (f[clave], f["minutos_enfocados"])) if candidatas else None

            por_hora = [{"hora": h, **fila(g)} for h, g in sorted(grupo(lambda s: int(s["inicio"][11:13])).items())]
            por_dia_semana = [{"dia_semana": d, **fila(g)} for d, g in sorted(
                grupo(lambda s: date.fromisoformat(s["inicio"][:10]).weekday()).items())]
            rangos = ["Hasta 25 min", "De 26 a 50 min", "Más de 50 min"]

            def rango(s) -> int:
                activos = s["segundos_activos"] or 0
                return 0 if activos <= 25 * 60 else 1 if activos <= 50 * 60 else 2

            por_duracion = [{"nombre": rangos[i], **fila(g)} for i, g in sorted(grupo(rango).items())]

            conteo: dict[str, int] = {}
            tomates = limpios = 0
            for e in self.db.eventos():
                if e["tipo"] in ("strike", "escudo_absorbio") and e["motivo"]:
                    conteo[e["motivo"]] = conteo.get(e["motivo"], 0) + 1
                elif e["tipo"] == "pomodoro":
                    tomates += 1
                    limpios += 1 if e["detalle"] == "limpio" else 0
            distractores = [{"motivo": m, "nombre": NOMBRES_DISTRACCION.get(m, m), "veces": n}
                            for m, n in sorted(conteo.items(), key=lambda kv: -kv[1])]

            # Esta semana contra la semana pasada hasta el mismo día (comparación justa).
            lunes = hoy - timedelta(days=hoy.weekday())
            por_dia = self.db.segundos_enfocados_por_dia()
            def suma(desde: date, hasta: date) -> int:
                return round(sum(seg for d, seg in por_dia.items() if desde <= date.fromisoformat(d) <= hasta) / 60)
            semana = {"esta": suma(lunes, hoy), "pasada": suma(lunes - timedelta(days=7), hoy - timedelta(days=7))}

            validos = sorted(self._dias_validos())
            mejor_racha = actual = 0
            for i, d in enumerate(validos):
                actual = actual + 1 if i and d - validos[i - 1] == timedelta(days=1) else 1
                mejor_racha = max(mejor_racha, actual)
            dia_top = max(por_dia.items(), key=lambda kv: kv[1]) if por_dia else None
            sesion_top = max(sesiones, key=lambda s: s["segundos_enfocados"] or 0) if sesiones else None

            return {
                "por_hora": por_hora,
                "mejor_hora": mejor(por_hora, "porcentaje"),
                "por_dia_semana": por_dia_semana,
                "mejor_dia_semana": mejor(por_dia_semana, "minutos_por_dia"),
                "por_duracion": por_duracion,
                "mejor_duracion": mejor(por_duracion, "porcentaje"),
                "distractores": distractores,
                "tomates": {"total": tomates, "limpios": limpios},
                "semana": semana,
                "records": {
                    "mejor_racha": mejor_racha,
                    "mejor_dia": {"dia": dia_top[0], "minutos": round(dia_top[1] / 60)} if dia_top else None,
                    "sesion_mas_larga": {"dia": sesion_top["inicio"][:10], "minutos": round((sesion_top["segundos_enfocados"] or 0) / 60),
                                         "mision": sesion_top["mision"]} if sesion_top else None,
                },
            }

    def semana(self, hace: int = 0) -> dict:
        """«Tu semana en historias»: lo más destacado de una semana (lunes a domingo).

        hace=0 es esta semana (hasta hoy) y hace=1 la pasada, que ya está completa.
        """
        with self._lock:
            hoy = self._ahora_dt().date()
            hace = max(0, min(int(hace), 52))
            lunes = hoy - timedelta(days=hoy.weekday() + 7 * hace)
            domingo = lunes + timedelta(days=6)
            dias = [lunes + timedelta(days=i) for i in range(7)]
            en_semana = lambda texto: lunes <= date.fromisoformat(texto[:10]) <= domingo  # noqa: E731

            por_dia = self.db.segundos_enfocados_por_dia()
            minutos_dia = [round(por_dia.get(d.isoformat(), 0) / 60) for d in dias]
            pasada = round(sum(por_dia.get((d - timedelta(days=7)).isoformat(), 0) for d in dias) / 60)
            sesiones = [s for s in self.db.historial(limite=10_000)
                        if s["resultado"] != "abandonada" and en_semana(s["inicio"])]

            mejor_dia = None
            if any(minutos_dia):
                i = max(range(7), key=lambda k: minutos_dia[k])
                mejor_dia = {"fecha": dias[i].isoformat(), "dia_semana": i, "minutos": minutos_dia[i]}

            horas: dict[int, list[float]] = {}
            for s in sesiones:
                h = horas.setdefault(int(s["inicio"][11:13]), [0.0, 0.0])
                h[0] += s["segundos_enfocados"] or 0
                h[1] += s["segundos_activos"] or 0
            hora_dorada = None
            if horas:
                h, (enf, act) = max(horas.items(), key=lambda kv: (kv[1][0], kv[1][0] / kv[1][1] if kv[1][1] else 0))
                hora_dorada = {"hora": h, "minutos": round(enf / 60), "porcentaje": round(100 * enf / act) if act else 0}

            conteo: dict[str, int] = {}
            tomates = limpios = 0
            for e in self.db.eventos():
                if not en_semana(e["momento"]):
                    continue
                if e["tipo"] in ("strike", "escudo_absorbio") and e["motivo"]:
                    conteo[e["motivo"]] = conteo.get(e["motivo"], 0) + 1
                elif e["tipo"] == "pomodoro":
                    tomates += 1
                    limpios += 1 if e["detalle"] == "limpio" else 0
            distractor = None
            if conteo:
                m, n = max(conteo.items(), key=lambda kv: kv[1])
                distractor = {"motivo": m, "nombre": NOMBRES_DISTRACCION.get(m, m), "veces": n}

            hitos = [h for h in self.db.hitos() if en_semana(h["momento"])]
            # Nombres de los últimos pendientes tachados (para la lámina de las historias).
            nombres_tachados: list[str] = []
            for h in sorted(hitos, key=lambda h: h["momento"], reverse=True):
                if h["tipo"] != "tarea" or len(nombres_tachados) >= 5:
                    continue
                partes = h["clave"].split(":")
                tarea = self.db.tarea(int(partes[1])) if len(partes) > 1 and partes[1].isdigit() else None
                if tarea and tarea["texto"] not in nombres_tachados:
                    nombres_tachados.append(tarea["texto"])
            monedas = sum(m["monedas"] for m in self.db.movimientos() if m["monedas"] > 0 and en_semana(m["momento"]))

            fechas = self._fechas_logros()
            logros = []
            for logro in self.logros():
                for k in range(1, logro["nivel"] + 1):
                    f = self._fecha_nivel(fechas, logro, k)
                    if f and en_semana(f):
                        logros.append({"id": logro["id"], "nombre": logro.get("nombre"), "icono": logro.get("icono"), "nivel": k})

            listas = {l["id"]: l["nombre"] for l in self.db.listas_tareas()}
            por_lista: dict[int, float] = {}
            for f in self.db.tiempo_tareas():
                if en_semana(f["momento"]):
                    por_lista[f["lista_id"]] = por_lista.get(f["lista_id"], 0) + f["minutos"]
            proyecto = None
            if por_lista:
                lid, mins = max(por_lista.items(), key=lambda kv: kv[1])
                if lid in listas and mins >= 1:
                    proyecto = {"nombre": listas[lid], "minutos": round(mins)}

            larga = max(sesiones, key=lambda s: s["segundos_enfocados"] or 0) if sesiones else None
            return {
                "desde": lunes.isoformat(),
                "hasta": domingo.isoformat(),
                "completa": domingo < hoy,
                "minutos": sum(minutos_dia),
                "minutos_pasada": pasada,
                "por_dia": minutos_dia,
                "dias_estudiados": sum(1 for m in minutos_dia if m > 0),
                "sesiones": len(sesiones),
                "mejor_dia": mejor_dia,
                "hora_dorada": hora_dorada,
                "tomates": {"total": tomates, "limpios": limpios},
                "distractor": distractor,
                "strikes": sum(s["strikes"] or 0 for s in sesiones),
                "tachados": {"tareas": sum(1 for h in hitos if h["tipo"] == "tarea"),
                             "pasos": sum(1 for h in hitos if h["tipo"] == "paso"),
                             "nombres": nombres_tachados},
                "monedas": monedas,
                "logros": logros,
                "racha": calcular_racha(self._dias_validos(), hoy),
                "sesion_mas_larga": {"minutos": round((larga["segundos_enfocados"] or 0) / 60), "mision": larga["mision"]}
                if larga else None,
                "proyecto": proyecto,
            }

    def metricas_planear(self) -> dict:
        """Métricas de Planear: a qué le dedicas tu tiempo, cuánto es libre, tus metas y tus hábitos."""
        with self._lock:
            hoy = self._ahora_dt().date()
            lunes = (hoy - timedelta(days=hoy.weekday())).isoformat()
            listas = self.listas_tareas()
            por_lista = self.db.minutos_por_lista()
            de_semana = self.db.minutos_por_lista(lunes)
            nombres = {l["id"]: l["nombre"] for l in listas}
            tiempo_por_lista = sorted(
                (
                    {"nombre": nombres.get(lid, "(lista borrada)"), "minutos": round(m), "minutos_semana": round(de_semana.get(lid, 0))}
                    for lid, m in por_lista.items()
                    if m >= 1
                ),
                key=lambda x: -x["minutos"],
            )
            tareas = [{**t, "lista": l["nombre"]} for l in listas for t in l["tareas"]]
            top = sorted((t for t in tareas if (t["minutos_estudiados"] or 0) >= 1), key=lambda t: -t["minutos_estudiados"])[:8]
            hechas_con_tiempo = [t["minutos_estudiados"] for t in tareas if t["hecha"] and (t["minutos_estudiados"] or 0) >= 1]
            # Tiempo total estudiado (sesiones terminadas) contra el que fue para un pendiente.
            total = sum((x["segundos_activos"] or 0) for x in self.db.historial(limite=100_000) if x["resultado"] != "abandonada") / 60
            ligado = sum(por_lista.values())
            total_semana = sum(
                (x["segundos_activos"] or 0) for x in self.db.historial(limite=100_000)
                if x["resultado"] != "abandonada" and x["inicio"][:10] >= lunes
            ) / 60
            ligado_semana = sum(de_semana.values())
            # Pendientes terminados por semana (las últimas 8).
            por_semana: dict[str, int] = {}
            for fila in self.db._consultar("SELECT momento FROM hitos WHERE tipo = 'tarea'"):
                d = date.fromisoformat(fila["momento"][:10])
                clave = (d - timedelta(days=d.weekday())).isoformat()
                por_semana[clave] = por_semana.get(clave, 0) + 1
            semanas = [(date.fromisoformat(lunes) - timedelta(days=7 * i)).isoformat() for i in range(7, -1, -1)]
            # Hábitos: cumplimiento de los últimos 30 días.
            habitos = []
            for h in self.habitos()["habitos"]:
                regs = self._registros_con_auto(h, self.db.registros_habitos().get(h["id"], {}))
                tocan = hechos = 0
                for i in range(30):
                    dia = hoy - timedelta(days=i)
                    if dia < cuentas_habitos.inicio(h, regs):
                        break
                    r = regs.get(dia.isoformat())
                    if (r and r.get("descanso")) or (i == 0 and not cuentas_habitos.cumplido(h, r)):
                        continue
                    if cuentas_habitos.toca(h, dia) or cuentas_habitos.cumplido(h, r):
                        tocan += 1
                        hechos += cuentas_habitos.cumplido(h, r)
                habitos.append({
                    "nombre": h["nombre"], "icono": h["icono"], "fuerza": h["fuerza"], "racha": h["racha"],
                    "frecuencia": h["frecuencia"], "porcentaje": round(100 * hechos / tocan) if tocan else 0,
                })
            return {
                "tiempo_por_lista": tiempo_por_lista,
                "top_pendientes": [{"texto": t["texto"], "lista": t["lista"], "minutos": round(t["minutos_estudiados"]), "hecha": t["hecha"]} for t in top],
                "minutos_total": round(total),
                "minutos_ligados": round(ligado),
                "minutos_total_semana": round(total_semana),
                "minutos_ligados_semana": round(ligado_semana),
                "promedio_por_pendiente": round(sum(hechas_con_tiempo) / len(hechas_con_tiempo)) if hechas_con_tiempo else None,
                "pendientes_por_semana": [{"semana": w, "hechos": por_semana.get(w, 0)} for w in semanas],
                "metas": [
                    {"lista": l["nombre"], **l["meta_info"]} for l in listas if l["meta_info"]
                ],
                "habitos": habitos,
            }

    def metricas(self) -> list[dict]:
        """Métricas por día para el experimento (y para el video)."""
        with self._lock:
            dias: dict[str, dict] = {}
            for s in self.db.historial(limite=10_000):
                d = dias.setdefault(s["inicio"][:10], {
                    "dia": s["inicio"][:10], "sesiones": 0, "segundos_activos": 0.0, "segundos_enfocados": 0.0,
                    "strikes": 0, "screamers": 0, "misiones_cumplidas": 0, "falsos_positivos": 0, "modo": s["modo"],
                })
                d["sesiones"] += 1
                d["segundos_activos"] += s["segundos_activos"] or 0
                d["segundos_enfocados"] += s["segundos_enfocados"] or 0
                d["strikes"] += s["strikes"] or 0
                d["screamers"] += s["screamers"] or 0
                d["misiones_cumplidas"] += 1 if s["mision_cumplida"] else 0
            for e in self.db.eventos():
                if e["tipo"] == "falso_positivo" and e["momento"][:10] in dias:
                    dias[e["momento"][:10]]["falsos_positivos"] += 1
            resultado = []
            for d in sorted(dias.values(), key=lambda x: x["dia"]):
                horas = d["segundos_activos"] / 3600
                d["porcentaje_enfocado"] = round(100 * d["segundos_enfocados"] / d["segundos_activos"]) if d["segundos_activos"] else 0
                d["strikes_por_hora"] = round(d["strikes"] / horas, 1) if horas else 0
                resultado.append(d)
            return resultado
