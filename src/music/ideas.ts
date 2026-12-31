// "Gerar compasso": ideias que combinam com a música. Olha o tom, o acorde de cada compasso
// (pelas vozes que tocam junto ou pela melodia), os ritmos e os saltos que a música já usa,
// e as notas vizinhas. São regras de melodia e sorteio, feitos aqui mesmo. Sem DOM.
import { meterAt, LOW, HIGH, isDrums } from './arrangement.ts';
import { beatsIn, figures } from './writing.ts';
import { partOf } from '../score/sheet-parts.ts';
import { toneOf } from './tone.ts';
import { stepIndex, pitchAt } from './selection.ts';
import { pitchToMidi, ALTO_TRANSPOSITION } from '../core/notes.ts';

export const KINDS = [['same', 'Parecido'], ['calm', 'Mais calmo'], ['busy', 'Mais movimentado'], ['vary', 'Variação'], ['end', 'Final de frase']];

const dice = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sum = (list) => list.reduce((a, b) => a + b, 0);
function draw(random, options, weight) {
  const weights = options.map(weight);
  let at = random() * sum(weights);
  for (let i = 0; i < options.length; i++) { at -= weights[i]; if (at <= 0) return options[i]; }
  return options.at(-1);
}

// ---- o que a música diz
function study(s) {
  const { data } = partOf(s);
  const bars = [];
  let time = 0;
  let key = s.key ?? 0;
  s.items.forEach((item, i) => {
    if (!bars[item.bar]) {
      key = s.changes?.[item.bar]?.key ?? key;
      const meter = meterAt(data, s.numbers[item.bar]);
      bars[item.bar] = { bar: item.bar, start: time, first: i, items: [], key, meter, full: beatsIn(meter) };
    }
    bars[item.bar].items.push({ ...item, at: time - bars[item.bar].start });
    time += item.beats;
  });
  for (const b of bars) {
    b.notes = b.items.filter((i) => i.pitch);
    b.whole = Math.abs(sum(b.items.map((i) => i.beats)) - b.full) < 1e-3;
  }
  return bars;
}

// O grau 0 da escala, e se é menor. Sem certeza, o acorde que mais soa decide.
function home(s, bars) {
  const { tonic, mode } = toneOf(s);
  const LETTER = 'CDEFGAB';
  const major = (key) => ((key * 4) % 7 + 7) % 7;       // letra da tônica maior da armadura
  if (tonic) return { root: LETTER.indexOf(tonic[0]), minor: mode === 'menor' };
  const root = major(s.key ?? 0);
  const heard = (r) => sum(bars.flatMap((b) => b.notes).filter((n) => [0, 2, 4].includes((((stepIndex(n.pitch) - r) % 7) + 7) % 7)).map((n) => n.beats));
  const relative = (root + 5) % 7;
  return heard(relative) > heard(root) * 1.1 ? { root: relative, minor: true } : { root, minor: false };
}

// Acordes de três notas em cada grau: quanto cada um costuma aparecer e para onde vai.
const USUAL = [1, 0.5, 0.25, 0.75, 0.9, 0.6, 0.12];
const NEXT = [
  [1, 0.8, 0.4, 1.2, 1.2, 1, 0.15], [0.4, 0.4, 0.2, 0.4, 2, 0.2, 0.4], [0.3, 0.4, 0.2, 1, 0.3, 1.4, 0.1], [1.2, 0.7, 0.2, 0.5, 1.6, 0.3, 0.2],
  [2, 0.2, 0.2, 0.5, 0.6, 0.9, 0.1], [0.5, 1.2, 0.4, 1.2, 0.9, 0.3, 0.1], [1.8, 0.1, 0.4, 0.1, 0.3, 0.3, 0.1],
];
function harmony(s, bars, tone) {
  const inside = (index, chord) => [0, 2, 4].includes((((index - tone.root - chord) % 7) + 7) % 7);
  // as vozes soam em alturas reais: passam para a escrita do alto
  const scale = (key) => new Map(Array.from({ length: 7 }, (_, i) => [pitchToMidi(pitchAt(28 + i, key)) % 12, i]));
  const others = (s.voices ?? []).filter((v) => v.id !== s.part && !isDrums(v.sound));
  return bars.map((b) => {
    const table = scale(b.key);
    const joint = others.flatMap((v) => v.notes.filter((n) => n.midi != null && n.start < b.start + b.full - 0.01 && n.start + n.beats > b.start + 0.01)
      .map((n) => ({ index: table.get((((n.midi - ALTO_TRANSPOSITION) % 12) + 12) % 12), weight: Math.min(n.beats, b.full) * (v.sound === 'baixo' ? 1.6 : 1) }))).filter((n) => n.index != null);
    const own = b.notes.map((n) => ({ index: stepIndex(n.pitch), weight: n.beats * (n.at < 0.01 ? 1.6 : 1) }));
    const heard = joint.length ? joint : own;
    const total = sum(heard.map((n) => n.weight));
    return { sure: joint.length > 0, fit: USUAL.map((usual, c) => (total ? Math.exp((4 * sum(heard.map((n) => (inside(n.index, c) ? n.weight : -0.5 * n.weight)))) / total) : 1) * usual) };
  });
}

