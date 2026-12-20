import { reapplyFilters } from './audio-engine.js';
import { setItemDetails, setThumbnail } from './track-details.js';

const api = window.onyxAPI;

const audioPlayer = document.getElementById('audio-player');
const playPauseBtn = document.getElementById('play-pause-btn');
const playIcon = document.getElementById('play-icon');
const pauseIcon = document.getElementById('pause-icon');
const progress = document.getElementById('progress');
const progressContainer = document.getElementById('progress-container');
const currentTimeEl = document.getElementById('current-time');
const totalTimeEl = document.getElementById('total-time');
const liveBadge = document.getElementById('live-badge');
const trackTitle = document.getElementById('track-title');
const trackArtist = document.getElementById('track-artist');
const trackThumb = document.getElementById('track-thumb');
const placeholderSvg = document.getElementById('placeholder-svg');
const queueList = document.getElementById('queue-list');
const queueCount = document.getElementById('queue-count');
const loopBtn = document.getElementById('loop-btn');
const loopBadge = document.getElementById('loop-badge');
const downloadBtn = document.getElementById('download-btn');
const prevBtn = document.getElementById('prev-btn');
const nextBtn = document.getElementById('next-btn');

let queue = [];
let currentIndex = -1;
let loopMode = 0;
let loadedPlaylistName = '';

export function getQueue() { return queue; }
export function setQueue(q) { queue = q; }
export function getCurrentIndex() { return currentIndex; }
export function getAudioPlayer() { return audioPlayer; }
export function getLoadedPlaylistName() { return loadedPlaylistName; }
export function setLoadedPlaylistName(name) { loadedPlaylistName = name; }

function formatTime(seconds) {
  if (isNaN(seconds) || seconds === Infinity) return '0:00';
  const min = Math.floor(seconds / 60);
  const sec = Math.floor(seconds % 60);
  return `${min}:${sec < 10 ? '0' : ''}${sec}`;
}

function updatePlayState(isPlaying) {
  playIcon.style.display = isPlaying ? 'none' : 'block';
  pauseIcon.style.display = isPlaying ? 'block' : 'none';
  progress.classList.toggle('waviness', isPlaying);
}

function resetUI() {
  trackTitle.textContent = 'No Track Loaded';
  trackArtist.textContent = 'Ready to play';
  trackThumb.style.display = 'none';
  placeholderSvg.style.display = 'block';
  downloadBtn.classList.add('disabled');
}

export function renderQueue() {
  queueList.replaceChildren();
  const entries = document.createDocumentFragment();
  queue.forEach((track, index) => {
    const item = document.createElement('div');
    item.className = `track-item interactive-element ${index === currentIndex ? 'active' : ''}`;
    item.innerHTML = `<img alt="" loading="lazy"><div class="track-item-info"><div class="track-item-title truncate"></div><div class="track-item-channel truncate"></div></div><button class="action-btn q-remove interactive-element" title="Remove"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12 19 6.41z"/></svg></button>`;
    setItemDetails(item, track.title, track.channel, track.thumbnail);
    item.addEventListener('click', (e) => { if (!e.target.classList.contains('q-remove')) playTrack(index); });
    item.querySelector('.q-remove').addEventListener('click', (e) => { e.stopPropagation(); removeFromQueue(index); });
    entries.appendChild(item);
  });
  queueList.appendChild(entries);
  queueCount.textContent = `${queue.length} TRACK${queue.length !== 1 ? 'S' : ''}`;
}

function removeFromQueue(index) {
  queue.splice(index, 1);
  if (index === currentIndex) { audioPlayer.pause(); currentIndex = -1; resetUI(); }
  else if (index < currentIndex) currentIndex--;
  renderQueue();
}

export function addToQueue(track) {
  queue.push(track);
  if (currentIndex === -1) playTrack(0);
  else renderQueue();
}

export async function playTrack(index) {
  if (index < 0 || index >= queue.length) return;
  currentIndex = index;
  const track = queue[index];

  trackTitle.textContent = track.title || 'Loading...';
  trackArtist.textContent = track.channel || 'Searching...';
  setThumbnail(trackThumb, track.thumbnail);
  trackThumb.style.display = 'block';
  placeholderSvg.style.display = 'none';

  if (track.isLive) {
    liveBadge.style.display = 'block';
    currentTimeEl.style.display = 'none';
    totalTimeEl.style.display = 'none';
    progressContainer.classList.add('disabled');
    progress.style.width = '100%';
    downloadBtn.classList.add('disabled');
  } else {
    liveBadge.style.display = 'none';
    currentTimeEl.style.display = 'block';
    totalTimeEl.style.display = 'block';
    totalTimeEl.textContent = formatTime(track.duration);
    progressContainer.classList.remove('disabled');
    downloadBtn.classList.remove('disabled');
  }
  renderQueue();

  const proxyUrl = await api.getProxyUrl(track.url);
  if (proxyUrl) {
    audioPlayer.src = proxyUrl;
    audioPlayer.load();
    audioPlayer.play().then(() => {
      updatePlayState(true);
      reapplyFilters(audioPlayer);
    }).catch(e => {
      if (e.name !== 'AbortError') { trackTitle.textContent = 'Playback Error'; updatePlayState(false); }
    });
  }
}

playPauseBtn.addEventListener('click', () => {
  audioPlayer.paused ? audioPlayer.play() : audioPlayer.pause();
  updatePlayState(!audioPlayer.paused);
});

audioPlayer.addEventListener('timeupdate', () => {
  if (queue[currentIndex]?.isLive) return;
  if (!isNaN(audioPlayer.duration)) {
    progress.style.width = `${(audioPlayer.currentTime / audioPlayer.duration) * 100}%`;
    currentTimeEl.textContent = formatTime(audioPlayer.currentTime);
  }
});

audioPlayer.addEventListener('ended', () => {
  if (loopMode === 1) { audioPlayer.currentTime = 0; audioPlayer.play(); }
  else if (currentIndex < queue.length - 1) playTrack(currentIndex + 1);
  else if (loopMode === 2) playTrack(0);
  else updatePlayState(false);
});

loopBtn.addEventListener('click', () => {
  loopMode = (loopMode + 1) % 3;
  loopBtn.classList.toggle('active', loopMode > 0);
  loopBadge.style.display = loopMode === 1 ? 'block' : 'none';
  loopBadge.textContent = '1';
});

downloadBtn.addEventListener('click', () => {
  if (currentIndex !== -1 && !queue[currentIndex].isLive) {
    api.downloadSong(queue[currentIndex].url, queue[currentIndex].title);
  }
});

prevBtn.addEventListener('click', () => { if (currentIndex > 0) playTrack(currentIndex - 1); });
nextBtn.addEventListener('click', () => {
  if (currentIndex < queue.length - 1) playTrack(currentIndex + 1);
  else if (loopMode === 2) playTrack(0);
});

progressContainer.addEventListener('click', (e) => {
  if (queue[currentIndex]?.isLive || isNaN(audioPlayer.duration)) return;
  audioPlayer.currentTime = (e.offsetX / progressContainer.clientWidth) * audioPlayer.duration;
});
