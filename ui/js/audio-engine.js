let audioCtx;
let source, highpassNode, lowpassNode, bassNode, compressorNode, pannerNode, echoNode, echoGain;
let pannerInterval;
let activeFilters = new Set();

export function getActiveFilters() { return activeFilters; }

export function initAudioEngine(audioPlayer) {
  try {
    if (audioCtx) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    source = audioCtx.createMediaElementSource(audioPlayer);

    highpassNode = audioCtx.createBiquadFilter();
    highpassNode.type = 'highpass';
    highpassNode.frequency.value = 0;

    lowpassNode = audioCtx.createBiquadFilter();
    lowpassNode.type = 'lowpass';
    lowpassNode.frequency.value = 22050;

    compressorNode = audioCtx.createDynamicsCompressor();
    compressorNode.threshold.value = 0;
    compressorNode.ratio.value = 1;

    bassNode = audioCtx.createBiquadFilter();
    bassNode.type = 'lowshelf'; bassNode.frequency.value = 200; bassNode.gain.value = 0;

    pannerNode = audioCtx.createStereoPanner();
    pannerNode.pan.value = 0;

    echoNode = audioCtx.createDelay();
    echoNode.delayTime.value = 0;

    echoGain = audioCtx.createGain();
    echoGain.gain.value = 0;

    source.connect(highpassNode);
    highpassNode.connect(lowpassNode);
    lowpassNode.connect(bassNode);
    bassNode.connect(compressorNode);
    compressorNode.connect(pannerNode);
    pannerNode.connect(audioCtx.destination);

    source.connect(echoNode);
    echoNode.connect(echoGain);
    echoGain.connect(echoNode); // Feed the delayed signal back into the echo.
    echoGain.connect(pannerNode);
  } catch (e) { console.error('[WebAudio] Init failed:', e); }
}

function start3DAnimation() {
  clearInterval(pannerInterval);
  let angle = 0;
  pannerInterval = setInterval(() => {
    if (pannerNode) { pannerNode.pan.value = Math.sin(angle); angle += 0.05; }
  }, 50);
}

export function toggleFilter(filter, audioPlayer) {
  if (activeFilters.has(filter)) {
    activeFilters.delete(filter);
  } else {
    if (filter === '') { activeFilters.clear(); } else { activeFilters.add(filter); }
  }
  applyActiveFilters(audioPlayer);
}

function applyActiveFilters(audioPlayer) {
  initAudioEngine(audioPlayer);
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  if (!bassNode) return;

  // Reset all nodes to flat/bypassed state
  highpassNode.frequency.value = 0;
  lowpassNode.frequency.value = 22050;
  compressorNode.threshold.value = 0;
  compressorNode.ratio.value = 1;
  bassNode.gain.value = 0;
  pannerNode.pan.value = 0;
  echoNode.delayTime.value = 0;
  echoGain.gain.value = 0;

  audioPlayer.playbackRate = 1.0;
  audioPlayer.preservesPitch = true;
  clearInterval(pannerInterval);

  if (activeFilters.size === 0) return;

  for (const f of activeFilters) {
    switch (f) {
      case 'bassboost': bassNode.gain.value = 10; break;
      case '3d': start3DAnimation(); break;
      case 'echo': echoNode.delayTime.value = 0.4; echoGain.gain.value = 0.3; break;
      case 'nightcore': audioPlayer.playbackRate = 1.25; audioPlayer.preservesPitch = false; break;
      case 'vaporwave': audioPlayer.playbackRate = 0.8; audioPlayer.preservesPitch = false; bassNode.gain.value = 5; break;

      case 'slowed':
        audioPlayer.playbackRate = 0.8;
        audioPlayer.preservesPitch = false;
        break;
      case 'ultra_slowed':
        audioPlayer.playbackRate = 0.5;
        audioPlayer.preservesPitch = false;
        break;
      case 'reverb':
        // Short dense delay to simulate reverb
        echoNode.delayTime.value = 0.08;
        echoGain.gain.value = 0.5;
        break;
      case 'slowed_reverb':
        audioPlayer.playbackRate = 0.7;
        audioPlayer.preservesPitch = false;
        echoNode.delayTime.value = 0.08;
        echoGain.gain.value = 0.5;
        break;
      case 'highpass':
        highpassNode.frequency.value = 120;
        break;
      case 'lowpass':
      case 'deesser':
        lowpassNode.frequency.value = 8000; // Cut off harsh highs
        break;
      case 'compressor':
      case 'normalize':
      case 'dynaudnorm':
      case 'ducking':
      case 'dialogue':
        compressorNode.threshold.value = -24;
        compressorNode.ratio.value = 12;
        break;
      case 'eq':
      case 'fireeq':
        bassNode.gain.value = 5;
        highpassNode.frequency.value = 50;
        break;
    }
  }
}

export function reapplyFilters(audioPlayer) {
  applyActiveFilters(audioPlayer);
}
