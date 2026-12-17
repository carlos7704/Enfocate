"""Servidor FastAPI: la puerta entre Python (el cerebro) y React (la interfaz).

- Rutas /api/... para acciones (iniciar, pausar, comprar...).
- /ws: WebSocket que envía el estado varias veces por segundo y los eventos
  (strike, screamer...). Nunca envía el contador ni el límite secretos.
- /media/...: los videos de screamers.
- /: la interfaz React ya compilada (frontend/dist).
"""

import asyncio
import threading
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, HTMLResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from enfocate.motor.screamer_propio import TAMANO_MAXIMO
from enfocate.servicio.controlador import Controlador, ErrorJuego

SIN_INTERFAZ = """<!doctype html><meta charset="utf-8"><title>Enfocate</title>
<body style="font-family:sans-serif;background:#111;color:#eee;padding:40px">
<h1>Falta compilar la interfaz</h1>
<p>En una terminal, dentro de la carpeta <code>frontend</code>, corre:</p>
<pre>npm install
npm run build</pre><p>Luego vuelve a abrir Enfocate.</p></body>"""


class Inicio(BaseModel):
    mision: str = Field("", max_length=200)
    minutos: float = 25
    pomodoros: int | None = None  # con él, la sesión es un Pomodoro de ese número de bloques


class InicioTarea(BaseModel):
    pomodoro: bool = False
    minutos: float | None = None
    pomodoros: int | None = None


class MetaLista(BaseModel):
    meta: str = ""
    horas: float | None = None
    fecha: str | None = None


class Asignar(BaseModel):
    tarea_id: int


class Cierre(BaseModel):
    mision_cumplida: bool


class Terminar(BaseModel):
    forzar: bool = False


class Compra(BaseModel):
    articulo: str


class CompraMascota(BaseModel):
    tipo: str = Field(..., max_length=20)
    id: str = Field(..., max_length=40)


class VestirMascota(BaseModel):
    elegida: str | None = Field(None, max_length=40)
    puesto: dict[str, str | None] | None = None
    tema: str | None = Field(None, max_length=40)
    colores: dict[str, str] | None = None


class FraseMascota(BaseModel):
    texto: str = Field("", max_length=200)
    momento: str = Field(..., max_length=20)


class FrasesMascota(BaseModel):
    frases: list[FraseMascota] = Field(default_factory=list, max_length=50)
    solo_mias: bool | None = None


class Jefe(BaseModel):
    dificultad: str


class Idioma(BaseModel):
    idioma: str


class Listas(BaseModel):
    lista_negra_procesos: list[str] = []
    sitios_prohibidos: list[str] = []
    sitios_permitidos: list[str] = []


class NombreLista(BaseModel):
    nombre: str = Field("", max_length=200)


class NuevaTarea(BaseModel):
    lista_id: int
    texto: str = Field("", max_length=500)
    minutos: float = 25
    hoy: bool = False
    fecha_limite: str | None = None
    repetir: str = ""
    pasos: str = Field("", max_length=5000)


class Colocar(BaseModel):
    lista_id: int
    antes_de: int | None = None


class MoverColumna(BaseModel):
    columna_id: int
    antes_de: int | None = None


class MarcarHabito(BaseModel):
    fecha: str | None = None
    valor: float = 1
    descanso: bool = False


class Orden(BaseModel):
    ids: list[int]


class Direccion(BaseModel):
    direccion: int


class Simulacion(BaseModel):
    motivo: str
    activo: bool


