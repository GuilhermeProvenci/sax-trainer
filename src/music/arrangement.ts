// Partitura guardada compasso a compasso, como está impressa, mais o caminho a tocar
// (ritornelos, casas). Vira a mesma lista de notas das outras músicas. Também leva a
// parte de outro instrumento para o sax alto e monta a linha do tempo de cada voz.
import type { Change } from '../core/types.ts';
import { parseScore, finish } from './songs.ts';
import { placeDynamics } from './dynamics.ts';
import { pitchToMidi, midiToPitch, parsePitch, ALTO_TRANSPOSITION } from '../core/notes.ts';

export const LOW = pitchToMidi('Bb3');
export const HIGH = pitchToMidi('F#6');
const LETTERS = 'CDEFGAB';

// "1-32 9-21" -> [1, …, 32, 9, …, 21]
export const roadmap = (text) => text.trim().split(/\s+/).flatMap((part) => {
  const [from, to = from] = part.split('-').map(Number);
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
});

const at = (table, bar) => {       // último valor marcado até este compasso
  let value;
  for (const [from, v] of Object.entries(table ?? {})) if (Number(from) <= bar) value = v;
  return value;
};

// O compasso (4/4, 6/8…) que vale no compasso n. data.meters: { 9: '3/4' }, onde muda.
export const meterAt = (data, n) => at(data.meters, n) ?? data.meter;

// data: { meter, bpm, keys: { 1: 1, 105: -4 }, measures: ['rw', …], order,
//         marks: { 62: 'Solos' }, dynamics: { 7: '<@0' } (ver dynamics.ts), places, first: { 9: 'rw' } }
// first: o que vale só na primeira passagem ("2nd time only" nas outras)
export function arrange(data) {
  const numbers = roadmap(data.order ?? `1-${data.measures.length}`);
  const fresh = numbers.map((n, bar) => numbers.indexOf(n) === bar && data.first?.[n]);
  const items = parseScore(numbers.map((n, bar) => fresh[bar] || data.measures[n - 1]).join(' | '));
  const changes = {};
  numbers.forEach((n, bar) => {
    if (bar && at(data.keys, n) !== at(data.keys, numbers[bar - 1])) changes[bar] = { key: at(data.keys, n) };
    if (bar && meterAt(data, n) !== meterAt(data, numbers[bar - 1])) changes[bar] = { ...changes[bar], meter: meterAt(data, n) };
  });
  const marks = {};
  numbers.forEach((n, bar) => { if (data.marks?.[n]) marks[bar] = data.marks[n]; });
  const size = {};
  for (const { bar } of items) size[bar] = (size[bar] ?? 0) + 1;
  let k = 0;
  items.forEach((item, i) => {
    // ligadura que a repetição desfez: a nota seguinte já é outra
    if (item.tied && items[i - 1]?.pitch !== item.pitch) item.tied = false;
    k = items[i - 1]?.bar === item.bar ? k + 1 : 0;
    const row = data.places?.[numbers[item.bar] - 1];
    // na primeira passagem o compasso pode ter só o fim do que está escrito
    const place = row?.[fresh[item.bar] ? k + row.length - size[item.bar] : k];
    if (place && item.pitch) item.place = { page: place[0], x: place[1], y: place[2] };
  });
  return finish({ meter: data.meter, bpm: data.bpm, mode: data.mode, tempos: data.tempos, key: at(data.keys, numbers[0]) ?? 0, items, changes, numbers, marks, dynamics: placeDynamics(data.dynamics, numbers, items) });
}

// Sobe `steps` nomes de nota e `semitones` semitons: Dó4 +5 +9 = Lá4.
export function transpose(pitch, steps, semitones) {
  const { letter, octave } = parsePitch(pitch);
  const index = octave * 7 + LETTERS.indexOf(letter) + steps;
  const natural = `${LETTERS[((index % 7) + 7) % 7]}${Math.floor(index / 7)}`;
  const midi = pitchToMidi(pitch) + semitones;
  const accidental = midi - pitchToMidi(natural);
  if (Math.abs(accidental) > 1) return midiToPitch(midi);
  return natural[0] + ['b', '', '#'][accidental + 1] + natural.slice(1);
}

