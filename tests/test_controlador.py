import random
from datetime import datetime, timedelta

import pytest

from enfocate.config import cargar
from enfocate.db.base import BaseDatos
from enfocate.servicio.controlador import Controlador, ErrorJuego


class Reloj:
    """Reloj falso: el tiempo solo avanza cuando la prueba lo dice."""

    def __init__(self):
        self.t = 1000.0
        self.dia = datetime(2026, 12, 12, 10, 0, 0)

    def __call__(self):
        return self.t

    def ahora(self):
        return self.dia + timedelta(seconds=self.t - 1000)


def crear(modo="completo", limite=(3, 3), carpeta=None, db=None, reloj=None, oferta=0):
    reglas = cargar("reglas")
    reglas["modo_experimento"]["modo"] = modo
    reglas["limite_secreto"] = {"tipo": "uniforme", "min": limite[0], "max": limite[1]}
    reloj = reloj or Reloj()
    economia = cargar("economia")
    economia["oferta_del_dia"]["descuento"] = oferta  # sin oferta, los precios de las pruebas no cambian
    c = Controlador(reglas, economia, db or BaseDatos(":memory:"), carpeta,
                    rng=random.Random(1), reloj=reloj, ahora_dt=reloj.ahora)
    return c, reloj


def avanzar(c, reloj, segundos, activas=frozenset(), paso=1.0):
    fin = reloj.t + segundos
    while reloj.t < fin:
        reloj.t += paso
        c.tick(set(activas))


def dar_monedas(c, cantidad, xp=None):
    c.db.agregar_movimiento(datetime(2026, 12, 1), cantidad, cantidad if xp is None else xp, "prueba")


def tipos(c):
    return [e["tipo"] for e in c.eventos_desde(0)]


# --- sesión y monedas -----------------------------------------------------------

def test_sesion_completa_de_50_min_da_monedas_del_ejemplo():
    c, reloj = crear()
    c.iniciar("3 ejercicios", 50)
    avanzar(c, reloj, 50 * 60, paso=5)
    assert c.fase == "por_cerrar"
    resumen = c.cerrar(mision_cumplida=True)
    tiempo = dict((d["motivo"], d["monedas"]) for d in resumen["desglose"])["tiempo"]
    assert tiempo == 67  # 15 + 12.5 + 22.5 + 17.5 = 67.5, redondeado hacia abajo
    assert {"bono_mision", "bono_duracion", "bono_limpia"} <= {d["motivo"] for d in resumen["desglose"]}
    assert c.db.saldo() == resumen["monedas"] == c.db.xp_total()
    assert c.fase == "inicio"


def test_el_tiempo_distraido_no_da_monedas():
    c, reloj = crear(limite=(5, 5))
    c.iniciar("x", 30)
    avanzar(c, reloj, 4, {"celular_en_mano"})  # menos de 5 s: no hay strike
    avanzar(c, reloj, 60)
    estado = c.estado_publico()
    assert estado["segundos_enfocados"] == 60
    assert estado["monedas_sesion"] == 1


def test_strike_baja_combo_y_apaga_potenciador():
    c, reloj = crear(limite=(5, 5))
    dar_monedas(c, 500)
    c.iniciar("x", 60)
    avanzar(c, reloj, 26 * 60, paso=5)
    assert c.estado_publico()["multiplicador"] == 1.5
    c.comprar("potenciador")
    assert c.estado_publico()["multiplicador"] == 3.0
    avanzar(c, reloj, 6, {"celular_en_mano"})
    estado = c.estado_publico()
    assert "strike" in tipos(c)
    assert estado["multiplicador"] == 1.25 and estado["potenciador_restante_s"] == 0


def test_escudo_absorbe_el_strike():
    c, reloj = crear()
    dar_monedas(c, 1000)  # nivel 4: escudo desbloqueado
    c.iniciar("x", 30)
    c.comprar("escudo")
    with pytest.raises(ErrorJuego):
        c.comprar("escudo")
    avanzar(c, reloj, 6, {"celular_en_mano"})
    assert "escudo_absorbio" in tipos(c) and "strike" not in tipos(c)
    assert c.sesion.strikes == 0


def test_screamer_al_llegar_al_limite_con_video_y_aviso_a_la_ventana(tmp_path):
    (tmp_path / "susto.mp4").write_bytes(b"x")
    c, reloj = crear(limite=(1, 1), carpeta=tmp_path)
    llamadas = []
    c.al_screamer = lambda: llamadas.append(1)
    c.iniciar("x", 30)
    avanzar(c, reloj, 6, {"celular_en_mano"})
    screamer = [e for e in c.eventos_desde(0) if e["tipo"] == "screamer"][0]
    assert screamer["video"] == "/media/susto.mp4" and screamer["volumen"] == 0.8
    assert llamadas == [1]


