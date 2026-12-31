// Corrigir a leitura: escolhe-se uma nota (ou pausa) e muda-se o que estiver errado.
import { $ } from '../core/dom.ts';
import { noteFor } from '../music/practice.ts';
import { dynamicAt } from '../music/writing.ts';
import { FIGURES, barState, edit, nextDoubt } from '../score/sheet-edit.ts';
import { canRedo, canUndo, partOf, redo, undo } from '../score/sheet-parts.ts';
import { offerSigns, presentNote, setCurrent } from './explore.ts';
import { groupLabel } from './group-view.ts';
import { quit, redraw, setPeek } from './modes.ts';
import { copyToEdit } from './my-copies.ts';
import { keepScores } from './my-scores.ts';
import { app, score } from './parts.ts';
import { pick } from './passage.ts';
import { base, fixable, isSheet, playable, say, song, title } from './screen.ts';
import { state } from './state.ts';
import { setWriting } from './write-notes.ts';

export function setEditing(on) {
  on &&= fixable() && !isSheet();
  if (on === state.editing) return;
  if (on && (state.run || state.listening || state.take)) quit();
  state.editing = on;
  groupLabel();
  app.classList.toggle('editing', on);
  $('edit').hidden = !on;
  $('bar-edit').setAttribute('aria-pressed', String(on));
  if (on) setPeek(false);
  redraw();
  if (!on) { $('bar-sign').hidden = true; setWriting(false); return; }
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
  if (item.pitch) offerSigns({ b: '♭', '#': '♯' }[item.pitch[1]] ?? '♮'); else $('bar-sign').hidden = true;
  editState();
}

const tempos = (n) => `${String(+n.toFixed(2)).replace('.', ',')}`;
export function editState() {
  const s = song();
  const i = score.current;
  const item = s.items[i];
  if (!state.editing || !item) return;
  const { number, beats: has, full, doubt } = barState(s, i);
  const off = Math.abs(has - full) > 1e-3;
  $('edit-bar').textContent = off ? `Compasso ${number}: tem ${tempos(has)} de ${tempos(full)} tempos` : `Compasso ${number} completo`;
  $('edit-bar').classList.toggle('odd', off || doubt);
  $('edit-value').value = item.value;
  const on = { dot: item.dotted, triplet: item.triplet, tie: !!s.items[i + 1]?.tied };
  for (const button of $('edit').querySelectorAll<HTMLButtonElement>('[data-edit]')) {
    const { edit: action } = button.dataset;
    if (action in on) button.setAttribute('aria-pressed', String(on[action]));
    if (action === 'step' || action === 'tie') button.disabled = !item.pitch;
    if (action === 'rest') button.textContent = item.pitch ? 'Virar pausa' : 'Virar nota';
  }
  $('pen-up').disabled = $('pen-down').disabled = !item.pitch;
  $('edit-mark').value = '';
  $('edit-mark').options[0].textContent = dynamicAt(s, i).map((m) => ({ '<': 'crescendo', '>': 'diminuindo' })[m] ?? m).join(', ') || 'Dinâmica';
  $('edit-undo').disabled = $('desk-undo').disabled = !canUndo(s);
  $('desk-redo').disabled = !canRedo(s);
  const left = partOf(s).data.doubts.length;
  $('edit-next').hidden = !left;
  $('edit-next').textContent = `Próximo a conferir (${left})`;
}

export function change(action, value) {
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
  if (state.idea) state.idea.used = -1;
  afterEdit(score.current);
}

export function redoEdit() {
  const s = song();
  if (!state.editing || !canRedo(s)) return;
  redo(s);
  afterEdit(score.current);
}
export function editLabel() {
  const can = state.mode === 'songs' && playable() && !isSheet();
  $('bar-edit').hidden = !can;
  $('bar-edit').textContent = !fixable() ? 'Editar uma cópia' : base().kind === 'made' ? 'Editar' : 'Corrigir notas';
}

export function setupCorrect() {
  $('edit-value').append(...FIGURES.map(([value, label]) => new Option(label, value)));
  $('edit-value').addEventListener('change', (event) => { change('value', (event.target as HTMLInputElement).value); (event.target as HTMLElement).blur(); });
  $('edit').addEventListener('click', (event) => {
    const { edit: action, value } = (event.target as HTMLElement).dataset;
    if (action) change(action, value && Number(value));
  });
  $('edit-undo').addEventListener('click', undoEdit);
  $('edit-next').addEventListener('click', () => { const i = nextDoubt(song(), score.current); if (i >= 0) chooseToEdit(i); });
  // Sem os compassos guardados (músicas do site, MusicXML, outro tom), edita-se uma cópia.
  $('bar-edit').addEventListener('click', () => { if (state.editing || fixable()) setEditing(!state.editing); else { quit(); copyToEdit(); } });
}
