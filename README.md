# Enfócate

Aplicación de escritorio para estudiar con ayuda de una IA: detecta con la cámara y la actividad de la computadora si te distraes, acumula strikes secretos y, al llegar a un límite que no conoces, lanza un screamer. Estudiar también da monedas, XP, niveles y rachas para canjear en una tienda.

Funciona en Windows, macOS y Linux.

## Cómo está armado

- **Python (`backend/`)** es el cerebro y la única fuente de verdad: detectores, motor de sesión y strikes, economía y base de datos SQLite.
- **React (`frontend/`)** es la cara: temporizador, misión, tienda, historial, páginas y juegos prohibidos (editables en la pestaña "Prohibidos") y reproducción del screamer.
- Se comunican por un WebSocket en tu propia computadora. El contador y el límite secretos nunca salen de Python.
- La ventana de escritorio se abrirá con pywebview, para que el screamer pueda aparecer encima de todo.

## Carpetas

```
backend/enfocate/
  detector/   cámara (OpenCV, YOLO, MediaPipe) y PC (ventana activa, procesos, inactividad)
  motor/      estados de la sesión, strikes, enfriamiento y screamer
  economia/   monedas, XP, niveles, racha y tienda
  db/         SQLite
  api/        FastAPI y WebSocket
config/
  economia.json   combo, bonos, racha, niveles y tienda
  reglas.json     tiempos para contar una distracción, enfriamiento y screamer
frontend/     React con Vite (pendiente)
media/        screamers (fuera de git)
tests/        pruebas con pytest
```

Todos los valores del juego viven en `config/` para ajustarlos durante el experimento sin tocar código.

## Instalar (una vez)

Necesitas Python 3.11 o más reciente y [Node.js](https://nodejs.org/) (LTS). Desde la carpeta del proyecto:

```
python -m venv .venv
.venv\Scripts\activate          # en macOS o Linux: source .venv/bin/activate
pip install -r backend/requirements.txt
cd frontend
npm install
npm run build
cd ..
```

## Usar la app

```
cd backend
python -m enfocate.app               # con cámara y PC reales
python -m enfocate.app --simulado    # sin cámara: botones para simular distracciones
python -m enfocate.app --navegador   # en tu navegador en vez de una ventana propia
```

- La base de datos vive en `~/.enfocate/enfocate.db` (el modo simulado usa `enfocate_simulado.db`, aparte).
- Pon tus screamers (mp4, webm, mkv, mov o avi) en `media/screamers/`. Sin videos, el screamer es un destello rojo con sonido.
- `depuracion.mostrar_datos_secretos` en `config/reglas.json` muestra en la terminal el contador y el límite secretos. Ponlo en `false` durante el experimento.
- `modo_experimento.modo` en `config/reglas.json`: `linea_base` para los días 1 a 3 (registra en silencio, sin monedas ni screamers) y `completo` para los días 4 a 10.

## Correr las pruebas

Desde la carpeta del proyecto:

```
python -m pytest tests
```

## Herramientas de prueba sueltas

```
cd backend
python -m enfocate.detector.prueba_camara   # solo la cámara y el celular
python -m enfocate.detector.prueba_pc       # solo la ventana activa y programas
python -m enfocate.motor.simulacion         # el motor de strikes sin cámara
python -m enfocate.app_consola              # versión de consola sin interfaz
```

## Plan

1. Estructura del repo (hecho)
2. Cámara y detección del celular con YOLO (hecho)
3. Motor de strikes con pruebas (hecho)
4. Ventana activa, procesos e inactividad (hecho)
5. SQLite y modo línea base (hecho)
6. FastAPI con WebSocket e interfaz React (hecho)
7. Screamer a pantalla completa con tope de volumen (hecho)
8. Economía y tienda (hecho)
9. Extras: mirada, modo cuaderno, Arduino (pendiente)
