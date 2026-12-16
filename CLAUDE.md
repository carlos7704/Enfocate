# CLAUDE.md

Guía para Claude cuando trabaje en este repositorio.

## Sobre el usuario

- Carlos escribe en español: responde siempre en español.
- Es principiante en GitHub y en programación de este tipo de proyectos. Explica cada paso en lenguaje sencillo (qué hace un comando, por qué se hace), poco a poco y con buenas prácticas.
- **Pregunta antes de hacer cambios** (crear o editar archivos, commits, push). Propón primero y espera su aprobación.
- Prefiere trabajar directo en la rama `main`, sin ramas extra, por ahora.
- Usa Windows (PowerShell en VS Code), pero el código debe funcionar en Windows, macOS y Linux.

## El proyecto

Enfócate es una app de escritorio para estudiar. Una IA detecta con la cámara y la actividad de la computadora si Carlos se distrae, acumula strikes secretos y, al llegar a un límite que él no conoce, lanza un screamer. Estudiar da monedas, XP, niveles y rachas que se canjean en una tienda. Habrá un experimento de 10 días (días 1 a 3 de línea base, solo registro) y un video de YouTube.

## Arquitectura

- **Python (`backend/enfocate/`)** es la única fuente de verdad: detectores (OpenCV, YOLO, MediaPipe, PyWinCtl, psutil, pynput), motor de sesión y strikes, economía y SQLite.
- **React (`frontend/`)** solo muestra la interfaz y reproduce el screamer. Se comunica con Python por WebSocket (FastAPI) en localhost.
- El contador y el límite de strikes secretos **nunca** se envían a React (solo cuando se compra un radar).
- La ventana de escritorio se abrirá con pywebview para que el screamer aparezca encima de todo.
- SQLite vive en la carpeta del usuario, fuera del repo. Las monedas se guardan como movimientos (ledger), no como un saldo.
- Lo que sea exclusivo de un sistema operativo va detrás de un módulo propio.

## Gamificación aprobada

Los valores viven en `config/economia.json` y `config/reglas.json`. No los escribas fijos en el código.

- XP (nunca baja, sube niveles: 50 × n × (n + 1)) separada de monedas (se gastan). 1 moneda = 1 XP.
- 1 moneda por minuto enfocado. Combo: x1 (0 min), x1.25 (15), x1.5 (25), x1.75 (40). Un strike baja un escalón; un screamer reinicia a x1; las pausas lo congelan.
- Un strike nunca quita monedas ya ganadas.
- El escudo absorbe un strike, **no** un screamer. Ningún artículo de la tienda apaga el screamer.
- Terminar antes (después de 10 min) conserva monedas por tiempo sin bonos; cerrar el programa a media sesión pierde las monedas de esa sesión.

## Plan de pasos

Pasos 1 a 8 hechos (estructura, cámara, motor de strikes, PC, SQLite, servidor + React, screamer, economía y tienda). Pendiente el paso 9: mirada con MediaPipe, modo cuaderno y Arduino.

## Estado del código

