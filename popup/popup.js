const MIN_BOOST = 1;
const MAX_BOOST = 1000;
const SENSITIVITY = 0.004;
const ROTATION_RANGE = 270;

const activateBtn = document.getElementById('activateBtn');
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
let position = 0;
let isDragging = false;
let lastY = 0;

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
  return positionToBoost(position);
}

function updateRingIntensity() {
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

function updateDisplay() {
  const boost = getBoost();
  boostValueEl.textContent = formatBoost(boost);
  const rotation = position * ROTATION_RANGE - ROTATION_RANGE / 2;
  grinderTop.style.transform = `rotate(${rotation}deg)`;
  updateRingIntensity();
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

function formatVideoCount(count) {
  const n = String(count).padStart(2, '0');
  return count === 1 ? `${n} SRC` : `${n} SRC`;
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
    position = boostToPosition(state.boost);
    activateBtn.classList.add('active');
    activateBtn.querySelector('.btn-text').textContent = 'ON AIR';
    statusEl.textContent = `BST ${String(state.boostedCount).padStart(2, '0')}`;
    statusBar.classList.add('active');
  }

  updateDisplay();
}

function setActiveUI(active) {
  isActive = active;
  activateBtn.classList.toggle('active', active);
  activateBtn.querySelector('.btn-text').textContent = active ? 'ON AIR' : 'BOOST';
  statusBar.classList.toggle('active', active);
  statusEl.textContent = active ? 'LIVE' : 'STBY';
}

function startDrag(clientY) {
  isDragging = true;
  lastY = clientY;
  grinderKnob.classList.add('locked');
  knobSection.classList.add('locked');
  knobHint.textContent = 'LOCKED · DRAG ↑↓';
}

function endDrag() {
  if (!isDragging) return;
  isDragging = false;
  grinderKnob.classList.remove('locked');
  knobSection.classList.remove('locked');
  knobHint.textContent = 'HOLD · DRAG ↑↓';
}

function onDragMove(clientY) {
  if (!isDragging) return;

  const deltaY = clientY - lastY;
  lastY = clientY;

  position = Math.max(0, Math.min(1, position - deltaY * SENSITIVITY));
  updateDisplay();
  applyBoost();
}

grinderKnob.addEventListener('mousedown', (e) => {
  e.preventDefault();
  startDrag(e.clientY);
});

document.addEventListener('mousemove', (e) => {
  onDragMove(e.clientY);
});

document.addEventListener('mouseup', endDrag);

grinderKnob.addEventListener('touchstart', (e) => {
  e.preventDefault();
  startDrag(e.touches[0].clientY);
}, { passive: false });

document.addEventListener('touchmove', (e) => {
  if (isDragging) {
    onDragMove(e.touches[0].clientY);
  }
}, { passive: true });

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

updateDisplay();
refreshState();
