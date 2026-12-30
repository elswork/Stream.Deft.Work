# Stream.Deft.Work

Controlador remoto web estilo **Stream Deck** con touchpad táctil/ratón, joystick virtual, envío de texto remoto y monitor en tiempo real emparejados por **salas** (`?room=CODIGO`).

## Arquitectura

- **`client/`** — Interfaz del mando remoto (`/`):
  - Perfiles de botones (**General**, **Presentación**, **Media**, **Dev**) y perfil **Míos** editable y persistido en `localStorage`.
  - Envío de texto remoto (`Enter` o botón).
  - Joystick virtual (`nipplejs`) y touchpad con *Pointer Events* (móvil y escritorio) + botones de clic izquierdo/derecho.
  - Estado de conexión en vivo, contador de monitores y selector de sala.
- **`server/`** — Backend Express + Socket.IO (`node:22-alpine`):
  - **Modo Web Relay (por defecto en Docker):** sin dependencias nativas C++; retransmite en tiempo real entre mandos y monitores de la misma sala.
  - **Modo Control Local (opcional):** activando `ENABLE_LOCAL_CONTROL=true` con `robotjs` instalado en un equipo con entorno gráfico.
- **`server/monitor/`** — Monitor en vivo (`/monitor/`):
  - Código QR dinámico para la sala actual (`PUBLIC_URL` o cabecera del proxy inverso).
  - Radar de joystick, vista previa de puntero, contadores en tiempo real y registro de eventos filtrable.

## Ejecución con Docker

```bash
cd /home/pirate/docker/stream.deft.work
docker compose up -d --build
```

Disponible en `http://localhost:5080` (y listo para enrutar por proxy inverso como `https://stream.deft.work` con soporte WebSocket para Socket.IO).

## Endpoints

- `GET /api/health` — estado del servicio y modo (`web-relay` / `local-control`).
- `GET /api/room/new` — genera un código de sala aleatorio de 6 caracteres.
- `GET /api/room/:room` — estado actual de la sala.
- `GET /api/qr?room=CODIGO` — genera el QR PNG en base64 apuntando al mando de esa sala.
