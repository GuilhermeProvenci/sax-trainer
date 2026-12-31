// Sax Trainer: junta as telas, na ordem em que precisam ficar prontas. A página já está desenhada (main.tsx).
// Cada tela mora num arquivo daqui; o que elas dividem está em state.ts e storage.ts.
import { setupOriginalSheet } from './original-sheet.ts';
import { setupKeys } from './keys.ts';
import { setupPassage } from './passage.ts';
import { setupLeafTools } from './leaf-tools.ts';
import { setupBandControls } from './band-controls.ts';
import { setupButtons } from './buttons.ts';
import { setupDesk } from './desk.ts';
import { setupSettings } from './settings.ts';
import { setupSoundSettings } from './sound-settings.ts';
import { setupParts } from './parts.ts';

export function start() {
  setupParts();
  setupOriginalSheet();
  setupKeys();
  setupDesk();
  setupPassage();
  setupLeafTools();
  setupBandControls();
  setupButtons();
  setupSettings();
  setupSoundSettings();
}
