@echo off
rem Doble clic para abrir Enfocate (Windows).
rem Cada vez que lo abres:
rem   1. Descarga los cambios nuevos de GitHub (git pull).
rem   2. Crea los iconos del escritorio si no existen.
rem   3. Instala lo que haga falta y compila la interfaz.
rem   4. Abre la app.
rem Para probar sin camara: abre "Iniciar Enfocate (simulado).bat".
rem Para ver la app con datos de prueba: "Iniciar Enfocate (demo).bat".
chcp 65001 >nul
title Enfocate
cd /d "%~dp0"

rem --- 1. Actualizar ---------------------------------------------------------
rem Todo este bloque se lee de una vez: si git pull cambia este mismo archivo,
rem se vuelve a abrir la version nueva en vez de seguir con la vieja a medias.
if not defined ENFOCATE_ACTUALIZADO (
  set ENFOCATE_ACTUALIZADO=1
  where git >nul 2>nul
  if errorlevel 1 (
    echo No encontre Git: abro la version que ya tienes.
  ) else if exist ".git" (
    echo Buscando cambios nuevos...
    rem package-lock.json lo reescribe npm solo; se descarta para que no bloquee la descarga.
    git checkout -- frontend/package-lock.json >nul 2>nul
    git pull --ff-only
    if errorlevel 1 echo No pude descargar los cambios ^(sin internet o archivos editados^). Abro la version que ya tienes.
  )
  call "%~f0" %*
  exit /b
)

rem --- 2. Iconos del escritorio (solo si faltan) -----------------------------
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$e = [Environment]::GetFolderPath('Desktop');" ^
  "$w = New-Object -ComObject WScript.Shell;" ^
  "foreach ($par in @(@('Enfocate', 'Iniciar Enfocate.bat'), @('Enfocate (simulado)', 'Iniciar Enfocate (simulado).bat'), @('Enfocate (demo)', 'Iniciar Enfocate (demo).bat'))) {" ^
  "  $ruta = Join-Path $e ($par[0] + '.lnk');" ^
  "  if (-not (Test-Path $ruta)) {" ^
  "    $s = $w.CreateShortcut($ruta);" ^
  "    $s.TargetPath = Join-Path '%~dp0' $par[1];" ^
  "    $s.WorkingDirectory = '%~dp0';" ^
  "    $s.IconLocation = 'shell32.dll,43';" ^
  "    $s.Save();" ^
  "    Write-Host ('Listo: agregue ' + $par[0] + ' a tu escritorio.')" ^
  "  }" ^
  "}" 2>nul

rem --- 3. Python y librerias --------------------------------------------------
if not exist ".venv\Scripts\python.exe" (
  echo [1/3] Creando el entorno de Python por primera vez...
  py -3 -m venv .venv 2>nul || python -m venv .venv
  if not exist ".venv\Scripts\python.exe" goto :sin_python
)

rem Se reinstala si falta algo o si cambio la lista de librerias.
set INSTALAR=0
".venv\Scripts\python.exe" -c "import fastapi, webview" 2>nul
if errorlevel 1 set INSTALAR=1
fc /b "backend\requirements.txt" ".venv\requirements.instalados" >nul 2>nul
if errorlevel 1 set INSTALAR=1
if "%INSTALAR%"=="1" (
  echo [2/3] Instalando librerias. La primera vez tarda unos minutos...
  ".venv\Scripts\python.exe" -m pip install -r backend\requirements.txt
  if not errorlevel 1 copy /y "backend\requirements.txt" ".venv\requirements.instalados" >nul
)

rem --- 4. Interfaz ------------------------------------------------------------
where npm >nul 2>nul
if errorlevel 1 (
  if not exist "frontend\dist\index.html" goto :sin_node
) else (
  pushd frontend
  set INSTALAR_NPM=0
  if not exist "node_modules" set INSTALAR_NPM=1
  fc /b "package.json" "node_modules\.package.instalado" >nul 2>nul
  if errorlevel 1 set INSTALAR_NPM=1
  call :npm_si_hace_falta
  echo Preparando la interfaz...
  call npm run build >nul 2>nul
  if errorlevel 1 (
    echo La compilacion fallo. Probando con npm install...
    call npm install
    call npm run build
  )
  popd
)

rem --- 5. Abrir ---------------------------------------------------------------
cd backend
"..\.venv\Scripts\python.exe" -m enfocate.app %*
if errorlevel 1 pause
exit /b

:npm_si_hace_falta
if "%INSTALAR_NPM%"=="1" (
  echo [3/3] Instalando la interfaz...
  call npm install
  if not errorlevel 1 copy /y "package.json" "node_modules\.package.instalado" >nul
)
exit /b

:sin_python
echo No encontre Python. Instalalo desde https://www.python.org/downloads/ (marca "Add python.exe to PATH").
pause
exit /b 1

:sin_node
echo No encontre Node.js y falta compilar la interfaz. Instalalo desde https://nodejs.org/ (version LTS).
pause
exit /b 1
