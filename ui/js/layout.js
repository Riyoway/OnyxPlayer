const api = window.onyxAPI;

let currentLayout = 'horizontal';

export function getCurrentLayout() { return currentLayout; }

function moveProgressBar(mode) {
  const progress = document.getElementById('progress-container');
  if (!progress) return;
  if (mode === 'vertical') {
    const timeInfo = document.querySelector('.time-info');
    const totalTime = document.getElementById('total-time');
    if (timeInfo && totalTime) timeInfo.insertBefore(progress, totalTime);
  } else {
    const bar = document.getElementById('widget');
    const modal = document.getElementById('modal-overlay');
    if (bar && modal) bar.insertBefore(progress, modal);
  }
}

export async function switchLayout(mode) {
  if (mode === currentLayout) return;
  currentLayout = mode;

  document.querySelectorAll('.onyx-panel').forEach(p => p.classList.remove('open'));
  document.body.classList.remove('queue-expanded');

  document.body.classList.toggle('vertical-layout', mode === 'vertical');
  document.body.classList.toggle('horizontal-layout', mode === 'horizontal');
  document.body.classList.toggle('queue-visible', mode === 'vertical');
  moveProgressBar(mode);
  await api.changeLayout(mode);

  const layoutToggle = document.getElementById('layout-toggle');
  if (layoutToggle) layoutToggle.classList.toggle('checked', mode === 'vertical');
}

export async function initLayout(settings) {
  currentLayout = settings.layoutMode || 'horizontal';
  document.body.classList.toggle('vertical-layout', currentLayout === 'vertical');
  document.body.classList.toggle('horizontal-layout', currentLayout === 'horizontal');
  document.body.classList.toggle('queue-visible', currentLayout === 'vertical');
  moveProgressBar(currentLayout);

  const layoutToggle = document.getElementById('layout-toggle');
  if (layoutToggle) {
    layoutToggle.classList.toggle('checked', currentLayout === 'vertical');
    layoutToggle.addEventListener('click', () => {
      const next = currentLayout === 'horizontal' ? 'vertical' : 'horizontal';
      switchLayout(next);
    });
  }
}
