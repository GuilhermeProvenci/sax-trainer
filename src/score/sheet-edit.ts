// Correções na partitura lida de um PDF: altura, figura, ponto, pausa, inserir, apagar.
// Mexe no que está impresso (o compasso guardado), então vale também nas repetições.
// Sem DOM.
import { partOf, compose, remember, locate } from './sheet-parts.ts';
import { meterAt } from '../music/arrangement.ts';
import { parsePitch } from '../core/notes.ts';

export const FIGURES = [['w', 'Semibreve'], ['h', 'Mínima'], ['q', 'Semínima'], ['e', 'Colcheia'], ['s', 'Semicolcheia'], ['t', 'Fusa']];
const BEATS = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25, t: 0.125 };
const LETTERS = 'CDEFGAB';
const near = (a, b) => Math.abs(a - b) < 1e-3;

const read = (bar) => bar.trim().split(/\s+/).map((token) => {
  const [, head, value, dot, triplet, tie] = /^(r|[A-G][#b]?\d)([whqest])(\.?)(3?)(~?)$/.exec(token);
  return { pitch: head === 'r' ? null : head, value, dot: !!dot, triplet: !!triplet, tie: !!tie };
});
const write = (tokens) => tokens.map((t) => `${t.pitch ?? 'r'}${t.value}${t.dot ? '.' : ''}${t.triplet ? '3' : ''}${t.tie ? '~' : ''}`).join(' ');
const beatsOf = (tokens) => tokens.reduce((sum, t) => sum + BEATS[t.value] * (t.dot ? 1.5 : 1) * (t.triplet ? 2 / 3 : 1), 0);
const fullOf = (meter) => { const [top, bottom] = meter.split('/').map(Number); return (top * 4) / bottom; };
const wholeRest = (full) => ({ pitch: null, tie: false, triplet: false, ...({ 4: { value: 'w' }, 3: { value: 'h', dot: true }, 2: { value: 'h' }, 1.5: { value: 'q', dot: true } }[full] ?? { value: 'w' }) });

// O acidente que a armadura dá a esta letra.
export function signOf(letter, keys, n) {
  let key = 0;
  for (const [from, k] of Object.entries<number>(keys ?? {})) if (Number(from) <= n) key = k;
  if (key > 0 && 'FCGDAEB'.slice(0, key).includes(letter)) return '#';
  return key < 0 && 'BEADGCF'.slice(0, -key).includes(letter) ? 'b' : '';
}

export const canEdit = (s) => !!s.sheets && !!partOf(s).data && s.items.length > 0;

// Quanto o compasso da nota i tem e quanto devia ter.
export function barState(s, i) {
  const { data } = partOf(s);
  const { n } = locate(s, i);
  return { number: n + 1, beats: beatsOf(read(data.measures[n])), full: fullOf(meterAt(data, n + 1)), doubt: data.doubts.includes(n + 1) };
}

// O próximo compasso marcado “conferir”, dando a volta no fim. -> índice da nota, ou -1
export function nextDoubt(s, i) {
  const { doubts } = partOf(s).data;
  const odd = (item) => doubts.includes(s.numbers[item.bar]);
  const from = s.items[i]?.bar ?? -1;
  const next = s.items.findIndex((item) => item.bar > from && odd(item));
  return next >= 0 ? next : s.items.findIndex(odd);
}

// Faz a correção e devolve onde ficou a nota escolhida, ou { error }.
export function edit(s, i, action, value) {
  const part = partOf(s);
  const { data } = part;
  const { n, k } = locate(s, i);
  const tokens = read(data.measures[n]);
  const row = data.places?.[n];
  const full = fullOf(meterAt(data, n + 1));
  const wasFull = near(beatsOf(tokens), full);
  const it = tokens[k];
  const more = [];              // outros compassos mudados: [número, notas]
  let at = k;

  if (action === 'step') {
    if (!it.pitch) return { error: 'Pausa não tem altura.' };
    const { letter, octave } = parsePitch(it.pitch);
    const index = octave * 7 + LETTERS.indexOf(letter) + value;
    if (index < 7 || index > 55) return { error: 'Não dá para ir mais longe.' };
    const next = LETTERS[index % 7];
    const pitch = `${next}${signOf(next, data.keys, n + 1)}${Math.floor(index / 7)}`;
    // o que está ligado a ela anda junto, mesmo no compasso seguinte
    const was = it.pitch;
    for (let bar = n, list = tokens, j = k; list; j++) {
      if (j === list.length) {
        if (++bar >= data.measures.length) break;
        list = read(data.measures[bar]);
        more.push([bar, list]);
        j = 0;
      }
      if (list[j].pitch !== was) break;
      list[j].pitch = pitch;
      if (!list[j].tie) break;
    }
  } else if (action === 'value') it.value = value;
  else if (action === 'dot') it.dot = !it.dot;
  else if (action === 'triplet') it.triplet = !it.triplet;
  else if (action === 'tie') {
    const next = tokens[k + 1] ?? (data.measures[n + 1] && read(data.measures[n + 1])[0]);
    if (!it.tie && (!it.pitch || next?.pitch !== it.pitch)) return { error: 'Só dá para ligar a uma nota igual, logo depois.' };
    it.tie = !it.tie;
  } else if (action === 'rest') {
    if (it.pitch) Object.assign(it, { pitch: null, tie: false });
    else {
      // a altura da vizinha mais perto é o melhor palpite
      const other = tokens.map((t, j) => [Math.abs(j - k), t.pitch]).filter(([, p]) => p).sort((a, b) => a[0] - b[0])[0]?.[1];
      it.pitch = other ?? data.measures.join(' ').match(/[A-G][#b]?\d/)?.[0] ?? 'B4';
    }
    if (tokens[k - 1]) tokens[k - 1].tie = false;
  } else if (action === 'insert') {
    tokens.splice(k + 1, 0, { ...it, tie: false });
    it.tie = false;
    at = k + 1;
  } else if (action === 'remove') {
    if (tokens[k - 1]) tokens[k - 1].tie = false;
    if (tokens.length === 1) tokens[0] = wholeRest(full);
    else { tokens.splice(k, 1); at = Math.min(k, tokens.length - 1); }
  } else throw new Error(action);

  remember(part);
  // cada nota sabe o seu lugar na página: a lista acompanha
  if (action === 'insert') row?.splice(k + 1, 0, null);
  if (action === 'remove' && row?.length > tokens.length) row.splice(k, 1);
  data.measures[n] = write(tokens);
  for (const [bar, list] of more) data.measures[bar] = write(list);
  const fits = near(beatsOf(tokens), full);
  data.marks ??= {};
  if (fits || wasFull) {
    data.doubts = data.doubts.filter((d) => d !== n + 1);
    if (['conferir', 'pausa longa'].includes(data.marks[n + 1])) delete data.marks[n + 1];
    if (!fits) { data.doubts.push(n + 1); data.marks[n + 1] ??= 'conferir'; }
  }
  part.edited = true;
  const { bar } = s.items[i];
  compose(s);
  return { index: s.items.findIndex((item) => item.bar === bar) + at };
}
