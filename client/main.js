const PRESETS = {
  ia: {
    name: 'IA',
    buttons: [
      { id: 'esc', icon: '⎋', label: 'Esc' },
      { id: 'enter', icon: '↵', label: 'Intro' },
      { id: 'key-backspace', icon: '⌫', label: 'Borrar' },
      { id: 'undo', icon: '↩️', label: 'Deshacer' },
    ],
  },
  general: {
    name: 'General',
    buttons: [
      { id: 'notepad', icon: '📝', label: 'Notas' },
      { id: 'enter', icon: '↵', label: 'Enter' },
      { id: 'pixel', icon: '🎯', label: 'Pixel' },
      { id: 'screenshot', icon: '📸', label: 'Captura' },
      { id: 'mute', icon: '🔇', label: 'Silencio' },
      { id: 'lock', icon: '🔒', label: 'Bloquear' },
      { id: 'esc', icon: '⎋', label: 'Esc' },
      { id: 'undo', icon: '↩️', label: 'Deshacer' },
    ],
  },
  presentacion: {
    name: 'Presentación',
    buttons: [
      { id: 'slide-prev', icon: '⬅️', label: 'Anterior' },
      { id: 'slide-next', icon: '➡️', label: 'Siguiente' },
      { id: 'slide-start', icon: '▶️', label: 'Iniciar' },
      { id: 'slide-end', icon: '⏹️', label: 'Salir' },
      { id: 'screen-black', icon: '⬛', label: 'Negro' },
      { id: 'laser', icon: '🔴', label: 'Puntero' },
    ],
  },
  media: {
    name: 'Media',
    buttons: [
      { id: 'media-prev', icon: '⏮️', label: 'Anterior' },
      { id: 'media-play', icon: '⏯️', label: 'Play / Pausa' },
      { id: 'media-next', icon: '⏭️', label: 'Siguiente' },
      { id: 'vol-down', icon: '🔉', label: 'Vol -' },
      { id: 'vol-up', icon: '🔊', label: 'Vol +' },
      { id: 'mute', icon: '🔇', label: 'Mute' },
    ],
  },
  dev: {
    name: 'Dev',
    buttons: [
      { id: 'dev-terminal', icon: '💻', label: 'Terminal' },
      { id: 'dev-build', icon: '🛠️', label: 'Build' },
      { id: 'dev-test', icon: '🧪', label: 'Tests' },
      { id: 'dev-logs', icon: '📜', label: 'Logs' },
      { id: 'dev-pull', icon: '⬇️', label: 'Git Pull' },
      { id: 'dev-deploy', icon: '🚀', label: 'Deploy' },
    ],
  },
};

const CUSTOM_KEY = 'stream_deft_custom_buttons_v1';
const ROOM_KEY = 'stream_deft_room_v1';

function normalizeRoom(raw) {
  const cleaned = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return /^[A-Z0-9]{4,12}$/.test(cleaned) ? cleaned : 'MAIN';
}

function getInitialRoom() {
  const params = new URLSearchParams(window.location.search);
  const fromUrl = params.get('room');
  if (fromUrl) {
    const normalized = normalizeRoom(fromUrl);
    localStorage.setItem(ROOM_KEY, normalized);
    return normalized;
  }
  return normalizeRoom(localStorage.getItem(ROOM_KEY) || 'MAIN');
}

