import sys
from pathlib import Path

# Permite importar el paquete "enfocate" desde la carpeta backend en todas las pruebas.
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
