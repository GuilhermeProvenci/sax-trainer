// Gerar compasso: três ideias que combinam com a música.
import type { Change } from '../core/types.ts';
import { ideas } from '../music/ideas.ts';
import { noteFor } from '../music/practice.ts';
import * as area from '../music/selection.ts';
import { addBar, overwrite } from '../music/writing.ts';
import { melodyMarkup } from '../score/score.ts';
import { partOf, undo } from '../score/sheet-parts.ts';
import { afterEdit, chooseToEdit } from './correct.ts';
import { listen, songBeat } from './listen.ts';
import { quit } from './modes.ts';
import { score } from './parts.ts';
import { barAt, pick } from './passage.ts';
import { barNumber } from './repeat.ts';
import { say, song } from './screen.ts';
import { state } from './state.ts';
import { prefs } from './storage.ts';

const MOST_BARS = 8;

// O botão Gerar compasso.
export function openIdeas() {
  if (state.idea && !state.picked) closeIdeas();
  const s = song();
  if (!s.items[score.current]) return;
  if (partOf(s).data.order) { say('Nesta partitura, com repetições, não dá para gerar compassos.', 'bad'); return; }
  const { from, to } = area.about(s, state.picked ?? barAt(score.current));
  if (to - from + 1 > MOST_BARS) { say(`São no máximo ${MOST_BARS} compassos de cada vez.`, 'bad'); return; }
  say();
  state.idea = { from, many: to - from + 1, kind: state.idea?.kind ?? 'same', seed: Math.floor(Math.random() * 1e9), used: -1, cards: [] };
  drawIdeas();
}

export function drawIdeas(change = {}) {
  state.idea = { ...state.idea, ...change };
  const s = song();
  const { from, many, kind } = state.idea;
  const range = area.barRange(s, from, from + many - 1);
  if (state.listening) quit();
  const { list: lists } = ideas(s, range.a, { bars: many, kind, seed: state.idea.seed });
  const key = Object.entries<Change>(s.changes ?? {}).reduce((now, [bar, change]) => (Number(bar) <= from && change.key != null ? change.key : now), s.key ?? 0);
  const cards = lists.map((list, k) => {
    let bar = from;
    let left = null;
    const size = (b) => s.items.filter((i) => i.bar === b).reduce((sum, i) => sum + i.beats, 0);
    const items = list.map((t, n) => {
      if (left == null) left = size(bar); else if (left < 1e-3) left = size(++bar);
      left -= t.beats;
      return { pitch: t.pitch, value: t.figure?.[0] ?? 'w', dotted: !!t.figure?.[1], triplet: t.triplet, beats: t.beats, tied: !!list[n - 1]?.tie, bar };
    });
    const { width, height, svg } = melodyMarkup(items, { style: prefs.names, names: many === 1, key, editing: true });
    // sem o vazio de cima, que só as notas muito agudas usam
    const top = items.some((t) => t.pitch && noteFor(t.pitch).midi > 81) ? 6 : 34;
    return {
      id: k,
      spoken: `Ideia ${k + 1}: pôr na partitura e ouvir`,
      hint: 'Pôr na partitura e ouvir',
      drawing: `<svg viewBox="0 ${top} ${width} ${height - top - 4}" aria-hidden="true">${svg.replace(/ (tabindex|role|aria-label)="[^"]*"/g, '')}</svg>`,
    };
  });
  state.idea = { ...state.idea, lists, cards, used: -1, seed: state.idea.seed + 1 };
  chooseToEdit(range.a);
  pick(range);
}

// Como a janela se apresenta.
export function ideasAbout() {
  const { from, many } = state.idea;
  return {
    about: many === 1 ? `Ideias para o compasso ${barNumber(from)}` : `Ideias para os compassos ${barNumber(from)} a ${barNumber(from + many - 1)}`,
    next: many === 1 ? 'Próximo compasso' : 'Próximos compassos',
  };
}

export function takeIdea(k: number) {
  if (state.listening) quit();
  const s = song();
  // trocar de ideia tira a anterior: conta como uma mudança só
  if (state.idea.used >= 0) undo(s);
  const { from, many } = state.idea;
  const done = overwrite(s, area.barRange(s, from).a, state.idea.lists[k]);
  if (done.error) { say(done.error, 'bad'); return; }
  const range = area.barRange(s, from, from + many - 1);
  afterEdit(range.a);
  pick(range);
  state.idea = { ...state.idea, used: k };
  // com o compasso de antes, para ouvir como encaixa
  const before = from > 0 ? area.barRange(s, from - 1) : range;
  listen(song().items, { from: before.a, beat: songBeat(), countIn: false, only: { a: before.a, b: range.b } });
}

export function nextIdeas() {
  if (state.listening) quit();
  const from = state.idea.from + state.idea.many;
  while (from + state.idea.many - 1 > song().items.at(-1).bar) { const more = addBar(song(), song().items.length - 1); if (more.error) { say(more.error, 'bad'); return; } afterEdit(more.index); }
  drawIdeas({ from });
}

export function closeIdeas() {
  if (!state.idea) return;
  if (state.listening) quit();
  state.idea = null;
  if (state.picked) pick(state.picked);
}
