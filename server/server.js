const express = require('express');
const http = require('http');
const crypto = require('crypto');
const os = require('os');
const path = require('path');
const { exec } = require('child_process');
const socketIo = require('socket.io');
const QRCode = require('qrcode');

const PORT = Number(process.env.PORT) || 8383;
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/+$/, '');
const ENABLE_LOCAL_CONTROL = ['1', 'true', 'yes'].includes(
  String(process.env.ENABLE_LOCAL_CONTROL || '').toLowerCase()
);

// --- Optional local OS control adapter (robotjs) ---
let robot = null;
let localControlStatus = 'disabled';

if (ENABLE_LOCAL_CONTROL) {
  try {
    // eslint-disable-next-line global-require, import/no-extraneous-dependencies
    robot = require('robotjs');
    localControlStatus = 'enabled';
  } catch (err) {
    localControlStatus = `unavailable (${err.code || err.message})`;
  }
}

const app = express();
app.set('trust proxy', true);
app.use(express.json());

const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: '*',
  },
});

// --- Room & URL helpers ---
const ROOM_RE = /^[A-Z0-9]{4,12}$/;

function normalizeRoom(raw) {
  const cleaned = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (ROOM_RE.test(cleaned)) {
    return cleaned;
  }
  return 'MAIN';
}

function generateRoomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function getLocalIpAddress() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return 'localhost';
}

function getBaseUrl(req) {
  if (PUBLIC_URL) {
    return PUBLIC_URL;
  }
  const forwardedProto = (req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const forwardedHost = (req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const proto = forwardedProto || req.protocol || 'http';
  const host = forwardedHost || req.get('host') || `${getLocalIpAddress()}:${PORT}`;
  return `${proto}://${host}`;
}

// --- Room state tracking ---
const roomStats = new Map();

function getRoomState(room) {
  if (!roomStats.has(room)) {
    roomStats.set(room, {
      controllers: new Set(),
      monitors: new Set(),
      eventsCount: 0,
      lastActivity: null,
    });
  }
  return roomStats.get(room);
}

function serializeRoomState(room) {
  const state = getRoomState(room);
  return {
    room,
    controllers: state.controllers.size,
    monitors: state.monitors.size,
    eventsCount: state.eventsCount,
    lastActivity: state.lastActivity,
    localControl: Boolean(robot),
  };
}

function emitRoomPresence(room) {
  const snapshot = serializeRoomState(room);
  io.to(`ctrl:${room}`).emit('room-state', snapshot);
  monitorIo.to(`mon:${room}`).emit('room-state', snapshot);
}

function emitMonitorEvent(room, payload) {
  const state = getRoomState(room);
  state.eventsCount += 1;
  state.lastActivity = new Date().toISOString();
  const event = {
    ...payload,
    room,
    timestamp: state.lastActivity,
  };
  monitorIo.to(`mon:${room}`).emit('event', event);
  return event;
}

// --- Optional local OS action execution ---
function executeLocalAction(actionId, payload, room) {
  if (!robot) {
    return;
  }
  try {
    if (actionId === 'notepad' || actionId === 'action-1') {
      if (process.platform === 'win32') {
        exec('start notepad.exe');
      }
    } else if (actionId === 'enter' || actionId === 'action-2') {
      robot.keyTap('enter');
    } else if (actionId === 'pixel' || actionId === 'action-3') {
      const screenSize = robot.getScreenSize();
      const mouse = robot.getMousePos();
      const inBounds =
        mouse.x >= 0 &&
        mouse.x < screenSize.width &&
        mouse.y >= 0 &&
        mouse.y < screenSize.height;
      const color = inBounds ? `#${robot.getPixelColor(mouse.x, mouse.y)}` : 'pantalla secundaria';
      emitMonitorEvent(room, {
        type: 'info',
        id: `X: ${mouse.x}, Y: ${mouse.y} · Color: ${color}`,
      });
    } else if ((actionId === 'type' || actionId === 'action-4') && payload && payload.text) {
      robot.typeString(String(payload.text).slice(0, 500));
    }
  } catch (err) {
    console.error('Local control action failed:', err.message);
  }
}

// --- REST API ---
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'stream.deft.work',
    version: '2.0.0',
    mode: robot ? 'local-control' : 'web-relay',
    localControl: localControlStatus,
    uptimeSeconds: Math.round(process.uptime()),
  });
});

app.get('/api/room/new', (req, res) => {
  res.json({ room: generateRoomCode() });
});

app.get('/api/room/:room', (req, res) => {
  const room = normalizeRoom(req.params.room);
  res.json(serializeRoomState(room));
});

