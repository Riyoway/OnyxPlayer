import { setItemDetails } from './track-details.js';
import { addToQueue, renderQueue, setQueue, playTrack, getQueue, getLoadedPlaylistName, setLoadedPlaylistName } from './player.js';
import { showModal } from './modal.js';
import { getCurrentLayout } from './layout.js';

const api = window.onyxAPI;

const settingsView = document.getElementById('settings-view');
const playlistsView = document.getElementById('playlists-view');
const playlistsList = document.getElementById('playlists-list');
const resultsView = document.getElementById('results-view');
const resultsList = document.getElementById('results-list');
const queueSection = document.getElementById('queue-section');
const urlInput = document.getElementById('url-input');
const addBtn = document.getElementById('add-btn');
const vUrlInput = document.getElementById('v-url-input');
const vAddBtn = document.getElementById('v-add-btn');
const closeViewBtns = document.querySelectorAll('.close-view');
const searchToggle = document.getElementById('search-toggle');
const queueHeader = document.getElementById('queue-header');
const queueChevron = document.getElementById('queue-chevron');
const settingsBtn = document.getElementById('settings-btn');
const saveQueueBtn = document.getElementById('save-queue-btn');
const loadPlaylistsBtn = document.getElementById('load-playlists-btn');
const closeBtn = document.getElementById('close-btn');
const saveField = document.getElementById('save-field');
const saveNameInput = document.getElementById('save-name-input');
const saveConfirmBtn = document.getElementById('save-confirm-btn');
const saveCancelBtn = document.getElementById('save-cancel-btn');
const saveOverwriteHint = document.getElementById('save-overwrite-hint');

const onyxPanels = [settingsView, playlistsView, resultsView, queueSection];

let allSearchResults = [];
const SEARCH_PAGE_SIZE = 10;
let searchRenderedCount = 0;
let existingPlaylistNames = [];

function getVerticalResizeKey() {
  const queueOpen = document.body.classList.contains('queue-expanded');
  const rightPanelOpen = resultsView?.classList.contains('open')
    || settingsView?.classList.contains('open')
    || playlistsView?.classList.contains('open');
  if (rightPanelOpen && queueOpen) return 'both';
  if (rightPanelOpen) return 'search';
  if (queueOpen) return 'queue';
  return 'collapsed';
}

function nextFrame() {
  return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
}

export async function togglePanel(panel) {
  if (!panel) return;
  const isVertical = getCurrentLayout() === 'vertical';
  if (isVertical && panel === queueSection) return;

  const isOpening = !panel.classList.contains('open');
  onyxPanels.forEach(p => {
    if (p && (!isVertical || p !== queueSection)) p.classList.remove('open');
  });

  if (isOpening) {
    await nextFrame();
    panel.classList.add('open');
    if (isVertical) {
      await api.resizeWindow(getVerticalResizeKey());
    } else {
      await api.resizeWindow(true);
    }
  } else {
    panel.classList.remove('open');
    if (isVertical) {
      await api.resizeWindow(getVerticalResizeKey());
    } else {
      await new Promise(r => setTimeout(r, 350));
      await api.resizeWindow(false);
    }
  }
}

async function toggleVerticalQueue() {
  const isExpanding = !document.body.classList.contains('queue-expanded');
  document.body.classList.toggle('queue-expanded', isExpanding);
  document.body.classList.add('queue-visible');
  await api.resizeWindow(getVerticalResizeKey());
}

export async function closeAllPanels() {
  const isVertical = getCurrentLayout() === 'vertical';

  onyxPanels.forEach(p => {
    if (isVertical && p === queueSection) return;
    if (p) p.classList.remove('open');
  });

  if (!isVertical) {
    await new Promise(r => setTimeout(r, 350));
    api.resizeWindow(false);
  } else {
    await api.resizeWindow(getVerticalResizeKey());
  }
}

let isSearching = false;

function showSearchLoading() {
  const isVertical = getCurrentLayout() === 'vertical';
  resultsList.innerHTML = '<div class="search-loading"><div class="search-spinner"></div><span class="search-loading-text">Searching...</span></div>';
  onyxPanels.forEach(p => {
    if (isVertical && p === queueSection) return;
    if (p !== resultsView) p.classList.remove('open');
  });
  resultsView.classList.add('open');
  if (isVertical) {
    api.resizeWindow(getVerticalResizeKey());
  } else {
    api.resizeWindow(true);
  }
}

