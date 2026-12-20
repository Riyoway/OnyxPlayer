import { toggleFilter, getActiveFilters } from './audio-engine.js';
import { getAudioPlayer } from './player.js';

const api = window.onyxAPI;

const shortcutInput = document.getElementById('shortcut-input');
const shortcutCapture = document.getElementById('shortcut-capture');
const shortcutDisplay = document.getElementById('shortcut-display');
const shortcutHint = document.getElementById('shortcut-hint');
const trayToggle = document.getElementById('tray-toggle');
const trayCheckbox = document.getElementById('tray-checkbox');
const formatDropdown = document.getElementById('format-dropdown');
const formatOptions = document.querySelectorAll('.format-option');
const selectedFormatText = document.getElementById('selected-format-text');
const filterDropdown = document.getElementById('custom-dropdown');
const selectedFilterText = document.getElementById('selected-filter-text');
const filterOptions = document.querySelectorAll('.filter-option');
const volumeSlider = document.getElementById('volume-slider') || { value: 0.5 };
const opacitySlider = document.getElementById('opacity-slider');
const opacityValue = document.getElementById('opacity-value');

let isRecordingShortcut = false;

let currentFormat = 'm4a';

function applyOpacity(val) {
  const alpha = parseFloat(val);
  document.documentElement.style.setProperty('--bg-color', `rgba(15, 15, 15, ${alpha})`);
  document.documentElement.style.setProperty('--panel-bg', `rgba(20, 20, 20, ${Math.min(alpha + 0.1, 1)})`);
}

async function saveSettings() {
  const audioPlayer = getAudioPlayer();
  const newSettings = {
    shortcut: shortcutInput.value,
    closeToTray: trayCheckbox.checked,
    downloadFormat: currentFormat,
    volume: parseFloat(audioPlayer.volume),
    opacity: opacitySlider ? parseFloat(opacitySlider.value) : 0.85,
  };
  await api.saveSettings(newSettings);
}

export async function initSettings() {
  const settings = await api.getSettings();
  shortcutInput.value = settings.shortcut;
  trayCheckbox.checked = settings.closeToTray;
  if (trayToggle) trayToggle.classList.toggle('checked', trayCheckbox.checked);
  currentFormat = settings.downloadFormat || 'm4a';
  const activeOpt = Array.from(formatOptions).find(o => o.dataset.value === currentFormat) || formatOptions[0];
  if (activeOpt) {
    formatOptions.forEach(o => o.classList.remove('active'));
    activeOpt.classList.add('active');
    selectedFormatText.textContent = activeOpt.textContent;
  }
  const audioPlayer = getAudioPlayer();
  if (volumeSlider && volumeSlider.tagName === 'INPUT') volumeSlider.value = settings.volume || 0.5;
  audioPlayer.volume = settings.volume || 0.5;

  if (shortcutDisplay) shortcutDisplay.textContent = settings.shortcut || 'CommandOrControl+Q';

  const opacity = settings.opacity ?? 0.85;
  if (opacitySlider) opacitySlider.value = opacity;
  if (opacityValue) opacityValue.textContent = Math.round(opacity * 100) + '%';
  applyOpacity(opacity);

  return settings;
}

filterDropdown.addEventListener('click', () => filterDropdown.classList.toggle('open'));
formatDropdown.addEventListener('click', () => formatDropdown.classList.toggle('open'));

trayToggle.addEventListener('click', async () => {
  trayCheckbox.checked = !trayCheckbox.checked;
  trayToggle.classList.toggle('checked', trayCheckbox.checked);
  await saveSettings();
});

if (shortcutCapture) {
  shortcutCapture.addEventListener('click', () => {
    isRecordingShortcut = true;
    shortcutCapture.classList.add('recording');
    if (shortcutHint) shortcutHint.textContent = 'Press keys...';
    if (shortcutDisplay) shortcutDisplay.textContent = '...';
  });

  document.addEventListener('keydown', (e) => {
    if (!isRecordingShortcut) return;
    e.preventDefault();
    e.stopPropagation();

    const parts = [];
    if (e.ctrlKey || e.metaKey) parts.push('CommandOrControl');
    if (e.altKey) parts.push('Alt');
    if (e.shiftKey) parts.push('Shift');

    const key = e.key;
    const ignore = ['Control', 'Meta', 'Alt', 'Shift'];
    if (ignore.includes(key)) return;

    const keyName = key.length === 1 ? key.toUpperCase() : key;
    parts.push(keyName);

    const combo = parts.join('+');
    shortcutInput.value = combo;
    if (shortcutDisplay) shortcutDisplay.textContent = combo;
    if (shortcutHint) shortcutHint.textContent = 'Click to record';
    shortcutCapture.classList.remove('recording');
    isRecordingShortcut = false;
    saveSettings();
  });

  document.addEventListener('click', (e) => {
    if (isRecordingShortcut && !shortcutCapture.contains(e.target)) {
      shortcutCapture.classList.remove('recording');
      if (shortcutHint) shortcutHint.textContent = 'Click to record';
      if (shortcutDisplay) shortcutDisplay.textContent = shortcutInput.value || 'CommandOrControl+Q';
      isRecordingShortcut = false;
    }
  });
}

if (opacitySlider) {
  opacitySlider.addEventListener('input', (e) => {
    const val = e.target.value;
    if (opacityValue) opacityValue.textContent = Math.round(val * 100) + '%';
    applyOpacity(val);
  });
  opacitySlider.addEventListener('change', async () => { await saveSettings(); });
}

function updateFilterDisplay() {
  const active = getActiveFilters();
  if (active.size === 0) {
    selectedFilterText.textContent = 'No Filter';
    filterOptions.forEach(o => o.classList.toggle('active', o.dataset.value === ''));
  } else {
    selectedFilterText.textContent = `${active.size} filter${active.size > 1 ? 's' : ''} active`;
    filterOptions.forEach(o => {
      o.classList.toggle('active', active.has(o.dataset.value));
    });
  }
}

filterOptions.forEach(opt => {
  opt.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleFilter(e.target.dataset.value, getAudioPlayer());
    updateFilterDisplay();
  });
});

formatOptions.forEach(opt => {
  opt.addEventListener('click', async (e) => {
    e.stopPropagation();
    formatOptions.forEach(o => o.classList.remove('active'));
    e.target.classList.add('active');
    selectedFormatText.textContent = e.target.textContent;
    currentFormat = e.target.dataset.value;
    formatDropdown.classList.remove('open');
    await saveSettings();
  });
});

document.addEventListener('click', (e) => {
  if (!filterDropdown.contains(e.target)) filterDropdown.classList.remove('open');
  if (!formatDropdown.contains(e.target)) formatDropdown.classList.remove('open');
});

if (volumeSlider && volumeSlider.tagName === 'INPUT') {
  volumeSlider.addEventListener('input', (e) => { getAudioPlayer().volume = e.target.value; });
  volumeSlider.addEventListener('change', async () => { await saveSettings(); });
}
