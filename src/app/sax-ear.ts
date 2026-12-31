// O sax da pessoa, pelo microfone.
import { isSounding } from '../audio/audio.ts';
import { openEar } from '../audio/ear.ts';
import { TO_MEASURE, offsets } from '../audio/tuning.ts';
import { $, byId } from '../core/dom.ts';
import { ALTO_TRANSPOSITION } from '../core/notes.ts';
import { NOTES, noteFor } from '../music/practice.ts';
import { release } from './keys.ts';
import { measure, stopMeasuring } from './measure-tuning.ts';
import { listMicrophones, showLevel } from './microphone.ts';
import { played, takeTime } from './play-in-time.ts';
import { hit } from './practice-run.ts';
import { draw, name, say, showNote } from './screen.ts';
import { state } from './state.ts';
import { prefs } from './storage.ts';
import { tunerPage } from './tuner-mode.ts';

export const BY_MIDI = new Map(NOTES.map((n) => [n.midi, n]));

// midi: a nota escrita que está soando
export function showTuning(cents, midi = null) {
  const idle = cents == null;
  const off = Math.round(cents ?? 0);
  $('tuner').classList.toggle('idle', idle);
  $('tuner').classList.toggle('good', !idle && Math.abs(off) <= 8);
  if (idle) { $('tuner-text').textContent = 'Toque uma nota no sax'; return; }
  $('tuner').querySelector('i').style.left = `${50 + Math.max(-50, Math.min(50, off))}%`;
  const beside = Math.abs(off) >= 30 && BY_MIDI.get(midi + Math.sign(off));
  $('tuner-text').textContent = Math.abs(off) <= 8 ? 'Afinada' : `${Math.abs(off)} cents ${off > 0 ? 'alta' : 'baixa'}${beside ? `, perto de ${name(beside.pitch)}` : ''}`;
}

function heard({ type, midi, cents, exact, steady, at, level: volume, clipped }) {
  if (!state.ear) return;
  if (type === 'level') {
    // vem antes das notas de cada escuta
    if (state.take?.clock) { const midi = state.take.judge.expected(takeTime() - prefs.micDelay); state.ear.tracker.expected = midi == null ? null : midi + ALTO_TRANSPOSITION; showLevel(volume, clipped); return; }
    const wanted = state.measuring ? noteFor(TO_MEASURE[state.measuring.i]) : state.run && !state.run.locked ? state.run.note : null;
    state.ear.tracker.expected = wanted ? wanted.midi + ALTO_TRANSPOSITION : null;
    showLevel(volume, clipped);
    return;
  }
  if (state.mode === 'mechanisms') return;
  if (state.mode === 'tuner') { tunerPage.hear(isSounding() ? { type: 'off' } : { type, exact }); return; }
  // o que sai da caixa de som não é o sax da pessoa
  if (state.listening || isSounding()) { state.ear.note = null; showTuning(null); return; }
  if (state.take) {
    const late = state.ear.latency + prefs.micDelay;
    if (type === 'off') { showTuning(null); if (state.take.clock) state.take.judge.stop(takeTime(performance.now() - 90 - late)); }
    else if (at != null) played(midi - ALTO_TRANSPOSITION, at - late);
    if (cents != null) showTuning(cents, midi - ALTO_TRANSPOSITION);
    return;
  }
  if (type === 'off') { state.ear.note = null; showTuning(null); if (state.measuring) { state.measuring.holder.rest(); $('measure-hold').value = 0; } return; }
  if (state.measuring) { if (exact != null) measure(exact, steady); return; }
  if (cents != null) showTuning(cents, midi - ALTO_TRANSPOSITION);
  if (type === 'tune') return;
  const next = BY_MIDI.get(midi - ALTO_TRANSPOSITION);
  if (!next) { if (steady) say('Esta nota fica fora da extensão do sax alto.'); return; }
  const fresh = type === 'attack' || next !== state.ear.note;
  if (fresh) state.ear.used = false;
  state.ear.note = next;
  if (!state.run) {
    if (!fresh || next === state.note) return;
    release();
    state.shown = new Set(next.keys);
    showNote(next, state.shown);
    say();
    draw();
    return;
  }
  if (state.run.locked || state.ear.used) return;
  if (next === state.run.note) {
    state.ear.used = true;
    hit({ silent: true });
  } else if (steady) {
    state.ear.used = true;
    state.run.slips++;
    state.run.missed++;
    const apart = next.midi - state.run.note.midi;
    const what = Math.abs(apart) === 12 ? `Saiu uma oitava ${apart > 0 ? 'acima' : 'abaixo'}.` : `Saiu ${name(next.pitch)}.`;
    say(state.run.kind === 'practice' && prefs.hideNames ? `${what} Não é essa.` : `${what} A nota é ${name(state.run.items[state.run.i].pitch)}.`, 'bad');
  }
}

function earLabel() {
  for (const id of ['ear', 'bar-ear']) byId(id).setAttribute('aria-pressed', String(!!state.ear));
  $('tuner').hidden = !state.ear;
  tunerPage.micOn(!!state.ear);
  showTuning(null);
  $('mic-test').textContent = state.ear ? 'Desligar o microfone' : 'Testar o microfone';
  showLevel(null);
}

// O reconhecimento conta com o que já se mediu deste sax.
export function useTuning() {
  tunerPage.learn(state.tuned.notes);
  if (!state.ear) return;
  const off = state.measuring ? () => 0 : offsets(state.tuned.notes);
  state.ear.tracker.offset = (midi) => off(midi - ALTO_TRANSPOSITION);
}

export async function toggleEar() {
  if (state.ear) { state.ear.close(); state.ear = null; earLabel(); stopMeasuring(); say(); return; }
  try {
    const next = { note: null, used: false };
    Object.assign(next, await openEar((event) => { if (state.ear === next) heard(event); }, {
      device: prefs.mic,
      onLost: () => { if (state.ear === next) { state.ear = null; earLabel(); stopMeasuring(); say('O microfone foi desligado.', 'bad'); } },
    }));
    state.ear = next;
    useTuning();
    earLabel();
    listMicrophones();
    say('Ouvindo. O som fica só neste computador.');
  } catch (error) { say(error.message, 'bad'); }
}

export function setupSaxEar() {
  for (const id of ['ear', 'bar-ear', 'mic-test', 'tuner-start', 'tuner-stop']) byId(id).addEventListener('click', toggleEar);
}