def test_estado_publico_no_revela_secretos():
    c, reloj = crear()
    c.iniciar("x", 30)
    avanzar(c, reloj, 6, {"celular_en_mano"})
    texto = str(c.estado_publico())
    assert "limite" not in texto and "contador" not in texto


# --- terminar, abandonar, pausas -------------------------------------------------

def test_terminar_antes_de_10_min_pide_confirmacion_y_pierde_monedas():
    c, reloj = crear()
    c.iniciar("x", 30)
    avanzar(c, reloj, 5 * 60, paso=5)
    with pytest.raises(ErrorJuego):
        c.terminar()
    resumen = c.terminar(forzar=True)
    assert resumen["resultado"] == "abandonada" and resumen["monedas"] == 0
    assert c.db.saldo() == 0


def test_terminar_despues_de_10_min_conserva_tiempo_sin_bonos():
    c, reloj = crear()
    c.iniciar("x", 30)
    avanzar(c, reloj, 12 * 60, paso=5)
    c.terminar()
    assert c.fase == "por_cerrar"
    resumen = c.cerrar(mision_cumplida=True)
    assert [d["motivo"] for d in resumen["desglose"]] == ["tiempo"]
    assert resumen["monedas"] == 12


def test_el_tiempo_no_corre_mientras_decides_la_mision():
    c, reloj = crear()
    c.iniciar("x", 1)
    avanzar(c, reloj, 70)
    assert c.fase == "por_cerrar"
    reloj.t += 600
    assert c.cerrar(True)["segundos_activos"] <= 61


def test_cerrar_el_programa_a_media_sesion_pierde_las_monedas():
    c, reloj = crear()
    c.iniciar("x", 30)
    avanzar(c, reloj, 20 * 60, paso=5)
    c.abandonar_por_salida()
    assert c.db.historial()[0]["resultado"] == "abandonada"
    assert c.db.saldo() == 0


def test_pausas_limitadas_y_se_acaban_solas():
    c, reloj = crear()
    c.iniciar("x", 30)
    c.pausar()
    avanzar(c, reloj, 5 * 60 + 1)
    assert c.fase == "activa"  # la pausa de 5 min terminó sola
    c.pausar()
    c.reanudar()
    with pytest.raises(ErrorJuego):
        c.pausar()  # solo 2 por sesión


def test_pausa_extra_alarga_la_pausa():
    c, reloj = crear()
    dar_monedas(c, 200)
    c.iniciar("x", 30)
    c.pausar()
    c.comprar("pausa_extra")
    avanzar(c, reloj, 6 * 60)
    assert c.fase == "pausada"
    avanzar(c, reloj, 4 * 60 + 1)
    assert c.fase == "activa"


# --- línea base ------------------------------------------------------------------

def test_linea_base_registra_en_silencio():
    c, reloj = crear(modo="linea_base", limite=(1, 1))
    c.iniciar("x", 30)
    avanzar(c, reloj, 6, {"celular_en_mano"})
    assert "strike" not in tipos(c) and "screamer" not in tipos(c)
    assert c.estado_publico()["distracciones"] == []
    tipos_db = [e["tipo"] for e in c.db.eventos()]
    assert "strike" in tipos_db and "screamer_silenciado" in tipos_db
    avanzar(c, reloj, 30 * 60, paso=5)
    assert c.cerrar(True)["monedas"] == 0


# --- tienda ----------------------------------------------------------------------

def test_tienda_respeta_nivel_saldo_y_limites():
    c, reloj = crear()
    c.iniciar("x", 30)
    with pytest.raises(ErrorJuego, match="nivel"):
        c.comprar("radar")  # nivel 0
    dar_monedas(c, 100)  # nivel 1, 100 monedas
    assert c.comprar("radar")["strikes"] == 0
    with pytest.raises(ErrorJuego, match="sesión"):
        c.comprar("radar")  # 1 por sesión
    assert c.db.saldo() == 70


def test_skin_permanente():
    c, _ = crear()
    dar_monedas(c, 1000)
    c.comprar("skin")
    with pytest.raises(ErrorJuego, match="tuyo"):
        c.comprar("skin")
    with pytest.raises(ErrorJuego, match="sesión"):
        c.comprar("escudo")  # solo durante una sesión
    assert c.db.saldo() == 1000 - 300
    assert c.perfil()["skin"] is True


