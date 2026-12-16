"""Datos de ejemplo para ver cómo se ve la app con uso real (modo --demo).

Llena una base de datos APARTE (~/.enfocate/enfocate_demo.db) con un mes
inventado, como si un usuario real usara la app: días 1 a 3 de línea base y
después el sistema completo, con una mejora gradual (más minutos, más enfoque,
menos strikes), fines de semana más flojos, algunos días sin estudiar, compras,
listas de pendientes y una racha viva. Tus datos reales nunca se tocan.
"""

import json
import random
from datetime import date, datetime, time, timedelta

from enfocate.db.base import BaseDatos

DISTRACCIONES_DEMO = ["celular_en_mano", "celular_en_mano", "celular_en_mano", "pagina_o_juego_prohibido", "pagina_o_juego_prohibido", "mirada_fuera", "nadie_frente_a_camara"]

MISIONES = [
    "Resolver 3 ejercicios de BDD", "Leer capítulo 4 de redes", "Repasar fórmulas de cálculo",
    "Hacer resumen de historia", "Practicar SQL joins", "Terminar tarea de física",
    "Estudiar vocabulario de inglés", "Repasar apuntes de programación", "Proyecto final: avance",
]


def sembrar(db: BaseDatos, hoy: date | None = None, dias: int = 30, semilla: int = 7) -> bool:
    """Llena la base si está vacía. Devuelve True si sembró algo."""
    if db.historial(limite=1):
        return False
    rng = random.Random(semilla)
    hoy = hoy or date.today()
    inicio = hoy - timedelta(days=dias)
    for n in range(dias):
        dia = inicio + timedelta(days=n)
        modo = "linea_base" if n < 3 else "completo"
        avance = n / (dias - 1)  # 0 al principio, 1 al final: el usuario mejora
        finde = dia.weekday() >= 5
        if n in (6, 13, 19) or (finde and rng.random() < 0.35 and n < dias - 8):
            continue  # días sin estudiar (pasa en la vida real); la última semana va seguida
        for s in range(rng.choice([1, 1, 2]) if finde else rng.choice([1, 2, 2, 3])):
            minutos = rng.choice([25, 25, 50, 50, 90]) if avance > 0.4 else rng.choice([25, 25, 50])
            hora = datetime.combine(dia, time((10 if finde else 16) + s * 2, rng.randint(0, 50)))
            enfoque = min(0.97, 0.55 + 0.38 * avance + rng.uniform(-0.06, 0.06))
            completa = rng.random() < 0.55 + 0.4 * avance
            if n >= dias - 12 and s == 0:
                minutos, completa = max(minutos, 50), True  # racha viva de casi dos semanas
            activos = minutos * 60 * (1 if completa else rng.uniform(0.45, 0.85))
            strikes = 0 if modo == "linea_base" and rng.random() < 0.3 else max(0, round((1 - enfoque) * activos / 600 + rng.uniform(-0.5, 0.8)))
            if n in (4, 9, 15) and s == 0:
                strikes = max(strikes, 4)  # unos cuantos sustos al principio del experimento
            screamers = 1 if modo == "completo" and strikes >= 4 else 0
            monedas = 0 if modo == "linea_base" else round(activos / 60 * enfoque * (1.25 if completa else 1))
            sid = db.crear_sesion(hora, rng.choice(MISIONES), minutos, modo)
            fin = hora + timedelta(seconds=activos + rng.randint(60, 400))
            for k in range(strikes):
                db.registrar_evento(sid, hora + timedelta(seconds=activos * (k + 1) / (strikes + 1)), "strike", rng.choice(DISTRACCIONES_DEMO))
            if rng.random() < 0.08:
                db.registrar_evento(sid, hora + timedelta(minutes=5), "falso_positivo", "celular_en_mano")
            db.cerrar_sesion(
                sid, fin, resultado="completa" if completa else "antes", segundos_activos=round(activos),
                segundos_enfocados=round(activos * enfoque), pausas=rng.randint(0, 2), strikes=strikes,
                screamers=screamers, mision_cumplida=1 if completa and rng.random() < 0.85 else 0, monedas=monedas,
            )
            if monedas:
                db.agregar_movimiento(fin, monedas, monedas, "tiempo_enfocado", sid)
    # Algunas compras y pendientes para que la tienda y las listas no se vean vacías.
    ahora = datetime.combine(hoy, time(9, 0))
    db.agregar_movimiento(ahora - timedelta(days=4), -100, 0, "compra:congelador_racha")
    db.agregar_articulo("congelador_racha", ahora - timedelta(days=4), None)
    db.agregar_movimiento(ahora - timedelta(days=15), -100, 0, "compra:congelador_racha")
    db.agregar_articulo("congelador_racha", ahora - timedelta(days=15), None, usado=True)
    # Tienda personalizada abierta con recompensas que inventó el usuario.
    db.agregar_movimiento(ahora - timedelta(days=20), -100, 0, "compra:tienda_personalizada")
    db.agregar_articulo("tienda_personalizada", ahora - timedelta(days=20), None)
    # Dos mejoras de la tienda propia (espacio para 5) y una del congelador (guarda 2).
    for dias, articulo, precio in [(20, "tienda_personalizada", 60), (12, "tienda_personalizada", 120), (10, "congelador_racha", 80)]:
        db.agregar_movimiento(ahora - timedelta(days=dias), -precio, 0, f"mejora:{articulo}")
        db.agregar_articulo(f"mejora:{articulo}", ahora - timedelta(days=dias), None, usado=True)
    for datos in [
        {"nombre": "Un episodio de mi serie", "descripcion": "Solo uno, ¡de verdad!", "icono": "📺", "precio": 120, "limite": 1, "periodo": "dia"},
        {"nombre": "30 min de videojuegos", "descripcion": "Después de terminar la tarea del día", "icono": "🎮", "precio": 150, "limite": 2, "periodo": "semana"},
        {"nombre": "Pedir pizza", "descripcion": "Premio grande del mes", "icono": "🍕", "precio": 600, "limite": 1, "periodo": "mes"},
        {"nombre": "Café de la cafetería", "descripcion": "", "icono": "☕", "precio": 80},
    ]:
        db.crear_recompensa(datos, ahora - timedelta(days=19))
    db.agregar_movimiento(ahora - timedelta(days=2), -120, 0, "recompensa:1")
    escuela = db.crear_lista("Escuela", ahora - timedelta(days=5))
    ids = []
    for texto, mins, hecha in [
        ("Ejercicios 1-10 de cálculo", 50, True), ("Leer artículo de redes neuronales", 25, False),
        ("Preparar exposición de historia", 50, False), ("Repasar para examen de BDD", 90, False),
    ]:
        tid = db.agregar_tarea(escuela, texto, mins, ahora - timedelta(days=3))
        ids.append(tid)
        if hecha:
            db.actualizar_tarea(tid, hecha=1, completada_en=(ahora - timedelta(days=1)).isoformat(timespec="seconds"))
    # "Hoy", pasos, fechas límite y repetición para ver cómo se ven.
    hoy, ayer = ahora.date(), (ahora - timedelta(days=1)).date()
    _, articulo, exposicion, examen = ids
    db.actualizar_tarea(articulo, hoy=hoy.isoformat(), tomates=1)
    pasos = [db.agregar_paso(articulo, p) for p in ("Abrir el PDF y leer el resumen", "Leer secciones 1 y 2", "Anotar 3 ideas clave")]
    db.actualizar_paso(pasos[0], hecho=1)
    db.actualizar_tarea(exposicion, hoy=ayer.isoformat(), fecha_limite=(hoy + timedelta(days=5)).isoformat())
    db.actualizar_tarea(examen, fecha_limite=(hoy + timedelta(days=1)).isoformat())
    personal = db.crear_lista("Personal", ahora - timedelta(days=5))
    guitarra = db.agregar_tarea(personal, "Practicar guitarra", 25, ahora - timedelta(days=2))
    db.actualizar_tarea(guitarra, repetir="diario", hoy=hoy.isoformat())
    # Hábitos con historia: uno fuerte, uno semanal, uno de cantidad y uno automático.
    base = {"frecuencia": "diario", "dias": "", "veces": 3, "tipo": "si_no", "meta": 1, "unidad": "", "auto": ""}
    leer = db.crear_habito({**base, "nombre": "Leer 10 páginas", "icono": "📖", "tipo": "cantidad", "meta": 10, "unidad": "páginas"}, ahora - timedelta(days=60))
    correr = db.crear_habito({**base, "nombre": "Correr", "icono": "🏃", "frecuencia": "dias", "dias": "0,2,4"}, ahora - timedelta(days=40))
    guit = db.crear_habito({**base, "nombre": "Practicar guitarra", "icono": "🎸", "frecuencia": "semana", "veces": 3}, ahora - timedelta(days=50))
    db.crear_habito({**base, "nombre": "Estudiar 30 min", "icono": "📚", "tipo": "cantidad", "meta": 30, "unidad": "min", "auto": "minutos"}, ahora - timedelta(days=30))
    agua = db.crear_habito({**base, "nombre": "Beber agua", "icono": "💧", "tipo": "cantidad", "meta": 8, "unidad": "vasos"}, ahora - timedelta(days=20))
    for n in range(1, 61):
        dia = (ahora - timedelta(days=n)).date()
        if rng.random() < 0.85 or n < 6:
            db.marcar_habito(leer, dia.isoformat(), float(rng.choice([10, 10, 12, 15, 6])), False)
        if n <= 40 and dia.weekday() in (0, 2, 4) and rng.random() < 0.7:
            db.marcar_habito(correr, dia.isoformat(), 1.0, False)
        if n <= 50 and rng.random() < 0.45:
            db.marcar_habito(guit, dia.isoformat(), 1.0, False)
        if n <= 20:
            db.marcar_habito(agua, dia.isoformat(), float(rng.randint(4, 9)), False)
    db.marcar_habito(agua, hoy.isoformat(), 3.0, False)
    db.marcar_habito(leer, (ahora - timedelta(days=9)).date().isoformat(), 0.0, True)
    # Metas dentro de las listas y tiempo dedicado a cada pendiente (como si vinieran de sesiones).
    def dia(n):
        return (ahora + timedelta(days=n)).date().isoformat()
    db.editar_meta_lista(escuela, {"meta": "semana", "meta_horas": 5, "meta_desde": dia(-30)})
    juego = db.crear_lista("Videojuego", ahora - timedelta(days=14))
    db.editar_meta_lista(juego, {"meta": "todo", "meta_fecha": dia(16), "meta_desde": dia(-14)})
    ideas = db.agregar_tarea(juego, "Diseñar el primer nivel", 50, ahora - timedelta(days=14))
    sprites = db.agregar_tarea(juego, "Dibujar sprites del personaje", 50, ahora - timedelta(days=14))
    db.agregar_tarea(juego, "Programar el salto", 25, ahora - timedelta(days=10))
    db.actualizar_tarea(ideas, hecha=1, completada_en=(ahora - timedelta(days=6)).isoformat(timespec="seconds"))
    for n, tarea_id, minutos in [
        (13, ideas, 50), (11, ideas, 75), (9, ideas, 40), (7, sprites, 60), (5, sprites, 50), (3, sprites, 90), (1, sprites, 45),
        (4, ids[1], 30), (2, ids[2], 50), (8, ids[0], 150), (6, ids[1], 100), (10, ids[1], 160), (12, ids[2], 150), (1, ids[0], 55), (3, ids[0], 40), (2, guitarra, 25), (1, guitarra, 25),
    ]:
        db.sumar_sesion_a_tarea(tarea_id, minutos, False, ahora - timedelta(days=n))
    # Pendientes terminados en las últimas semanas (para la gráfica de Métricas).
    for n in (1, 2, 4, 6, 8, 9, 12, 15, 16, 19, 23, 26, 30, 33, 40, 44):
        momento = (ahora - timedelta(days=n)).isoformat(timespec="seconds")
        db._ejecutar("INSERT OR IGNORE INTO hitos (clave, tipo, momento) VALUES (?, 'tarea', ?)", (f"demo:{n}", momento))
    # Mascota: temas de colores y dos cosméticos puestos (todo es solo visual).
    for dias, motivo, articulo, precio in [
        (8, "compra:temas_mascota", "temas_mascota", 150),
        (6, "compra:cosmetico:gorro", "cosmetico:gorro", 80),
        (6, "compra:cosmetico:bufanda", "cosmetico:bufanda", 70),
    ]:
        db.agregar_movimiento(ahora - timedelta(days=dias), -precio, 0, motivo)
        db.agregar_articulo(articulo, ahora - timedelta(days=dias), None)
    db.guardar_ajuste("mascota", json.dumps({"elegida": "foco", "puesto": {"cabeza": "gorro", "cuello": "bufanda"}}))
    # En la demo el experimento ya va en el sistema completo.
    db.guardar_ajuste("ajustes", json.dumps({"modo": "completo"}))
    return True
