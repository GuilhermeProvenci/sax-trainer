// Escrever: cada nota escolhida entra logo depois da marcada.
import type { Change } from '../core/types.ts';
import { noteFor } from '../music/practice.ts';
import { finish as finishSong } from '../music/songs.ts';
import { addBar, removeBar, setDynamic, writeNote } from '../music/writing.ts';
import { correct, partOf } from '../score/sheet-parts.ts';
import { afterEdit, change, chooseToEdit, editState, setEditing, undoEdit } from './correct.ts';
import { pickOnScore } from './explore.ts';
import { redraw } from './modes.ts';
import { keepScores } from './my-scores.ts';
import { score } from './parts.ts';
import { pickKey } from './passage.ts';
import { name, say, song } from './screen.ts';
import { state } from './state.ts';

const PEN = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25, t: 0.125 };

export function setWriting(on) {
  state.writing = on && state.editing;
}

export function setPen(next: string) {
  const { value, dot } = state.pen;
  state.pen = next === '.' ? { value, dot: !dot } : { value: next, dot: false };
}

// Esta letra com o acidente que a armadura dá naquele ponto da música.
export function inKey(letter, octave, i) {
  const { items, changes = {} } = song();
  let { key = 0 } = song();
  for (const [bar, change] of Object.entries<Change>(changes)) if (Number(bar) <= items[i].bar && change.key != null) key = change.key;
  const sign = key > 0 && 'FCGDAEB'.slice(0, key).includes(letter) ? '#' : key < 0 && 'BEADGCF'.slice(0, -key).includes(letter) ? 'b' : '';
  return `${letter}${sign}${octave}`;
}

// A mais perto da última que veio antes.
function pitchNear(letter, i) {
  const { items } = song();
  const before = items.slice(0, i + 1).findLast((item) => item.pitch)?.pitch ?? 'B4';
  const near = noteFor(before)?.midi ?? 71;
  const away = (pitch) => Math.abs(noteFor(pitch).midi - near);
  return [3, 4, 5, 6].map((octave) => inKey(letter, octave, i)).filter((p) => noteFor(p)).sort((a, b) => away(a) - away(b))[0];
}

export function write(letter: string | null) {
  const s = song();
  let i = score.current;
  if (!state.writing || !s.items[i]) return;
  const pitch = letter && pitchNear(letter, i);
  if (s.items[i].pitch || i === state.written) {
    do i++; while (s.items[i]?.tied);
    if (!s.items[i]) {
      const more = addBar(s, i - 1);
      if (more.error) { say(more.error); return; }
      i = more.index;
    }
  }
  put(i, pitch);
}

export function put(i, pitch) {
  const done = writeNote(song(), i, pitch, PEN[state.pen.value] * (state.pen.dot ? 1.5 : 1));
  if (done.error) { say(done.error); return; }
  afterEdit(done.written);
  state.written = done.written;
}
const bars = (todo) => () => { const done = todo(song(), score.current); if (done.error) say(done.error); else afterEdit(done.index); };
// Tecla usada na correção? As setas andam também pelas pausas.
const EDIT_KEYS = { ArrowUp: ['step', 1], ArrowDown: ['step', -1], Delete: ['remove'], Backspace: ['remove'], Insert: ['insert'], Period: ['dot'], Digit7: ['value', 'w'], Digit6: ['value', 'h'], Digit5: ['value', 'q'], Digit4: ['value', 'e'], Digit3: ['value', 's'], Digit2: ['value', 't'] };
export function editKey(event) {
  if (state.desk && pickKey(event)) return true;
  if (event.ctrlKey || event.metaKey) { if (event.code !== 'KeyZ') return false; undoEdit(); return true; }
  if (event.altKey) return false;
  if (event.code === 'Escape' && !state.listening && !state.desk) { setEditing(false); return true; }
  if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
    const step = event.code === 'ArrowRight' ? 1 : -1;
    const { items } = song();
    let i = score.current + step;
    while (items[i]?.tied) i += step;
    if (items[i]) chooseToEdit(i);
    return true;
  }
  if (state.writing) {
    const letter = /^Key([A-G])$/.exec(event.code)?.[1];
    if (letter) { write(letter); return true; }
    if (event.code === 'Digit0' || event.code === 'KeyR') { write(null); return true; }
    if (event.code === 'Backspace') { undoEdit(); return true; }
    const figure = EDIT_KEYS[event.code]?.[0] === 'value' ? EDIT_KEYS[event.code][1] : event.code === 'Period' ? '.' : null;
    if (figure) { setPen(figure); return true; }
  }
  const todo = EDIT_KEYS[event.code];
  if (!todo) return false;
  change(todo[0], event.shiftKey && todo[0] === 'step' ? todo[1] * 7 : todo[1]);
  return true;
}

// Conserta uma nota lida errado: vale para ela e para as iguais que vêm depois no
// compasso, como qualquer acidente, e fica guardado.
export function respell(i, sign) {
  const s = song();
  const { pitch: old, bar } = s.items[i];
  const pitch = old[0] + ({ '♯': '#', '♭': 'b' }[sign] ?? '') + old.at(-1);
  if (pitch === old) return;
  if (!noteFor(pitch)) { say(`${name(pitch)} nesta altura fica fora da extensão do sax.`); return; }
  if (s.sheets && partOf(s).data) {
    correct(s, i, pitch);
    const kept = keepScores();
    redraw();
    pickOnScore(i);
    editState();
    say(kept ? 'Nota corrigida na partitura.' : 'Nota corrigida, mas só até fechar a página: não coube no navegador.');
    return;
  }
  let held = true;             // ainda dentro da ligadura que sai desta nota
  const items = s.items.map((item, k) => {
    if (k < i || item.pitch !== old) { if (k > i) held = false; return item; }
    held &&= k === i || item.tied;
    return item.bar === bar || held ? { ...item, pitch } : item;
  });
  Object.assign(s, finishSong({ ...s, items }));
  if (s.sheets) Object.assign(partOf(s), { edited: true, frozen: { ...partOf(s).frozen, items, range: s.range } });
  const kept = keepScores();
  redraw();
  pickOnScore(i);
  say(kept ? 'Nota corrigida na partitura.' : 'Nota corrigida, mas só até fechar a página: não coube no navegador.');
}

export const newBar = bars(addBar);
export const cutBar = bars(removeBar);
export const markDynamic = (mark: string) => bars((s, i) => setDynamic(s, i, mark === 'none' ? null : mark))();
