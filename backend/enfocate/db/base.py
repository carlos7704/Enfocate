"""Base de datos SQLite: todo lo que pasa queda guardado en tu computadora.

El archivo vive en tu carpeta de usuario (~/.enfocate/enfocate.db), fuera del
repo. Las monedas se guardan como movimientos (+68 por una sesión, -70 por un
escudo) en lugar de un solo saldo: así sale el historial completo.
"""

import sqlite3
import threading
from datetime import date, datetime
from pathlib import Path

RUTA_POR_DEFECTO = Path.home() / ".enfocate" / "enfocate.db"

ESQUEMA = """
CREATE TABLE IF NOT EXISTS sesiones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inicio TEXT NOT NULL,
    fin TEXT,
    mision TEXT,
    minutos_planeados REAL,
    modo TEXT,
    resultado TEXT,              -- completa, antes, abandonada
    segundos_activos REAL DEFAULT 0,
    segundos_enfocados REAL DEFAULT 0,
    pausas INTEGER DEFAULT 0,
    strikes INTEGER DEFAULT 0,
    screamers INTEGER DEFAULT 0,
    mision_cumplida INTEGER,
    monedas INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS eventos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sesion_id INTEGER,
    momento TEXT NOT NULL,
    tipo TEXT NOT NULL,          -- strike, screamer, escudo_absorbio, falso_positivo, pausa...
    motivo TEXT,
    detalle TEXT
);
CREATE TABLE IF NOT EXISTS movimientos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    momento TEXT NOT NULL,
    sesion_id INTEGER,
    monedas INTEGER NOT NULL,
    xp INTEGER NOT NULL,
    motivo TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS inventario (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    articulo TEXT NOT NULL,
    obtenido TEXT NOT NULL,
    sesion_id INTEGER,
    usado INTEGER DEFAULT 0,
    origen TEXT DEFAULT 'tienda'  -- tienda o cofre
);
CREATE TABLE IF NOT EXISTS ajustes (
    clave TEXT PRIMARY KEY,
    valor TEXT
);
CREATE TABLE IF NOT EXISTS listas_tareas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    creada TEXT NOT NULL,
    orden INTEGER DEFAULT 0,
    meta TEXT NOT NULL DEFAULT '',   -- meta de la lista: '' (ninguna) | todo (tachar todo) | horas
    meta_horas REAL,                 -- con meta "horas": cuántas horas
    meta_fecha TEXT,                 -- fecha límite (opcional)
    meta_desde TEXT,                 -- desde cuándo cuenta (el día que la pusiste)
    meta_lograda TEXT                -- fecha en que se cumplió (ya no se pierde)
);
CREATE TABLE IF NOT EXISTS tiempo_tareas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,  -- minutos de cada sesión que fueron para un pendiente
    sesion_id INTEGER,
    tarea_id INTEGER NOT NULL,
    lista_id INTEGER NOT NULL,             -- se guarda aparte: si borras el pendiente, la lista conserva su tiempo
    momento TEXT NOT NULL,
    minutos REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS tareas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lista_id INTEGER NOT NULL,
    texto TEXT NOT NULL,
    minutos REAL DEFAULT 25,
    hecha INTEGER DEFAULT 0,
    creada TEXT NOT NULL,
    completada_en TEXT,
    sesiones INTEGER DEFAULT 0,       -- sesiones de estudio que se hicieron con esta tarea
    minutos_estudiados REAL DEFAULT 0,
    orden INTEGER DEFAULT 0,
    hoy TEXT,                         -- fecha (AAAA-MM-DD) en que la pusiste en "Hoy"
    fecha_limite TEXT,                -- AAAA-MM-DD (opcional)
    repetir TEXT NOT NULL DEFAULT '', -- '' | diario | laborables | semanal
    tomates INTEGER DEFAULT 0,        -- pomodoros terminados con esta tarea
    notas TEXT NOT NULL DEFAULT '',   -- notas y material (página, capítulo, enlace)
    columna_id INTEGER                -- columna del tablero (NULL = la primera)
);
CREATE TABLE IF NOT EXISTS columnas_tablero (
    id INTEGER PRIMARY KEY AUTOINCREMENT,  -- columnas del tablero de cada lista
    lista_id INTEGER NOT NULL,
    nombre TEXT NOT NULL,
    tipo TEXT NOT NULL DEFAULT '',         -- '' (libre) | haciendo | hecho
    limite INTEGER,                        -- cuántas caben (NULL = sin límite)
    orden INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS pasos_tarea (
    id INTEGER PRIMARY KEY AUTOINCREMENT,  -- pasos pequeños dentro de un pendiente
    tarea_id INTEGER NOT NULL,
    texto TEXT NOT NULL,
    hecho INTEGER NOT NULL DEFAULT 0,
    orden INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS recompensas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,  -- tienda personalizada: premios reales que inventa Carlos
    nombre TEXT NOT NULL,
    descripcion TEXT NOT NULL DEFAULT '',
    icono TEXT NOT NULL DEFAULT '🎁',
    imagen TEXT,                           -- data URL de una imagen pequeña (opcional)
    precio INTEGER NOT NULL,
    limite INTEGER,                        -- cuántas veces por periodo (NULL = sin límite)
    periodo TEXT,                          -- dia | semana | mes
    creada TEXT NOT NULL,
    borrada INTEGER NOT NULL DEFAULT 0,
    precio_cambiado TEXT                   -- última vez que se hizo más fácil (bajar precio o aflojar límite)
);
CREATE TABLE IF NOT EXISTS congelados (
    fecha TEXT PRIMARY KEY        -- días salvados con un congelador de racha
);
CREATE TABLE IF NOT EXISTS habitos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,  -- hábitos (Planear → Hábitos)
    nombre TEXT NOT NULL,
    icono TEXT NOT NULL DEFAULT '✅',
    frecuencia TEXT NOT NULL DEFAULT 'diario',  -- diario | dias | semana
    dias TEXT NOT NULL DEFAULT '',         -- con frecuencia "dias": 0,2,4 (0 = lunes)
    veces INTEGER NOT NULL DEFAULT 3,      -- con frecuencia "semana": cuántas veces por semana
    tipo TEXT NOT NULL DEFAULT 'si_no',    -- si_no | cantidad
    meta REAL NOT NULL DEFAULT 1,          -- con tipo "cantidad": cuánto al día
    unidad TEXT NOT NULL DEFAULT '',       -- min, páginas, vasos…
    auto TEXT NOT NULL DEFAULT '',         -- '' (a mano) | minutos (se llena con tus minutos enfocados)
    creado TEXT NOT NULL,
    orden INTEGER DEFAULT 0,
    borrado INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS registros_habito (
    habito_id INTEGER NOT NULL,
    fecha TEXT NOT NULL,
    valor REAL NOT NULL DEFAULT 0,
    descanso INTEGER NOT NULL DEFAULT 0,   -- día de descanso: no cuenta ni rompe la racha
    PRIMARY KEY (habito_id, fecha)
);
CREATE TABLE IF NOT EXISTS metas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,  -- metas (Planear → Metas)
    nombre TEXT NOT NULL,
    icono TEXT NOT NULL DEFAULT '🎯',
    tipo TEXT NOT NULL,                    -- horas | proyecto | habito | manual
    objetivo REAL NOT NULL DEFAULT 1,      -- horas, días del hábito o cantidad (en proyecto: no se usa)
    unidad TEXT NOT NULL DEFAULT '',       -- solo en las de a mano
    lista_id INTEGER,                      -- tipo proyecto
    habito_id INTEGER,                     -- tipo habito
    valor REAL NOT NULL DEFAULT 0,         -- lo que llevas en las de a mano
    inicio TEXT NOT NULL,                  -- desde cuándo cuenta (fecha)
    fecha_limite TEXT,                     -- opcional
    lograda TEXT,                          -- fecha en que se cumplió (ya no se pierde)
    creada TEXT NOT NULL,
    orden INTEGER DEFAULT 0,
    borrada INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS hitos (
    clave TEXT PRIMARY KEY,       -- p. ej. tarea:12:2026-12-13 (cuenta una sola vez aunque marques y desmarques)
    tipo TEXT NOT NULL,           -- tarea, paso, hoy_completo
    momento TEXT NOT NULL
);
"""