def test_congeladores_empiezan_con_espacio_para_uno_y_se_mejoran():
    c, _ = crear()
    dar_monedas(c, 1000, xp=2000)  # nivel 5
    with pytest.raises(ErrorJuego, match="Primero"):
        c.mejorar("congelador_racha")
    c.comprar("congelador_racha")
    with pytest.raises(ErrorJuego, match="1 guardado"):
        c.comprar("congelador_racha")
    saldo = c.db.saldo()
    assert c.mejorar("congelador_racha")["nivel"] == 1
    assert c.db.saldo() == saldo - 80
    c.comprar("congelador_racha")
    with pytest.raises(ErrorJuego, match="2 guardados"):
        c.comprar("congelador_racha")
    c.mejorar("congelador_racha")
    c.comprar("congelador_racha")
    with pytest.raises(ErrorJuego, match="máximo"):
        c.mejorar("congelador_racha")
    articulo = {a["id"]: a for a in c.perfil()["tienda"]}["congelador_racha"]
    assert articulo["capacidad"] == 3 and articulo["guardados"] == 3 and articulo["siguiente_mejora"] is None


def test_mejora_pide_nivel():
    c, _ = crear()
    dar_monedas(c, 1000, xp=100)  # nivel 1
    c.comprar("tienda_personalizada")
    c.mejorar("tienda_personalizada")  # la primera pide nivel 1
    with pytest.raises(ErrorJuego, match="nivel 3"):
        c.mejorar("tienda_personalizada")


def test_paleta_nivel_2_desbloquea_colores_libres():
    c, _ = crear()
    dar_monedas(c, 1000, xp=100)
    with pytest.raises(ErrorJuego, match="Primero"):
        c.mejorar("skin")
    dar_monedas(c, 0, xp=5000)
    c.comprar("skin")
    assert c.perfil()["colores_libres"] is False
    c.mejorar("skin")
    assert c.perfil()["colores_libres"] is True


def test_oferta_del_dia_baja_un_precio_y_cambia_cada_dia():
    c, reloj = crear(oferta=0.2)
    tienda = c.perfil()["tienda"]
    ofertas = [a for a in tienda if a["oferta"]]
    assert len(ofertas) == 1
    a = ofertas[0]
    assert a["precio"] == round(a["precio_original"] * 0.8)
    vistas = set()
    for _ in range(20):
        reloj.dia += timedelta(days=1)
        vistas.add(next(x["id"] for x in c.perfil()["tienda"] if x["oferta"]))
    assert len(vistas) > 1


def test_perfil_explica_por_que_no_se_puede_comprar():
    c, _ = crear()
    tienda = {a["id"]: a for a in c.perfil()["tienda"]}
    assert tienda["escudo"]["motivo"] == "Se desbloquea en nivel 3"
    assert tienda["escudo"]["disponible"] is False


# --- racha y jefe semanal --------------------------------------------------------

def sesion_de(c, reloj, minutos=30):
    c.iniciar("x", minutos)
    avanzar(c, reloj, minutos * 60, paso=10)
    return c.cerrar(mision_cumplida=False)


def test_racha_da_bono_y_el_congelador_salva_un_dia():
    db = BaseDatos(":memory:")
    c, reloj = crear(db=db)
    sesion_de(c, reloj)  # 12 dic
    reloj.dia += timedelta(days=1)
    r2 = sesion_de(c, reloj)  # 13 dic
    assert r2["racha"] == 2 and any(d["motivo"] == "bono_racha" for d in r2["desglose"])
    dar_monedas(c, 200)
    c.comprar("congelador_racha")
    reloj.dia += timedelta(days=2)  # se salta el 14
    r3 = sesion_de(c, reloj)  # 15 dic
    assert r3["dias_congelados"] == ["2026-12-14"]
    assert r3["racha"] == 4


def test_jefe_semanal_paga_segun_dificultad_y_una_vez():
    c, reloj = crear()
    c.economia["jefe_semanal"]["dificultades"][0].update(horas=0.5, monedas=60)
    c.fijar_jefe_semanal("facil")
    r1 = sesion_de(c, reloj, minutos=31)
    assert {d["motivo"]: d["monedas"] for d in r1["desglose"]}["jefe_semanal"] == 60
    r2 = sesion_de(c, reloj, minutos=20)
    assert not any(d["motivo"] == "jefe_semanal" for d in r2["desglose"])
    with pytest.raises(ErrorJuego):
        c.fijar_jefe_semanal("dificil")  # ya lo derrotaste esta semana


