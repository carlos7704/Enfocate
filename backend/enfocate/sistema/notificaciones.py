"""Notificaciones del sistema (la burbujita de la esquina).

Sin librerías extra: cada sistema usa su herramienta propia.
- Windows 10/11: una notificación "toast" con PowerShell.
- macOS: osascript.
- Linux: notify-send.
Nunca falla hacia afuera: si no se puede notificar, solo lo escribe en la terminal.
"""

import os
import shutil
import subprocess
import sys

# En Windows la notificación sale a nombre de PowerShell (no hace falta registrar la app).
_ID_POWERSHELL = r"{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe"

# El texto se pasa por variables de entorno, así nunca se mezcla con el código.
_TOAST_WINDOWS = r"""
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null
$p = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)
$t = $p.GetElementsByTagName('text')
$t.Item(0).AppendChild($p.CreateTextNode($env:ENFOCATE_TITULO)) > $null
$t.Item(1).AppendChild($p.CreateTextNode($env:ENFOCATE_MENSAJE)) > $null
$n = [Windows.UI.Notifications.ToastNotification]::new($p)
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($env:ENFOCATE_APP).Show($n)
"""


def comando(titulo: str, mensaje: str, plataforma: str = sys.platform) -> tuple[list[str], dict] | None:
    """El comando que muestra la notificación en esta plataforma (o None si no hay cómo)."""
    entorno = {**os.environ, "ENFOCATE_TITULO": titulo, "ENFOCATE_MENSAJE": mensaje, "ENFOCATE_APP": _ID_POWERSHELL}
    if plataforma.startswith("win"):
        return ["powershell", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", _TOAST_WINDOWS], entorno
    if plataforma == "darwin":
        guion = "display notification (system attribute \"ENFOCATE_MENSAJE\") with title (system attribute \"ENFOCATE_TITULO\")"
        return ["osascript", "-e", guion], entorno
    if shutil.which("notify-send"):
        return ["notify-send", "--app-name=Enfocate", titulo, mensaje], entorno
    return None


def notificar(titulo: str, mensaje: str) -> bool:
    """Muestra la notificación sin esperar a que termine. Devuelve si se pudo lanzar."""
    cmd = comando(titulo, mensaje)
    if not cmd:
        print(f"[notificación] {titulo}: {mensaje}")
        return False
    args, entorno = cmd
    try:
        opciones = {"creationflags": 0x08000000} if sys.platform.startswith("win") else {}  # sin ventana negra
        subprocess.Popen(args, env=entorno, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **opciones)
        return True
    except OSError as error:
        print(f"[notificación] no se pudo mostrar ({error}). {titulo}: {mensaje}")
        return False
