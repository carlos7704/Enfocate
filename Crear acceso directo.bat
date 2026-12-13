@echo off
rem Crea un icono "Enfocate" en tu escritorio que abre la app con doble clic.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$s = (New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop') + '\Enfocate.lnk');" ^
  "$s.TargetPath = '%~dp0Iniciar Enfocate.bat';" ^
  "$s.WorkingDirectory = '%~dp0';" ^
  "$s.IconLocation = 'shell32.dll,43';" ^
  "$s.Save()"
if errorlevel 1 (
  echo No pude crear el acceso directo.
) else (
  echo Listo: ya tienes "Enfocate" en tu escritorio.
)
pause
