# Enfócate

Aplicación de escritorio para estudiar con ayuda de una IA: detecta con la cámara y la actividad de la computadora si te distraes, acumula strikes secretos y, al llegar a un límite que no conoces, lanza un screamer. Estudiar también da monedas, XP, niveles y rachas para canjear en una tienda.

Funciona en Windows, macOS y Linux.

## Cómo está armado

- **Python (`backend/`)** es el cerebro y la única fuente de verdad: detectores, motor de sesión y strikes, economía y base de datos SQLite.
- **React (`frontend/`)** es la cara: temporizador, misión, tienda, historial y reproducción del screamer.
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

## Correr las pruebas

Requiere Python 3.11 o más reciente.

```
python -m pytest tests
```

## Probar la cámara (paso 2)

Con el entorno virtual activado:

```
pip install opencv-python ultralytics
cd backend
python -m enfocate.detector.prueba_camara
```

Se abre una ventana con tu cámara. Al mostrar un celular aparece un recuadro verde; si sigue visible 5 segundos, se pone rojo (ahí contaría un strike). Presiona `q` para salir.

## Simular el motor de strikes (paso 3)

Sin cámara: simula 10 minutos de estudio con distracciones inventadas.

```
cd backend
python -m enfocate.motor.simulacion
python -m enfocate.motor.simulacion --semilla 7
```

## Probar la detección de PC (paso 4)

```
pip install pywinctl psutil pynput
cd backend
python -m enfocate.detector.prueba_pc
```

Muestra cada segundo la ventana activa y, con `depuracion.mostrar_datos_secretos` en `true` (config/reglas.json), los datos secretos del motor. Cámbialo a `false` durante el experimento.

## Versión de prueba completa (sin interfaz todavía)

```
pip install opencv-python ultralytics pywinctl psutil pynput
cd backend
python -m enfocate.app_consola
```

Pide una misión y los minutos, abre la cámara y junta todo: celular, cámara tapada, nadie frente a la cámara, programas y sitios prohibidos, strikes secretos y screamer. Teclas en la ventana: `p` pausa, `q` termina, `s` escudo, `r` radar (atajos de prueba). Al terminar muestra un resumen. Pon tus videos en `media/screamers/`.

## Plan

1. Estructura del repo (hecho)
2. Cámara y detección del celular con YOLO (hecho)
3. Motor de strikes con pruebas (hecho)
4. Ventana activa, procesos e inactividad (hecho, falta probar en Windows)
5. SQLite y modo registro (línea base de los días 1 a 3)
6. FastAPI con WebSocket e interfaz React mínima
7. Screamer a pantalla completa con tope de volumen
8. Economía y tienda
9. Extras: mirada, modo cuaderno, Arduino