// ---- ritmo
const CELLS = {
  simple: { 1: [['q'], ['e', 'e'], ['e', 's', 's'], ['s', 's', 'e'], ['s', 's', 's', 's']], 2: [['h'], ['q.', 'e'], ['q', 'e', 'e'], ['e', 'q', 'e'], ['q', 'q'], ['e', 'e', 'q']] },
  compound: { 1.5: [['q.'], ['q', 'e'], ['e', 'e', 'e'], ['e', 'q']], 3: [['h.'], ['q.', 'q', 'e'], ['q', 'e', 'q', 'e'], ['q.', 'e', 'e', 'e']] },
};
const BEATS = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25, t: 0.125 };
const lengthOf = (figure) => BEATS[figure[0]] * (figure[1] ? 1.5 : 1);
const isCompound = (meter) => { const [top, bottom] = meter.split('/').map(Number); return bottom === 8 && top % 3 === 0 && top > 3; };

function inventRhythm(random, b, target) {
  const compound = isCompound(b.meter);
  const cells = Object.entries(compound ? CELLS.compound : CELLS.simple).flatMap(([size, list]) => list.map((figures) => ({ size: Number(size), figures })));
  const out = [];
  for (let left = b.full; left > 1e-4;) {
    const fit = cells.filter((c) => c.size <= left + 1e-4);
    if (!fit.length) { out.push(...figures(left)); break; }
    const pace = target / b.full;
    const cell = draw(random, fit, (c) => Math.exp(-2.2 * Math.abs(c.figures.length / c.size - pace)) * (c.size > (compound ? 1.5 : 1) ? 1.3 : 1));
    out.push(...cell.figures);
    left -= cell.size;
  }
  return out.map((figure) => ({ figure, beats: lengthOf(figure) }));
}

const count = (rhythm) => rhythm.filter((t) => !t.rest && !t.held).length;
const rhythmOf = (b) => b.items.map((i, k) => ({ figure: i.value + (i.dotted ? '.' : ''), beats: i.beats, triplet: !!i.triplet, rest: !i.pitch, held: !!i.tied && k > 0 }));

function rhythms(random, bars, b, kind) {
  const known = bars.filter((x) => x !== b && x.whole && x.notes.length && Math.abs(x.full - b.full) < 1e-3);
  const usual = known.length ? sum(known.map((x) => count(rhythmOf(x)))) / known.length : b.full * (isCompound(b.meter) ? 1.1 : 0.9);
  const target = Math.max(1, usual * ({ calm: 0.55, busy: 1.6 }[kind] ?? 1));
  const near = (rhythm) => Math.exp(-Math.abs(count(rhythm) - target) / (0.3 * target + 0.4));
  const options = known.map((x) => ({ from: x, rhythm: rhythmOf(x), weight: (1 + ((x.bar - b.bar) % 4 === 0 ? 1.5 : 0) + (Math.abs(x.bar - b.bar) <= 4 ? 1 : 0)) }));
  const loose = known.length < 3 || kind === 'calm' || kind === 'busy' ? 1.6 : 0.35;
  for (let i = 0; i < 6; i++) options.push({ from: null, rhythm: inventRhythm(random, b, target), weight: loose });
  const pick = () => draw(random, options, (o) => o.weight * near(o.rhythm));
  // quanto o ritmo foge da quantidade de notas pedida
  pick.off = (rhythm) => Math.abs(count(rhythm) - target) / target;
  return pick;
}

