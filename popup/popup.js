const MIN_BOOST = 1;
const MAX_BOOST = 1000;
const SENSITIVITY = 0.004;
const ROTATION_RANGE = 270;
const MINI_SENSITIVITY = 0.006;
const MINI_ROTATION = 220;

const DIVISIONS = [
  '1/256', '1/128', '1/64', '1/32', '1/16',
  '1/8', '1/4', '1/2', '1 bar', '2 bars',
];

const activateBtn = document.getElementById('activateBtn');
const repeatBtn = document.getElementById('repeatBtn');
const holdBtn = document.getElementById('holdBtn');
const knobSection = document.getElementById('knobSection');
const grinderKnob = document.getElementById('grinderKnob');
const grinderTop = document.getElementById('grinderTop');
const lockRing = document.getElementById('lockRing');
const boostValueEl = document.getElementById('boostValue');
const knobHint = document.getElementById('knobHint');
const videoCountEl = document.getElementById('videoCount');
const statusEl = document.getElementById('status');
const statusBar = statusEl.parentElement;

let isActive = false;
let repeatActive = false;
let gainPosition = 0;
let activeDrag = null;
let lastY = 0;

let holdBuffer = false;

const repeatState = {
  bpm: 120,
  divIndex: 4,
  speed: 1,
};

const repeatPositions = {
  bpm: positionFromRange(120, 40, 300, false),
  div: 4 / (DIVISIONS.length - 1),
  spd: positionFromRange(1, 0.25, 4, true),
};

function positionFromRange(value, min, max, log) {
  const clamped = Math.max(min, Math.min(max, value));
  if (log) {
    return Math.log(clamped / min) / Math.log(max / min);
  }
  return (clamped - min) / (max - min);
}

function rangeFromPosition(pos, min, max, log) {
  const t = Math.max(0, Math.min(1, pos));
  if (log) return min * Math.pow(max / min, t);
  return min + t * (max - min);
}

function positionToBoost(pos) {
  return MIN_BOOST * Math.pow(MAX_BOOST / MIN_BOOST, pos);
}

function boostToPosition(boost) {
  const clamped = Math.max(MIN_BOOST, Math.min(MAX_BOOST, boost));
  return Math.log(clamped / MIN_BOOST) / Math.log(MAX_BOOST / MIN_BOOST);
}

function formatBoost(value) {
  const clamped = Math.max(MIN_BOOST, Math.min(MAX_BOOST, value));
  const [intPart, decPart] = clamped.toFixed(1).split('.');
  return `${intPart.padStart(4, '0')}.${decPart}`;
}

function getBoost() {
  return positionToBoost(gainPosition);
}

function updateRingIntensity(position) {
  const t = position;
  const blur = 4 + t * 32;
  const outerBlur = 10 + t * 50;
  const spread = t * 4;
  const opacity = 0.08 + t * 0.92;
  const r = Math.round(200 + t * 55);
  const g = Math.round(80 + t * 60);
  const b = Math.round(20 + t * 10);

  lockRing.style.setProperty('--ring-blur', `${blur}px`);
  lockRing.style.setProperty('--ring-blur-outer', `${outerBlur}px`);
  lockRing.style.setProperty('--ring-spread', `${spread}px`);
  lockRing.style.setProperty('--ring-opacity', opacity);
  lockRing.style.setProperty('--ring-color', `rgba(${r}, ${g}, ${b}, ${0.3 + t * 0.7})`);
}

function setKnobRotation(knobEl, position, range) {
  const rotation = position * range - range / 2;
  knobEl.style.transform = `rotate(${rotation}deg)`;
}

function updateGainDisplay() {
  boostValueEl.textContent = formatBoost(getBoost());
  setKnobRotation(grinderTop, gainPosition, ROTATION_RANGE);
  updateRingIntensity(gainPosition);
}

function updateRepeatDisplays() {
  document.querySelector('[data-value="bpm"]').textContent =
    String(Math.round(repeatState.bpm));
  document.querySelector('[data-value="div"]').textContent =
    DIVISIONS[repeatState.divIndex];
  document.querySelector('[data-value="spd"]').textContent =
    `${repeatState.speed.toFixed(1)}×`;

  setKnobRotation(
    document.querySelector('[data-encoder="bpm"] .encoder-knob'),
    repeatPositions.bpm,
    MINI_ROTATION,
  );
  setKnobRotation(
    document.querySelector('[data-encoder="div"] .encoder-knob'),
    repeatPositions.div,
    MINI_ROTATION,
  );
  setKnobRotation(
    document.querySelector('[data-encoder="spd"] .encoder-knob'),
    repeatPositions.spd,
    MINI_ROTATION,
  );
}

function syncRepeatStateFromPositions() {
  repeatState.bpm = Math.round(rangeFromPosition(repeatPositions.bpm, 40, 300, false));
  repeatState.divIndex = Math.round(
    repeatPositions.div * (DIVISIONS.length - 1),
  );
  repeatState.speed = rangeFromPosition(repeatPositions.spd, 0.25, 4, true);
}