app.get('/api/qr', async (req, res) => {
  try {
    const room = normalizeRoom(req.query.room);
    const baseUrl = getBaseUrl(req);
    const targetUrl = `${baseUrl}/?room=${encodeURIComponent(room)}`;
    const qrUrl = await QRCode.toDataURL(targetUrl, {
      margin: 2,
      width: 320,
      color: {
        dark: '#0f172a',
        light: '#f8fafc',
      },
    });
    res.json({ room, targetUrl, qrUrl });
  } catch (err) {
    console.error('Error generating QR code:', err);
    res.status(500).json({ error: 'Error generating QR code' });
  }
});

// --- Static Files Serving ---
const clientDir = path.join(__dirname, '..', 'client');
const monitorDir = path.join(__dirname, 'monitor');

app.use(express.static(clientDir));
app.use('/monitor', express.static(monitorDir));

// --- Socket.IO Namespaces ---
const monitorIo = io.of('/monitor');

monitorIo.on('connection', (socket) => {
  const room = normalizeRoom(socket.handshake.query && socket.handshake.query.room);
  socket.join(`mon:${room}`);
  const state = getRoomState(room);
  state.monitors.add(socket.id);

  socket.emit('room-joined', serializeRoomState(room));
  emitRoomPresence(room);

  socket.on('disconnect', () => {
    state.monitors.delete(socket.id);
    emitRoomPresence(room);
    if (state.controllers.size === 0 && state.monitors.size === 0 && room !== 'MAIN') {
      roomStats.delete(room);
    }
  });
});

io.on('connection', (socket) => {
  const room = normalizeRoom(socket.handshake.query && socket.handshake.query.room);
  socket.join(`ctrl:${room}`);
  const state = getRoomState(room);
  state.controllers.add(socket.id);

  socket.emit('room-joined', serializeRoomState(room));
  emitRoomPresence(room);

  socket.on('stream-action', (payload) => {
    const isObj = payload && typeof payload === 'object';
    const actionId = isObj ? String(payload.id || 'custom') : String(payload || 'custom');
    const label = isObj && payload.label ? String(payload.label).slice(0, 60) : actionId;
    const text = isObj && payload.text ? String(payload.text).slice(0, 500) : null;
    const preset = isObj && payload.preset ? String(payload.preset).slice(0, 32) : null;

    if (text) {
      emitMonitorEvent(room, {
        type: 'typer',
        id: actionId,
        label: label || 'Texto',
        text,
      });
    } else {
      emitMonitorEvent(room, {
        type: 'action',
        id: actionId,
        label,
        preset,
      });
    }

    executeLocalAction(actionId, isObj ? payload : { id: actionId }, room);
  });

  socket.on('joystick-move', (data) => {
    if (!data || typeof data !== 'object') {
      return;
    }
    const angle = Number(data.angle) || 0;
    const distance = Math.max(0, Number(data.distance) || 0);
    emitMonitorEvent(room, {
      type: 'joystick',
      id: distance > 0 ? 'move' : 'center',
      data: { angle, distance },
    });
  });

  socket.on('touchpad-move', (data) => {
    if (!data || typeof data !== 'object') {
      return;
    }
    const dx = Number(data.dx) || 0;
    const dy = Number(data.dy) || 0;
    emitMonitorEvent(room, {
      type: 'touchpad',
      id: 'move',
      data: { dx: Number(dx.toFixed(1)), dy: Number(dy.toFixed(1)) },
    });
    if (robot) {
      try {
        const mouse = robot.getMousePos();
        robot.moveMouse(mouse.x + dx, mouse.y + dy);
      } catch (err) {
        console.error('Local touchpad move failed:', err.message);
      }
    }
  });

  socket.on('touchpad-click', (data) => {
    const button = data && data.button === 'right' ? 'right' : 'left';
    emitMonitorEvent(room, {
      type: 'touchpad',
      id: button === 'right' ? 'right-click' : 'click',
      label: button === 'right' ? 'Clic derecho' : 'Clic izquierdo',
    });
    if (robot) {
      try {
        robot.mouseClick(button);
      } catch (err) {
        console.error('Local touchpad click failed:', err.message);
      }
    }
  });

  socket.on('disconnect', () => {
    state.controllers.delete(socket.id);
    emitRoomPresence(room);
    if (state.controllers.size === 0 && state.monitors.size === 0 && room !== 'MAIN') {
      roomStats.delete(room);
    }
  });
});

// Fallback for SPA-friendly root
app.get('/monitor/', (req, res) => {
  res.sendFile(path.join(monitorDir, 'index.html'));
});

server.listen(PORT, '0.0.0.0', () => {
  const localIp = getLocalIpAddress();
  console.log(`Stream.Deft.Work v2.0 listening on port ${PORT}`);
  console.log(`Mode: ${robot ? 'local-control (robotjs active)' : 'web-relay (headless)'}`);
  console.log(`Controller URL: ${PUBLIC_URL || `http://${localIp}:${PORT}`}`);
  console.log(`Monitor URL: ${PUBLIC_URL || `http://${localIp}:${PORT}`}/monitor`);
});
