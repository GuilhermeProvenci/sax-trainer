// Jeito do som: cada controle mostra o valor em palavras ou por cento.
import { setInstrument, setRoom, setStyle, setVolume, studio, unlockAudio } from '../audio/audio.ts';
import { loadBand, setActive, startBand, stopBand } from '../audio/band.ts';
import { FLAVORS } from '../audio/flavors.ts';
import { $, byId } from '../core/dom.ts';
import { ALTO_TRANSPOSITION } from '../core/notes.ts';
import { noteFor } from '../music/practice.ts';
import { quit, renderSongs, setMode } from './modes.ts';
import { reopenScores } from './my-scores.ts';
import { findLocal } from './original-sheet.ts';
import { stage } from './parts.ts';
import { pause } from './screen.ts';
import { state } from './state.ts';
import { load, prefs, save, setPref } from './storage.ts';

const signedStep = (n) => (n ? `${n > 0 ? 'mais claro' : 'mais escuro'} ${Math.abs(n)}` : 'neutro');
const KNOBS = {
  bright: [signedStep, (n) => setStyle({ bright: n })],
  keys: [(n) => (n ? `${n}%` : 'nenhum'), (n) => setStyle({ keys: n / 100 })],
  echo: [(n) => `${n}%`, (n) => setStyle({ echo: n / 100 })],
  volume: [(n) => `${n}%`, (n) => setVolume(n / 100)],
};
const FACTORY = { flavor: 'natural', instrument: 'recorded', vibrato: 'natural', bright: 0, keys: 0, room: 'palco', echo: 100 };
function soundLabels() {
  for (const [id, [words, apply]] of Object.entries(KNOBS)) {
    byId(id).value = prefs[id];
    byId(`${id}-value`).textContent = words(prefs[id]);
    apply(prefs[id]);
  }
  for (const id of ['flavor', 'instrument', 'vibrato', 'room']) byId(id).value = prefs[id];
  setStyle({ flavor: prefs.flavor, vibrato: prefs.vibrato });
}
// Uma frase curta, com notas soltas, ligadas e compridas, para ouvir o que mudou.
const TRY = [['D5', 0.5, 0.7], ['F#5', 0.5, 0.8], ['A5', 1, 1], [null, 0.5], ['A5', 0.5, 0.8], ['B5', 0.5, 0.9], ['A5', 0.5, 0.75], ['F#5', 2.5, 1.05], [null, 0.5], ['E5', 0.5, 0.55], ['D5', 3, 0.5]];

export function setupSoundSettings() {
  for (const id of Object.keys(KNOBS)) byId(id).addEventListener('input', (event) => { setPref(id, Number((event.target as HTMLInputElement).value)); soundLabels(); });
  $('flavor').append(...Object.entries(FLAVORS).map(([id, { name: label }]) => new Option(label, id)));
  for (const id of ['flavor', 'vibrato']) byId(id).addEventListener('change', (event) => { setPref(id, (event.target as HTMLInputElement).value); soundLabels(); });
  soundLabels();
  $('sound-reset').addEventListener('click', () => {
    for (const [key, value] of Object.entries(FACTORY)) setPref(key, value);
    setInstrument(prefs.instrument);
    setRoom(prefs.room);
    soundLabels();
  });
  $('sound-try').addEventListener('click', async () => {
    quit();
    const mine = state.job;
    await Promise.all([loadBand(['sax']), unlockAudio()]);
    if (mine !== state.job) return;
    let start = 0;
    const notes = TRY.flatMap(([pitch, beats, loud]) => { const from = start; start += beats; return pitch ? [{ start: from, beats, loud, midi: noteFor(pitch).midi + ALTO_TRANSPOSITION }] : []; });
    setActive(['lead']);
    startBand([{ id: 'lead', lead: true, sound: 'sax', notes }], { beat: 0.55, when: studio().ctx.currentTime + 0.1, transposition: prefs.pitch === 'alto' ? 0 : -ALTO_TRANSPOSITION });
    await pause((start + 1) * 550);
    if (mine === state.job) stopBand();
  });
  $('reset-progress').addEventListener('click', () => {
    if (!confirm('Apagar os acertos guardados neste navegador?')) return;
    state.stats = {};
    save('sax-trainer.progress.v1', state.stats);
    setMode(state.mode);
  });

  // Onde os ombros ficam em relação à boca (ponta da boquilha).
  if (stage.placement) {
    const STORE = 'sax-trainer.body.v1';
    const { body } = stage.placement.tune;
    Object.assign(body, load(STORE, body));
    const FIELDS = [
      ['dropL', 'Ombro esquerdo abaixo da boca', 0.05, 0.45],
      ['dropR', 'Ombro direito abaixo da boca', 0.05, 0.45],
      ['back', 'Ombros atrás da boca', -0.05, 0.25],
      ['halfWidth', 'Do pescoço a cada ombro', 0.1, 0.3],
      ['bodyShift', 'Corpo para a esquerda ou direita', -0.2, 0.2],
    ];
    for (const [key, label, min, max] of FIELDS) {
      const row = document.createElement('label');
      row.className = 'range';
      row.innerHTML = `<span>${label}: <output></output></span><input type="range" min="${min}" max="${max}" step="0.005">`;
      const input = row.querySelector('input');
      const show = () => { row.querySelector('output').textContent = `${Math.round(body[key] * 100)} cm`; };
      input.value = body[key];
      show();
      input.addEventListener('input', () => { body[key] = Number(input.value); show(); save(STORE, body); });
      $('arm-sliders').append(row);
    }
    $('arm-copy').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(JSON.stringify(body));
        $('arm-copy').textContent = 'Valores copiados';
      } catch { $('arm-copy').textContent = 'O navegador não deixou copiar'; }
    });
  }

  renderSongs();
  setMode('explore');
  findLocal();
  reopenScores();
}
