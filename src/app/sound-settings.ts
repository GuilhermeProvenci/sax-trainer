// Jeito do som: cada controle mostra o valor em palavras ou por cento.
import { setInstrument, setRoom, setStyle, setVolume, studio, unlockAudio } from '../audio/audio.ts';
import { loadBand, setActive, startBand, stopBand } from '../audio/band.ts';
import { ALTO_TRANSPOSITION } from '../core/notes.ts';
import { noteFor } from '../music/practice.ts';
import { quit, setMode } from './modes.ts';
import { reopenScores } from './my-scores.ts';
import { findLocal } from './original-sheet.ts';
import { stage } from './parts.ts';
import { pause } from './screen.ts';
import { state } from './state.ts';
import { load, prefs, save, setPref } from './storage.ts';

const signedStep = (n) => (n ? `${n > 0 ? 'mais claro' : 'mais escuro'} ${Math.abs(n)}` : 'neutro');
export const KNOBS: Record<string, [(n: number) => string, (n: number) => void]> = {
  bright: [signedStep, (n) => setStyle({ bright: n })],
  keys: [(n) => (n ? `${n}%` : 'nenhum'), (n) => setStyle({ keys: n / 100 })],
  echo: [(n) => `${n}%`, (n) => setStyle({ echo: n / 100 })],
  volume: [(n) => `${n}%`, (n) => setVolume(n / 100)],
};
const FACTORY = { flavor: 'natural', instrument: 'recorded', vibrato: 'natural', bright: 0, keys: 0, room: 'palco', echo: 100 };
function applySound() {
  for (const [id, [, apply]] of Object.entries(KNOBS)) apply(prefs[id]);
  setStyle({ flavor: prefs.flavor, vibrato: prefs.vibrato });
}
// Estilo, vibrato, brilho, ruído, eco, volume, gravação e ambiente.
export function setSound(id: string, value: string | number) {
  setPref(id, value);
  if (id === 'instrument') setInstrument(value); else if (id === 'room') setRoom(value); else applySound();
}
export function factorySound() {
  for (const [key, value] of Object.entries(FACTORY)) setPref(key, value);
  setInstrument(prefs.instrument);
  setRoom(prefs.room);
  applySound();
}
// Uma frase curta, com notas soltas, ligadas e compridas, para ouvir o que mudou.
const TRY = [['D5', 0.5, 0.7], ['F#5', 0.5, 0.8], ['A5', 1, 1], [null, 0.5], ['A5', 0.5, 0.8], ['B5', 0.5, 0.9], ['A5', 0.5, 0.75], ['F#5', 2.5, 1.05], [null, 0.5], ['E5', 0.5, 0.55], ['D5', 3, 0.5]];

export async function trySound() {
  quit();
  const mine = state.job;
  await Promise.all([loadBand(['sax']), unlockAudio()]);
  if (mine !== state.job) return;
  let start = 0;
  const notes = TRY.flatMap(([pitch, beats, loud]: [string, number, number]) => { const from = start; start += beats; return pitch ? [{ start: from, beats, loud, midi: noteFor(pitch).midi + ALTO_TRANSPOSITION }] : []; });
  setActive(['lead']);
  startBand([{ id: 'lead', lead: true, sound: 'sax', notes }], { beat: 0.55, when: studio().ctx.currentTime + 0.1, transposition: prefs.pitch === 'alto' ? 0 : -ALTO_TRANSPOSITION });
  await pause((start + 1) * 550);
  if (mine === state.job) stopBand();
}
export function resetProgress() {
  if (!confirm('Apagar os acertos guardados neste navegador?')) return;
  state.stats = {};
  save('sax-trainer.progress.v1', state.stats);
  setMode(state.mode);
}

// Onde os ombros ficam em relação à boca (ponta da boquilha).
const BODY = 'sax-trainer.body.v1';
export function moveBody(key: string, value: number) {
  const { body } = stage.placement.tune;
  body[key] = value;
  save(BODY, body);
  state.body = { ...body };
}

export function setupSoundSettings() {
  applySound();
  if (stage.placement) {
    const { body } = stage.placement.tune;
    Object.assign(body, load(BODY, body));
    state.body = { ...body };
  }
  setMode('explore');
  findLocal();
  reopenScores();
}
