"""
Stream.Deft.Work — Windows PC Agent
Connects outbound to https://stream.deft.work/monitor?room=CODE over Socket.IO
and executes mouse, keyboard, media, presentation and text events locally.
"""

import argparse
import ctypes
import math
import subprocess
import sys
import time

import socketio

try:
    import pyautogui
except ImportError:
    print("Error: falta pyautogui. Instala con: pip install -r requirements.txt")
    sys.exit(1)

try:
    import pyperclip
except ImportError:
    pyperclip = None

# Safety: move the mouse quickly to the top-left corner to abort PyAutoGUI.
pyautogui.FAILSAFE = True
pyautogui.PAUSE = 0.01


def normalize_room(raw: str) -> str:
    cleaned = "".join(ch for ch in str(raw or "").upper() if ch.isalnum())
    return cleaned if 4 <= len(cleaned) <= 12 else "MAIN"


def paste_text(text: str) -> None:
    """Paste UTF-8 text (supports Spanish accents & emojis) using clipboard."""
    if not text:
        return
    if pyperclip is not None:
        previous = ""
        try:
            previous = pyperclip.paste()
        except Exception:
            previous = ""
        pyperclip.copy(text)
        pyautogui.hotkey("ctrl", "v")
        time.sleep(0.05)
        try:
            pyperclip.copy(previous)
        except Exception:
            pass
    else:
        pyautogui.write(text, interval=0.01)


def get_pixel_info() -> str:
    x, y = pyautogui.position()
    try:
        r, g, b = pyautogui.pixel(x, y)
        return f"X: {x}, Y: {y} · Color: #{r:02x}{g:02x}{b:02x}"
    except Exception:
        return f"X: {x}, Y: {y}"


def lock_workstation() -> None:
    if sys.platform == "win32":
        ctypes.windll.user32.LockWorkStation()
    else:
        print("[WARN] 'lock' solo está soportado en Windows.")


def open_notepad() -> None:
    if sys.platform == "win32":
        subprocess.Popen(["notepad.exe"])
    else:
        print("[WARN] 'notepad' solo está soportado en Windows.")


