# Stream.Deft.Work — Agente para Windows

Conecta tu PC con Windows al servidor `https://stream.deft.work` (namespace `/monitor`) para ejecutar en tiempo real las acciones enviadas desde tu móvil (touchpad, clics, texto con tildes/emojis, botones multimedia, presentación y atajos).

## Requisitos
- Windows 10 / 11

## Opción A — PowerShell (0 instalaciones, recomendado en Windows)
```powershell
powershell -ExecutionPolicy Bypass -File .\agent.ps1 -Room ABC123
```
Parámetros opcionales: `-ServerUrl`, `-Sensitivity 1.6`, `-Joystick off|mouse|arrows`, `-DryRun`.

## Opción B — Python
- Python 3.10+ (marcar *"Add python.exe to PATH"* al instalar)

### Inicio rápido
1. Haz doble clic en **`run_windows.bat`** (crea `.venv`, instala dependencias y pide el código de sala).
2. En tu móvil abre la URL que muestra la consola:
   ```text
   https://stream.deft.work/?room=TU_SALA
   ```

También puedes pasar la sala directamente:
```bat
run_windows.bat ABC123
```

## Opciones avanzadas
```bat
python agent.py --room ABC123 --sensitivity 1.8 --joystick arrows
```
- `--url`: URL base (por defecto `https://stream.deft.work`).
- `--room`: código de sala (`4-12` caracteres, por defecto `MAIN`).
- `--sensitivity`: multiplicador de velocidad del touchpad (por defecto `1.4`).
- `--joystick`: `off` (por defecto), `mouse` o `arrows`.
- `--dry-run`: solo imprime eventos sin controlar el PC (ideal para probar).

## Empaquetar como `.exe` portable (opcional)
```bat
pip install pyinstaller
pyinstaller --onefile --name StreamAgent agent.py
```

## Seguridad
- **FailSafe activo:** mueve rápido el ratón a la **esquina superior izquierda** de la pantalla para detener el agente al instante.
- Usa un código de sala aleatorio (botón de nueva sala en el mando) en lugar de `MAIN`.