// Metade da ideia e uma nota comprida para descansar.
function landing(random, rhythm, full) {
  const out = [];
  let at = 0;
  const half = full * draw(random, [1 / 3, 1 / 2, 2 / 3, 3 / 4], (part) => (part === 1 / 2 ? 2 : 1));
  for (const t of rhythm) { if (at + t.beats > half + 1e-4) break; out.push(t); at += t.beats; }
  const rest = figures(full - at);
  if (!rest.length) return [{ figure: figures(full)[0], beats: full }];
  return [...out, ...rest.map((figure, i) => ({ figure, beats: lengthOf(figure), held: i > 0 }))];
}

// ---- melodia
const STEPS = [0.14, 0.42, 0.2, 0.09, 0.06, 0.04, 0.015, 0.025];
function habits(bars) {
  const seen = Array(8).fill(0);
  const line = bars.flatMap((b) => b.notes).filter((n) => !n.tied).map((n) => stepIndex(n.pitch));
  for (let i = 1; i < line.length; i++) seen[Math.min(7, Math.abs(line[i] - line[i - 1]))]++;
  const total = sum(seen);
  const leap = STEPS.map((prior, d) => (seen[d] + 12 * prior) / (total + 12));
  const sorted = [...line].sort((a, b) => a - b);
  // sem música ainda, o meio da pauta, onde o sax canta fácil
  const low = sorted.length > 5 ? sorted[0] : 30;
  const high = sorted.length > 5 ? sorted.at(-1) : 39;
  return { leap: (d) => leap[Math.min(7, Math.abs(d))] * (Math.abs(d) > 7 ? 0.3 : 1), low, high, middle: sorted.length > 5 ? sorted[sorted.length >> 1] : 34 };
}

const strength = (at, b) => {
  const compound = isCompound(b.meter);
  const beat = compound ? 1.5 : 1;
  if (at < 1e-4) return 1;
  if (b.full >= 4 && Math.abs(at - b.full / 2) < 1e-4) return 0.85;
  return Math.abs(at / beat - Math.round(at / beat)) < 1e-4 ? 0.55 : 0.12;
};

function slotsOf(rhythm, b) {
  let at = 0;
  return rhythm.flatMap((t, k) => { const slot = { k, at, beats: t.beats, strong: strength(at, b) }; at += t.beats; return t.rest || t.held ? [] : [slot]; });
}

