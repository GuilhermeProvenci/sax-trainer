// Lê uma melodia em notação ABC (a do TheSession) para compassos no formato do site.
// Os ritornelos saem escritos por extenso. Acordes ficam com a nota de cima; enfeites
// e cifras são ignorados. Sem DOM.
import { figures } from './writing.ts';

const SHARPS = 'FCGDAEB';
const MODES = { major: 0, maj: 0, ionian: 0, mixolydian: -1, mix: -1, dorian: -2, dor: -2, minor: -3, min: -3, m: -3, aeolian: -3, phrygian: -4, phr: -4, locrian: -5, lydian: 1, lyd: 1 };

// "Edorian", "Bb major", "F#m" -> sustenidos (+) ou bemóis (−)
export function keyOf(text) {
  const [, letter, sign, mode] = /^\s*([A-G])([#b]?)\s*([a-z]*)/i.exec(text ?? '') ?? [];
  if (!letter) return 0;
  const major = SHARPS.indexOf(letter.toUpperCase()) - 1 + (sign === '#' ? 7 : sign === 'b' ? -7 : 0);
  const key = major + (MODES[(mode ?? '').toLowerCase()] ?? 0);
  return key > 6 ? key - 12 : key < -6 ? key + 12 : key;
}

const lengthOf = (text) => {
  if (!text) return 1;
  const [, top, slashes, bottom] = /^(\d*)(\/*)(\d*)$/.exec(text);
  return (Number(top) || 1) / (slashes ? Number(bottom) || 2 ** slashes.length : 1);
};

const TOKEN = /"[^"]*"|![a-z][^!\s]*!|\{[^}]*\}|\[[A-Za-z]:[^\]]*\]|\(\d(?::\d?)?(?::\d?)?|:*\|[|\]:]*:*\s*\[?\d?(?:[,-]\d)*|::|\[\d(?:[,-]\d)*|\[(?:[_=^]*[A-Ga-g][,']*[\d/]*)+\][\d/]*|[_=^]*[A-Ga-g][,']*[\d/]*|[zx][\d/]*|Z\d*|-|[<>]+/g;

function pitchOf(text, signs, local) {
  const [, mark, name, marks] = /^([_=^]*)([A-Ga-g])([,']*)/.exec(text);
  const letter = name.toUpperCase();
  let octave = name === letter ? 4 : 5;
  for (const m of marks) octave += m === "'" ? 1 : -1;
  if (mark) local.set(letter + octave, mark[0] === '^' ? '#' : mark[0] === '_' ? 'b' : '');
  return `${letter}${local.get(letter + octave) ?? signs[letter] ?? ''}${octave}`;
}

// text: só a música, ou com cabeçalho (M:, L:, K:, T:). -> { title, meter, key, measures }
export function parseABC(text, { meter = '4/4', key = 0, unit = null } = {}) {
  let title = null;
  const music = [];
  for (const line of text.replace(/\r/g, '').split('\n')) {
    const field = /^([A-Za-z]):\s*(.*)$/.exec(line);
    if (!field) { music.push(line.replace(/%.*$/, '')); continue; }
    const [, name, value] = field;
    if (name === 'T') title ??= value.trim();
    if (name === 'M') meter = { C: '4/4', 'C|': '2/2' }[value.trim()] ?? (/^\d+\/\d+$/.test(value.trim()) ? value.trim() : meter);
    if (name === 'L') unit = Number(value.split('/')[0]) / Number(value.split('/')[1]);
    if (name === 'K') key = keyOf(value);
  }
  const step = (unit ?? 1 / 8) * 4;            // em semínimas
  const signs = {};
  for (let i = 0; i < Math.abs(key); i++) signs[key > 0 ? SHARPS[i] : SHARPS[6 - i]] = key > 0 ? '#' : 'b';

  const bars = [];
  let bar: { notes: any[]; start?: boolean; end?: boolean; ending?: number; last?: any } = { notes: [] };
  let local = new Map();
  let triplet = 0;
  let broken = null;
  let tie = false;
  const close = () => {
    if (bar.notes.length) bars.push(bar);
    else if (bar.start || bar.ending) { const kept = bar; bar = { notes: [], start: kept.start, ending: kept.ending }; return; }
    bar = { notes: [] };
    local = new Map();
  };
  const add = (pitch, length) => {
    let beats = length * step;
    if (triplet) { triplet--; beats *= 2 / 3; }
    const note = { pitch, beats, triplet: beats !== length * step, tie: false };
    if (broken) { note.beats *= broken.next; broken = null; }
    if (tie && pitch && bar.last?.pitch === pitch) bar.last.tie = true;
    tie = false;
    bar.notes.push(note);
    bar.last = note;
    last = note;
  };
  let last = null;
  for (const token of music.join(' ').match(TOKEN) ?? []) {
    if (/^["!{]/.test(token) || /^\[[A-Za-z]:/.test(token)) continue;
    if (/^\(\d/.test(token)) { triplet = token[1] === '3' ? 3 : 0; continue; }
    if (token === '-') { tie = true; if (last) last.wants = true; continue; }
    if (/^[<>]/.test(token)) {
      if (!last) continue;
      const short = 0.5 ** token.length;
      last.beats *= token[0] === '>' ? 2 - short : short;
      broken = { next: token[0] === '>' ? short : 2 - short };
      continue;
    }
    if (/^[|:]|^\[\d/.test(token)) {
      if (/^:/.test(token) && bar.notes.length) bar.end = true;
      else if (/^:/.test(token) && bars.length) bars.at(-1).end = true;
      const before = bar.start;
      if (!/^\[\d/.test(token) || bar.notes.length) close();
      if (/:\s*(\[?\d)?$/.test(token) && token !== ':|') bar.start = true;
      bar.start ||= !bar.notes.length && before && !bars.at(-1)?.start;
      const ending = /(\d)(?:[,-]\d)*$/.exec(token);
      if (ending) bar.ending = Number(ending[1]);
      continue;
    }
    if (/^Z/.test(token)) continue;
    if (/^[zx]/.test(token)) { add(null, lengthOf(token.slice(1))); continue; }
    if (token[0] === '[') {
      const [, inside, tail] = /^\[(.*)\](.*)$/.exec(token);
      const all = inside.match(/[_=^]*[A-Ga-g][,']*[\d/]*/g);
      const top = all.map((t): [any, number] => [pitchOf(t, signs, local), lengthOf(/[\d/]*$/.exec(t)[0])]).sort((a, b) => height(a[0]) - height(b[0])).at(-1);
      add(top[0], top[1] * lengthOf(tail));
      continue;
    }
    add(pitchOf(token, signs, local), lengthOf(/[\d/]*$/.exec(token)[0]));
  }
  close();
  if (!bars.length) throw new Error('Não achei notas nesta música.');
  // ligadura: só entre notas iguais, também de um compasso para o outro
  const order = unroll(bars);
  const flat = order.map((n) => bars[n].notes.map((n2) => ({ ...n2 })));
  const run = flat.flat();
  run.forEach((n, i) => { n.tie = !!n.wants && n.pitch && run[i + 1]?.pitch === n.pitch; });
  return { title, meter, key, measures: flat.map((notes) => notes.map(write).join(' ')) };
}

