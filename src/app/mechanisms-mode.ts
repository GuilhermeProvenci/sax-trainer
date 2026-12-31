// Mecanismos.
import { noteOff, noteOn } from '../audio/audio.ts';
import { identify, noteFor } from '../music/practice.ts';
import { MECHANISMS } from '../sax/mechanisms.ts';
import { release, stopAll } from './keys.ts';
import { quit } from './modes.ts';
import { mechanisms, stage } from './parts.ts';
import { draw, name, pause } from './screen.ts';
import { state } from './state.ts';
import { prefs } from './storage.ts';

export function calm() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Desmonta a peça, monta de volta e mostra ela funcionando.
export async function openMechanism(next) {
  stopAll();
  release();
  const mine = state.job;
  const loose = !next.fixed;
  mechanisms.open(next);
  stage.parts.focus(next, loose);
  mechanisms.phase(loose ? 'apart' : 'home');
  draw();
  if (!next.demo || calm()) return;
  await pause(loose ? 3200 : 900);
  if (mine === state.job) showWorking(next);
}

const ROUNDS = 3;
export async function showWorking(m) {
  stopAll();
  release();
  const mine = state.job;
  stage.parts.focus(m, false);
  mechanisms.phase(m.demo ? 'work' : 'home');
  if (!m.demo) return;
  state.working = true;
  state.shown = new Set(m.demo[0][0]);
  draw();
  mechanisms.show(state.shown, name, m.demo[0]);
  await pause(calm() ? 0 : 900);
  for (let i = 0; i < m.demo.length * ROUNDS; i++) {
    if (mine !== state.job) return;
    const step = m.demo[i % m.demo.length];
    const heard = step[2] ? noteFor(step[2]) : identify(new Set(step[0]))?.note;
    state.shown = new Set(step[0]);
    draw();
    mechanisms.show(state.shown, name, step);
    if (prefs.mechanismSound && heard) noteOn(heard.midi); else noteOff();
    await pause(1900);
  }
  if (mine !== state.job) return;
  stopAll();
  release();
  draw();
  mechanisms.phase('home');
}

export function closeMechanism() {
  if (!mechanisms.current) return;
  mechanisms.close();
  quit();
  stage.parts.focus(null);
}

export function stepMechanism(way) {
  const i = MECHANISMS.indexOf(mechanisms.current);
  openMechanism(MECHANISMS[(i + way + MECHANISMS.length) % MECHANISMS.length]);
}