def test_jefe_semanal_no_se_baja_en_la_misma_semana():
    c, reloj = crear()
    assert c.jefe_semanal()["dificultad"] is None
    c.fijar_jefe_semanal("normal")
    c.fijar_jefe_semanal("dificil")  # subir sí
    with pytest.raises(ErrorJuego):
        c.fijar_jefe_semanal("facil")
    with pytest.raises(ErrorJuego):
        c.fijar_jefe_semanal("imposible")
    jefe = c.jefe_semanal()
    assert jefe["dificultad"] == "dificil" and jefe["horas"] == 10 and jefe["monedas"] == 250
    reloj.dia += timedelta(days=7)  # semana nueva: ya se puede bajar
    c.fijar_jefe_semanal("facil")
    assert c.jefe_semanal()["horas"] == 3


def test_dificultades_del_jefe_pagan_mas_por_hora():
    c, _ = crear()
    opciones = c.jefe_semanal()["opciones"]
    assert opciones[0]["horas"] >= 3  # hay un mínimo de horas
    por_hora = [o["monedas"] / o["horas"] for o in opciones]
    assert por_hora == sorted(por_hora) and [o["horas"] for o in opciones] == sorted(o["horas"] for o in opciones)


def test_falso_positivo_queda_registrado():
    c, reloj = crear(limite=(5, 5))
    c.iniciar("x", 30)
    with pytest.raises(ErrorJuego):
        c.marcar_falso_positivo()
    avanzar(c, reloj, 6, {"celular_en_mano"})
    c.marcar_falso_positivo()
    assert [e for e in c.db.eventos() if e["tipo"] == "falso_positivo"][0]["motivo"] == "celular_en_mano"
    avanzar(c, reloj, 30 * 60, paso=10)
    c.cerrar(True)
    assert c.metricas()[0]["falsos_positivos"] == 1


def test_tienda_personalizada():
    c, _ = crear()
    dar_monedas(c, 1000)
    with pytest.raises(ErrorJuego, match="Tienda personalizada"):
        c.crear_recompensa({"nombre": "Pizza", "precio": 50})
    assert c.recompensas()["abierta"] is False
    c.comprar("tienda_personalizada")
    assert c.perfil()["tienda_personalizada"] is True
    r = c.crear_recompensa({"nombre": "Pizza", "icono": "🍕", "precio": 200, "limite": 1, "periodo": "semana"})
    pizza = r["recompensas"][0]
    assert pizza["disponible"] and pizza["usadas"] == 0
    with pytest.raises(ErrorJuego, match="nombre"):
        c.crear_recompensa({"nombre": "  ", "precio": 5})
    with pytest.raises(ErrorJuego, match="imagen"):
        c.crear_recompensa({"nombre": "x", "precio": 5, "imagen": "javascript:alert(1)"})
    with pytest.raises(ErrorJuego, match="mínimo"):
        c.crear_recompensa({"nombre": "Gratis", "precio": 1})
    saldo = c.db.saldo()
    c.canjear_recompensa(pizza["id"])
    assert c.db.saldo() == saldo - 200
    with pytest.raises(ErrorJuego, match="esta semana"):
        c.canjear_recompensa(pizza["id"])  # límite 1 por semana
    # Subir el precio es gratis; bajarlo cuesta la diferencia y pone candado.
    saldo = c.db.saldo()
    c.editar_recompensa(pizza["id"], {"precio": 250, "nombre": "Pizza grande"})
    assert c.db.saldo() == saldo
    assert c.costo_cambio(pizza["id"], {"precio": 150})["costo"] == 100
    c.editar_recompensa(pizza["id"], {"precio": 150})
    assert c.db.saldo() == saldo - 100
    with pytest.raises(ErrorJuego, match="Candado"):
        c.editar_recompensa(pizza["id"], {"limite": None, "periodo": None})
    c.editar_recompensa(pizza["id"], {"precio": 160, "descripcion": "ok"})  # más caro: sí se puede
    with pytest.raises(ErrorJuego, match="espacio para 1"):
        c.crear_recompensa({"nombre": "Café", "precio": 40})
    c.mejorar("tienda_personalizada")
    assert c.recompensas()["espacio"] == 3
    cafe = c.crear_recompensa({"nombre": "Café", "precio": 40})["recompensas"][-1]
    c.iniciar("x", 30)
    with pytest.raises(ErrorJuego, match="sesión"):
        c.canjear_recompensa(cafe["id"])
    c.borrar_recompensa(pizza["id"])
    assert [r["nombre"] for r in c.recompensas()["recompensas"]] == ["Café"]