let activeEditor = null;

function closeValueEditor(commit) {
  if (!activeEditor) return;

  const { input, display, parse, onCommit } = activeEditor;
  if (commit) {
    const parsed = parse(input.value);
    if (parsed !== null) onCommit(parsed);
  }

  display.classList.remove('editing');
  input.remove();
  activeEditor = null;
}

function openValueEditor({ displayEl, initialValue, inputClass, parse, onCommit }) {
  if (activeEditor) closeValueEditor(false);

  const input = document.createElement('input');
  input.type = 'text';
  input.className = inputClass;
  input.value = initialValue;

  displayEl.classList.add('editing');
  displayEl.parentElement.appendChild(input);
  input.focus();
  input.select();

  activeEditor = { input, display: displayEl, parse, onCommit };

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      closeValueEditor(true);
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      closeValueEditor(false);
    }
  });
  input.addEventListener('blur', () => closeValueEditor(true));
}

function parseGainInput(raw) {
  const v = parseFloat(raw.replace(/[×x]/gi, '').trim());
  if (Number.isNaN(v)) return null;
  return Math.max(MIN_BOOST, Math.min(MAX_BOOST, v));
}

function parseBpmInput(raw) {
  const v = parseInt(raw.trim(), 10);
  if (Number.isNaN(v)) return null;
  return Math.max(40, Math.min(300, v));
}

function parseDivInput(raw) {
  const trimmed = raw.trim().toLowerCase();
  const byLabel = DIVISIONS.findIndex((d) => d.toLowerCase() === trimmed);
  if (byLabel >= 0) return byLabel;

  const asIndex = parseInt(trimmed, 10);
  if (!Number.isNaN(asIndex) && asIndex >= 0 && asIndex < DIVISIONS.length) {
    return asIndex;
  }

  return null;
}

function parseSpdInput(raw) {
  const v = parseFloat(raw.replace(/[×x]/gi, '').trim());
  if (Number.isNaN(v)) return null;
  return Math.max(0.25, Math.min(4, v));
}

const valueEditors = {
  gain: {
    display: () => boostValueEl,
    initial: () => String(getBoost()),
    inputClass: 'lcd-input',
    parse: parseGainInput,
    apply: (value) => {
      gainPosition = boostToPosition(value);
      updateGainDisplay();
      applyBoost();
    },
  },
  bpm: {
    display: () => document.querySelector('[data-value="bpm"]'),
    initial: () => String(Math.round(repeatState.bpm)),
    inputClass: 'mini-input',
    parse: parseBpmInput,
    apply: (value) => {
      repeatPositions.bpm = positionFromRange(value, 40, 300, false);
      applyRepeatParams();
    },
  },
  div: {
    display: () => document.querySelector('[data-value="div"]'),
    initial: () => DIVISIONS[repeatState.divIndex],
    inputClass: 'mini-input',
    parse: parseDivInput,
    apply: (index) => {
      repeatPositions.div = index / (DIVISIONS.length - 1);
      applyRepeatParams();
    },
  },
  spd: {
    display: () => document.querySelector('[data-value="spd"]'),
    initial: () => repeatState.speed.toFixed(1),
    inputClass: 'mini-input',
    parse: parseSpdInput,
    apply: (value) => {
      repeatPositions.spd = positionFromRange(value, 0.25, 4, true);
      applyRepeatParams();
    },
  },
};

function openEditor(kind) {
  const editor = valueEditors[kind];
  if (!editor) return;

  syncRepeatStateFromPositions();
  openValueEditor({
    displayEl: editor.display(),
    initialValue: editor.initial(),
    inputClass: editor.inputClass,
    parse: editor.parse,
    onCommit: editor.apply,
  });
}