async function handleInput(input, inputEl) {
  if (!input || isSearching) return;
  isSearching = true;
  showSearchLoading();
  try {
    const results = await api.getVideoInfo(input);
    if (!results || results.length === 0) {
      resultsList.innerHTML = '<div class="search-loading"><span class="search-loading-text">No results found</span></div>';
      isSearching = false;
      return;
    }
    if (results.length === 1) {
      addToQueue(results[0]);
      if (inputEl) inputEl.value = '';
      closeAllPanels();
    } else {
      if (inputEl) inputEl.value = '';
      renderSearchResults(results);
    }
  } catch (err) {
    resultsList.innerHTML = '<div class="search-loading"><span class="search-loading-text">Search failed</span></div>';
  }
  isSearching = false;
}

function appendSearchItems(startIndex, count) {
  const end = Math.min(startIndex + count, allSearchResults.length);
  for (let i = startIndex; i < end; i++) {
    const res = allSearchResults[i];
    const item = document.createElement('div');
    item.className = 'search-item interactive-element track-item';
    item.innerHTML = `<img alt="" loading="lazy"><div class="search-item-info track-item-info"><div class="search-item-title track-item-title truncate"></div><div class="search-item-channel track-item-channel truncate"></div></div><button class="search-item-play action-btn interactive-element" title="Play"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></button>`;
    setItemDetails(item, res.title, res.channel, res.thumbnail);
    item.querySelector('.search-item-play').addEventListener('click', (e) => {
      e.stopPropagation();
      addToQueue(res);
      closeAllPanels();
      urlInput.value = '';
      if (vUrlInput) vUrlInput.value = '';
    });
    resultsList.appendChild(item);
  }
  searchRenderedCount = end;
}

function renderSearchResults(results) {
  const isVertical = getCurrentLayout() === 'vertical';
  allSearchResults = results;
  searchRenderedCount = 0;
  resultsList.replaceChildren();
  appendSearchItems(0, SEARCH_PAGE_SIZE);
  onyxPanels.forEach(p => {
    if (isVertical && p === queueSection) return;
    p.classList.remove('open');
  });
  resultsView.classList.add('open');
  if (isVertical) {
    api.resizeWindow(getVerticalResizeKey());
  } else {
    api.resizeWindow(true);
  }
}

resultsList.addEventListener('scroll', () => {
  if (searchRenderedCount >= allSearchResults.length) return;
  const { scrollTop, scrollHeight, clientHeight } = resultsList;
  if (scrollTop + clientHeight >= scrollHeight - 40) {
    appendSearchItems(searchRenderedCount, SEARCH_PAGE_SIZE);
  }
});

async function refreshPlaylistNames() {
  try {
    const playlists = await api.getPlaylists() || [];
    existingPlaylistNames = playlists.map(p => p.name);
  } catch { existingPlaylistNames = []; }
}

export async function renderSavedPlaylists() {
  try {
    const playlists = await api.getPlaylists() || [];
    existingPlaylistNames = playlists.map(p => p.name);
    if (!playlistsList) return;
    playlistsList.replaceChildren();
    if (!Array.isArray(playlists) || playlists.length === 0) {
      playlistsList.innerHTML = '<div style="padding: 20px; text-align: center; color: var(--text-muted); font-size: 13px;">No saved playlists found</div>';
      return;
    }
    playlists.forEach(pl => {
      if (!pl || !pl.tracks) return;
      const item = document.createElement('div');
      item.className = 'track-item interactive-element';
      item.style.cursor = 'pointer';
      item.innerHTML = `<img alt="" loading="lazy"><div class="track-item-info"><div class="track-item-title truncate"></div><div class="track-item-channel truncate"></div></div><div class="queue-actions"><button class="action-btn delete interactive-element" title="Delete"><svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg></button></div>`;
      setItemDetails(item, pl.name, `${pl.tracks.length} tracks`, pl.tracks[0]?.thumbnail);
      item.addEventListener('click', (e) => {
        if (e.target.closest('.delete')) return;
        setLoadedPlaylistName(pl.name);
        setQueue([...pl.tracks]);
        renderQueue();
        closeAllPanels();
        playTrack(0);
      });
      item.querySelector('.delete').addEventListener('click', async (e) => {
        e.stopPropagation();
        const confirmed = await showModal({
          title: 'Delete Playlist',
          message: `Are you sure you want to delete "${pl.name}"?`,
          okText: 'Delete',
          cancelText: 'Cancel',
        });
        if (confirmed) {
          await api.deletePlaylist(pl.name);
          if (getLoadedPlaylistName() === pl.name) setLoadedPlaylistName('');
          renderSavedPlaylists();
        }
      });
      playlistsList.appendChild(item);
    });
  } catch (err) { console.error('Failed to render playlists:', err); }
}

