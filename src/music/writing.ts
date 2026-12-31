// Escrever partitura: nota a nota, como num editor. Trabalha nos compassos guardados da
// parte ('C5q re D5e'), e devolve onde o cursor ficou. Sem DOM.
import type { Change } from '../core/types.ts';
import { partOf, compose, remember, locate } from '../score/sheet-parts.ts';
import { meterAt, transpose } from './arrangement.ts';
import { readDynamics } from './dynamics.ts';
import { ALTO_TRANSPOSITION } from '../core/notes.ts';

const FIGURES: [number, string][] = [[4, 'w'], [3, 'h.'], [2, 'h'], [1.5, 'q.'], [1, 'q'], [0.75, 'e.'], [0.5, 'e'], [0.375, 's.'], [0.25, 's'], [0.1875, 't.'], [0.125, 't']];
const near = (a, b) => Math.abs(a - b) < 1e-4;
export const beatsIn = (meter) => { const [top, bottom] = meter.split('/').map(Number); return (top * 4) / bottom; };

// 2,5 tempos -> ['h', 'e']; vazio se não há figura que feche a conta
export function figures(beats) {
  const out = [];
  if (near(beats, 6)) return ['w.'];
  for (const [size, name] of FIGURES) while (beats > size - 1e-4) { out.push(name); beats -= size; }
  return near(beats, 0) ? out : [];
}

