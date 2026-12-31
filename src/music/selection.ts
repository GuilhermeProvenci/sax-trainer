// Trecho marcado na mesa de escrever: das notas a até b da música que está na tela.
// Copiar, colar, repetir, mover, virar do avesso, apagar. Sem DOM.
import type { Change } from '../core/types.ts';
import { partOf, compose, remember, locate } from '../score/sheet-parts.ts';
import { overwrite, addBar, emptyBar, read, show, shiftTables, cursor } from './writing.ts';
import { meterAt, transpose, LOW, HIGH } from './arrangement.ts';
import { signOf } from '../score/sheet-edit.ts';
import { parsePitch, pitchToMidi, midiToPitch, ALTO_TRANSPOSITION } from '../core/notes.ts';

const LETTERS = 'CDEFGAB';
const REPEATS = 'Nesta partitura, com repetições, não dá para mexer em trechos.';
const OUT = 'Alguma nota sairia da extensão do sax.';
const fits = (pitch) => { const midi = pitchToMidi(pitch); return midi >= LOW && midi <= HIGH; };

// Em ordem, e sem cortar uma ligadura ao meio.
export function rangeOf({ items }, a, b) {
  if (a > b) [a, b] = [b, a];
  while (items[a]?.tied) a--;
  while (items[b + 1]?.tied) b++;
  return { a, b };
}
export function barRange({ items }, from, to = from) {
  return { a: items.findIndex((i) => i.bar >= from), b: items.findLastIndex((i) => i.bar <= to) };
}
// { from, to: compassos, whole: são compassos inteiros, notes }
export function about({ items }, { a, b }) {
  const from = items[a].bar;
  const to = items[b].bar;
  return { from, to, whole: items[a - 1]?.bar !== from && items[b + 1]?.bar !== to, notes: items.slice(a, b + 1).filter((i) => i.pitch && !i.tied).length };
}
const beatsOf = (list) => list.reduce((sum, t) => sum + t.beats, 0);
const itemAfter = (s, a, beats) => { let k = a; for (let left = beats; k < s.items.length && left > 1e-4; k++) left -= s.items[k].beats; return k - 1; };

export function copy(s, { a, b }) {
  const picked = s.items.slice(a, b + 1);
  const start = beatsOf(s.items.slice(0, a));
  const end = start + beatsOf(picked);
  return {
    list: picked.map((item, i) => ({ pitch: item.pitch, beats: item.beats, figure: item.value + (item.dotted ? '.' : ''), triplet: !!item.triplet, tie: !!picked[i + 1]?.tied })),
    marks: (s.dynamics ?? []).filter((d) => d.start > start - 1e-4 && d.start < end - 1e-4).map((d) => ({ mark: d.mark, at: d.start - start })),
  };
}

// -> { a, b } do que ficou escrito, ou { error }
export function paste(s, i, { list, marks = [] }) {
  const done = overwrite(s, i, list, { clean: true, marks });
  if (done.error) return done;
  return { a: done.written, b: itemAfter(s, done.written, beatsOf(list)) };
}

export const clear = (s, range) => paste(s, range.a, { list: [{ pitch: null, beats: beatsOf(s.items.slice(range.a, range.b + 1)) }] });

// Compassos inteiros entram repetidos logo depois; um pedaço é escrito por cima do que vem depois.
export function duplicate(s, range) {
  const part = partOf(s);
  const { data } = part;
  if (data.order) return { error: REPEATS };
  const { from, to, whole } = about(s, range);
  if (!whole) {
    const clip = copy(s, range);
    let i = range.b + 1;
    if (!s.items[i]) { const more = addBar(s, range.b); if (more.error) return more; i = more.index; }
    return paste(s, i, clip);
  }
  const first = s.numbers[from] - 1;
  const last = s.numbers[to] - 1;
  const count = last - first + 1;
  const bars = data.measures.slice(first, last + 1);
  if (bars.some((_, k) => meterAt(data, first + k + 1) !== meterAt(data, last + 1))) return { error: 'O compasso muda no meio deste trecho: repita uma parte de cada vez.' };
  remember(part);
  bars[count - 1] = bars[count - 1].replace(/~$/, '');
  shiftTables(data, last + 2, count);
  data.measures.splice(last + 1, 0, ...bars);
  data.places?.splice(last + 1, 0, ...bars.map(() => []));
  data.dynamics = { ...data.dynamics };
  for (let n = first + 1; n <= last + 1; n++) if (data.dynamics[n]) data.dynamics[n + count] = data.dynamics[n];
  part.edited = true;
  compose(s);
  return barRange(s, to + 1, to + count);
}

