@echo off
setlocal
cd /d "%~dp0"

if not exist ".venv" (
    echo Creando entorno virtual Python...
    py -m venv .venv || python -m venv .venv
)

call ".venv\Scripts\activate.bat"
echo Comprobando dependencias...
pip install -q -r requirements.txt

set "ROOM=%~1"
if "%ROOM%"=="" (
    set /p ROOM=Introduce el codigo de sala (ej. MAIN o ABC123): 
)
if "%ROOM%"=="" set "ROOM=MAIN"

echo.
echo Conectando a stream.deft.work (sala %ROOM%)...
echo Para detener de emergencia, mueve el raton a la esquina superior izquierda.
echo.
python agent.py --room "%ROOM%"
pause
