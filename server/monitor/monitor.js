function normalizeRoom(raw) {
  const cleaned = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return /^[A-Z0-9]{4,12}$/.test(cleaned) ? cleaned : '';
}

function getRoom() {
  const params = new URLSearchParams(window.location.search);
  const fromUrl = normalizeRoom(params.get('room'));
  if (fromUrl) return fromUrl;
  return 'MAIN';
}

document.addEventListener('DOMContentLoaded', () => {
  const room = getRoom();
  const roomCodeEl = document.getElementById('room-code');
  const connBadge = document.getElementById('conn-badge');
  const connText = document.getElementById('conn-text');
  const newRoomBtn = document.getElementById('new-room-btn');
  const statControllers = document.getElementById('stat-controllers');
  const statMonitors = document.getElementById('stat-monitors');
  const statEvents = document.getElementById('stat-events');
  const statMode = document.getElementById('stat-mode');
  const qrCodeImg = document.getElementById('qr-code');
  const targetUrlEl = document.getElementById('target-url');
  const copyLinkBtn = document.getElementById('copy-link-btn');
  const openCtrlLink = document.getElementById('open-ctrl-link');
  const eventFilter = document.getElementById('event-filter');
  const clearBtn = document.getElementById('clear-btn');
  const eventsList = document.getElementById('events-list');
  const joyDot = document.getElementById('joy-dot');
  const joyReadout = document.getElementById('joy-readout');
  const cursorDot = document.getElementById('cursor-dot');
  const cursorReadout = document.getElementById('cursor-readout');

  roomCodeEl.textContent = room;
  openCtrlLink.href = `/?room=${encodeURIComponent(room)}`;

  let targetUrl = `${window.location.origin}/?room=${encodeURIComponent(room)}`;
  let localEvents = 0;
  let cursorX = 50;
  let cursorY = 50;
  const maxEvents = 120;
  const history = [];

  // Load QR Code for this room
  fetch(`/api/qr?room=${encodeURIComponent(room)}`)
    .then((r) => r.json())
    .then((data) => {
      if (data.qrUrl) qrCodeImg.src = data.qrUrl;
      if (data.targetUrl) {
        targetUrl = data.targetUrl;
        targetUrlEl.textContent = targetUrl;
      }
    })
    .catch((err) => console.error('Error fetching QR:', err));

  copyLinkBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      const prev = copyLinkBtn.textContent;
      copyLinkBtn.textContent = '¡Copiado!';
      setTimeout(() => {
        copyLinkBtn.textContent = prev;
      }, 1400);
    } catch {
      window.prompt('Copia este enlace:', targetUrl);
    }
  });

  newRoomBtn.addEventListener('click', async () => {
    try {
      const res = await fetch('/api/room/new');
      const data = await res.json();
      if (data.room) {
        window.location.href = `/monitor/?room=${encodeURIComponent(data.room)}`;
      }
    } catch (err) {
      console.error('Error creating room:', err);
    }
  });

  function formatSummary(ev) {
    if (ev.type === 'typer') return `"${ev.text}"`;
    if (ev.type === 'joystick' && ev.data) {
      return `Ángulo ${Math.round(ev.data.angle)}° · Fuerza ${Math.round(ev.data.distance)}%`;
    }
    if (ev.type === 'touchpad') {
      if (ev.data) return `Mover Δ(${ev.data.dx}, ${ev.data.dy})`;
      return ev.label || ev.id;
    }
    const presetTag = ev.preset ? ` (${ev.preset})` : '';
    return `${ev.label || ev.id}${presetTag}`;
  }

  function renderEvents() {
    const filter = eventFilter.value;
    const items = filter === 'all' ? history : history.filter((e) => e.type === filter);
    eventsList.innerHTML = '';

    if (items.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'empty-row muted';
      empty.textContent = 'Sin eventos para este filtro.';
      eventsList.appendChild(empty);
      return;
    }

    items.forEach((ev) => {
      const li = document.createElement('li');
      li.className = 'event-row';

      const time = document.createElement('span');
      time.className = 'event-time mono';
      time.textContent = new Date(ev.timestamp).toLocaleTimeString();

      const tag = document.createElement('span');
      tag.className = `event-tag is-${ev.type}`;
      tag.textContent = ev.type;

      const body = document.createElement('span');
      body.textContent = formatSummary(ev);

      li.append(time, tag, body);
      eventsList.appendChild(li);
    });
  }

  eventFilter.addEventListener('change', renderEvents);

  clearBtn.addEventListener('click', () => {
    history.length = 0;
    renderEvents();
  });

  // --- Socket.IO ---
  const socket = io('/monitor', { query: { room } });

  function setConn(state, text) {
    connBadge.classList.remove('is-connecting', 'is-connected', 'is-disconnected');
    connBadge.classList.add(`is-${state}`);
    connText.textContent = text;
  }

  socket.on('connect', () => setConn('connected', 'Conectado'));
  socket.on('disconnect', () => setConn('disconnected', 'Desconectado'));
  socket.on('connect_error', () => setConn('disconnected', 'Sin conexión'));

  socket.on('room-state', (state) => {
    statControllers.textContent = String(state.controllers ?? 0);
    statMonitors.textContent = String(state.monitors ?? 0);
    if (typeof state.eventsCount === 'number') {
      localEvents = state.eventsCount;
      statEvents.textContent = String(localEvents);
    }
    statMode.textContent = state.localControl ? 'Control Local' : 'Web Relay';
  });

  socket.on('event', (ev) => {
    localEvents += 1;
    statEvents.textContent = String(localEvents);

    if (ev.type === 'joystick' && ev.data) {
      const rad = (ev.data.angle * Math.PI) / 180;
      const pct = Math.min(100, Math.max(0, ev.data.distance)) / 100;
      const x = 50 + Math.cos(rad) * pct * 40;
      const y = 50 - Math.sin(rad) * pct * 40;
      joyDot.style.left = `${x}%`;
      joyDot.style.top = `${y}%`;
      joyReadout.textContent = `${Math.round(ev.data.angle)}° · ${Math.round(ev.data.distance)}%`;
    }

    if (ev.type === 'touchpad') {
      if (ev.data) {
        cursorX = Math.min(95, Math.max(5, cursorX + ev.data.dx * 0.35));
        cursorY = Math.min(95, Math.max(5, cursorY + ev.data.dy * 0.35));
        cursorDot.style.left = `${cursorX}%`;
        cursorDot.style.top = `${cursorY}%`;
        cursorReadout.textContent = `${Math.round(cursorX)}, ${Math.round(cursorY)}`;
      } else {
        cursorReadout.textContent = ev.label || ev.id;
      }
    }

    history.unshift(ev);
    if (history.length > maxEvents) history.pop();
    renderEvents();
  });
});