def handle_action(action_id: str, label: str, dry_run: bool) -> None:
    key_map = {
        # General
        "enter": lambda: pyautogui.press("enter"),
        "action-2": lambda: pyautogui.press("enter"),
        "esc": lambda: pyautogui.press("esc"),
        "undo": lambda: pyautogui.hotkey("ctrl", "z"),
        "screenshot": lambda: pyautogui.hotkey("win", "shift", "s"),
        "mute": lambda: pyautogui.press("volumemute"),
        "lock": lock_workstation,
        "notepad": open_notepad,
        "action-1": open_notepad,
        "pixel": lambda: print(f"[PIXEL] {get_pixel_info()}"),
        "action-3": lambda: print(f"[PIXEL] {get_pixel_info()}"),
        # Presentation
        "slide-prev": lambda: pyautogui.press("left"),
        "slide-next": lambda: pyautogui.press("right"),
        "slide-start": lambda: pyautogui.press("f5"),
        "slide-end": lambda: pyautogui.press("esc"),
        "screen-black": lambda: pyautogui.press("b"),
        "laser": lambda: pyautogui.hotkey("ctrl", "l"),
        # Media
        "media-prev": lambda: pyautogui.press("prevtrack"),
        "media-play": lambda: pyautogui.press("playpause"),
        "media-next": lambda: pyautogui.press("nexttrack"),
        "vol-down": lambda: pyautogui.press("volumedown"),
        "vol-up": lambda: pyautogui.press("volumeup"),
        # Modo IA (teclado numérico + flechas + borrar)
        "key-0": lambda: pyautogui.press("0"),
        "key-1": lambda: pyautogui.press("1"),
        "key-2": lambda: pyautogui.press("2"),
        "key-3": lambda: pyautogui.press("3"),
        "key-4": lambda: pyautogui.press("4"),
        "key-5": lambda: pyautogui.press("5"),
        "key-6": lambda: pyautogui.press("6"),
        "key-7": lambda: pyautogui.press("7"),
        "key-8": lambda: pyautogui.press("8"),
        "key-9": lambda: pyautogui.press("9"),
        "key-backspace": lambda: pyautogui.press("backspace"),
        "arrow-up": lambda: pyautogui.press("up"),
        "arrow-down": lambda: pyautogui.press("down"),
        "arrow-left": lambda: pyautogui.press("left"),
        "arrow-right": lambda: pyautogui.press("right"),
        # Dev (safe shortcuts)
        "dev-terminal": lambda: subprocess.Popen(["cmd.exe"]) if sys.platform == "win32" else None,
    }

    print(f"[ACTION] {action_id} ({label})")
    if dry_run:
        return

    handler = key_map.get(action_id)
    if handler:
        handler()
    else:
        print(f"[INFO] Acción sin mapeo local: {action_id}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Stream.Deft.Work Windows PC Agent")
    parser.add_argument("--url", default="https://stream.deft.work", help="URL base del servidor")
    parser.add_argument("--room", default="MAIN", help="Código de sala (4-12 alfanuméricos)")
    parser.add_argument("--sensitivity", type=float, default=1.4, help="Sensibilidad del touchpad")
    parser.add_argument(
        "--joystick",
        choices=["off", "mouse", "arrows"],
        default="off",
        help="Cómo traducir el joystick (default: off)",
    )
    parser.add_argument("--dry-run", action="store_true", help="Solo muestra eventos sin controlar el PC")
    args = parser.parse_args()

    base_url = args.url.rstrip("/")
    room = normalize_room(args.room)
    last_arrow_ts = 0.0

    sio = socketio.Client(reconnection=True, reconnection_attempts=0, reconnection_delay=2)

    @sio.event(namespace="/monitor")
    def connect():
        print(f"[OK] Conectado a {base_url}/monitor · Sala: {room}")
        print(f"[URL] Abre en tu móvil: {base_url}/?room={room}")

    @sio.event(namespace="/monitor")
    def disconnect():
        print("[WARN] Desconectado del servidor. Reintentando...")

    @sio.on("room-joined", namespace="/monitor")
    def on_room_joined(data):
        ctrls = data.get("controllers", 0) if isinstance(data, dict) else 0
        print(f"[ROOM] {room} activa ({ctrls} mando(s) conectados)")

    @sio.on("room-state", namespace="/monitor")
    def on_room_state(data):
        if isinstance(data, dict):
            print(
                f"[STATE] Mandos: {data.get('controllers', 0)} · "
                f"Monitores: {data.get('monitors', 0)} · "
                f"Eventos: {data.get('eventsCount', 0)}"
            )

    @sio.on("event", namespace="/monitor")
    def on_event(evt):
        nonlocal last_arrow_ts
        if not isinstance(evt, dict):
            return

        evt_type = evt.get("type")
        evt_id = str(evt.get("id", ""))
        label = str(evt.get("label", evt_id))

        try:
            if evt_type == "touchpad":
                if evt_id == "move":
                    data = evt.get("data") or {}
                    dx = float(data.get("dx", 0)) * args.sensitivity
                    dy = float(data.get("dy", 0)) * args.sensitivity
                    if not args.dry_run and (dx != 0 or dy != 0):
                        pyautogui.moveRel(dx, dy, _pause=False)
                elif evt_id == "click":
                    print("[TOUCHPAD] Clic izquierdo")
                    if not args.dry_run:
                        pyautogui.click(button="left")
                elif evt_id == "right-click":
                    print("[TOUCHPAD] Clic derecho")
                    if not args.dry_run:
                        pyautogui.click(button="right")

            elif evt_type == "typer":
                text = str(evt.get("text", ""))[:500]
                print(f"[TYPER] {text}")
                if not args.dry_run:
                    paste_text(text)

            elif evt_type == "action":
                handle_action(evt_id, label, args.dry_run)

            elif evt_type == "joystick" and args.joystick != "off":
                data = evt.get("data") or {}
                angle = float(data.get("angle", 0))
                distance = float(data.get("distance", 0))
                if distance <= 5:
                    return
                rad = math.radians(angle)
                if args.joystick == "mouse":
                    dx = math.cos(rad) * (distance / 8.0) * args.sensitivity
                    dy = -math.sin(rad) * (distance / 8.0) * args.sensitivity
                    if not args.dry_run:
                        pyautogui.moveRel(dx, dy, _pause=False)
                elif args.joystick == "arrows":
                    now = time.monotonic()
                    if now - last_arrow_ts < 0.14:
                        return
                    last_arrow_ts = now
                    if 45 <= angle < 135:
                        key = "up"
                    elif 135 <= angle < 225:
                        key = "left"
                    elif 225 <= angle < 315:
                        key = "down"
                    else:
                        key = "right"
                    print(f"[JOYSTICK] {key}")
                    if not args.dry_run:
                        pyautogui.press(key)

        except pyautogui.FailSafeException:
            print("[SAFETY] FailSafe activado (esquina superior izquierda). Saliendo...")
            sio.disconnect()
            sys.exit(0)
        except Exception as exc:
            print(f"[ERROR] Procesando evento {evt_type}/{evt_id}: {exc}")

    print(f"Iniciando Stream.Deft.Work Windows Agent (sala={room}, dry_run={args.dry_run})...")
    sio.connect(
        f"{base_url}?room={room}",
        namespaces=["/monitor"],
        transports=["websocket", "polling"],
    )
    try:
        sio.wait()
    except KeyboardInterrupt:
        print("\nCerrando agente...")
        sio.disconnect()


if __name__ == "__main__":
    main()