// Põe na extensão do sax: primeiro a parte toda na oitava em que mais cabe, depois
// as notas que ainda sobram.
export function fitRange(items) {
  const notes = items.filter((i) => i.pitch).map((i) => pitchToMidi(i.pitch));
  const outside = (octave) => notes.filter((m) => m + octave * 12 < LOW || m + octave * 12 > HIGH).length;
  const octave = [0, 1, -1, 2, -2, 3].reduce((best, o) => (outside(o) < outside(best) ? o : best), 0);
  let moved = 0;
  const fitted = items.map((item) => {
    if (!item.pitch) return item;
    const midi = pitchToMidi(item.pitch) + octave * 12;
    const fold = midi < LOW ? Math.ceil((LOW - midi) / 12) : midi > HIGH ? -Math.ceil((midi - HIGH) / 12) : 0;
    if (fold) moved++;
    const shift = octave + fold;
    return shift ? { ...item, pitch: item.pitch.replace(/-?\d+$/, (n) => Number(n) + shift) } : item;
  });
  return { items: fitted, moved, octave };
}

// Parte de outro instrumento, reescrita para o sax alto tocar na mesma altura.
// shift: semitons do escrito para o que soa (tenor -14, trompete -2, trombone 0…)
export function forAlto(song, shift) {
  return rekey(song, shift - ALTO_TRANSPOSITION);
}

// A mesma música tantos semitons acima (ou abaixo), na armadura do tom novo.
export function rekey(song, semitones) {
  if (!semitones) return { ...song, ...pick(fitRange(song.items)) };
  const fifths = ((((semitones * 7) % 12) + 18) % 12) - 6;
  // tom com armadura longa demais vira o vizinho de mesmo som: Sol♯ maior -> Lá♭ maior
  const turn = (key) => (key + fifths > 6 ? 1 : key + fifths < -6 ? -1 : 0);
  const newKey = (key) => key + fifths - 12 * turn(key);
  const base = Math.round((semitones * 7) / 12);
  let key = song.key ?? 0;
  let bar = -1;
  const items = song.items.map((item) => {
    if (item.bar !== bar) { bar = item.bar; key = song.changes?.[bar]?.key ?? key; }
    return item.pitch ? { ...item, pitch: transpose(item.pitch, base + turn(key), semitones) } : item;
  });
  const changes = Object.fromEntries(Object.entries<Change>(song.changes ?? {}).map(([b, c]) => [b, c.key == null ? c : { ...c, key: newKey(c.key) }]));
  return { ...song, key: newKey(song.key ?? 0), changes, ...pick(fitRange(items)) };
}
const pick = ({ items, moved, octave }) => ({ ...finish({ items }), moved, octave });

// Andamento que muda no meio da música. song.tempos: [[tempo da música, semínimas por
// minuto], …]. Devolve uma função que leva um tempo da música ao tempo do relógio, em
// semínimas do andamento principal (song.bpm); sem mudanças, um é igual ao outro.
export function tempoMap({ bpm, tempos }) {
  if (!tempos?.length) return (at) => at;
  let clock = 0;
  const parts = tempos.map(([start, speed], i) => {
    const part = { start, clock, rate: bpm / speed };
    clock += ((tempos[i + 1]?.[0] ?? start) - start) * part.rate;
    return part;
  });
  return (at) => {
    const part = parts.findLast((p) => p.start <= at + 1e-9) ?? parts[0];
    return part.clock + (at - part.start) * part.rate;
  };
}

// O que uma voz toca: [{ start, beats, midi }], em tempos (semínimas), na altura que soa.
export function timeline(items, shift: number = ALTO_TRANSPOSITION) {
  const out = [];
  let start = 0;
  for (const item of items) {
    if (item.tied && out.length) out.at(-1).beats += item.beats;
    else if (item.pitch) out.push({ start, beats: item.beats, midi: pitchToMidi(item.pitch) + shift, ...(item.marks && { marks: item.marks }) });
    start += item.beats;
  }
  return out;
}