const BEATS = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25, t: 0.125 };
export const read = (bar) => bar.trim().split(/\s+/).map((token) => {
  const [, head, value, dot, triplet, tie, marks] = /^(r|[A-G][#b]?\d)([whqest])(\.?)(3?)(~?)(?::([a-z,]+))?$/.exec(token);
  return { head, figure: value + dot, triplet, tie: !!tie, marks, beats: BEATS[value] * (dot ? 1.5 : 1) * (triplet ? 2 / 3 : 1) };
});
export const show = (tokens) => tokens.map((t) => `${t.head}${t.figure}${t.triplet ?? ''}${t.tie && t.head !== 'r' ? '~' : ''}${t.marks && t.head !== 'r' ? `:${t.marks}` : ''}`).join(' ');
const rests = (beats) => figures(beats).map((figure) => ({ head: 'r', figure }));
export const emptyBar = (meter) => show(rests(beatsIn(meter)));

// A altura que a pessoa vê (sax alto) escrita como na parte guardada, e vice-versa.
function toPart(s, pitch) {
  const semitones = ALTO_TRANSPOSITION - partOf(s).shift - 12 * (s.octave ?? 0);
  return semitones ? transpose(pitch, Math.round((semitones * 7) / 12), semitones) : pitch;
}

export const cursor = (s, n, at) => {
  const bar = s.numbers.indexOf(n + 1);
  let time = 0;
  let best = s.items.findIndex((i) => i.bar === bar);
  for (let i = best; s.items[i]?.bar === bar; i++) { if (time <= at + 1e-4) best = i; time += s.items[i].beats; }
  return best;
};

// Escreve por cima, a partir do item i, uma lista: [{ pitch (null: pausa), beats, figure?, triplet?, tie? }].
// O que não cabe no compasso segue ligado no próximo; no fim da música entra compasso novo.
// clean: tira também a dinâmica do lugar; marks: [{ mark, at }], a que vem com a lista.
// -> { index: o que vem depois, written: a primeira escrita } ou { error }
export function overwrite(s, i, list, { clean = false, marks = [] } = {}) {
  const part = partOf(s);
  const { data } = part;
  if (data.order) return { error: 'Nesta partitura, com repetições, use Inserir e as setas.' };
  let { n, k } = locate(s, i);
  const from = n;
  let at = read(data.measures[n]).slice(0, k).reduce((sum, t) => sum + t.beats, 0);
  const start = at;
  const changed = new Map();
  const bar = (m) => changed.get(m) ?? data.measures[m] ?? emptyBar(meterAt(data, m + 1));
  const sizeOf = (m) => Math.max(beatsIn(meterAt(data, m + 1)), read(bar(m)).reduce((sum, t) => sum + t.beats, 0));
  const queue = list.map((t) => ({ ...t, head: t.pitch ? toPart(s, t.pitch) : 'r' }));
  let left = queue.reduce((sum, t) => sum + t.beats, 0);
  const places = [];            // [compasso, começo, tempos] do que se escreveu
  while (left > 1e-4) {
    const tokens = read(bar(n));
    const size = sizeOf(n);
    const take = Math.min(left, size - at);
    const before = [];
    const after = [];
    let time = 0;
    for (const t of tokens) {
      const end = time + t.beats;
      if (end <= at + 1e-4) before.push(t);
      else if (time >= at + take - 1e-4) after.push(t);
      else {
        if (time < at - 1e-4) before.push(...rests(at - time));
        if (end > at + take + 1e-4) {
          const rest = rests(end - at - take);
          if (!rest.length) return { error: 'Há uma tercina aqui: apague as três notas antes.' };
          after.unshift(...rest);
        }
      }
      time = end;
    }
    const fresh = [];
    for (let room = take; room > 1e-4 && queue.length;) {
      const t = queue[0];
      const part = Math.min(t.beats, room);
      const whole = near(part, t.beats);
      if (whole && t.figure) fresh.push({ head: t.head, marks: t.marks, figure: t.figure, triplet: t.triplet ? '3' : '', tie: !!t.tie && t.head !== 'r' });
      else {
        const pieces = t.triplet ? [] : figures(part);
        if (!pieces.length) return { error: 'Uma tercina ficaria cortada pela barra do compasso.' };
        pieces.forEach((figure, j) => fresh.push({ head: t.head, marks: j ? undefined : t.marks, figure, tie: t.head !== 'r' && (!whole || j < pieces.length - 1 || !!t.tie) }));
      }
      room -= part;
      if (whole) queue.shift(); else queue[0] = { ...t, figure: null, beats: t.beats - part };
    }
    if (before.length) before.at(-1).tie &&= false;
    changed.set(n, show([...before, ...fresh, ...after]));
    places.push([n, at, take]);
    left -= take;
    at += take;
    if (at >= size - 1e-4) { n++; at = 0; }
  }
  // o compasso anterior terminava ligado numa nota que já não está aqui
  if (near(start, 0) && from && data.measures[from - 1].endsWith('~')) changed.set(from - 1, data.measures[from - 1].slice(0, -1));
  remember(part);
  for (const [m, text] of changed) data.measures[m] = text;
  if (n >= data.measures.length) data.measures.push(emptyBar(meterAt(data, n + 1)));
  for (const m of changed.keys()) data.doubts = data.doubts.filter((d) => d !== m + 1);
  if (clean || marks.length) {
    let past = 0;
    data.dynamics = { ...data.dynamics };
    for (const [m, begin, beats] of places) {
      const kept = (data.dynamics[m + 1] ? readDynamics(data.dynamics[m + 1]) : []).filter((d) => d.at < begin - 1e-4 || d.at > begin + beats - 1e-4);
      kept.push(...marks.filter((d) => d.at > past - 1e-4 && d.at < past + beats - 1e-4).map((d) => ({ mark: d.mark, at: +(begin + d.at - past).toFixed(3) })));
      kept.sort((a, b) => a.at - b.at);
      if (kept.length) data.dynamics[m + 1] = kept.map((d) => `${d.mark}@${d.at}`).join(' '); else delete data.dynamics[m + 1];
      past += beats;
    }
  }
  part.edited = true;
  compose(s);
  return { index: cursor(s, n, at), written: cursor(s, from, start) };
}

export const writeNote = (s, i, pitch, beats) => overwrite(s, i, [{ pitch, beats }]);

const TABLES = ['keys', 'meters', 'marks', 'dynamics'];
export const shiftTables = (data, from, by) => {
  for (const name of TABLES) if (data[name]) data[name] = Object.fromEntries(Object.entries(data[name]).flatMap(([n, v]) => {
    if (Number(n) < from) return [[n, v]];
    // o tom e o compasso valem dali em diante: não somem com o compasso apagado
    if (by < 0 && Number(n) === from) return name === 'keys' || name === 'meters' ? [[n, v]] : [];
    return [[Number(n) + by, v]];
  }));
  data.doubts = data.doubts.flatMap((d) => (d < from ? [d] : by < 0 && d === from ? [] : [d + by]));
};

export function addBar(s, i) {
  const part = partOf(s);
  const { data } = part;
  if (data.order) return { error: 'Não dá para pôr compassos numa partitura com repetições.' };
  const { n } = locate(s, i);
  remember(part);
  shiftTables(data, n + 2, 1);
  data.measures.splice(n + 1, 0, emptyBar(meterAt(data, n + 1)));
  data.places?.splice(n + 1, 0, []);
  part.edited = true;
  compose(s);
  return { index: cursor(s, n + 1, 0) };
}

export function removeBar(s, i) {
  const part = partOf(s);
  const { data } = part;
  if (data.order) return { error: 'Não dá para tirar compassos de uma partitura com repetições.' };
  if (data.measures.length < 2) return { error: 'É o único compasso.' };
  const { n } = locate(s, i);
  remember(part);
  if (n && data.measures[n - 1].endsWith('~')) data.measures[n - 1] = data.measures[n - 1].slice(0, -1);
  data.measures.splice(n, 1);
  data.places?.splice(n, 1);
  shiftTables(data, n + 1, -1);
  part.edited = true;
  compose(s);
  return { index: cursor(s, Math.min(n, data.measures.length - 1), 0) };
}

// O que está escrito embaixo desta nota: 'mf', '<', … ou ''
export function dynamicAt(s, i) {
  const { bar } = s.items[i];
  const at = s.items.slice(0, i).filter((x) => x.bar === bar).reduce((sum, x) => sum + x.beats, 0);
  return (s.dynamics ?? []).filter((d) => d.bar === bar && near(d.at, at)).map((d) => d.mark);
}

export function setDynamic(s, i, mark) {
  const part = partOf(s);
  const { data } = part;
  const { n, k } = locate(s, i);
  const at = +read(data.measures[n]).slice(0, k).reduce((sum, t) => sum + t.beats, 0).toFixed(3);
  const hairpin = (m) => m === '<' || m === '>';
  const now = data.dynamics?.[n + 1] ? readDynamics(data.dynamics[n + 1]) : [];
  // no mesmo lugar cabem um nível e um crescendo; sem marca, apaga os dois
  const kept = now.filter((d) => !near(d.at, at) || (mark && hairpin(d.mark) !== hairpin(mark)));
  if (mark) kept.push({ mark, at });
  kept.sort((a, b) => a.at - b.at || Number(hairpin(a.mark)) - Number(hairpin(b.mark)));
  remember(part);
  data.dynamics = { ...data.dynamics };
  if (kept.length) data.dynamics[n + 1] = kept.map((d) => `${d.mark}@${d.at}`).join(' '); else delete data.dynamics[n + 1];
  part.edited = true;
  compose(s);
  return { index: i };
}

// Qualquer música do site vira compassos que se podem editar, no tom em que está.
export function toData(song) {
  const measures = [];
  song.items.forEach((item, i) => {
    const next = song.items[i + 1];
    (measures[item.bar] ??= []).push(`${item.pitch ?? 'r'}${item.value}${item.dotted ? '.' : ''}${item.triplet ? '3' : ''}${item.pitch && next?.tied ? '~' : ''}${item.marks ? `:${item.marks}` : ''}`);
  });
  const keys = { 1: song.key ?? 0 };
  const meters = {};
  for (const [bar, change] of Object.entries<Change>(song.changes ?? {})) {
    if (change.key != null) keys[Number(bar) + 1] = change.key;
    if (change.meter) meters[Number(bar) + 1] = change.meter;
  }
  const dynamics = {};
  for (const d of song.dynamics ?? []) dynamics[d.bar + 1] = [dynamics[d.bar + 1], `${d.mark}@${d.at}`].filter(Boolean).join(' ');
  return {
    meter: song.meter ?? '4/4', bpm: song.bpm, keys, meters, dynamics, doubts: [], tempos: song.tempos, mode: song.mode,
    marks: Object.fromEntries(Object.entries(song.marks ?? {}).map(([bar, text]) => [Number(bar) + 1, text])),
    measures: Array.from(measures, (bar) => bar?.join(' ') ?? emptyBar(song.meter ?? '4/4')),
  };
}

// Outro compasso (4/4 -> 3/4): as mesmas notas, divididas de novo pelas barras.
export function rebar(data, meter) {
  if (data.order) throw new Error('Não dá para mudar o compasso de uma partitura com repetições.');
  const full = beatsIn(meter);
  const out = [[]];
  let room = full;
  const put = (token, beats) => { out.at(-1).push(token); room -= beats; if (room < 1e-4) { out.push([]); room = full; } };
  const all = data.measures.flatMap(read);
  while (all.length && all.at(-1).head === 'r') all.pop();      // o vazio do fim não conta
  // notas ligadas viram uma só antes de dividir
  const whole = all.reduce((list, t) => {
    const last = list.at(-1);
    if (last && !last.triplet && !t.triplet && ((last.head === t.head && last.tie) || (last.head === 'r' && t.head === 'r'))) { last.beats += t.beats; last.tie = t.tie; } else list.push({ ...t });
    return list;
  }, []);
  for (const t of whole) {
    if (t.triplet) {
      if (t.beats > room + 1e-4) throw new Error('Uma tercina ficaria cortada pela barra neste compasso.');
      put(t, t.beats);
      continue;
    }
    for (let left = t.beats; left > 1e-4;) {
      const take = Math.min(left, room);
      const pieces = figures(take);
      if (!pieces.length) throw new Error('Uma tercina ficaria cortada pela barra neste compasso.');
      left -= take;
      pieces.forEach((figure, j) => put({ head: t.head, figure, tie: t.head !== 'r' && (left > 1e-4 || j < pieces.length - 1 || t.tie) }, take / pieces.length));
    }
  }
  if (!out.at(-1).length) out.pop(); else out.at(-1).push(...rests(room));
  while (out.length < 4) out.push(rests(full));
  // tom, marcas e dinâmica contam por compasso: só o do começo continua no lugar
  return { ...data, meter, meters: {}, keys: { 1: data.keys?.[1] ?? 0 }, marks: {}, dynamics: {}, doubts: [], measures: out.map(show) };
}