function loadCustomButtons() {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveCustomButtons(list) {
  localStorage.setItem(CUSTOM_KEY, JSON.stringify(list));
}

function buzz(ms = 14) {
  if (navigator.vibrate) {
    navigator.vibrate(ms);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const room = getInitialRoom();
  const roomCodeEl = document.getElementById('room-code');
  const roomBtn = document.getElementById('room-btn');
  const roomDialog = document.getElementById('room-dialog');
  const roomInput = document.getElementById('room-input');
  const roomRandomBtn = document.getElementById('room-random');
  const roomForm = document.getElementById('room-form');
  const monitorLink = document.getElementById('monitor-link');
  const connBadge = document.getElementById('conn-badge');
  const connText = document.getElementById('conn-text');
  const presenceText = document.getElementById('presence-text');
  const presetTabs = document.getElementById('preset-tabs');
  const deckContainer = document.getElementById('deck-container');
  const addBtnToggle = document.getElementById('add-btn-toggle');
  const customBtnForm = document.getElementById('custom-btn-form');
  const customBtnLabel = document.getElementById('custom-btn-label');
  const customBtnIcon = document.getElementById('custom-btn-icon');
  const typerForm = document.getElementById('typer-form');
  const textInput = document.getElementById('text-to-type');
  const joystickCard = document.getElementById('joystick-card');
  const controlsContainer = document.getElementById('controls-container');
  const iaPanel = document.getElementById('ia-panel');
  const joystickZone = document.getElementById('joystick-zone');
  const joystickReadout = document.getElementById('joystick-readout');
  const touchpadZone = document.getElementById('touchpad-zone');
  const touchpadReadout = document.getElementById('touchpad-readout');
  const btnLeftClick = document.getElementById('btn-left-click');
  const btnRightClick = document.getElementById('btn-right-click');
  const toastEl = document.getElementById('toast');

  roomCodeEl.textContent = room;
  monitorLink.href = `/monitor/?room=${encodeURIComponent(room)}`;

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 1600);
  }

  // --- Socket.IO ---
  const socket = io({ query: { room } });

  function setConnState(state, label) {
    connBadge.classList.remove('is-connecting', 'is-connected', 'is-disconnected');
    connBadge.classList.add(`is-${state}`);
    connText.textContent = label;
  }

  socket.on('connect', () => {
    setConnState('connected', 'Conectado');
  });

  socket.on('disconnect', () => {
    setConnState('disconnected', 'Desconectado');
  });

  socket.on('connect_error', () => {
    setConnState('disconnected', 'Sin conexión');
  });

  socket.on('room-state', (state) => {
    const mons = state.monitors || 0;
    const ctrls = state.controllers || 0;
    presenceText.textContent = `Monitores: ${mons} · Mandos: ${ctrls}`;
  });

  // --- Room Switcher ---
  roomBtn.addEventListener('click', () => {
    roomInput.value = room;
    roomDialog.showModal();
    roomInput.select();
  });

  roomRandomBtn.addEventListener('click', async () => {
    try {
      const res = await fetch('/api/room/new');
      const data = await res.json();
      if (data.room) {
        roomInput.value = data.room;
      }
    } catch {
      roomInput.value = Math.random().toString(36).slice(2, 8).toUpperCase();
    }
  });

  roomForm.addEventListener('submit', (e) => {
    if (e.submitter && e.submitter.value === 'cancel') return;
    const nextRoom = normalizeRoom(roomInput.value);
    localStorage.setItem(ROOM_KEY, nextRoom);
    const url = new URL(window.location.href);
    url.searchParams.set('room', nextRoom);
    window.location.href = url.toString();
  });

  // --- Remote Typer ---
  typerForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = textInput.value.trim();
    if (!text) return;
    socket.emit('stream-action', { id: 'type', label: 'Texto', text });
    buzz();
    showToast(`Enviado: "${text.slice(0, 28)}${text.length > 28 ? '…' : ''}"`);
    textInput.value = '';
  });

  // --- Deck Presets & Custom Buttons ---
  const urlMode = new URLSearchParams(window.location.search).get('mode');
  let activePreset = urlMode === 'ia' ? 'ia' : 'general';
  let customButtons = loadCustomButtons();

  function syncModeLayout() {
    const isIa = activePreset === 'ia';
    if (iaPanel) iaPanel.hidden = !isIa;
    if (joystickCard) joystickCard.hidden = isIa;
    if (controlsContainer) {
      controlsContainer.classList.toggle('is-no-joystick', isIa);
    }
  }

  function renderTabs() {
    presetTabs.innerHTML = '';
    const keys = [...Object.keys(PRESETS), 'custom'];
    keys.forEach((key) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.className = `preset-tab${key === activePreset ? ' is-active' : ''}`;
      btn.setAttribute('aria-selected', String(key === activePreset));
      btn.textContent = key === 'custom' ? `Míos (${customButtons.length})` : PRESETS[key].name;
      btn.addEventListener('click', () => {
        activePreset = key;
        syncModeLayout();
        renderTabs();
        renderDeck();
      });
      presetTabs.appendChild(btn);
    });
  }

  function renderDeck() {
    deckContainer.innerHTML = '';
    const list = activePreset === 'custom' ? customButtons : PRESETS[activePreset].buttons;

    if (list.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'muted';
      empty.style.gridColumn = '1 / -1';
      empty.style.margin = '8px 0';
      empty.textContent = 'Aún no tienes botones propios. Pulsa «+ Botón» para añadir uno.';
      deckContainer.appendChild(empty);
      return;
    }

    list.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'deck-button';

      const icon = document.createElement('span');
      icon.className = 'deck-icon';
      icon.textContent = item.icon || '⚡';

      const label = document.createElement('span');
      label.className = 'deck-label';
      label.textContent = item.label;

      btn.append(icon, label);

      btn.addEventListener('click', () => {
        socket.emit('stream-action', {
          id: item.id,
          label: item.label,
          preset: activePreset,
        });
        buzz();
        showToast(`${item.icon || '⚡'} ${item.label}`);
      });

      if (activePreset === 'custom') {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'deck-remove';
        del.title = 'Eliminar botón';
        del.setAttribute('aria-label', `Eliminar ${item.label}`);
        del.textContent = '×';
        del.addEventListener('click', (ev) => {
          ev.stopPropagation();
          customButtons.splice(idx, 1);
          saveCustomButtons(customButtons);
          renderTabs();
          renderDeck();
        });
        btn.appendChild(del);
      }

      deckContainer.appendChild(btn);
    });
  }

  addBtnToggle.addEventListener('click', () => {
    customBtnForm.hidden = !customBtnForm.hidden;
    if (!customBtnForm.hidden) {
      customBtnLabel.focus();
    }
  });

  customBtnForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const label = customBtnLabel.value.trim();
    if (!label) return;
    const icon = customBtnIcon.value.trim() || '⚡';
    const id = `custom-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20)}`;
    customButtons.push({ id, icon, label });
    saveCustomButtons(customButtons);
    customBtnLabel.value = '';
    customBtnIcon.value = '';
    customBtnForm.hidden = true;
    activePreset = 'custom';
    renderTabs();
    renderDeck();
    showToast(`Botón añadido: ${label}`);
  });

  syncModeLayout();
  renderTabs();
  renderDeck();

  // --- IA Panel (numpad + D-pad + Enter) ---
  if (iaPanel) {
    iaPanel.querySelectorAll('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const actionId = btn.dataset.action;
        const label = btn.dataset.label || actionId;
        socket.emit('stream-action', {
          id: actionId,
          label,
          preset: 'ia',
        });
        buzz(10);
      });
    });
  }

  // --- Virtual Joystick ---
  let lastJoyEmit = 0;
  function initJoystick() {
    if (typeof window.nipplejs === 'undefined') {
      joystickReadout.textContent = 'No disponible';
      return;
    }
    const manager = window.nipplejs.create({
      zone: joystickZone,
      mode: 'static',
      position: { left: '50%', top: '50%' },
      color: '#38bdf8',
      size: 112,
    });

    manager.on('move', (_evt, data) => {
      const now = performance.now();
      const angle = data.angle ? data.angle.degree : 0;
      const distance = Math.min(100, Math.round((data.distance / 56) * 100));
      joystickReadout.textContent = `${Math.round(angle)}° · ${distance}%`;
      if (now - lastJoyEmit > 45 && distance > 8) {
        lastJoyEmit = now;
        socket.emit('joystick-move', { angle, distance });
      }
    });

    manager.on('end', () => {
      joystickReadout.textContent = '0° · 0%';
      socket.emit('joystick-move', { angle: 0, distance: 0 });
    });
  }
  initJoystick();

  // --- Touchpad (Pointer Events: works on mobile touch & desktop mouse) ---
  let dragging = false;
  let pointerId = null;
  let lastX = 0;
  let lastY = 0;
  let movedDist = 0;
  let downAt = 0;
  let lastMoveEmit = 0;

  touchpadZone.addEventListener('pointerdown', (e) => {
    dragging = true;
    pointerId = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
    movedDist = 0;
    downAt = performance.now();
    touchpadZone.setPointerCapture(pointerId);
  });

  touchpadZone.addEventListener('pointermove', (e) => {
    if (!dragging || e.pointerId !== pointerId) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    movedDist += Math.hypot(dx, dy);

    const now = performance.now();
    if ((Math.abs(dx) > 1.2 || Math.abs(dy) > 1.2) && now - lastMoveEmit > 28) {
      lastMoveEmit = now;
      touchpadReadout.textContent = `Δ ${dx.toFixed(0)}, ${dy.toFixed(0)}`;
      socket.emit('touchpad-move', { dx, dy });
    }
  });

  function endPointer(e) {
    if (!dragging || e.pointerId !== pointerId) return;
    dragging = false;
    const duration = performance.now() - downAt;
    if (duration < 220 && movedDist < 10) {
      socket.emit('touchpad-click', { button: 'left' });
      buzz(10);
      touchpadReadout.textContent = 'Clic izq';
    }
    pointerId = null;
  }

  touchpadZone.addEventListener('pointerup', endPointer);
  touchpadZone.addEventListener('pointercancel', endPointer);

  btnLeftClick.addEventListener('click', () => {
    socket.emit('touchpad-click', { button: 'left' });
    buzz(10);
    touchpadReadout.textContent = 'Clic izq';
  });

  btnRightClick.addEventListener('click', () => {
    socket.emit('touchpad-click', { button: 'right' });
    buzz(12);
    touchpadReadout.textContent = 'Clic der';
  });
});