- App completa: `python -m enfocate.app` (desde `backend`). `--simulado` usa botones en vez de cámara (la PC sí se vigila de verdad). `--demo` es simulado con un mes de datos falsos en `enfocate_demo.db`, rehecha en cada arranque (sembrados por `enfocate/demo.py`, nunca toca la DB real). La interfaz se compila con `npm run build` en `frontend`.
- `servicio/controlador.py` es el único dueño del estado del juego; `api/servidor.py` lo expone a React; `app.py` lo arranca todo.
- Ajustes editables desde la app (umbrales, modo del experimento, datos secretos, volumen del screamer) se guardan en la DB (ajuste `ajustes`) y se aplican encima de `config/reglas.json` en `Controlador._aplicar_ajustes`.
- Listas de pendientes (tablas `listas_tareas`, `tareas` y `pasos_tarea`): ▶ inicia una sesión con la tarea como misión y, si la cumple, se tacha sola. Cada pendiente tiene pasos pequeños (la sesión muestra el paso actual, `estado.pasos`), fecha límite, repetir (`diario`, `laborables`, `semanal`; `Controlador._renovar_repetidas` la vuelve a poner pendiente y en Hoy) y tomates hechos vs. estimados. "Hoy" (columna `hoy` = fecha) junta pendientes de cualquier lista, se vacía sola al día siguiente y sugiere lo que quedó pendiente o vence pronto (`_sugerencia`); En Estudiar (`PendientesCompacto`) los pasos se despliegan al pasar el mouse (`.tarea-caja`; se apaga en Ajustes → Pomodoro → Tareas, localStorage `desplegar_pasos`) o con clic en ☰. Al agregar, el engrane abre esas opciones (Para hoy, fecha, repetir, pasos). "Empezar ya" toma primero lo de Hoy (`ordenarPorUrgencia` en `arranque.js`).
- Estética "mesa de cartas" (inspirada en Balatro, diseño propio): fondo WebGL de corrientes de pintura que fluyen (`Fondo.jsx`, colores por escena), paneles con contorno oscuro, letra pixel Jersey 10 (`--pixel`) en títulos, botones y números, Nunito para textos largos. Elementos con clase `carta` se mecen, se inclinan hacia el mouse y brillan (`cartas.js`); `repartida` los reparte al entrar; `Ondula.jsx` hace texto en ola; `Contador` da un golpe al subir. De la skill taste-skill se tomaron solo los tiempos de movimiento, la entrada única por pantalla y el respeto a movimiento reducido. El CRT suave viene encendido y se apaga en Ajustes.
- Cambios de pantalla SIN View Transitions ni fundidos (parpadeaban en WebView2): `conTransicion` cambia al instante y las entradas animan solo `transform`, nunca `opacity` desde 0. Los botones y cartas no se mueven a sí mismos al pasar el mouse (parpadean en el borde); no animar márgenes. Sonidos suaves (seno/triángulo con filtro y compresor) en `sonido.js`; sliders, selects, ventanas y avisos suenan solos desde `efectos.js`. De la skill impeccable se tomaron esas reglas de movimiento.
- Para abrir con doble clic: `Iniciar Enfocate.bat` (Windows) e `iniciar_enfocate.sh` (macOS/Linux). El .bat hace `git pull --ff-only` (descarta antes `frontend/package-lock.json`), crea los iconos del escritorio si faltan, reinstala pip/npm solo si cambió `requirements.txt` o `package.json`, compila y abre. Carlos solo da doble clic al icono del escritorio.
- Ventana: abre en pantalla completa (ajuste `pantalla_completa`, F11 alterna vía `/api/ventana/pantalla-completa`; `Ventana` en `app.py` lleva la cuenta para que el screamer no la quite). Cuando empieza una distracción en una sesión activa (modo completo), el Controlador llama `al_detectar` y Python manda una notificación del sistema (`sistema/notificaciones.py`: toast de PowerShell en Windows, osascript en macOS, notify-send en Linux), sin revelar strikes; una por motivo cada `segundos_entre_avisos`; se apaga con el ajuste `avisar_al_detectar`. El ajuste `usar_camara` (Ajustes → Experimento) hace que `FuenteReal` solo vigile la PC.
- `depuracion.mostrar_datos_secretos` en `config/reglas.json` muestra el contador y el límite secretos en la terminal. Debe ir en `false` durante el experimento y nunca llegar a React.
- Commits con autor `carlos7704 <210426814+carlos7704@users.noreply.github.com>` para que cuenten como contribuciones de Carlos.

## Comandos

En Windows (PowerShell), desde la carpeta del repo:

```
.venv\Scripts\activate
python -m pytest tests
cd frontend; npm run build; cd ..
cd backend; python -m enfocate.app --simulado
```

En macOS o Linux: `source .venv/bin/activate`.
- Arranque con poca fricción (`frontend/src/arranque.js`): "Iniciar" (primera opción del menú, Enter) entra a la pantalla con la barra lateral de opciones a la izquierda; "Empezar ya" (segunda opción) abre el arranque rápido con el primer pendiente o la última misión; el resumen tiene "Otra ronda"; Inicio recuerda los minutos. Paletas de colores en `frontend/src/temas.js` (artículo `skin` = "Paleta de colores", sección Colores en Ajustes; se guarda en localStorage).
- Pendientes dentro de la sesión: que se acabe el tiempo no tacha la tarea; `Cierre.jsx` pregunta «¿Terminaste la tarea?» (Sí, terminé / Me falta). Solo se tacha sola si todos sus pasos están hechos (ajuste `tachar_tareas_solas`, `Controlador._cierre_automatico`). «Terminé la tarea» (`/api/sesion/terminar-tarea`) la tacha sin acabar la sesión y abre «¿Qué sigue?» (`QueSigue.jsx`): otro pendiente en la misma sesión (`/api/sesion/cambiar-tarea`), estudio libre o terminar aquí; con un pendiente tachado, terminar antes conserva el bono de misión (`economia.json` → `terminar_antes.conserva_bono_mision_si_tachaste`; el bono se paga una vez por sesión). Al tachar el último paso en la sesión también se pregunta. ▶ retoma con lo que falta (`tomates_faltan`, `minutos_faltan`, mínimo `reglas.json` → `tareas.minutos_minimos_al_retomar`).
- Tienda personalizada: artículo `tienda_personalizada` (permanente) abre "Tu tienda" bajo la tienda del juego. Recompensas en la tabla `recompensas` (borrado lógico); cada canje es un movimiento `recompensa:<id>` y los límites por día/semana/mes se cuentan con esos movimientos. Solo se canjea fuera de sesión. UI en `frontend/src/vistas/TiendaPropia.jsx` (imagen reducida a 480 px webp en el navegador). "Empezar ya" abre `ArranqueRapido.jsx` (elegir pendiente o escribir misión).