class BaseDatos:
    def __init__(self, ruta: Path | str = RUTA_POR_DEFECTO):
        if str(ruta) != ":memory:":
            Path(ruta).parent.mkdir(parents=True, exist_ok=True)
        # El servidor y el ciclo de detección usan la base desde hilos distintos.
        self._con = sqlite3.connect(str(ruta), check_same_thread=False)
        self._con.row_factory = sqlite3.Row
        self._lock = threading.Lock()
        with self._lock:
            self._con.executescript(ESQUEMA)
            # Bases creadas antes de que existiera el candado de precio.
            columnas = {f["name"] for f in self._con.execute("PRAGMA table_info(recompensas)")}
            if "precio_cambiado" not in columnas:
                self._con.execute("ALTER TABLE recompensas ADD COLUMN precio_cambiado TEXT")
            # Bases creadas antes de "Hoy", fechas límite, repetición y tomates por tarea.
            columnas = {f["name"] for f in self._con.execute("PRAGMA table_info(tareas)")}
            for columna, tipo in (
                ("hoy", "TEXT"),
                ("fecha_limite", "TEXT"),
                ("repetir", "TEXT NOT NULL DEFAULT ''"),
                ("tomates", "INTEGER DEFAULT 0"),
                ("notas", "TEXT NOT NULL DEFAULT ''"),
                ("columna_id", "INTEGER"),
            ):
                if columna not in columnas:
                    self._con.execute(f"ALTER TABLE tareas ADD COLUMN {columna} {tipo}")
            # Bases creadas antes de las metas dentro de las listas.
            columnas = {f["name"] for f in self._con.execute("PRAGMA table_info(listas_tareas)")}
            for columna, tipo in (
                ("meta", "TEXT NOT NULL DEFAULT ''"), ("meta_horas", "REAL"), ("meta_fecha", "TEXT"),
                ("meta_desde", "TEXT"), ("meta_lograda", "TEXT"),
            ):
                if columna not in columnas:
                    self._con.execute(f"ALTER TABLE listas_tareas ADD COLUMN {columna} {tipo}")
            # Las metas de tipo proyecto (pestaña Metas, ya quitada) pasan a ser la meta de su lista.
            hecho = self._con.execute("SELECT 1 FROM ajustes WHERE clave = 'metas_a_listas'").fetchone()
            if not hecho:
                for m in self._con.execute(
                    "SELECT * FROM metas WHERE borrada = 0 AND tipo = 'proyecto' AND lista_id IS NOT NULL"
                ).fetchall():
                    self._con.execute(
                        "UPDATE listas_tareas SET meta = 'todo', meta_fecha = ?, meta_desde = ?, meta_lograda = ? "
                        "WHERE id = ? AND meta = ''",
                        (m["fecha_limite"], m["inicio"], m["lograda"], m["lista_id"]),
                    )
                self._con.execute("INSERT OR REPLACE INTO ajustes (clave, valor) VALUES ('metas_a_listas', '1')")
            # «Juntar X horas para una fecha» ya no existe: las listas con fecha son proyectos (terminar todo).
            self._con.execute("UPDATE listas_tareas SET meta = 'todo', meta_horas = NULL WHERE meta = 'horas'")
            self._con.commit()

    def _ejecutar(self, sql: str, parametros: tuple = ()) -> sqlite3.Cursor:
        with self._lock:
            cursor = self._con.execute(sql, parametros)
            self._con.commit()
            return cursor

    def _consultar(self, sql: str, parametros: tuple = ()) -> list[sqlite3.Row]:
        with self._lock:
            return self._con.execute(sql, parametros).fetchall()

    # --- Listas de pendientes ---------------------------------------------------

    def listas_tareas(self) -> list[dict]:
        listas = [dict(f) for f in self._consultar("SELECT * FROM listas_tareas ORDER BY orden, id")]
        columnas: dict[int, list] = {}
        for f in self._consultar("SELECT * FROM columnas_tablero ORDER BY orden, id"):
            columnas.setdefault(f["lista_id"], []).append(dict(f))
        tareas = [dict(f) for f in self._consultar("SELECT * FROM tareas ORDER BY orden, id")]
        pasos: dict[int, list] = {}
        for f in self._consultar("SELECT * FROM pasos_tarea ORDER BY orden, id"):
            pasos.setdefault(f["tarea_id"], []).append({"id": f["id"], "texto": f["texto"], "hecho": bool(f["hecho"])})
        for lista in listas:
            lista["columnas"] = columnas.get(lista["id"], [])
            lista["tareas"] = [
                {**t, "hecha": bool(t["hecha"]), "pasos": pasos.get(t["id"], [])}
                for t in tareas
                if t["lista_id"] == lista["id"]
            ]
        return listas

    def crear_lista(self, nombre: str, momento: datetime) -> int:
        orden = self._consultar("SELECT COALESCE(MAX(orden), 0) + 1 AS o FROM listas_tareas")[0]["o"]
        return self._ejecutar(
            "INSERT INTO listas_tareas (nombre, creada, orden) VALUES (?, ?, ?)",
            (nombre, momento.isoformat(timespec="seconds"), orden),
        ).lastrowid

    def renombrar_lista(self, lista_id: int, nombre: str) -> None:
        self._ejecutar("UPDATE listas_tareas SET nombre = ? WHERE id = ?", (nombre, lista_id))

    def borrar_lista(self, lista_id: int) -> None:
        self._ejecutar("DELETE FROM columnas_tablero WHERE lista_id = ?", (lista_id,))
        self._ejecutar("DELETE FROM pasos_tarea WHERE tarea_id IN (SELECT id FROM tareas WHERE lista_id = ?)", (lista_id,))
        self._ejecutar("DELETE FROM tareas WHERE lista_id = ?", (lista_id,))
        self._ejecutar("DELETE FROM listas_tareas WHERE id = ?", (lista_id,))

    def contar(self, tabla: str, donde: str = "1", parametros: tuple = ()) -> int:
        return self._consultar(f"SELECT COUNT(*) AS n FROM {tabla} WHERE {donde}", parametros)[0]["n"]

    def tarea(self, tarea_id: int) -> dict | None:
        filas = self._consultar("SELECT * FROM tareas WHERE id = ?", (tarea_id,))
        return dict(filas[0]) if filas else None

    def agregar_tarea(self, lista_id: int, texto: str, minutos: float, momento: datetime) -> int:
        orden = self._consultar(
            "SELECT COALESCE(MAX(orden), 0) + 1 AS o FROM tareas WHERE lista_id = ?", (lista_id,)
        )[0]["o"]
        return self._ejecutar(
            "INSERT INTO tareas (lista_id, texto, minutos, creada, orden) VALUES (?, ?, ?, ?, ?)",
            (lista_id, texto, minutos, momento.isoformat(timespec="seconds"), orden),
        ).lastrowid

    def actualizar_tarea(self, tarea_id: int, **campos) -> None:
        if not campos:
            return
        columnas = ", ".join(f"{k} = ?" for k in campos)
        self._ejecutar(f"UPDATE tareas SET {columnas} WHERE id = ?", (*campos.values(), tarea_id))

    def borrar_tarea(self, tarea_id: int) -> None:
        self._ejecutar("DELETE FROM pasos_tarea WHERE tarea_id = ?", (tarea_id,))
        self._ejecutar("DELETE FROM tareas WHERE id = ?", (tarea_id,))

    def borrar_hechas(self, lista_id: int) -> None:
        self._ejecutar(
            "DELETE FROM pasos_tarea WHERE tarea_id IN (SELECT id FROM tareas WHERE lista_id = ? AND hecha = 1)",
            (lista_id,),
        )
        self._ejecutar("DELETE FROM tareas WHERE lista_id = ? AND hecha = 1", (lista_id,))

    # --- Columnas del tablero ---

    def columna(self, columna_id: int) -> dict | None:
        filas = self._consultar("SELECT * FROM columnas_tablero WHERE id = ?", (columna_id,))
        return dict(filas[0]) if filas else None

    def columnas(self, lista_id: int) -> list[dict]:
        return [dict(f) for f in self._consultar(
            "SELECT * FROM columnas_tablero WHERE lista_id = ? ORDER BY orden, id", (lista_id,)
        )]

    def listas_sin_columnas(self) -> list[int]:
        return [f["id"] for f in self._consultar(
            "SELECT id FROM listas_tareas WHERE id NOT IN (SELECT lista_id FROM columnas_tablero)"
        )]

    def agregar_columna(self, lista_id: int, nombre: str, tipo: str = "", limite: int | None = None,
                        orden: int | None = None) -> int:
        if orden is None:
            orden = self._consultar(
                "SELECT COALESCE(MAX(orden), 0) + 1 AS o FROM columnas_tablero WHERE lista_id = ?", (lista_id,)
            )[0]["o"]
        return self._ejecutar(
            "INSERT INTO columnas_tablero (lista_id, nombre, tipo, limite, orden) VALUES (?, ?, ?, ?, ?)",
            (lista_id, nombre, tipo, limite, orden),
        ).lastrowid

    def ordenar_columnas(self, ids: list[int]) -> None:
        with self._lock:
            for orden, ident in enumerate(ids, start=1):
                self._con.execute("UPDATE columnas_tablero SET orden = ? WHERE id = ?", (orden, ident))
            self._con.commit()

    def actualizar_columna(self, columna_id: int, **campos) -> None:
        if not campos:
            return
        columnas = ", ".join(f"{k} = ?" for k in campos)
        self._ejecutar(f"UPDATE columnas_tablero SET {columnas} WHERE id = ?", (*campos.values(), columna_id))

    def borrar_columna(self, columna_id: int) -> None:
        self._ejecutar("UPDATE tareas SET columna_id = NULL WHERE columna_id = ?", (columna_id,))
        self._ejecutar("DELETE FROM columnas_tablero WHERE id = ?", (columna_id,))

    # --- Pasos dentro de un pendiente ---

    def pasos(self, tarea_id: int) -> list[dict]:
        filas = self._consultar("SELECT * FROM pasos_tarea WHERE tarea_id = ? ORDER BY orden, id", (tarea_id,))
        return [{**dict(f), "hecho": bool(f["hecho"])} for f in filas]

    def paso(self, paso_id: int) -> dict | None:
        filas = self._consultar("SELECT * FROM pasos_tarea WHERE id = ?", (paso_id,))
        return dict(filas[0]) if filas else None

    def agregar_paso(self, tarea_id: int, texto: str) -> int:
        orden = self._consultar(
            "SELECT COALESCE(MAX(orden), 0) + 1 AS o FROM pasos_tarea WHERE tarea_id = ?", (tarea_id,)
        )[0]["o"]
        return self._ejecutar(
            "INSERT INTO pasos_tarea (tarea_id, texto, orden) VALUES (?, ?, ?)", (tarea_id, texto, orden)
        ).lastrowid

    def actualizar_paso(self, paso_id: int, **campos) -> None:
        if not campos:
            return
        columnas = ", ".join(f"{k} = ?" for k in campos)
        self._ejecutar(f"UPDATE pasos_tarea SET {columnas} WHERE id = ?", (*campos.values(), paso_id))

    def borrar_paso(self, paso_id: int) -> None:
        self._ejecutar("DELETE FROM pasos_tarea WHERE id = ?", (paso_id,))

    def reiniciar_pasos(self, tarea_id: int) -> None:
        self._ejecutar("UPDATE pasos_tarea SET hecho = 0 WHERE tarea_id = ?", (tarea_id,))

    def mover_tarea(self, tarea_id: int, direccion: int) -> None:
        """Sube (-1) o baja (+1) una tarea un lugar dentro de su lista."""
        t = self.tarea(tarea_id)
        if not t:
            return
        ids = [f["id"] for f in self._consultar(
            "SELECT id FROM tareas WHERE lista_id = ? ORDER BY orden, id", (t["lista_id"],)
        )]
        i = ids.index(tarea_id)
        j = i + direccion
        if not 0 <= j < len(ids):
            return
        ids[i], ids[j] = ids[j], ids[i]
        with self._lock:
            for orden, ident in enumerate(ids, start=1):
                self._con.execute("UPDATE tareas SET orden = ? WHERE id = ?", (orden, ident))
            self._con.commit()

    def colocar_tarea(self, tarea_id: int, lista_id: int, antes_de: int | None) -> None:
        """Pone la tarea en esa lista, justo antes de otra (o al final si antes_de es None)."""
        ids = [f["id"] for f in self._consultar(
            "SELECT id FROM tareas WHERE lista_id = ? AND id != ? ORDER BY orden, id", (lista_id, tarea_id)
        )]
        i = ids.index(antes_de) if antes_de in ids else len(ids)
        ids.insert(i, tarea_id)
        with self._lock:
            self._con.execute("UPDATE tareas SET lista_id = ? WHERE id = ?", (lista_id, tarea_id))
            for orden, ident in enumerate(ids, start=1):
                self._con.execute("UPDATE tareas SET orden = ? WHERE id = ?", (orden, ident))
            self._con.commit()

    def sumar_sesion_a_tarea(
        self, tarea_id: int, minutos: float, completada: bool, momento: datetime, tomates: int = 0,
        sesion_id: int | None = None,
    ) -> None:
        tarea = self.tarea(tarea_id)
        if tarea and minutos > 0:
            self._ejecutar(
                "INSERT INTO tiempo_tareas (sesion_id, tarea_id, lista_id, momento, minutos) VALUES (?, ?, ?, ?, ?)",
                (sesion_id, tarea_id, tarea["lista_id"], momento.isoformat(timespec="seconds"), minutos),
            )
        self._ejecutar(
            "UPDATE tareas SET sesiones = sesiones + 1, minutos_estudiados = minutos_estudiados + ?,"
            " tomates = COALESCE(tomates, 0) + ? WHERE id = ?",
            (minutos, tomates, tarea_id),
        )
        if completada:
            self._ejecutar(
                "UPDATE tareas SET hecha = 1, completada_en = ? WHERE id = ?",
                (momento.isoformat(timespec="seconds"), tarea_id),
            )

    # --- Sesiones ---------------------------------------------------------------

    def crear_sesion(self, momento: datetime, mision: str, minutos: float, modo: str) -> int:
        cursor = self._ejecutar(
            "INSERT INTO sesiones (inicio, mision, minutos_planeados, modo) VALUES (?, ?, ?, ?)",
            (momento.isoformat(timespec="seconds"), mision, minutos, modo),
        )
        return cursor.lastrowid

    def cerrar_sesion(self, sesion_id: int, momento: datetime, **datos) -> None:
        columnas = ", ".join(f"{k} = ?" for k in datos)
        self._ejecutar(
            f"UPDATE sesiones SET fin = ?, {columnas} WHERE id = ?",
            (momento.isoformat(timespec="seconds"), *datos.values(), sesion_id),
        )

    def marcar_abandonadas(self, momento: datetime) -> int:
        """Sesiones que quedaron abiertas porque se cerró el programa: pierden sus monedas."""
        cursor = self._ejecutar(
            "UPDATE sesiones SET fin = ?, resultado = 'abandonada', monedas = 0 WHERE fin IS NULL",
            (momento.isoformat(timespec="seconds"),),
        )
        return cursor.rowcount

    def historial(self, limite: int = 50) -> list[dict]:
        filas = self._consultar("SELECT * FROM sesiones WHERE fin IS NOT NULL ORDER BY id DESC LIMIT ?", (limite,))
        return [dict(f) for f in filas]

    def estadisticas_sesiones(self, dia: date | None = None) -> dict:
        """Conteos para logros y misiones: de todo el historial o de un día."""
        filtro, parametros = "WHERE fin IS NOT NULL", ()
        if dia is not None:
            filtro += " AND substr(inicio, 1, 10) = ?"
            parametros = (dia.isoformat(),)
        fila = self._consultar(
            "SELECT "
            "SUM(CASE WHEN resultado IN ('completa', 'antes') THEN 1 ELSE 0 END) AS terminadas, "
            "SUM(CASE WHEN resultado = 'completa' THEN 1 ELSE 0 END) AS completas, "
            "SUM(CASE WHEN resultado = 'completa' AND strikes = 0 AND minutos_planeados >= 20 THEN 1 ELSE 0 END) AS limpias, "
            "SUM(CASE WHEN resultado = 'completa' AND minutos_planeados >= 90 THEN 1 ELSE 0 END) AS maratones, "
            "SUM(segundos_activos) AS segundos, SUM(screamers) AS screamers "
            f"FROM sesiones {filtro}",
            parametros,
        )[0]
        return {k: (fila[k] or 0) for k in fila.keys()}

    def estadisticas_logros(self) -> dict:
        """Conteos extra para los logros con niveles."""
        fila = self._consultar(
            "SELECT "
            "SUM(CASE WHEN resultado = 'completa' AND strikes > 0 AND minutos_planeados >= 20 THEN 1 ELSE 0 END) AS remontadas, "
            "SUM(CASE WHEN resultado = 'completa' AND minutos_planeados >= 20 "
            "AND substr(inicio, 12, 2) >= '05' AND substr(inicio, 12, 2) < '09' THEN 1 ELSE 0 END) AS madrugadas "
            "FROM sesiones WHERE fin IS NOT NULL"
        )[0]
        # Cadena limpia: la mejor serie de sesiones terminadas seguidas sin strikes.
        mejor = actual = 0
        for f in self._consultar(
            "SELECT resultado, strikes, minutos_planeados FROM sesiones "
            "WHERE fin IS NOT NULL AND resultado IN ('completa', 'antes') ORDER BY id"
        ):
            if f["resultado"] == "completa" and not f["strikes"] and (f["minutos_planeados"] or 0) >= 20:
                actual += 1
                mejor = max(mejor, actual)
            else:
                actual = 0
        tomates = self._consultar(
            "SELECT COUNT(*) AS n FROM eventos WHERE tipo = 'pomodoro' AND detalle = 'limpio'"
        )[0]["n"]
        return {
            "remontadas": fila["remontadas"] or 0,
            "madrugadas": fila["madrugadas"] or 0,
            "cadena_limpia": mejor,
            "tomates_limpios": tomates,
            "tareas_hechas": self.contar_hitos("tarea"),
            "pasos_hechos": self.contar_hitos("paso"),
            "dias_hoy_completo": self.contar_hitos("hoy_completo"),
        }

    def anotar_hito(self, clave: str, tipo: str, momento: datetime) -> None:
        self._ejecutar(
            "INSERT OR IGNORE INTO hitos (clave, tipo, momento) VALUES (?, ?, ?)",
            (clave, tipo, momento.isoformat(timespec="seconds")),
        )

    def tareas_de_hoy(self, dia: date) -> tuple[int, int]:
        """(cuántos pendientes hay en Hoy, cuántos de ellos están hechos)."""
        fila = self._consultar(
            "SELECT COUNT(*) AS total, COALESCE(SUM(hecha), 0) AS hechas FROM tareas WHERE hoy = ?",
            (dia.isoformat(),),
        )[0]
        return fila["total"], fila["hechas"]

    def contar_hitos(self, tipo: str) -> int:
        return self._consultar("SELECT COUNT(*) AS n FROM hitos WHERE tipo = ?", (tipo,))[0]["n"]

    def hitos(self) -> list[dict]:
        return [dict(f) for f in self._consultar("SELECT * FROM hitos ORDER BY momento")]

    def contar_compras(self) -> int:
        return self._consultar("SELECT COUNT(*) AS n FROM inventario WHERE origen = 'tienda'")[0]["n"]

    def contar_movimientos(self, prefijo: str) -> int:
        return self._consultar("SELECT COUNT(*) AS n FROM movimientos WHERE motivo LIKE ?", (prefijo + "%",))[0]["n"]

    def comparacion_enfocado(self, sin_sesion: int | None, ultimas: int = 7) -> dict:
        """Promedio de minutos enfocados en tus últimas sesiones y tu récord (sin contar la actual)."""
        filtro = "fin IS NOT NULL AND resultado != 'abandonada' AND id != ?"
        filas = self._consultar(
            f"SELECT segundos_enfocados AS s FROM sesiones WHERE {filtro} ORDER BY id DESC LIMIT ?",
            (sin_sesion or -1, ultimas),
        )
        record = self._consultar(f"SELECT MAX(segundos_enfocados) AS s FROM sesiones WHERE {filtro}", (sin_sesion or -1,))[0]["s"]
        valores = [f["s"] or 0.0 for f in filas]
        return {
            "sesiones": len(valores),
            "promedio_s": sum(valores) / len(valores) if valores else None,
            "record_s": record,
        }

    def segundos_enfocados_por_dia(self) -> dict[str, float]:
        filas = self._consultar(
            "SELECT substr(inicio, 1, 10) AS dia, SUM(segundos_enfocados) AS s FROM sesiones "
            "WHERE fin IS NOT NULL AND resultado != 'abandonada' GROUP BY dia"
        )
        return {f["dia"]: f["s"] or 0.0 for f in filas}

    # --- Hábitos ----------------------------------------------------------------

    CAMPOS_HABITO = ("nombre", "icono", "frecuencia", "dias", "veces", "tipo", "meta", "unidad", "auto")

    def habitos(self) -> list[dict]:
        return [dict(f) for f in self._consultar("SELECT * FROM habitos WHERE borrado = 0 ORDER BY orden, id")]

    def habito(self, habito_id: int) -> dict | None:
        filas = self._consultar("SELECT * FROM habitos WHERE id = ? AND borrado = 0", (habito_id,))
        return dict(filas[0]) if filas else None

    def crear_habito(self, datos: dict, momento: datetime) -> int:
        campos = [c for c in self.CAMPOS_HABITO if c in datos]
        orden = self._consultar("SELECT COALESCE(MAX(orden), 0) + 1 AS o FROM habitos")[0]["o"]
        return self._ejecutar(
            f"INSERT INTO habitos ({', '.join(campos)}, creado, orden) VALUES ({', '.join('?' for _ in campos)}, ?, ?)",
            (*[datos[c] for c in campos], momento.isoformat(timespec="seconds"), orden),
        ).lastrowid

    def editar_habito(self, habito_id: int, datos: dict) -> None:
        campos = [c for c in self.CAMPOS_HABITO if c in datos]
        if campos:
            self._ejecutar(
                f"UPDATE habitos SET {', '.join(f'{c} = ?' for c in campos)} WHERE id = ?",
                (*[datos[c] for c in campos], habito_id),
            )

    def borrar_habito(self, habito_id: int) -> None:
        # Se marca como borrado: así sus registros no se pierden si luego hay metas que los usan.
        self._ejecutar("UPDATE habitos SET borrado = 1 WHERE id = ?", (habito_id,))

    def ordenar_habitos(self, ids: list[int]) -> None:
        for i, habito_id in enumerate(ids):
            self._ejecutar("UPDATE habitos SET orden = ? WHERE id = ?", (i + 1, habito_id))

    def registros_habitos(self) -> dict[int, dict[str, dict]]:
        registros: dict[int, dict[str, dict]] = {}
        for f in self._consultar("SELECT * FROM registros_habito"):
            registros.setdefault(f["habito_id"], {})[f["fecha"]] = {"valor": f["valor"], "descanso": bool(f["descanso"])}
        return registros

    def marcar_habito(self, habito_id: int, fecha: str, valor: float, descanso: bool) -> None:
        if not valor and not descanso:
            self._ejecutar("DELETE FROM registros_habito WHERE habito_id = ? AND fecha = ?", (habito_id, fecha))
            return
        self._ejecutar(
            "INSERT OR REPLACE INTO registros_habito (habito_id, fecha, valor, descanso) VALUES (?, ?, ?, ?)",
            (habito_id, fecha, valor, int(descanso)),
        )

    # --- Tiempo dedicado a pendientes y listas -----------------------------------

    CAMPOS_META_LISTA = ("meta", "meta_horas", "meta_fecha", "meta_desde", "meta_lograda")

    def editar_meta_lista(self, lista_id: int, datos: dict) -> None:
        campos = [c for c in self.CAMPOS_META_LISTA if c in datos]
        if campos:
            self._ejecutar(
                f"UPDATE listas_tareas SET {', '.join(f'{c} = ?' for c in campos)} WHERE id = ?",
                (*[datos[c] for c in campos], lista_id),
            )

    def minutos_de_sesion_asignados(self, sesion_id: int) -> float:
        return self._consultar(
            "SELECT COALESCE(SUM(minutos), 0) AS m FROM tiempo_tareas WHERE sesion_id = ?", (sesion_id,)
        )[0]["m"]

    def minutos_por_lista(self, desde: str | None = None) -> dict[int, float]:
        sql = "SELECT lista_id, SUM(minutos) AS m FROM tiempo_tareas"
        parametros: tuple = ()
        if desde:
            sql += " WHERE momento >= ?"
            parametros = (desde,)
        return {f["lista_id"]: f["m"] for f in self._consultar(sql + " GROUP BY lista_id", parametros)}

    def minutos_de_lista(self, lista_id: int, desde: str) -> list[tuple[str, float]]:
        """(momento, minutos) de cada rato dedicado a una lista desde esa fecha."""
        return [
            (f["momento"], f["minutos"])
            for f in self._consultar("SELECT momento, minutos FROM tiempo_tareas WHERE lista_id = ? AND momento >= ?", (lista_id, desde))
        ]

    def tiempo_tareas(self) -> list[dict]:
        return [dict(f) for f in self._consultar("SELECT * FROM tiempo_tareas ORDER BY id")]

    # --- Metas (pestaña antigua; solo se lee para no perder logros) -------------

    CAMPOS_META = ("nombre", "icono", "tipo", "objetivo", "unidad", "lista_id", "habito_id", "valor", "inicio", "fecha_limite", "lograda")

    def metas(self) -> list[dict]:
        return [dict(f) for f in self._consultar("SELECT * FROM metas WHERE borrada = 0 ORDER BY orden, id")]

    def meta(self, meta_id: int) -> dict | None:
        filas = self._consultar("SELECT * FROM metas WHERE id = ? AND borrada = 0", (meta_id,))
        return dict(filas[0]) if filas else None

    def crear_meta(self, datos: dict, momento: datetime) -> int:
        campos = [c for c in self.CAMPOS_META if c in datos]
        orden = self._consultar("SELECT COALESCE(MAX(orden), 0) + 1 AS o FROM metas")[0]["o"]
        return self._ejecutar(
            f"INSERT INTO metas ({', '.join(campos)}, creada, orden) VALUES ({', '.join('?' for _ in campos)}, ?, ?)",
            (*[datos[c] for c in campos], momento.isoformat(timespec="seconds"), orden),
        ).lastrowid

    def editar_meta(self, meta_id: int, datos: dict) -> None:
        campos = [c for c in self.CAMPOS_META if c in datos]
        if campos:
            self._ejecutar(
                f"UPDATE metas SET {', '.join(f'{c} = ?' for c in campos)} WHERE id = ?",
                (*[datos[c] for c in campos], meta_id),
            )

    def borrar_meta(self, meta_id: int) -> None:
        self._ejecutar("UPDATE metas SET borrada = 1 WHERE id = ?", (meta_id,))

    def contar_metas_logradas(self, tipos: tuple[str, ...]) -> int:
        marcas = ", ".join("?" for _ in tipos)
        return self._consultar(
            f"SELECT COUNT(*) AS n FROM metas WHERE lograda IS NOT NULL AND tipo IN ({marcas})", tipos
        )[0]["n"]

    # --- Eventos ----------------------------------------------------------------

    def registrar_evento(self, sesion_id: int | None, momento: datetime, tipo: str, motivo: str = "", detalle: str = "") -> None:
        self._ejecutar(
            "INSERT INTO eventos (sesion_id, momento, tipo, motivo, detalle) VALUES (?, ?, ?, ?, ?)",
            (sesion_id, momento.isoformat(timespec="seconds"), tipo, motivo, detalle),
        )

    def eventos(self, sesion_id: int | None = None) -> list[dict]:
        if sesion_id is None:
            return [dict(f) for f in self._consultar("SELECT * FROM eventos ORDER BY id")]
        return [dict(f) for f in self._consultar("SELECT * FROM eventos WHERE sesion_id = ? ORDER BY id", (sesion_id,))]

    # --- Monedas y XP -----------------------------------------------------------

    def agregar_movimiento(self, momento: datetime, monedas: int, xp: int, motivo: str, sesion_id: int | None = None) -> None:
        self._ejecutar(
            "INSERT INTO movimientos (momento, sesion_id, monedas, xp, motivo) VALUES (?, ?, ?, ?, ?)",
            (momento.isoformat(timespec="seconds"), sesion_id, monedas, xp, motivo),
        )

    def saldo(self) -> int:
        return int(self._consultar("SELECT COALESCE(SUM(monedas), 0) AS s FROM movimientos")[0]["s"])

    def xp_total(self) -> int:
        return int(self._consultar("SELECT COALESCE(SUM(xp), 0) AS s FROM movimientos")[0]["s"])

    def movimientos(self) -> list[dict]:
        return [dict(f) for f in self._consultar("SELECT * FROM movimientos ORDER BY id")]

    def existe_movimiento(self, motivo: str) -> bool:
        return bool(self._consultar("SELECT 1 FROM movimientos WHERE motivo = ? LIMIT 1", (motivo,)))

    # --- Inventario -------------------------------------------------------------

    def agregar_articulo(self, articulo: str, momento: datetime, sesion_id: int | None, usado: bool = False, origen: str = "tienda") -> int:
        cursor = self._ejecutar(
            "INSERT INTO inventario (articulo, obtenido, sesion_id, usado, origen) VALUES (?, ?, ?, ?, ?)",
            (articulo, momento.isoformat(timespec="seconds"), sesion_id, int(usado), origen),
        )
        return cursor.lastrowid

    def articulos(self, articulo: str, sin_usar: bool = False) -> list[dict]:
        sql = "SELECT * FROM inventario WHERE articulo = ?" + (" AND usado = 0" if sin_usar else "") + " ORDER BY id"
        return [dict(f) for f in self._consultar(sql, (articulo,))]

    def usar_articulo(self, inventario_id: int) -> None:
        self._ejecutar("UPDATE inventario SET usado = 1 WHERE id = ?", (inventario_id,))

    def compras(self, articulo: str, sesion_id: int | None = None, dia: date | None = None) -> int:
        """Cuántas veces se compró en la tienda, en una sesión o en un día."""
        sql, parametros = "SELECT COUNT(*) AS n FROM inventario WHERE articulo = ? AND origen = 'tienda'", [articulo]
        if sesion_id is not None:
            sql += " AND sesion_id = ?"
            parametros.append(sesion_id)
        if dia is not None:
            sql += " AND substr(obtenido, 1, 10) = ?"
            parametros.append(dia.isoformat())
        return int(self._consultar(sql, tuple(parametros))[0]["n"])

    # --- Tienda personalizada ---------------------------------------------------

    CAMPOS_RECOMPENSA = ("nombre", "descripcion", "icono", "imagen", "precio", "limite", "periodo", "precio_cambiado")

    def recompensas(self) -> list[dict]:
        return [dict(f) for f in self._consultar("SELECT * FROM recompensas WHERE borrada = 0 ORDER BY id")]

    def recompensa(self, recompensa_id: int) -> dict | None:
        filas = self._consultar("SELECT * FROM recompensas WHERE id = ? AND borrada = 0", (recompensa_id,))
        return dict(filas[0]) if filas else None

    def crear_recompensa(self, datos: dict, momento: datetime) -> int:
        campos = [c for c in self.CAMPOS_RECOMPENSA if c in datos]
        return self._ejecutar(
            f"INSERT INTO recompensas ({', '.join(campos)}, creada) VALUES ({', '.join('?' for _ in campos)}, ?)",
            (*[datos[c] for c in campos], momento.isoformat(timespec="seconds")),
        ).lastrowid

    def editar_recompensa(self, recompensa_id: int, datos: dict) -> None:
        campos = [c for c in self.CAMPOS_RECOMPENSA if c in datos]
        if campos:
            self._ejecutar(
                f"UPDATE recompensas SET {', '.join(f'{c} = ?' for c in campos)} WHERE id = ?",
                (*[datos[c] for c in campos], recompensa_id),
            )

    def borrar_recompensa(self, recompensa_id: int) -> None:
        # Se marca como borrada para que el historial de monedas siga teniendo sentido.
        self._ejecutar("UPDATE recompensas SET borrada = 1 WHERE id = ?", (recompensa_id,))

    def canjes_desde(self, recompensa_id: int, desde: datetime) -> int:
        filas = self._consultar(
            "SELECT COUNT(*) AS n FROM movimientos WHERE motivo = ? AND momento >= ?",
            (f"recompensa:{recompensa_id}", desde.isoformat(timespec="seconds")),
        )
        return int(filas[0]["n"])

    def canjes_totales(self, recompensa_id: int) -> int:
        filas = self._consultar("SELECT COUNT(*) AS n FROM movimientos WHERE motivo = ?", (f"recompensa:{recompensa_id}",))
        return int(filas[0]["n"])

    # --- Ajustes y racha --------------------------------------------------------

    def ajuste(self, clave: str, por_defecto: str | None = None) -> str | None:
        filas = self._consultar("SELECT valor FROM ajustes WHERE clave = ?", (clave,))
        return filas[0]["valor"] if filas else por_defecto

    def guardar_ajuste(self, clave: str, valor: str) -> None:
        self._ejecutar("INSERT OR REPLACE INTO ajustes (clave, valor) VALUES (?, ?)", (clave, valor))

    def dias_congelados(self) -> set[str]:
        return {f["fecha"] for f in self._consultar("SELECT fecha FROM congelados")}

    def congelar_dia(self, dia: date) -> None:
        self._ejecutar("INSERT OR IGNORE INTO congelados (fecha) VALUES (?)", (dia.isoformat(),))
