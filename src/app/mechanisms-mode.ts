// Mecanismos.
import { noteOff, noteOn } from '../audio/audio.ts';
import { identify, noteFor } from '../music/practice.ts';
import { CUP_NAMES, MECHANISMS } from '../sax/mechanisms.ts';
import { CUPS, solveLinkage } from '../sax/sax-linkage.ts';
import { release, stopAll } from './keys.ts';
import { quit } from './modes.ts';
import { stage } from './parts.ts';
import { draw, name, pause } from './screen.ts';
import { state } from './state.ts';
import { prefs, setPref } from './storage.ts';

export function calm() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Os furos da peça. held: as teclas apertadas; sem elas, só os nomes.
function cupsOf(m, held: Set<string> | null = null) {
  const closed = held && solveLinkage(held);          // quanto cada furo está fechado, de 0 a 1
  return CUPS.filter(({ id }) => m.parts.includes(id) || m.also.includes(id))
    .map(({ id, open }) => ({ id, name: CUP_NAMES[id], open: closed ? (open ? closed[id] < 0.5 : closed[id] > 0.5) : undefined }));
}
// 'apart': desmontada; 'work': funcionando sozinha; 'home': no lugar, parada
export function piecePhase(phase: 'apart' | 'work' | 'home') { if (state.piece) state.piece = { ...state.piece, phase }; }
// Nota e furos com estas teclas; step: passo da demonstração, com a legenda dele.
export function showPiece(keys: Set<string>, step = null) {
  const m = state.piece?.m;
  if (!m?.demo) return;
  const note = step?.[2] ? noteFor(step[2]) : keys.size || step ? identify(keys)?.note : null;
  state.piece = { ...state.piece, note: note ? name(note.pitch) : '', step: step ? step[1] : keys.size ? '' : 'Em repouso.', cups: cupsOf(m, keys) };
}
export function dropPiece() { state.piece = null; }

// Desmonta a peça, monta de volta e mostra ela funcionando.
export async function openMechanism(next) {
  stopAll();
  release();
  const mine = state.job;
  const loose = !next.fixed;
  state.piece = { m: next, phase: 'home', note: '', step: '', cups: cupsOf(next) };
  stage.parts.focus(next, loose);
  piecePhase(loose ? 'apart' : 'home');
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
  piecePhase(m.demo ? 'work' : 'home');
  if (!m.demo) return;
  state.working = true;
  state.shown = new Set(m.demo[0][0]);
  draw();
  showPiece(state.shown, m.demo[0]);
  await pause(calm() ? 0 : 900);
  for (let i = 0; i < m.demo.length * ROUNDS; i++) {
    if (mine !== state.job) return;
    const step = m.demo[i % m.demo.length];
    const heard = step[2] ? noteFor(step[2]) : identify(new Set(step[0]))?.note;
    state.shown = new Set(step[0]);
    draw();
    showPiece(state.shown, step);
    if (prefs.mechanismSound && heard) noteOn(heard.midi); else noteOff();
    await pause(1900);
  }
  if (mine !== state.job) return;
  stopAll();
  release();
  draw();
  piecePhase('home');
}

export function closeMechanism() {
  if (!state.piece) return;
  dropPiece();
  quit();
  stage.parts.focus(null);
}

export function stepMechanism(way) {
  const i = MECHANISMS.indexOf(state.piece?.m);
  openMechanism(MECHANISMS[(i + way + MECHANISMS.length) % MECHANISMS.length]);
}

// Os botões da ficha e o controle de separar as peças.
export function takeApart() { const { m } = state.piece; quit(); stage.parts.focus(m, true); piecePhase('apart'); }
export function spreadParts(value: number) { closeMechanism(); stage.parts.spread(value); }
export function pieceSound(on: boolean) { setPref('mechanismSound', on); if (!on) noteOff(); }
export const glowKind = (kind: string | null) => stage.parts.glow(kind);
