// Explorar.
import { playNote } from '../audio/audio.ts';
import { $ } from '../core/dom.ts';
import { NOTES, noteFor } from '../music/practice.ts';
import { chooseToEdit } from './correct.ts';
import { stopAll } from './keys.ts';
import { score, sheet } from './parts.ts';
import { target } from './practice-run.ts';
import { markLoop } from './repeat.ts';
import { base, draw, isSheet, pause, say, showNote, song } from './screen.ts';
import { state } from './state.ts';

export function presentNote(next, keys = next.keys, spelled = next.pitch) {
  stopAll();
  state.shown = new Set(keys);
  showNote(next, state.shown, spelled);
  say();
  draw();
  playNote(next.midi);
}

async function replay(next) {
  stopAll();
  const mine = state.job;
  state.shown = new Set();
  draw();
  await pause(260);
  if (mine === state.job) presentNote(next);
}

// Nota atual, na pauta do site ou na página original.
export function setCurrent(i) {
  const playing = state.listening || !!state.run || !!state.take;
  score.setCurrent(i, { follow: playing });
  if (isSheet()) sheet.follow(song().items[i]?.place, playing);
}

export function pickOnScore(i) {
  if (state.mode === 'explore') {
    const next = NOTES[i];
    if (next === state.note && state.shown && !state.listening) replay(next);
    else presentNote(next);
  } else if (state.mode === 'songs') {
    if (state.marking) { markLoop(i); return; }
    if (state.editing) { chooseToEdit(i); return; }
    while (song().items[i].tied) i--;
    if (state.run) { say(); target(i); return; }
    const { pitch } = song().items[i];
    presentNote(noteFor(pitch), undefined, pitch);
    setCurrent(i);
    if (song().auto && song() === base()) offerSigns({ b: '♭', '#': '♯' }[pitch[1]] ?? '♮');
  }
}

export function offerSigns(current) {
  $('bar-sign').hidden = false;
  for (const button of $('bar-sign').children as Iterable<HTMLElement>) button.setAttribute('aria-pressed', String(button.dataset.sign === current));
}