export function ideas(s, item, { bars: many = 1, kind = 'same', seed = 1, amount = 3 } = {}) {
  const random = dice(seed);
  const bars = study(s);
  const from = s.items[item].bar;
  const targets = bars.slice(from, from + many);
  // o que vai ser trocado não conta como parte da música
  const rest = bars.filter((b) => !targets.includes(b));
  const tone = home(s, kind === 'vary' ? bars : rest);
  const chords = harmony(s, bars, tone);
  const habit = habits(rest.some((b) => b.notes.length) ? rest : bars);
  const degree = (index) => (((index - tone.root) % 7) + 7) % 7;
  const inChord = (index, chord) => [0, 2, 4].includes((degree(index) - chord + 7) % 7);
  const playable = (index, key) => { const midi = pitchToMidi(pitchAt(index, key)); return midi >= LOW && midi <= HIGH; };
  const before = bars.slice(0, from).flatMap((b) => b.notes).at(-1);
  const after = bars[from + many]?.notes.find((n) => !n.tied);
  const last = from + many >= bars.length || bars.slice(from + many).every((b) => !b.notes.length);

  const chordOf = (b, previous) => {
    const { sure, fit } = chords[b.bar];
    if (kind === 'end' && b === targets.at(-1)) return 0;
    const next = bars[b.bar + 1] && !targets.includes(bars[b.bar + 1]) && bars[b.bar + 1].notes.length ? chords[b.bar + 1].fit : null;
    const own = sure || kind === 'vary';
    return draw(random, [0, 1, 2, 3, 4, 5, 6], (c) => (own ? fit[c] ** 3 : USUAL[c]) * (previous == null || own ? 1 : NEXT[previous][c])
      * (next && !own ? sum(next.map((w, n) => w * NEXT[c][n])) / sum(next) : 1) * (kind === 'end' && targets.length > 1 && b === targets.at(-2) && c === 4 ? 4 : 1));
  };

  const score = (line, slots, chord, previous, following?) => {
    let total = 0;
    let now = previous;
    line.forEach((index, i) => {
      const { strong, beats } = slots[i];
      if (now != null) total += Math.log(habit.leap(index - now));
      total += (inChord(index, chord) ? 0.6 : -1.1) * (strong + (beats >= 1.5 ? 0.3 : 0));
      total -= (Math.max(0, habit.low - 1 - index, index - habit.high - 1) ** 2) * 0.8 + (Math.abs(index - habit.middle) / 9) ** 2;
      // depois de um salto, volta por perto
      if (i > 1 && Math.abs(line[i - 1] - line[i - 2]) >= 3 && Math.sign(index - line[i - 1]) === Math.sign(line[i - 1] - line[i - 2])) total -= 0.8;
      if (i > 1 && index === line[i - 1] && index === line[i - 2]) total -= 0.9;
      now = index;
    });
    if (following != null && line.length) total += Math.log(habit.leap(following - now));
    if (line.length > 3 && Math.max(...line) - Math.min(...line) < 2) total -= 2;
    return total / (line.length || 1);
  };

  const wander = (slots, b, chord, previous, end) => {
    let now = previous ?? habit.middle;
    const line = [];
    slots.forEach(({ strong, beats }, i) => {
      const options = [];
      for (let d = -7; d <= 7; d++) if (playable(now + d, b.key) && now + d >= habit.low - 2 && now + d <= habit.high + 2) options.push(now + d);
      if (!options.length) options.push(habit.middle);
      const goal = end && i === slots.length - 1;
      now = draw(random, options, (x) => (habit.leap(x - now) * (inChord(x, chord) ? 1 + 3 * strong + (beats >= 1.5 ? 1 : 0) : 1 - 0.75 * strong) * Math.exp(-(((x - habit.middle) / 7) ** 2))) * (goal ? (degree(x) === 0 ? 1 : 1e-6) : 1));
      line.push(now);
    });
    return line;
  };

  // O desenho de um compasso que já existe, começando noutro lugar da escala.
  const echo = (source, slots, b, chord, previous) => {
    const shape = source.notes.filter((n) => !n.tied || n.at < 1e-4).map((n) => stepIndex(n.pitch));
    if (shape.length !== slots.length) return null;
    const moves = [-4, -3, -2, -1, 1, 2, 3, 4].map((d) => shape.map((x) => x + d)).filter((line) => line.every((x) => playable(x, b.key)));
    return moves.sort((x, y) => score(y, slots, chord, previous) - score(x, slots, chord, previous))[0] ?? null;
  };

  // A mesma frase com notas de passagem e bordaduras no lugar das compridas.
  const ornament = (b) => {
    const rhythm = [];
    const line = [];
    b.items.forEach((i, k) => {
      const tail = b.items[k + 1];
      const plain = { figure: i.value + (i.dotted ? '.' : ''), beats: i.beats, triplet: !!i.triplet, rest: !i.pitch, held: !!i.tied && k > 0 };
      if (!i.pitch || plain.held) { rhythm.push(plain); return; }
      const index = stepIndex(i.pitch);
      line.push(index);
      const cut = { h: ['q', 'q'], 'h.': ['h', 'q'], 'q.': ['q', 'e'], q: ['e', 'e'], w: ['h', 'q', 'q'], e: ['s', 's'] }[plain.figure];
      if (!cut || i.triplet || tail?.tied || random() > (i.beats >= 1 ? 0.65 : 0.2)) { rhythm.push(plain); return; }
      const goal = tail?.pitch ? stepIndex(tail.pitch) : after && !tail ? stepIndex(after.pitch) : index;
      rhythm.push(...cut.map((figure) => ({ figure, beats: lengthOf(figure) })));
      const way = Math.sign(goal - index) || (random() < 0.5 ? 1 : -1);
      for (let n = 1; n < cut.length; n++) line.push(Math.abs(goal - index) > 2 && n === 1 ? index + way * 2 : index + way);
    });
    return { rhythm, line };
  };

  const compose = () => {
    let previous = before && stepIndex(before.pitch);
    let chord = null;
    let total = 0;
    const list = [];
    let opening = null;
    targets.forEach((b, t) => {
      const final = t === targets.length - 1;
      if (chord == null && b.bar) { const { fit } = chords[b.bar - 1]; chord = bars[b.bar - 1].notes.length || chords[b.bar - 1].sure ? fit.indexOf(Math.max(...fit)) : null; }
      chord = chordOf(b, chord);
      const following = final && after ? stepIndex(after.pitch) : null;
      const end = kind === 'end' && final;
      let best = null;
      if (kind === 'vary' && b.notes.length) {
        const { rhythm, line } = ornament(b);
        if (line.every((x) => playable(x, b.key))) best = { rhythm, line, points: 0 };
      }
      if (!best) {
        const pick = rhythms(random, rest, b, kind);
        for (let n = 0; n < 14; n++) {
          // em trechos compridos, o começo volta: é o que faz soar como frase
          const choice = opening && t === 2 && n < 7 ? opening : pick();
          const rhythm = end ? landing(random, choice.rhythm, b.full) : choice.rhythm;
          const slots = slotsOf(rhythm, b);
          if (!slots.length) continue;
          const lines = [wander(slots, b, chord, previous, end), wander(slots, b, chord, previous, end)];
          const copy = !end && choice.from && echo(choice.from, slots, b, chord, previous);
          if (copy) lines.push(copy);
          for (const line of lines) {
            const points = score(line, slots, chord, previous, following) + (line === copy ? 0.3 : 0) - (end ? 0 : pick.off(rhythm)) + random() * 0.5;
            if (!best || points > best.points) best = { rhythm, line, points, from: choice.from };
          }
        }
        if (t === 0) opening = best && { rhythm: best.rhythm, from: best.from };
      }
      if (!best) { list.push({ pitch: null, beats: b.full }); return; }
      let k = -1;
      best.rhythm.forEach((step, i) => {
        if (!step.rest && !step.held) k++;
        const pitch = step.rest || k < 0 ? null : pitchAt(best.line[k], b.key);
        list.push({ pitch, beats: step.beats, figure: step.figure, triplet: !!step.triplet, tie: !!pitch && !!best.rhythm[i + 1]?.held });
      });
      previous = best.line.at(-1) ?? previous;
      total += best.points;
    });
    return { list, total };
  };

  // Muitas tentativas, e ficam as melhores que sejam diferentes entre si e do que já está lá.
  const say = (list) => list.map((t) => `${t.pitch ?? 'r'}${t.figure}`).join(' ');
  const taken = new Set(kind === 'vary' || many === 1 ? [say(targets.flatMap((b) => b.items.map((i) => ({ pitch: i.pitch, figure: i.value + (i.dotted ? '.' : '') }))))] : []);
  const tries = Array.from({ length: Math.max(8, 40 >> Math.min(2, many - 1)) }, compose).sort((x, y) => y.total - x.total);
  const out = [];
  for (const strict of [true, false]) for (const { list } of tries) {
    if (out.length === amount) break;
    const text = say(list);
    const rhythm = list.map((t) => t.figure).join();
    if (taken.has(text) || (strict && out.some((o) => o.rhythm === rhythm))) continue;
    taken.add(text);
    out.push({ list, rhythm });
  }
  return { list: out.map((o) => o.list), last };
}
