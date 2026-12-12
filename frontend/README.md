# Interfaz (React)

Interfaz de Enfócate hecha con React y Vite. No guarda lógica del juego: todo lo decide Python y llega por WebSocket. El contador y el límite secretos nunca llegan aquí.

## Compilar (una vez, y cada vez que cambie el código de la interfaz)

Necesitas [Node.js](https://nodejs.org/) (versión LTS).

```
npm install
npm run build
```

Eso crea la carpeta `dist`, que Python sirve en http://127.0.0.1:8765.

## Desarrollo

Con la app de Python corriendo, `npm run dev` abre la interfaz con recarga automática en http://localhost:5173.