export function removeBars(s, range) {
  const part = partOf(s);
  const { data } = part;
  if (data.order) return { error: REPEATS };
  const { from, to } = about(s, range);
  const first = s.numbers[from] - 1;
  const last = s.numbers[to] - 1;
  remember(part);
  if (first && data.measures[first - 1].endsWith('~')) data.measures[first - 1] = data.measures[first - 1].slice(0, -1);
  if (last - first + 1 === data.measures.length) data.measures.push(emptyBar(meterAt(data, last + 1)));
  for (let n = last; n >= first; n--) {
    data.measures.splice(n, 1);
    data.places?.splice(n, 1);
    shiftTables(data, n + 1, -1);
  }
  part.edited = true;
  compose(s);
  return { index: cursor(s, Math.min(first, data.measures.length - 1), 0) };
}

const keyAt = (s, bar) => { let key = s.key ?? 0; for (const [from, change] of Object.entries<Change>(s.changes ?? {})) if (Number(from) <= bar && change.key != null) key = change.key; return key; };
// Graus da escala a partir do Dó 0, com o acidente que a armadura dá.
export const stepIndex = (pitch) => { const { letter, octave } = parsePitch(pitch); return octave * 7 + LETTERS.indexOf(letter); };
export const pitchAt = (index, key) => { const letter = LETTERS[((index % 7) + 7) % 7]; return `${letter}${signOf(letter, { 1: key }, 1)}${Math.floor(index / 7)}`; };
// O nome que o tom daria a esta altura: em tom de bemóis, Si♭ e não Lá♯.
export function spell(midi, key) {
  const sharp = midiToPitch(midi);
  if (!sharp.includes('#')) return sharp;
  const flat = `${LETTERS[(LETTERS.indexOf(sharp[0]) + 1) % 7]}b${sharp.slice(2)}`;
  return key < 0 ? flat : sharp;
}

// by: { steps: graus na escala } ou { semitones }
export function move(s, { a, b }, { steps = 0, semitones = 0 }) {
  const part = partOf(s);
  const { data } = part;
  const change = (item) => {
    const key = keyAt(s, item.bar);
    if (steps % 7 === 0 && steps) return transpose(item.pitch, steps, (steps / 7) * 12);
    return steps ? pitchAt(stepIndex(item.pitch) + steps, key) : spell(pitchToMidi(item.pitch) + semitones, key);
  };
  const bars = new Map();
  let moved = 0;
  for (let i = a; i <= b; i++) {
    const item = s.items[i];
    if (!item.pitch) continue;
    const next = change(item);
    if (!fits(next)) return { error: OUT };
    const { n, k } = locate(s, i);
    if (!bars.has(n)) bars.set(n, read(data.measures[n]));
    // guardada como o instrumento da parte lê
    const away = ALTO_TRANSPOSITION - part.shift - 12 * (s.octave ?? 0);
    bars.get(n)[k].head = away ? transpose(next, Math.round((away * 7) / 12), away) : next;
    moved++;
  }
  if (!moved) return { error: 'Aqui só há pausas.' };
  remember(part);
  for (const [n, tokens] of bars) data.measures[n] = show(tokens);
  part.edited = true;
  compose(s);
  return { a, b };
}

// Notas ligadas viram uma só, para poder mudar de lugar.
const join = (list) => list.reduce((out, t) => {
  const last = out.at(-1);
  if (last?.tie && last.pitch === t.pitch && !last.triplet && !t.triplet) out[out.length - 1] = { ...last, beats: last.beats + t.beats, figure: null, tie: t.tie };
  else out.push({ ...t });
  return out;
}, []);

export function backwards(s, range) {
  const { list } = copy(s, range);
  return paste(s, range.a, { list: join(list).reverse().map((t) => ({ ...t, tie: false })) });
}

// O que subia desce, a partir da primeira nota.
export function mirror(s, range) {
  const { list, marks } = copy(s, range);
  const axis = list.find((t) => t.pitch)?.pitch;
  if (!axis) return { error: 'Aqui só há pausas.' };
  const key = keyAt(s, s.items[range.a].bar);
  const flipped = list.map((t) => (t.pitch ? { ...t, pitch: pitchAt(2 * stepIndex(axis) - stepIndex(t.pitch), key) } : t));
  if (flipped.some((t) => t.pitch && !fits(t.pitch))) return { error: OUT };
  return paste(s, range.a, { list: flipped, marks });
}