def crear_app(
    controlador: Controlador,
    carpeta_media: Path | None = None,
    carpeta_frontend: Path | None = None,
    simulador=None,
    al_terminar_screamer=None,
    fuente=None,
    vista_previa=None,
    ventana=None,
) -> FastAPI:
    app = FastAPI(title="Enfocate")
    c = controlador

    def estado_con_avisos() -> dict:
        estado = c.estado_publico()
        estado["error_camara"] = getattr(fuente, "error_camara", None)
        return estado

    def accion(funcion, *args, **kwargs):
        try:
            return funcion(*args, **kwargs)
        except ErrorJuego as error:
            raise HTTPException(status_code=400, detail=str(error)) from error

    @app.get("/api/estado")
    def estado():
        return estado_con_avisos()

    @app.get("/api/perfil")
    def perfil():
        return c.perfil()

    @app.get("/api/logros")
    def logros():
        return c.logros()

    @app.get("/api/historial")
    def historial():
        return c.db.historial()

    @app.get("/api/metricas")
    def metricas():
        return c.metricas()

    @app.get("/api/metricas/planear")
    def metricas_planear():
        return c.metricas_planear()

    @app.get("/api/semana")
    def semana(hace: int = 0):
        return c.semana(hace)

    @app.get("/api/metricas/patrones")
    def patrones():
        return c.patrones()

    @app.post("/api/sesion/iniciar")
    def iniciar(datos: Inicio):
        accion(c.iniciar, datos.mision, datos.minutos, None, datos.pomodoros)
        return c.estado_publico()

    @app.post("/api/sesion/continuar")
    def continuar():
        accion(c.continuar)
        return c.estado_publico()

    @app.post("/api/sesion/pausar")
    def pausar():
        accion(c.pausar)
        return c.estado_publico()

    @app.post("/api/sesion/reanudar")
    def reanudar():
        accion(c.reanudar)
        return c.estado_publico()

    @app.post("/api/sesion/terminar")
    def terminar(datos: Terminar):
        resumen = accion(c.terminar, datos.forzar)
        return {"estado": c.estado_publico(), "resumen": resumen}

    @app.post("/api/sesion/cerrar")
    def cerrar(datos: Cierre):
        return accion(c.cerrar, datos.mision_cumplida)

    @app.post("/api/sesion/terminar-tarea")
    def terminar_tarea():
        return accion(c.terminar_tarea)

    @app.post("/api/sesion/cambiar-tarea")
    def cambiar_tarea(datos: dict):
        tarea_id = datos.get("tarea_id")
        if not isinstance(tarea_id, int) or isinstance(tarea_id, bool):
            raise HTTPException(status_code=400, detail="Elige un pendiente.")
        return accion(c.cambiar_tarea, tarea_id)

    @app.post("/api/sesion/falso-positivo")
    def falso_positivo():
        accion(c.marcar_falso_positivo)
        return {"ok": True}

    @app.post("/api/tienda/comprar")
    def comprar(datos: Compra):
        return accion(c.comprar, datos.articulo)

    @app.get("/api/mascota")
    def ver_mascota():
        return c.mascota()

    @app.post("/api/mascota/comprar")
    def comprar_mascota(datos: CompraMascota):
        return accion(c.comprar_mascota, datos.tipo, datos.id)

    @app.post("/api/mascota/vestir")
    def vestir_mascota(datos: VestirMascota):
        return accion(c.vestir_mascota, datos.model_dump(exclude_unset=True))

    @app.post("/api/mascota/frases/espacio")
    def comprar_espacio_frase():
        return accion(c.comprar_espacio_frase)

    @app.post("/api/mascota/frases")
    def guardar_frases(datos: FrasesMascota):
        return accion(c.guardar_frases, [f.model_dump() for f in datos.frases], datos.solo_mias)

    @app.post("/api/tienda/mejorar")
    def mejorar(datos: Compra):
        return accion(c.mejorar, datos.articulo)

    @app.post("/api/idioma")
    def idioma(datos: Idioma):
        return accion(c.fijar_idioma, datos.idioma)

    @app.post("/api/jefe-semanal")
    def jefe(datos: Jefe):
        accion(c.fijar_jefe_semanal, datos.dificultad)
        return c.perfil()

    @app.get("/api/listas")
    def listas():
        return c.listas_pc()

    @app.post("/api/listas")
    def guardar_listas(datos: Listas):
        return accion(c.guardar_listas_pc, datos.model_dump())

    @app.post("/api/listas/restablecer")
    def restablecer_listas():
        return accion(c.restablecer_listas_pc)

    @app.get("/api/tareas")
    def tareas():
        return c.listas_tareas()

    @app.post("/api/tareas/listas")
    def crear_lista(datos: NombreLista):
        return accion(c.crear_lista, datos.nombre)

    @app.post("/api/tareas/listas/{lista_id}")
    def renombrar_lista(lista_id: int, datos: NombreLista):
        return accion(c.renombrar_lista, lista_id, datos.nombre)

    @app.post("/api/tareas/listas/{lista_id}/borrar")
    def borrar_lista(lista_id: int):
        return accion(c.borrar_lista, lista_id)

    @app.post("/api/tareas/listas/{lista_id}/borrar-hechas")
    def borrar_hechas(lista_id: int):
        return accion(c.borrar_hechas, lista_id)

    @app.get("/api/recompensas")
    def recompensas():
        return c.recompensas()

    @app.post("/api/recompensas")
    def crear_recompensa(datos: dict):
        return accion(c.crear_recompensa, datos)

    @app.post("/api/recompensas/{recompensa_id}")
    def editar_recompensa(recompensa_id: int, datos: dict):
        return accion(c.editar_recompensa, recompensa_id, datos)

    @app.post("/api/recompensas/{recompensa_id}/costo")
    def costo_recompensa(recompensa_id: int, datos: dict):
        return accion(c.costo_cambio, recompensa_id, datos)

    @app.post("/api/recompensas/{recompensa_id}/borrar")
    def borrar_recompensa(recompensa_id: int):
        return accion(c.borrar_recompensa, recompensa_id)

    @app.post("/api/recompensas/{recompensa_id}/canjear")
    def canjear_recompensa(recompensa_id: int):
        return accion(c.canjear_recompensa, recompensa_id)

    @app.post("/api/tareas")
    def agregar_tarea(datos: NuevaTarea):
        return accion(
            c.agregar_tarea, datos.lista_id, datos.texto, datos.minutos, datos.hoy,
            datos.fecha_limite, datos.repetir, datos.pasos,
        )

    @app.post("/api/tareas/{tarea_id}")
    def editar_tarea(tarea_id: int, datos: dict):
        return accion(c.editar_tarea, tarea_id, datos)

    @app.post("/api/tareas/{tarea_id}/borrar")
    def borrar_tarea(tarea_id: int):
        return accion(c.borrar_tarea, tarea_id)

    @app.post("/api/tareas/{tarea_id}/mover")
    def mover_tarea(tarea_id: int, datos: Direccion):
        return accion(c.mover_tarea, tarea_id, datos.direccion)

    @app.post("/api/tareas/{tarea_id}/colocar")
    def colocar_tarea(tarea_id: int, datos: Colocar):
        return accion(c.colocar_tarea, tarea_id, datos.lista_id, datos.antes_de)

    @app.post("/api/tareas/{tarea_id}/columna")
    def mover_a_columna(tarea_id: int, datos: MoverColumna):
        return accion(c.mover_a_columna, tarea_id, datos.columna_id, datos.antes_de)

    @app.post("/api/tareas/listas/{lista_id}/columnas")
    def agregar_columna(lista_id: int, datos: NombreLista):
        return accion(c.agregar_columna, lista_id, datos.nombre)

    @app.post("/api/columnas/{columna_id}")
    def editar_columna(columna_id: int, datos: dict):
        return accion(c.editar_columna, columna_id, datos)

    @app.post("/api/columnas/{columna_id}/borrar")
    def borrar_columna(columna_id: int):
        return accion(c.borrar_columna, columna_id)

    @app.post("/api/tareas/listas/{lista_id}/meta")
    def meta_lista(lista_id: int, datos: MetaLista):
        return accion(c.fijar_meta_lista, lista_id, {"meta": datos.meta, "horas": datos.horas, "fecha": datos.fecha})

    @app.post("/api/sesion/asignar")
    def asignar_sesion(datos: Asignar):
        return accion(c.asignar_sesion, datos.tarea_id)

    @app.get("/api/habitos")
    def habitos():
        return c.habitos()

    @app.post("/api/habitos")
    def crear_habito(datos: dict):
        return accion(c.crear_habito, datos)

    @app.post("/api/habitos/ordenar")
    def ordenar_habitos(datos: Orden):
        return accion(c.ordenar_habitos, datos.ids)

    @app.post("/api/habitos/{habito_id}")
    def editar_habito(habito_id: int, datos: dict):
        return accion(c.editar_habito, habito_id, datos)

    @app.post("/api/habitos/{habito_id}/borrar")
    def borrar_habito(habito_id: int):
        return accion(c.borrar_habito, habito_id)

    @app.post("/api/habitos/{habito_id}/marcar")
    def marcar_habito(habito_id: int, datos: MarcarHabito):
        return accion(c.marcar_habito, habito_id, datos.fecha, datos.valor, datos.descanso)

    @app.post("/api/tareas/{tarea_id}/pasos")
    def agregar_pasos(tarea_id: int, datos: dict):
        return accion(c.agregar_pasos, tarea_id, datos.get("texto", ""))

    @app.post("/api/pasos/{paso_id}")
    def editar_paso(paso_id: int, datos: dict):
        return accion(c.editar_paso, paso_id, datos)

    @app.post("/api/pasos/{paso_id}/borrar")
    def borrar_paso(paso_id: int):
        return accion(c.borrar_paso, paso_id)

    @app.post("/api/tareas/{tarea_id}/iniciar")
    def iniciar_tarea(tarea_id: int, datos: InicioTarea | None = None):
        datos = datos or InicioTarea()
        accion(c.iniciar_tarea, tarea_id, datos.pomodoro, datos.minutos, datos.pomodoros)
        return c.estado_publico()

    @app.get("/api/ajustes")
    def ajustes():
        return c.ajustes()

    def _aplicar_ventana(resultado):
        # «Siempre encima» se aplica al momento; el modo de ventana, al abrir (o con «Probar ahora»).
        if ventana and getattr(ventana, "ventana", None):
            ventana.fijar_encima(bool(c.reglas.get("ventana", {}).get("siempre_encima", False)))
        return resultado

    @app.post("/api/ajustes")
    def guardar_ajustes(datos: dict):
        return _aplicar_ventana(accion(c.guardar_ajustes, datos))

    @app.post("/api/ajustes/restablecer")
    def restablecer_ajustes():
        return _aplicar_ventana(accion(c.restablecer_ajustes))

    def _revisar_prueba_camara():
        if vista_previa is None:
            raise HTTPException(status_code=409, detail="En modo --simulado no se usa la cámara.")
        if c.fase != "inicio":
            vista_previa.detener()
            raise HTTPException(status_code=409, detail="La prueba de cámara solo funciona fuera de una sesión.")

    @app.get("/api/camara/prueba")
    def prueba_camara():
        _revisar_prueba_camara()
        return vista_previa.pedir()

    @app.get("/api/camara/cuadro")
    def cuadro_camara():
        _revisar_prueba_camara()
        vista_previa.pedir()
        if not vista_previa.jpeg:
            return Response(status_code=204)
        return Response(vista_previa.jpeg, media_type="image/jpeg", headers={"Cache-Control": "no-store"})

    @app.post("/api/camara/prueba/detener")
    def detener_prueba_camara():
        if vista_previa:
            vista_previa.detener()
        return {"ok": True}

    @app.post("/api/salir")
    def salir():
        """Botón "Salir" de la interfaz. No se permite a media sesión (perderías las monedas)."""
        if c.fase in ("activa", "pausada", "descanso", "espera"):
            raise HTTPException(status_code=409, detail="Termina la sesión antes de salir.")
        if not ventana:
            raise HTTPException(status_code=409, detail="Cierra la pestaña del navegador para salir.")
        # Se cierra un instante después para que esta respuesta alcance a llegar.
        threading.Timer(0.3, ventana.cerrar).start()
        return {"ok": True}

    @app.post("/api/ventana/pantalla-completa")
    def pantalla_completa():
        """F11: entra o sale de pantalla completa."""
        if not ventana or not getattr(ventana, "ventana", None):
            raise HTTPException(status_code=409, detail="No hay ventana propia (estás en el navegador).")
        return {"pantalla_completa": ventana.alternar_pantalla_completa()}

    @app.post("/api/ventana/modo")
    def modo_ventana(datos: dict):
        """Pone la ventana ya mismo en pantalla completa, maximizada o normal (para probar el ajuste)."""
        modo = datos.get("modo")
        if modo not in ("completa", "maximizada", "ventana"):
            raise HTTPException(status_code=400, detail="Modo de ventana no válido.")
        if not ventana or not getattr(ventana, "ventana", None):
            raise HTTPException(status_code=409, detail="No hay ventana propia (estás en el navegador).")
        ventana.poner_modo(modo)
        return {"modo": modo}

    # Tu screamer (artículo de la tienda). Los archivos se guardan solo en esta computadora.
    @app.get("/api/screamer-propio")
    def screamer_propio():
        return c.screamer_personalizado()

    @app.post("/api/screamer-propio")
    def guardar_screamer_propio(datos: dict):
        return accion(c.guardar_screamer_personalizado, datos)

    @app.post("/api/screamer-propio/archivo/{tipo}")
    async def subir_archivo_screamer(tipo: str, request: Request, nombre: str = ""):
        # El archivo llega "crudo" en el cuerpo. Se corta antes de leerlo si dice pesar de más.
        maximo = TAMANO_MAXIMO.get(tipo, 0)
        try:
            declarado = int(request.headers.get("content-length") or 0)
        except ValueError:
            declarado = 0
        if declarado > maximo:
            raise HTTPException(413, f"El archivo pesa demasiado (máximo {maximo // (1024 * 1024)} MB).")
        datos = bytearray()
        async for trozo in request.stream():
            datos.extend(trozo)
            if len(datos) > maximo:
                raise HTTPException(413, f"El archivo pesa demasiado (máximo {maximo // (1024 * 1024)} MB).")
        return accion(c.subir_archivo_screamer, tipo, nombre, bytes(datos))

    @app.post("/api/screamer-propio/archivo/{tipo}/borrar")
    def borrar_archivo_screamer(tipo: str):
        return accion(c.borrar_archivo_screamer, tipo)

    @app.get("/api/screamer-propio/archivo/{tipo}")
    def archivo_screamer(tipo: str):
        encontrado = c.archivo_screamer(tipo)
        if not encontrado:
            raise HTTPException(404, "No hay archivo.")
        ruta, mime = encontrado
        return FileResponse(ruta, media_type=mime, headers={"Cache-Control": "no-store"})

    @app.post("/api/screamer/terminado")
    def screamer_terminado():
        if al_terminar_screamer:
            al_terminar_screamer()
        return {"ok": True}

    @app.get("/api/simulador")
    def simulador_info():
        return {"activo": simulador is not None, "motivos": simulador.motivos() if simulador else []}

    @app.post("/api/simulador")
    def simular(datos: Simulacion):
        if simulador is None:
            raise HTTPException(status_code=404, detail="El simulador solo existe en modo --simulado.")
        simulador.fijar(datos.motivo, datos.activo)
        return {"activas": sorted(simulador.simuladas())}

    @app.websocket("/ws")
    async def ws(socket: WebSocket):
        await socket.accept()
        ultimo = c.ultimo_id_evento()  # solo eventos nuevos desde que te conectas
        try:
            while True:
                for evento in c.eventos_desde(ultimo):
                    await socket.send_json({"tipo": "evento", "evento": evento})
                    ultimo = evento["id"]
                await socket.send_json({"tipo": "estado", "estado": estado_con_avisos()})
                await asyncio.sleep(0.25)
        except (WebSocketDisconnect, RuntimeError):
            pass

    if carpeta_media and carpeta_media.is_dir():
        app.mount("/media", StaticFiles(directory=carpeta_media), name="media")
    if carpeta_frontend and (carpeta_frontend / "index.html").is_file():
        app.mount("/", StaticFiles(directory=carpeta_frontend, html=True), name="frontend")
    else:
        @app.get("/", response_class=HTMLResponse)
        def sin_interfaz():
            return SIN_INTERFAZ

    return app
