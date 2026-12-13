#!/usr/bin/env bash
# Abrir Enfócate en macOS o Linux: ./iniciar_enfocate.sh  (agrega --simulado para probar sin cámara)
# La primera vez prepara todo solo: entorno de Python, librerías e interfaz.
set -e
cd "$(dirname "$0")"

# Descarga los cambios nuevos (si falla, abre la versión que ya tienes).
if command -v git >/dev/null && [ -d .git ] && [ -z "$ENFOCATE_ACTUALIZADO" ]; then
  echo "Buscando cambios nuevos..."
  git checkout -- frontend/package-lock.json 2>/dev/null || true
  git pull --ff-only || echo "No pude descargar los cambios. Abro la versión que ya tienes."
  export ENFOCATE_ACTUALIZADO=1
  exec "$0" "$@"
fi

if [ ! -x .venv/bin/python ]; then
  echo "[1/3] Creando el entorno de Python por primera vez..."
  python3 -m venv .venv
fi
if ! .venv/bin/python -c "import fastapi, webview" 2>/dev/null; then
  echo "[2/3] Instalando librerías. La primera vez tarda unos minutos..."
  .venv/bin/python -m pip install -r backend/requirements.txt
fi
if command -v npm >/dev/null; then
  ( cd frontend
    [ -d node_modules ] || { echo "[3/3] Instalando la interfaz..."; npm install; }
    npm run build >/dev/null 2>&1 || { npm install && npm run build; } )
elif [ ! -f frontend/dist/index.html ]; then
  echo "Falta Node.js para compilar la interfaz: https://nodejs.org/"; exit 1
fi
cd backend
exec ../.venv/bin/python -m enfocate.app "$@"
