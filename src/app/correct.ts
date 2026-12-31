// Corrigir a leitura: escolhe-se uma nota (ou pausa) e muda-se o que estiver errado.
import { noteFor } from '../music/practice.ts';
import { dynamicAt } from '../music/writing.ts';
import { barState, edit, nextDoubt } from '../score/sheet-edit.ts';
import { canRedo, canUndo, partOf, redo, undo } from '../score/sheet-parts.ts';
import { presentNote, setCurrent, signOf } from './explore.ts';
import { checkGroup } from './group-view.ts';
import { quit, redraw, setPeek } from './modes.ts';
import { copyToEdit } from './my-copies.ts';
import { keepScores } from './my-scores.ts';
import { score } from './parts.ts';
import { pick } from './passage.ts';
import { fixable, isSheet, say, song, title } from './screen.ts';
import { state } from './state.ts';
import { setWriting } from './write-notes.ts';

export function setEditing(on) {
  on &&= fixable() && !isSheet();
  if (on === state.editing) return;
  if (on && (state.run || state.listening || state.take)) quit();
  state.editing = on;
  checkGroup();
  if (on) setPeek(false);
  redraw();
  if (!on) { state.sign = null; setWriting(false); return; }
  const { items } = song();
  const start = score.current >= 0 ? score.current : partOf(song()).data.doubts.length ? nextDoubt(song(), -1) : items.findIndex((i) => i.pitch);
  chooseToEdit(Math.max(0, start));
}

export function chooseToEdit(i) {
  if (state.picked) pick(null);
  state.written = -1;
  const { items } = song();
  while (items[i].tied) i--;
  const item = items[i];
  if (item.pitch) presentNote(noteFor(item.pitch), undefined, item.pitch);
  else { quit(); title('Pausa'); }
  setCurrent(i);
  state.sign = item.pitch ? signOf(item.pitch) : null;
  editState();
}

const tempos = (n) => `${String(+n.toFixed(2)).replace('.', ',')}`;
// O que os botões de corrigir mostram da nota escolhida.
export function editState() {
  const s = song();
  const i = score.current;
  const item = s.items[i];
  if (!state.editing || !item) return;
  const { number, beats: has, full, doubt } = barState(s, i);
  const off = Math.abs(has - full) > 1e-3;
  state.edit = {
    bar: off ? `Compasso ${number}: tem ${tempos(has)} de ${tempos(full)} tempos` : `Compasso ${number} completo`,
    odd: off || !!doubt,
    value: item.value, dot: !!item.dotted, triplet: !!item.triplet, tie: !!s.items[i + 1]?.tied,
    pitched: !!item.pitch,
    mark: dynamicAt(s, i).map((m) => ({ '<': 'crescendo', '>': 'diminuindo' })[m] ?? m).join(', '),
    undo: canUndo(s), redo: canRedo(s),
    left: partOf(s).data.doubts.length,
  };
}

export function change(action: string, value?: string | number) {
  const s = song();
  if (!state.editing || !s.items[score.current]) return;
  const done = edit(s, score.current, action, value);
  if (done.error) { say(done.error); return; }
  afterEdit(done.index);
}

export function afterEdit(i) {
  const kept = keepScores();
  redraw();
  chooseToEdit(Math.min(Math.max(0, i), song().items.length - 1));
  if (!kept) say('Vale só até fechar a página: não coube no navegador.');
}

export function undoEdit() {
  const s = song();
  if (!canUndo(s)) return;
  undo(s);
  if (state.idea) state.idea = { ...state.idea, used: -1 };
  afterEdit(score.current);
}

export function redoEdit() {
  const s = song();
  if (!state.editing || !canRedo(s)) return;
  redo(s);
  afterEdit(score.current);
}
export function nextToCheck() { const i = nextDoubt(song(), score.current); if (i >= 0) chooseToEdit(i); }
// Sem os compassos guardados (músicas do site, MusicXML, outro tom), edita-se uma cópia.
export function editSong() { if (state.editing || fixable()) setEditing(!state.editing); else { quit(); copyToEdit(); } }
