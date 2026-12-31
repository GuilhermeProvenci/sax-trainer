// Marcar um trecho: arrastando, com Shift, pelo número do compasso ou pelo botão.
import { places } from '../core/places.ts';
import * as area from '../music/selection.ts';
import { afterEdit, chooseToEdit, redoEdit, undoEdit } from './correct.ts';
import { closeIdeas } from './ideas-panel.ts';
import { quit, setPeek } from './modes.ts';
import { score } from './parts.ts';
import { barNumber } from './repeat.ts';
import { isSheet, plural, say, song } from './screen.ts';
import { state } from './state.ts';

export function pick(range) {
  const s = song();
  state.picked = range && s.items[range.a] ? area.rangeOf(s, range.a, Math.min(range.b, s.items.length - 1)) : null;
  score.area(state.picked?.a, state.picked?.b);
}
// O trecho marcado, para os botões; null: nada marcado.
export function picked() {
  const s = song();
  if (!state.picked || !s.items[state.picked.b]) return null;
  const { from, to, whole, notes } = area.about(s, state.picked);
  const count = to - from + 1;
  return { count, about: whole ? (count === 1 ? `Compasso ${barNumber(from)} marcado` : `${count} compassos marcados`) : `${plural(notes, 'nota marcada', 'notas marcadas')}` };
}

// Marca e leva o cursor para o começo dela.
function pickAt(range) {
  while (song().items[range.a]?.tied) range = { ...range, a: range.a - 1 };
  chooseToEdit(range.a);
  pick(range);
}
export function barAt(i) {
  return area.barRange(song(), song().items[i].bar);
}

export function pickMore() {
  const s = song();
  if (!state.picked) { pickAt(barAt(score.current)); return; }
  const { from, to } = area.about(s, state.picked);
  pickAt(area.barRange(s, from, Math.min(to + 1, s.items.at(-1).bar)));
}

function applied(done) {
  if (done.error) { say(done.error, 'bad'); return false; }
  say();
  afterEdit(done.a ?? done.index);
  if (done.a != null) pick(done);
  return true;
}

const PICKED = {
  copy(s) { state.clip = area.copy(s, state.picked); say('Copiado. Marque onde colar.'); },
  cut(s) { state.clip = area.copy(s, state.picked); applied(area.clear(s, state.picked)); },
  duplicate: (s) => applied(area.duplicate(s, state.picked)),
  up: (s) => applied(area.move(s, state.picked, { steps: 1 })),
  down: (s) => applied(area.move(s, state.picked, { steps: -1 })),
  'octave-up': (s) => applied(area.move(s, state.picked, { steps: 7 })),
  'octave-down': (s) => applied(area.move(s, state.picked, { steps: -7 })),
  'half-up': (s) => applied(area.move(s, state.picked, { semitones: 1 })),
  'half-down': (s) => applied(area.move(s, state.picked, { semitones: -1 })),
  mirror: (s) => applied(area.mirror(s, state.picked)),
  backwards: (s) => applied(area.backwards(s, state.picked)),
  clear: (s) => applied(area.clear(s, state.picked)),
  remove: (s) => applied(area.removeBars(s, state.picked)),
  none: () => pick(null),
};
export const usePicked = (todo: string) => { if (state.picked) PICKED[todo](song()); };
export const pasteHere = () => { if (state.clip && song().items[score.current]) applied(area.paste(song(), state.picked?.a ?? score.current, state.clip)); };

// Teclas de trecho; devolve se usou a tecla.
export function pickKey(event) {
  const s = song();
  const { code, shiftKey: shift } = event;
  if (event.ctrlKey || event.metaKey) {
    if (code === 'KeyY' || (code === 'KeyZ' && shift)) redoEdit();
    else if (code === 'KeyA') pickAt({ a: 0, b: s.items.length - 1 });
    else if (code === 'KeyV' && state.clip) pasteHere();
    else if ({ KeyC: 1, KeyX: 1, KeyD: 1 }[code]) {
      if (!state.picked) pick({ a: score.current, b: score.current });
      PICKED[{ KeyC: 'copy', KeyX: 'cut', KeyD: 'duplicate' }[code]](s);
    } else return false;
    return true;
  }
  if (code === 'Escape' && !state.listening) { if (state.idea) closeIdeas(); else pick(null); return true; }
  if (shift && (code === 'ArrowLeft' || code === 'ArrowRight')) {
    const way = code === 'ArrowRight' ? 1 : -1;
    const from = pivot ?? score.current;
    let end = (state.picked ? (state.picked.a < from ? state.picked.a : state.picked.b) : from) + way;
    if (!s.items[end]) return true;
    while (way < 0 && s.items[end].tied) end--;
    pick({ a: Math.min(from, end), b: Math.max(from, end) });
    pivot = from;
    return true;
  }
  if (!state.picked) { pivot = null; return false; }
  const todo = { ArrowUp: shift ? 'octave-up' : 'up', ArrowDown: shift ? 'octave-down' : 'down', Delete: 'clear', Backspace: 'clear' }[code];
  if (!todo) return false;
  PICKED[todo](s);
  return true;
}
let pivot = null;             // de onde a seleção com Shift começou

let drag = null;

export function setupPassage() {
  const leaf = places.score;
  leaf.addEventListener('pointerdown', (event) => {
    drag = null;
    if (!state.desk || !state.editing || event.button || event.pointerType === 'touch' || event.shiftKey || !(event.target as HTMLElement).closest?.('.leaf > svg')) return;
    const i = score.near(event);
    if (i != null) drag = { i, x: event.clientX, y: event.clientY, on: false };
  });
  window.addEventListener('pointermove', (event) => {
    if (!drag || !(event.buttons & 1)) return;
    if (!drag.on && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 9) return;
    const i = score.near(event);
    if (i == null || (!drag.on && i === drag.i)) return;
    if (state.listening) quit();
    drag.on = true;
    score.ghost(null);
    if (i !== drag.to) pick({ a: Math.min(i, drag.i), b: Math.max(i, drag.i) });
    drag.to = i;
  });
  window.addEventListener('pointerup', () => { if (drag?.on && state.picked) pickAt(state.picked); });
  leaf.addEventListener('click', (event) => {
    if (!state.desk || !state.editing) return;
    const stop = () => { event.stopImmediatePropagation(); drag = null; };
    if (drag?.on) { stop(); return; }
    const bar = (event.target as HTMLElement).dataset?.bar;
    const i = event.shiftKey ? score.near(event) : null;
    if (bar != null) { stop(); pickAt(area.barRange(song(), Number(bar))); }
    else if (i != null) { stop(); const from = state.picked?.a ?? score.current; pickAt({ a: Math.min(from, i), b: Math.max(i, state.picked?.b ?? from) }); }
  }, true);
  leaf.addEventListener('dblclick', (event) => { if (state.desk && state.editing && (event.target as HTMLElement).closest?.('.note')) pickAt(barAt(score.near(event))); });

  // um clique só escolhe a nota; duplo clique pergunta como ela se faz no sax
  leaf.addEventListener('dblclick', (event) => {
    if (state.mode !== 'songs' || !state.expanded || state.editing || state.marking) return;
    if (isSheet() || (event.target as HTMLElement).closest?.('.note')) setPeek(true);
  });
}