function bindValueEditor(kind, ...elements) {
  elements.forEach((el) => {
    el.addEventListener('dblclick', (e) => {
      e.preventDefault();
      e.stopPropagation();
      endDrag();
      openEditor(kind);
    });
  });
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function sendMessage(message) {
  const tab = await getActiveTab();
  if (!tab?.id) return null;

  try {
    return await chrome.tabs.sendMessage(tab.id, message);
  } catch {
    return null;
  }
}

async function applyBoost() {
  if (isActive) {
    await sendMessage({ type: 'SET_BOOST', boost: getBoost() });
  }
}

async function applyRepeatParams() {
  syncRepeatStateFromPositions();
  updateRepeatDisplays();
  await sendMessage({
    type: 'SET_REPEAT_PARAMS',
    params: {
      bpm: repeatState.bpm,
      divisionIndex: repeatState.divIndex,
      speed: repeatState.speed,
      holdBuffer,
    },
  });
}

function formatVideoCount(count) {
  return `${String(count).padStart(2, '0')} SRC`;
}

async function refreshState() {
  const state = await sendMessage({ type: 'GET_STATE' });
  if (!state) {
    videoCountEl.textContent = '-- SRC';
    statusEl.textContent = 'NO SIG';
    return;
  }

  videoCountEl.textContent = formatVideoCount(state.videoCount);

  if (state.isActive) {
    isActive = true;
    gainPosition = boostToPosition(state.boost);
    activateBtn.classList.add('active');
    activateBtn.querySelector('.btn-text').textContent = 'ON AIR';
    statusEl.textContent = `BST ${String(state.boostedCount).padStart(2, '0')}`;
    statusBar.classList.add('active');
  }

  if (state.repeat) {
    repeatActive = state.repeat.active;
    holdBuffer = state.repeat.holdBuffer ?? false;
    repeatState.bpm = state.repeat.bpm;
    repeatState.divIndex = state.repeat.divisionIndex;
    repeatState.speed = state.repeat.speed;
    repeatPositions.bpm = positionFromRange(state.repeat.bpm, 40, 300, false);
    repeatPositions.div = state.repeat.divisionIndex / (DIVISIONS.length - 1);
    repeatPositions.spd = positionFromRange(state.repeat.speed, 0.25, 4, true);
    setRepeatUI(repeatActive);
    setHoldUI(holdBuffer);
  }

  updateGainDisplay();
  updateRepeatDisplays();
}

function setActiveUI(active) {
  isActive = active;
  activateBtn.classList.toggle('active', active);
  activateBtn.querySelector('.btn-text').textContent = active ? 'ON AIR' : 'BOOST';
  statusBar.classList.toggle('active', active);
  statusEl.textContent = active ? 'LIVE' : 'STBY';
}

function setRepeatUI(active) {
  repeatActive = active;
  repeatBtn.classList.toggle('active', active);
  repeatBtn.querySelector('.btn-text').textContent = active ? 'RPT ON' : 'REPEAT';
}

function setHoldUI(active) {
  holdBuffer = active;
  holdBtn.classList.toggle('active', active);
}

function startDrag(target, clientY) {
  activeDrag = target;
  lastY = clientY;
  target.assembly.classList.add('locked');
  if (target.kind === 'gain') {
    knobSection.classList.add('locked');
    knobHint.textContent = 'LOCKED · DRAG ↑↓';
  }
}

function endDrag() {
  if (!activeDrag) return;
  activeDrag.assembly.classList.remove('locked');
  if (activeDrag.kind === 'gain') {
    knobSection.classList.remove('locked');
    knobHint.textContent = 'DRAG ↑↓ · DBL-CLK TYPE';
  }
  activeDrag = null;
}

function onDragMove(clientY) {
  if (!activeDrag) return;

  const deltaY = clientY - lastY;
  lastY = clientY;
  const sensitivity = activeDrag.kind === 'gain' ? SENSITIVITY : MINI_SENSITIVITY;

  activeDrag.position = Math.max(
    0,
    Math.min(1, activeDrag.position - deltaY * sensitivity),
  );

  if (activeDrag.kind === 'gain') {
    gainPosition = activeDrag.position;
    updateGainDisplay();
    applyBoost();
    return;
  }

  repeatPositions[activeDrag.kind] = activeDrag.position;
  applyRepeatParams();
}

const gainDrag = {
  kind: 'gain',
  assembly: grinderKnob,
  get position() { return gainPosition; },
  set position(v) { gainPosition = v; },
};

grinderKnob.addEventListener('mousedown', (e) => {
  if (e.detail > 1) return;
  e.preventDefault();
  startDrag(gainDrag, e.clientY);
});

bindValueEditor('gain', grinderKnob, boostValueEl);

document.querySelectorAll('[data-encoder]').forEach((el) => {
  const kind = el.dataset.encoder;
  const assembly = el.querySelector('.encoder-assembly');
  const valueEl = el.querySelector('[data-value]');
  const drag = {
    kind,
    assembly,
    get position() { return repeatPositions[kind]; },
    set position(v) { repeatPositions[kind] = v; },
  };

  assembly.addEventListener('mousedown', (e) => {
    if (e.detail > 1) return;
    e.preventDefault();
    startDrag(drag, e.clientY);
  });

  bindValueEditor(kind, assembly, valueEl);
});

document.addEventListener('mousemove', (e) => onDragMove(e.clientY));
document.addEventListener('mouseup', endDrag);
document.addEventListener('touchend', endDrag);

activateBtn.addEventListener('click', async () => {
  if (isActive) {
    const res = await sendMessage({ type: 'DEACTIVATE' });
    if (res?.success) setActiveUI(false);
  } else {
    const res = await sendMessage({
      type: 'ACTIVATE',
      boost: getBoost(),
    });
    if (res?.success) {
      setActiveUI(true);
      statusEl.textContent = `BST ${String(res.videoCount).padStart(2, '0')}`;
    }
  }
});

holdBtn.addEventListener('click', async () => {
  const next = !holdBuffer;
  setHoldUI(next);
  await applyRepeatParams();
});

repeatBtn.addEventListener('click', async () => {
  const next = !repeatActive;
  const res = await sendMessage({ type: 'TRIGGER_REPEAT', active: next });
  if (res?.success) setRepeatUI(next);
});

updateGainDisplay();
updateRepeatDisplays();
refreshState();