const height = (pitch) => Number(pitch.at(-1)) * 7 + 'CDEFGAB'.indexOf(pitch[0]);

function write({ pitch, beats, triplet, tie }) {
  const pieces = figures(triplet ? beats * 1.5 : beats);
  if (!pieces.length) throw new Error('Esta música tem um ritmo que o site não sabe escrever.');
  return pieces.map((p, i) => `${pitch ?? 'r'}${p}${triplet ? '3' : ''}${pitch && (tie || i < pieces.length - 1) ? '~' : ''}`).join(' ');
}

// Ritornelos e casas 1 e 2 -> índices na ordem em que se toca.
export function unroll(bars) {
  const out = [];
  let start = 0;
  let pass = 1;
  for (let i = 0; i < bars.length && out.length < 2000;) {
    if (bars[i].start && i > start) { start = i; pass = 1; }
    if (bars[i].ending && bars[i].ending !== pass && pass === 2 && bars[i].ending === 1) {
      while (i < bars.length && !bars[i].end) i++;      // pula a casa 1
      i++;
      if (!(bars[i]?.ending >= 2)) { start = i; pass = 1; }
      continue;
    }
    out.push(i);
    if (bars[i].end && pass === 1) { pass = 2; i = start; continue; }
    if (bars[i].end || (pass === 2 && bars[i].ending >= 2 && !bars[i + 1]?.ending && bars[i + 1]?.start)) { start = i + 1; pass = 1; }
    i++;
  }
  return out;
}