const LENGTH = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25, t: 0.125, x: 0.0625 };
const GROUP = { 3: 2 / 3, 5: 4 / 5 };
// Som de bateria, qualquer que seja o kit
export const isDrums = (sound) => /^bateria/.test(sound ?? '');
// Parte de acompanhamento (guitarra, piano, bateria): acordes com +, vozes simultâneas
// separadas por &, > para o acento, < para o toque fraco. "C4+F4q re >D4e & G2h" ou, na bateria, "b+cq he".
// Depois da figura: 3 tercina, 5 quintina, ~ ligada e, com dois-pontos, a técnica: "D5q:b4,vb" (guitar-tones.ts),
// "lr" deixa soar até o fim do compasso, "pm" e "dn" abafam.
// data.tab: na guitarra, em que corda cada nota sai: por compasso, "0=50.6,57.5 0.5=62.4" (tempo=altura.corda,
// a 1ª é a mais aguda). A nota ganha string: 0 (a mais grave) a 5.
const readTab = (text) => new Map((text ?? '').split(' ').filter(Boolean).flatMap((group) => {
  const [at, notes] = group.split('=');
  return notes.split(',').map((n) => { const [midi, string] = n.split('.'); return [`${Math.round(at * 50)}:${midi}`, 6 - string]; });
}));
export function ensemble(data, shift) {
  const out = [];
  const tabs = data.tab?.map(readTab);
  let start = 0;
  let held = [];                // por voz do compasso, o que chega ligado: nome -> nota
  let sliding = [];              // por voz, o acorde que escorrega até o próximo
  for (const n of roadmap(data.order ?? `1-${data.measures.length}`)) {
    let length = 0;
    const ringing = [];
    held = data.measures[n - 1].split(' & ').map((layer, i) => {
      let at = start;
      let before = held[i] ?? {};
      for (const token of layer.trim().split(/\s+/)) {
        const [, accent, names, letter, dots, group, tie, manner] = /^([<>]?)(\S+?)([whqestx])(\.*)([35]?)(~?)(?::([a-z0-9]+(?:,[a-z0-9]+)*))?$/.exec(token) ?? [];
        if (!names) throw new Error(`compasso ${n}: não entendi "${token}"`);
        const beats = LENGTH[letter] * (2 - 0.5 ** dots.length) * (GROUP[group] ?? 1);
        const fx = manner?.split(',');
        const now = {};
        const struck = [];
        if (names !== 'r') for (const name of names.split('+')) {
          let note = before[name];
          if (note) note.beats += beats;
          else {
            note = { start: at, beats, loud: accent === '>' ? 1 : accent === '<' ? 0.3 : 0.75 };
            if (/^[a-z]$/.test(name)) note.hit = name; else note.midi = pitchToMidi(name) + shift;
            if (note.hit === 'd') note.hit = 'r';      // condução: 'r' sozinho é pausa
            const string = tabs?.[n - 1]?.get(`${Math.round((at - start) * 50)}:${note.midi - shift}`);
            if (string != null) note.string = string;
            if (fx) note.fx = fx;
            if (fx?.includes('lr')) ringing.push(note);
            out.push(note);
          }
          if (note.midi != null) struck.push(note);
          if (tie) now[name] = note;
        }
        if (names !== 'r' && struck.length) {
          struck.sort((a, b) => a.midi - b.midi);
          sliding[i]?.forEach((note, k) => { note.glide = (struck[k] ?? struck.at(-1)).midi - note.midi; });
          sliding[i] = fx?.includes('gl') ? struck : null;
        } else sliding[i] = null;
        before = now;
        at += beats;
      }
      length = Math.max(length, at - start);
      return before;
    });
    // corda solta soando: até o fim do compasso, ou até ser tocada de novo
    for (const note of ringing) {
      const again = out.find((o) => o.midi === note.midi && o.start > note.start + 1e-6);
      note.beats = Math.max(note.beats, Math.min(start + length, again?.start ?? Infinity) - note.start);
    }
    start += length;
  }
  return out.sort((a, b) => a.start - b.start);
}

// Onde cada compasso começa e as batidas do metrônomo. Compasso composto (6/8, 9/8,
// 12/8) bate de três em três colcheias.
export function pulse({ items, meter = '4/4', changes = {} }) {
  const bars = [];
  let start = 0;
  for (const { bar, beats } of items) {
    bars[bar] ??= { start, length: 0 };
    bars[bar].length += beats;
    start += beats;
  }
  const clicks = [];
  let now = meter;
  bars.forEach((b, i) => {
    now = changes[i]?.meter ?? now;
    const [top, bottom] = now.split('/').map(Number);
    b.beat = bottom === 8 && top % 3 === 0 && top > 3 ? 1.5 : 4 / bottom;
    b.full = (top * 4) / bottom;
    // anacruse: as batidas contam de trás para a frente
    const skip = i === 0 && b.length < b.full - 1e-6 ? b.length % b.beat : 0;
    for (let t = skip; t < b.length - 1e-6; t += b.beat) {
      clicks.push({ start: b.start + t, strong: !(i === 0 && b.length < b.full - 1e-6) && t === 0 });
    }
  });
  return { bars, clicks };
}
