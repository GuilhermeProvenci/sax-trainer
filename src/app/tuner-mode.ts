// Afinador.
import { playTone } from '../audio/audio.ts';
import { Tuner } from '../audio/tuner-page.ts';
import { ALTO_TRANSPOSITION, midiToFrequency } from '../core/notes.ts';
import { NOTES } from '../music/practice.ts';
import { advice, fullName } from './measure-tuning.ts';
import { calm } from './mechanisms-mode.ts';
import { toggleEar } from './sax-ear.ts';
import { name } from './screen.ts';
import { state } from './state.ts';
import { prefs, setPref } from './storage.ts';

export const tunerPage = new Tuner({
  notes: NOTES,
  short: (n) => name(n.pitch),
  full: fullName,
  advise: (known) => advice(known).slice(0, 2),
  reference: prefs.a4,
  onReference: (hertz) => setPref('a4', hertz),
  onTone: (midi) => playTone(midiToFrequency(midi + ALTO_TRANSPOSITION) * (prefs.a4 / 440)),
  calm: () => calm(),
});
let lent = false;             // o microfone foi ligado pelo afinador, e sai com ele

// Com a permissão já dada, abrir o afinador é pedir para ele ouvir.
export async function openTuner() {
  tunerPage.learn(state.tuned.notes);
  tunerPage.open();
  if (state.ear) return;
  lent = true;
  let allowed = false;
  try { allowed = (await navigator.permissions.query({ name: 'microphone' })).state === 'granted'; } catch { /* navegador sem essa pergunta: espera o botão */ }
  if (allowed && state.mode === 'tuner' && !state.ear) toggleEar();
}

export function closeTuner() {
  tunerPage.close();
  if (lent && state.ear) toggleEar();
  lent = false;
}