if (searchToggle) searchToggle.addEventListener('click', () => togglePanel(resultsView));
if (queueHeader) queueHeader.addEventListener('click', (e) => {
  if (e.target.closest('.action-btn')) return;
  if (getCurrentLayout() === 'vertical') { toggleVerticalQueue(); return; }
  togglePanel(queueSection);
});
if (queueChevron) queueChevron.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleVerticalQueue();
});
const queuePanelHeader = queueSection?.querySelector('.panel-header');
if (queuePanelHeader) queuePanelHeader.addEventListener('click', (e) => {
  if (e.target.closest('.action-btn')) return;
  if (getCurrentLayout() === 'vertical') toggleVerticalQueue();
});
if (settingsBtn) settingsBtn.addEventListener('click', () => togglePanel(settingsView));
if (loadPlaylistsBtn) loadPlaylistsBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  togglePanel(playlistsView);
  renderSavedPlaylists();
});

closeViewBtns.forEach(btn => btn.addEventListener('click', closeAllPanels));
closeBtn.addEventListener('click', () => {
  api.hideWindow();
});

addBtn.addEventListener('click', () => handleInput(urlInput.value, urlInput));
urlInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') handleInput(urlInput.value, urlInput); });

if (vAddBtn) vAddBtn.addEventListener('click', () => handleInput(vUrlInput.value, vUrlInput));
if (vUrlInput) vUrlInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') handleInput(vUrlInput.value, vUrlInput); });

function closeSaveField() {
  if (saveField) saveField.classList.remove('open');
  if (saveNameInput) saveNameInput.value = '';
  if (saveOverwriteHint) { saveOverwriteHint.textContent = ''; saveOverwriteHint.classList.remove('visible'); }
}

async function openSaveField() {
  if (!saveField) return;
  refreshPlaylistNames();
  const isVertical = getCurrentLayout() === 'vertical';
  if (isVertical && !document.body.classList.contains('queue-expanded')) {
    document.body.classList.add('queue-expanded');
    await api.resizeWindow(getVerticalResizeKey());
  }
  const loaded = getLoadedPlaylistName();
  if (loaded) {
    saveNameInput.value = loaded;
    checkOverwrite(loaded);
  } else {
    saveNameInput.value = '';
  }
  saveField.classList.add('open');
  setTimeout(() => saveNameInput.focus(), 50);
}

function checkOverwrite(name) {
  if (!name || !saveOverwriteHint) return;
  const trimmed = name.trim();
  if (trimmed && existingPlaylistNames.includes(trimmed)) {
    saveOverwriteHint.textContent = `"${trimmed}" already exists — will overwrite`;
    saveOverwriteHint.classList.add('visible');
  } else {
    saveOverwriteHint.textContent = '';
    saveOverwriteHint.classList.remove('visible');
  }
}

async function confirmSave() {
  const name = saveNameInput?.value?.trim();
  if (!name) return;
  const q = getQueue();
  if (q.length === 0) return;
  await api.savePlaylist({ name, tracks: [...q] });
  setLoadedPlaylistName(name);
  closeSaveField();
  renderSavedPlaylists();
}

if (saveNameInput) {
  saveNameInput.addEventListener('input', () => checkOverwrite(saveNameInput.value));
  saveNameInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') confirmSave(); });
}
if (saveConfirmBtn) saveConfirmBtn.addEventListener('click', (e) => { e.stopPropagation(); confirmSave(); });
if (saveCancelBtn) saveCancelBtn.addEventListener('click', (e) => { e.stopPropagation(); closeSaveField(); });

saveQueueBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  const q = getQueue();
  if (q.length === 0) return;
  if (saveField.classList.contains('open')) {
    closeSaveField();
  } else {
    openSaveField();
  }
});