- Tienda propia: crear recompensa cuesta 20, precio mínimo 30 (`economia.json` → `tienda_propia`). Subir precio o endurecer límite es gratis; bajar precio cuesta la diferencia y aflojar el límite cuesta 20, y ambos ponen un candado de 7 días (`precio_cambiado`).
- Mejoras por niveles (`mejoras` en cada artículo de `economia.json`): cada mejora comprada es un artículo `mejora:<id>` en el inventario. Congelador empieza guardando 1 (sube a 2 y 3), Tu tienda empieza con espacio para 1 recompensa (3, 5, 8). "Paleta de colores" nivel 1 = 7 paletas; nivel 2 = colores a tu gusto (`perfil.colores_libres`). Endpoint `/api/tienda/mejorar`.
- Oferta del día: un artículo al azar por fecha con `oferta_del_dia.descuento` (las pruebas la apagan en `crear()`). Lo de 100 monedas o más se compra manteniendo presionado.
- Ajustes en pestañas (Imagen, Sonido, Colores, Experimento, Detección). Los deslizadores de Imagen (CRT, fondo, cartas, partículas, sacudidas, tamaño del texto) viven en `frontend/src/apariencia.js` (localStorage `apariencia`) y se aplican con variables CSS.
- Modo Pomodoro (como Pomofocus): una sesión de N bloques (`iniciar(..., pomodoros=N)`; un pendiente convierte sus minutos en bloques). Fases extra `descanso` (no se vigila nada, sin strikes ni monedas, combo congelado) y `espera` (aguarda clic si no hay auto-inicio; tras `minutos_maximos_esperando` termina como "terminar antes"). Una pausa por bloque en Pomodoro (`pomodoro.pausas_por_bloque`; el bloque no avanza mientras dura); "Pausa extra" alarga la pausa o el descanso. Bono `tomate_limpio` por bloque sin strikes. Valores en `reglas.json` → `pomodoro`, editables en Ajustes → Pomodoro (también "tachar tareas solas" y "hechas al final"). Alarma (sonido, volumen, repetir) en `frontend/src/alarma.js` (localStorage). Normal/Pomodoro se elige en Empezar ya e Inicio (`modo_sesion` en localStorage). En el descanso la música abre el filtro y en el último minuto se vuelve a cerrar.
- Pantalla final (`Resumen.jsx`): primero el progreso (minutos enfocados vs. promedio de tus últimas 7 sesiones o récord, tomates limpios, mejor tramo sin distraerte, minutos de hoy, racha, lo que más te distrajo) y al final monedas y XP, en dos columnas que caben sin scroll; el desglose se abre encima con "Ver detalle". Datos calculados en `Controlador._progreso_sesion`.
- Jefe semanal por dificultad (`economia.json` → `jefe_semanal.dificultades`: Fácil 3 h/60, Normal 6 h/135, Difícil 10 h/250, Extremo 15 h/420). En la misma semana solo se puede subir la dificultad. Ajuste `jefe_semanal` en la DB; `Controlador.jefe_semanal()`.
- Métricas → "Tus patrones" (`Patrones.jsx`, `/api/metricas/patrones`, `Controlador.patrones()`): semana vs. la pasada, récords, mejor hora, mejor día de la semana, duración que mejor funciona, distractores y % de pomodoros limpios.
- «Tu screamer» (artículo `screamer_personalizado`, nivel 2, 120): nivel 1 = elegir estilo (`estilos` en `economia.json`: clásico, estática, ojos, alarma, glitch, al azar; dibujo en `Screamer.jsx` → `VistaEstilo`, sonidos en `frontend/src/screamerSonidos.js`), volumen (mismo ajuste `volumen_screamer`, mínimo 10 %) y vista previa. Mejora 1 (nivel 3, 150) = sonido propio; mejora 2 (nivel 5, 250) = video propio; si el video trae audio, se calla el sonido del estilo. Los archivos se guardan solo en local (`<db>_screamer/`, validados por extensión, firma y tamaño en `motor/screamer_propio.py`); config en el ajuste `screamer_propio` de la DB; solo se edita fuera de sesión. UI en `MiScreamer.jsx`.
- Idiomas (Español, English, 中文, हिन्दी, Français): el texto en español es la clave. En React se envuelve con `t('texto', {vars})` de `frontend/src/idioma.js`; las traducciones viven en `config/idiomas/<código>.json` (si falta una, sale en español). Python sigue mandando sus mensajes en español y `tServidor` los traduce (también con moldes `{n}`). El idioma se elige en Ajustes → Idioma, se guarda en localStorage y en la DB (`/api/idioma`, ajuste `idioma`) para que las notificaciones del sistema (`enfocate/idioma.py` → `tr`) salgan en ese idioma. Lo que escribe Carlos (misiones, pendientes, recompensas) no se traduce. `tests/test_idiomas.py` falla si un `t('…')` nuevo no tiene traducción en los 4 archivos.
- Logros con niveles (`economia.json` → `logros` con `metas` y `niveles_logros`: Bronce 5, Plata 15, Oro 40, Diamante 100 monedas). Un nivel ganado no se pierde (fechas en el ajuste `logros_fechas` con claves `<id>:<nivel>`; `antes` traduce los ids viejos). Cada nivel paga una vez (movimiento `logro:<id>:<nivel>`) y solo al cerrar una sesión completa (lo pendiente se cobra en la siguiente). Pendientes y pasos tachados se cuentan en la tabla `hitos` (una vez por día, aunque se marquen y desmarquen). Estadísticas en `Controlador._estadisticas` y `BaseDatos.estadisticas_logros`.
- Mascotas (pantalla "Mascota", `MiMascota.jsx`): pixel art 32 × 32 hecho con código en `frontend/src/mascotas/` (`pixel.js` dibuja y pone el contorno oscuro por capa). 5 mascotas (Foco gratis, Michi, Lechu, Gota, Bit) y 9 cosméticos en 3 ranuras (cabeza, ojos, cuello); capas en orden fijo. Cada mascota tiene puntos de anclaje (`anclas`: cabeza, ojos con `sep`, cuello); cada cosmético se dibuja una vez respecto a (16, 20) y se mueve al ancla, así le queda a todas. Solo visuales, sin bonos. Precios, niveles, rareza y temas en `economia.json` → `mascotas`; compras = movimientos `compra:mascota:<id>` / `compra:cosmetico:<id>` y artículos `mascota:<id>` / `cosmetico:<id>`; lo puesto, temas y colores propios en el ajuste `mascota` de la DB (`Controlador.mascota`, `comprar_mascota`, `vestir_mascota`; `/api/mascota`). Artículo `temas_mascota`: nivel 1 = temas de color por mascota (colores en `TEMAS` de `mascotas.js`), mejora = colores a tu gusto (cuerpo y detalles). La mascota elegida sale en la sesión con su atuendo (aún sin caras de ánimo).
- Frases de la mascota (pestaña «Frases» en `MiMascota.jsx`): espacios para frases propias que se compran uno por uno, cada uno más caro (`economia.json` → `mascotas.frases.precios_espacios`; artículo `frase_mascota`, movimiento `compra:frase:<n>`). Cada frase tiene un momento (`concentrado`, `preocupado`, `asustado`, `dormido`, `feliz` = los ánimos de la sesión) y se guarda en el ajuste `mascota` (`lista_frases`, `solo_mis_frases`). En la sesión `Mascota.jsx` → `frasesPara` las mezcla con las de fábrica o usa solo las tuyas. Endpoints `/api/mascota/frases/espacio` y `/api/mascota/frases`. El botón de comprar (mantener presionado) vive en `BotonCompra.jsx`.
- App más viva (2026-12-16): botones con resorte (`resorte.js`: los importantes se inclinan hacia el mouse levantando el lado del cursor, todos se aplastan y rebotan al clic), números que ruedan (`Rodillo.jsx`, lo usa `Contador` en enteros con golpe), pendiente que se tacha dibujando la raya y luego se encoge (`useMarcar` en Pendientes.jsx), mascota que mira el cursor, parpadea, mira el botón importante y fuera de sesión se duerme tras 12 s quieto (`mascotas/mirada.js`, `conCara` en mascotas.js), llama de racha viva en pixel art (`LlamaViva.jsx`, crece con los días y tiembla en peligro), fondo con `rapidez` por escena (más rápido al estudiar, casi quieto en el descanso) y gráficas que se trazan al verse (Graficas.jsx: la línea avanza como lápiz con curva suave de ida y vuelta y cada punto sale cuando la línea llega). El reloj de la sesión también rueda (`RodilloTexto` con `sentido="corto"` para que cuente hacia atrás).
