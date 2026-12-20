import { initSettings } from './settings-ui.js';
import { initLayout } from './layout.js';
import './panels.js';
import './player.js';

async function init() {
  const settings = await initSettings();
  await initLayout(settings);
}

init();
