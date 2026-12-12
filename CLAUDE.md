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

1. Estructura del repo (hecho)
2. Cámara y detección del celular con YOLO (hecho)
3. Motor de strikes con pruebas (sin cámara, con eventos falsos) (hecho)
4. Ventana activa, procesos e inactividad (hecho, falta probar en Windows)
5. SQLite y modo registro (línea base)
6. FastAPI con WebSocket e interfaz React mínima
7. Screamer a pantalla completa con tope de volumen
8. Economía y tienda
9. Extras: mirada, modo cuaderno, Arduino

## Estado del código

- Hay una versión de prueba completa en consola: `python -m enfocate.app_consola` (cámara + PC + motor + screamer con el reproductor del sistema). La interfaz React, SQLite, la economía y el screamer a pantalla completa siguen pendientes.
- `depuracion.mostrar_datos_secretos` en `config/reglas.json` muestra el contador y el límite secretos en la terminal. Debe ir en `false` durante el experimento y nunca llegar a React.

## Comandos

En Windows (PowerShell), desde la carpeta del repo:

```
.venv\Scripts\activate
python -m pytest tests
```

En macOS o Linux: `source .venv/bin/activate`.
