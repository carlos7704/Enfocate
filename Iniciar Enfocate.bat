@echo off
rem Doble clic para abrir Enfocate (Windows).
rem La primera vez prepara todo solo: entorno de Python, librerias e interfaz.
rem Para probar sin camara: abre "Iniciar Enfocate (simulado).bat".
chcp 65001 >nul
title Enfocate
cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (
  echo [1/3] Creando el entorno de Python por primera vez...
  py -3 -m venv .venv 2>nul || python -m venv .venv
  if not exist ".venv\Scripts\python.exe" goto :sin_python
)

".venv\Scripts\python.exe" -c "import fastapi, webview" 2>nul
if errorlevel 1 (
  echo [2/3] Instalando librerias. La primera vez tarda unos minutos...
  ".venv\Scripts\python.exe" -m pip install -r backend\requirements.txt
)

where npm >nul 2>nul
if errorlevel 1 (
  if not exist "frontend\dist\index.html" goto :sin_node
) else (
  pushd frontend
  if not exist "node_modules" (
    echo [3/3] Instalando la interfaz por primera vez...
    call npm install
  )
  echo Preparando la interfaz...
  call npm run build >nul 2>nul
  if errorlevel 1 (
    echo La compilacion fallo. Probando con npm install...
    call npm install
    call npm run build
  )
  popd
)

cd backend
"..\.venv\Scripts\python.exe" -m enfocate.app %*
if errorlevel 1 pause
exit /b

:sin_python
echo No encontre Python. Instalalo desde https://www.python.org/downloads/ (marca "Add python.exe to PATH").
pause
exit /b 1

:sin_node
echo No encontre Node.js y falta compilar la interfaz. Instalalo desde https://nodejs.org/ (version LTS).
pause
exit /b 1
