// A folha da guitarra: pauta (escrita uma oitava acima do que soa, como sempre) e, embaixo, a tablatura.
// Recebe a parte já digitada (fretboard.ts) e devolve SVG em texto; sem DOM.
import { REST, FLAG, CLEF, ACCIDENTAL, signature } from '../score/score.ts';
import { noteName, staffStep } from '../core/notes.ts';
import { CHORDS } from './fretboard.ts';

export const WIDTH = 888;
const SPACE = 10, UNIT = SPACE / 250, TAB = 10.5;       // entre linhas da pauta e entre cordas da tablatura
const f = (n) => +n.toFixed(2);
const near = (a, b) => Math.abs(a - b) < 0.012;
const esc = (text) => String(text).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

// ---------------------------------------------------------------- nomes
// Quintas a partir de Dó: Fá -1, Dó 0, Sol 1 …; o nome sai da vizinhança do tom.
const FIFTHS = 'FCGDAEB';
export const soundingKey = (written) => { let k = (written ?? 0) - 3; while (k < -6) k += 12; while (k > 6) k -= 12; return k; };
export function spell(midi, key = 0) {
  const pc = ((midi % 12) + 12) % 12;
  let fifth = (pc * 7) % 12;
  while (fifth < key - 3) fifth += 12;
  while (fifth > key + 8 || fifth > 12) fifth -= 12;
  while (fifth < -8) fifth += 12;
  const letter = FIFTHS[(((fifth + 1) % 7) + 7) % 7], turn = Math.floor((fifth + 1) / 7);
  const natural = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[letter];
  return `${letter}${turn > 0 ? '#' : turn < 0 ? 'b' : ''}${(midi - natural - turn) / 12 - 1}`;
}
const TAGS = { '': '', m: 'm', 7: '7', m7: 'm7', maj7: '7M', sus4: '4', sus2: '9', dim: '°', 5: '5' };
export const chordTag = (root, kind, style, key = 0) => noteName(spell(60 + root, key), style) + TAGS[kind];
// O acorde que estas notas formam, contando do baixo; null se não é um dos conhecidos.
export function chordOf(midis) {
  const bass = Math.min(...midis) % 12, has = new Set<number>(midis.map((m) => m % 12));
  if (has.size < 2) return null;
  for (const root of [bass, ...has]) for (const [kind, { steps }] of Object.entries(CHORDS)) {
    if (steps.length === has.size && steps.every((s) => has.has((root + s) % 12)) && (kind !== '5' || root === bass)) return { root, kind };
  }
  return null;
}

// ---------------------------------------------------------------- figuras
const SIZES: [number, string, number][] = [[4, 'w', 0], [3, 'h', 1], [2, 'h', 0], [1.5, 'q', 1], [1, 'q', 0], [0.75, 'e', 1], [0.5, 'e', 0], [0.375, 's', 1], [0.25, 's', 0], [0.125, 't', 0]];
const TUPLETS: [number, string, number][] = [[4 / 3, 'h', 3], [2 / 3, 'q', 3], [1 / 3, 'e', 3], [1 / 6, 's', 3], [1 / 12, 't', 3], [0.2, 's', 5], [0.1, 't', 5]];
const TAILS = { e: 1, s: 2, t: 3 };
const onGrid = (x) => Math.abs(x * 8 - Math.round(x * 8)) < 0.09;

// Um valor em uma ou mais figuras ligadas, sem esconder onde caem os tempos do compasso.
export function split(at, length, unit = 1) {
  if (!onGrid(at) || !onGrid(length)) {
    const [, figure, group] = TUPLETS.reduce((a, b) => (Math.abs(b[0] - length) < Math.abs(a[0] - length) ? b : a));
    return [{ at, length, figure, dots: 0, group }];
  }
  const out = [];
  let left = length;
  while (left > 0.06) {
    const into = ((at % unit) + unit) % unit, clean = near(into, 0) || near(into, unit);
    const room = clean ? Infinity : near(into, 0.5) && unit === 1 ? 1 : unit - into;
    const [size, figure, dots] = SIZES.find(([s, , d]) => s <= left + 0.02 && s <= room + 0.02 && !(clean && unit === 1.5 && d === 0 && (s === 4 || s === 2) && left > s + 0.02)) ?? SIZES.at(-1);
    out.push({ at, length: size, figure, dots });
    at += size;
    left -= size;
  }
  return out;
}

// Reparte a parte pelos compassos: [{ cells: [{ at, length, figure, dots, group, e, tied, more }] }]; sem e, é pausa.
export function measures(part, bars) {
  const events = part.events.map((event, e) => ({ ...event, e })).filter((event) => event.played.length);
  const out = bars.map(() => []);
  let from = 0;
  for (const [i, event] of events.entries()) {
    const long = Math.min(Math.max(...event.notes.map((n) => n.beats)), (events[i + 1]?.start ?? Infinity) - event.start);
    while (from < bars.length - 1 && bars[from].start + bars[from].beats <= event.start + 1e-4) from++;
    let start = event.start, end = event.start + Math.max(0.06, long);
    for (let b = from; b < bars.length && start < end - 0.02; b++) {
      const stop = Math.min(end, bars[b].start + bars[b].beats);
      if (stop - start > 0.02) out[b].push({ at: start - bars[b].start, length: stop - start, e: event.e, tied: start > event.start + 1e-4, more: end > stop + 0.05 });
      start = stop;
    }
  }
  return out.map((sounds, b) => {
    const { beats, unit } = bars[b], cells = [];
    let at = 0;
    const rest = (to) => { if (to - at > 0.09) cells.push(...split(at, to - at, unit).map((c) => ({ ...c, rest: true }))); };
    if (sounds.length) {
      for (const s of sounds) {
        rest(s.at);
        const pieces = split(s.at, s.length, unit);
        pieces.forEach((c, k) => cells.push({ ...c, e: s.e, tied: s.tied || k > 0, more: k < pieces.length - 1 || s.more }));
        at = s.at + s.length;
      }
      rest(beats);
    }
    return { cells };
  });
}

// ---------------------------------------------------------------- medidas da folha
export function layout(part, bars) {
  const filled = measures(part, bars);
  const counts = filled.map((m) => m.cells.length).filter(Boolean).sort((a, b) => a - b);
  const busy = counts[Math.floor(counts.length * 0.85)] ?? 4;
  const per = busy > 17 ? 1 : busy > 7 ? 2 : 3;
  const steps = part.events.flatMap((e) => e.played.map((p) => staffStep(spell(p.note.midi + 12, 0))));
  const low = Math.min(0, ...steps), high = Math.max(8, ...steps);
  const floor = 62 + high * 5;                         // y da primeira linha da pauta
  const tab = floor - low * 5 + 58;                    // y da 1ª corda (a mais aguda)
  const sheet = { part, bars, filled, per, floor, tab, height: Math.ceil(tab + 5 * TAB + 34), stops: [] as Stop[] };
  sheet.stops = stopsOf(sheet);
  return sheet;
}
// Onde fica cada instante numa linha: k é o compasso dentro dela.
function rowShape({ bars, per }, row) {
  const shown = bars.slice(row * per, (row + 1) * per), signs = signature(shown[0].key);
  const head0 = 44 + signs.length * 8, left = head0 + (row ? 6 : 28), width = (WIDTH - 8 - left) / per;
  return { shown, signs, head0, left, width, xAt: (k, at) => left + k * width + 20 + (at / shown[k].beats) * (width - 32) };
}

// Por onde o marcador passa, em ordem: cada nota (e: o número dela) e, nas pausas, cada tempo, como na pauta do sax.
export interface Stop { at: number; e?: number; x?: number; row?: number }
function stopsOf(sheet): Stop[] {
  const { bars, filled, per } = sheet;
  return filled.flatMap(({ cells }, n) => {
    const { start, beats, unit } = bars[n], row = Math.floor(n / per), { xAt } = rowShape(sheet, row), out: Stop[] = [];
    const rest = (from, to) => {
      const times = [from];
      for (let t = Math.floor(from / unit + 1 + 1e-4) * unit; t < to - 1e-4; t += unit) times.push(t);
      out.push(...times.map((t) => ({ at: start + t, x: xAt(n % per, t), row })));
    };
    if (!cells.length) rest(0, beats);
    cells.forEach((c, i) => {
      if (!c.rest) { if (!c.tied) out.push({ at: start + c.at, e: c.e }); return; }
      if (cells[i - 1]?.rest) return;                  // pausas emendadas são uma espera só
      rest(c.at, cells.slice(i).find((later) => !later.rest)?.at ?? beats);
    });
    return out;
  });
}

// ---------------------------------------------------------------- desenho
const wave = (x, y, w) => { let d = `M${f(x)} ${f(y)}`; for (let i = 0; i < Math.max(2, Math.round(w / 6)); i++) d += `q1.5 -3.4 3 0t3 0`; return `<path class="art" d="${d}"/>`; };
const quarter = (n) => ({ 1: '¼', 2: '½', 3: '¾', 4: 'cheio', 5: '1¼', 6: '1½', 8: '2 tons', 10: '2½' }[n] ?? `${n / 4}`);

function tabMarks(p, x, y, next) {
  let out = '';
  for (const fx of p.note.fx ?? []) {
    const n = Number(fx.slice(1));
    if (/^b\d/.test(fx)) out += `<path class="art" d="M${f(x + 7)} ${y}q8 0 8 -13m-3 4l3 -5 3 5"/><text class="tab-say" x="${f(x + 15)}" y="${y - 19}">${quarter(n)}</text>`;
    else if (/^r\d/.test(fx)) out += `<path class="art" d="M${f(x + 7)} ${y}q6 0 6 -13q6 0 6 11m-2.5 -4l2.5 4 2.5 -4"/><text class="tab-say" x="${f(x + 13)}" y="${y - 17}">${quarter(n)}</text>`;
    else if (/^p\d/.test(fx)) out += `<path class="art" d="M${f(x + 9)} ${y}v-13m-3 4l3 -5 3 5"/><text class="tab-say" x="${f(x + 9)}" y="${y - 19}">${quarter(n)}</text>`;
    else if (/^q\d/.test(fx)) out += `<path class="art" d="M${f(x + 7)} ${y}v-13q8 0 8 11m-2.5 -4l2.5 4 2.5 -4"/><text class="tab-say" x="${f(x + 9)}" y="${y - 19}">${quarter(n)}</text>`;
    else if (/^n\d/.test(fx)) out += `<path class="art" d="M${f(x + 7)} ${y}q3 0 3 -11t3 11t3 -11t3 11"/>`;
    else if (fx === 'gi') out += `<path class="art" d="M${f(x - 15)} ${y + 4}L${f(x - 7)} ${y - 3}"/>`;
    else if (fx === 'ga') out += `<path class="art" d="M${f(x - 15)} ${y - 4}L${f(x - 7)} ${y + 3}"/>`;
    else if (fx === 'go') out += `<path class="art" d="M${f(x + 7)} ${y - 3}L${f(x + 16)} ${y + 4}"/>`;
    else if (fx === 'gl' && p.note.glide) { const to = Math.max(x + 14, next - 8), up = p.note.glide > 0 ? 1 : -1; out += `<path class="art" d="M${f(x + 7)} ${y + 3 * up}L${f(to)} ${y - 3 * up}"/>`; }
  }
  return out;
}

// Uma linha da folha. style: 'solfege' | 'letters'; names: escreve o nome das notas e dos acordes.
export function systemMarkup(sheet, row, { style = 'solfege', names = true, sections = [] } = {}) {
  const { part, bars, filled, per, floor, tab, height } = sheet, first = row * per, { shown, signs, head0, left, width, xAt } = rowShape(sheet, row);
  const { key } = shown[0], end = left + shown.length * width;
  const yOf = (step) => floor - step * 5, line = (string) => tab + (5 - string) * TAB, bottom = line(0);
  const cut = `<g class="note" data-i=`;
  let under = '', out = '';
  under += [0, 2, 4, 6, 8].map((s) => `<line class="staff" x1="6" x2="${f(end)}" y1="${yOf(s)}" y2="${yOf(s)}"/>`).join('');
  under += [0, 1, 2, 3, 4, 5].map((s) => `<line class="staff" x1="6" x2="${f(end)}" y1="${f(line(s))}" y2="${f(line(s))}"/>`).join('');
  under += `<path class="ink" d="${CLEF}" transform="translate(12 ${floor}) scale(${UNIT})"/><text class="tab-say" x="23" y="${floor + 25}">8</text>`;
  under += ['T', 'A', 'B'].map((c, i) => `<text class="tab-clef" x="18" y="${f(tab + 14.5 + i * 15)}">${c}</text>`).join('');
  signs.forEach(([, step, sign], i) => { under += `<path class="ink" d="${ACCIDENTAL[sign].d}" transform="translate(${40 + i * 8} ${f(yOf(step) - ACCIDENTAL[sign].middle * UNIT)}) scale(${UNIT})"/>`; });
  under += `<path class="bar" d="M6 ${yOf(8)}V${f(bottom)}"/>`;
  if (!row) { const [t, b] = shown[0].meter.split('/'); under += `<text class="meter" x="${head0 + 10}" y="${yOf(4) - 2}">${t}</text><text class="meter" x="${head0 + 10}" y="${yOf(0) - 2}">${b}</text>`; }

  shown.forEach((bar, k) => {
    const n = first + k, x0 = left + k * width, { cells } = filled[n], { unit } = bar;
    under += `<text class="bar-number" data-bar="${n}" x="${f(x0 + 3)}" y="13">${n + 1}</text>`;
    if (n && bar.meter !== bars[n - 1].meter) under += `<text class="tab-say" x="${f(x0 + 30)}" y="13">${bar.meter}</text>`;
    const section = sections.find((s) => s.bar === n);
    if (section) under += `<text class="drum-section" x="${f(x0 + 52)}" y="13">${esc(section.label)}</text>`;
    under += `<line class="bar" x1="${f(x0 + width)}" x2="${f(x0 + width)}" y1="${yOf(8)}" y2="${f(bottom)}"/>`;
    if (!cells.length) { under += `<path class="ink" d="${REST.w[0]}" transform="translate(${f(x0 + width / 2 - 7)} ${floor}) scale(${UNIT})"/>`; return; }

    const seen = new Map(signs.map(([letter, , sign]) => [letter, sign]));
    const xs = cells.map((c) => xAt(k, c.at)), nextX = (i) => xs[i + 1] ?? x0 + width;
    // alturas de cada figura
    for (const c of cells) {
      if (c.rest) continue;
      const event = part.events[c.e];
      c.heads = [...new Map<number, any>(event.played.map((p) => [p.note.midi, p])).values()].map((p) => ({ pitch: spell(p.note.midi + 12, key) }))
        .map((h) => ({ ...h, step: staffStep(h.pitch) })).sort((a, b) => a.step - b.step);
    }
    // grupos: figuras com colchete dentro do mesmo tempo
    const groups = [];
    cells.forEach((c, i) => {
      const beat = Math.floor((c.at + 0.02) / unit), prev = groups.at(-1);
      if (!c.rest && TAILS[c.figure] && prev?.beamed && prev.beat === beat && prev.last === i - 1) { prev.cells.push(i); prev.last = i; } else groups.push({ beat, last: i, cells: [i], beamed: !c.rest && !!TAILS[c.figure] });
    });
    let named = '';
    for (const g of groups) {
      const list = g.cells.map((i) => cells[i]);
      if (list[0].rest) {
        const c = list[0], [d, half] = REST[c.figure] ?? REST.t, x = xs[g.cells[0]];
        under += `<path class="ink" d="${d}" transform="translate(${f(x - half * UNIT)} ${floor}) scale(${UNIT})"/>${c.dots ? `<circle class="ink" cx="${f(x + 10)}" cy="${yOf(5)}" r="1.7"/>` : ''}`;
        continue;
      }
      const steps = list.flatMap((c) => c.heads.map((h) => h.step)), up = steps.reduce((a, b) => a + b, 0) / steps.length < 4;
      const tip = up ? Math.min(yOf(Math.max(...steps)) - 29, yOf(4)) : Math.max(yOf(Math.min(...steps)) + 29, yOf(4));
      const stemX = (i) => f(xs[i] + (up ? 5 : -5)), beamed = list.length > 1;
      g.cells.forEach((i) => {
        const c = cells[i], x = xs[i], event = part.events[c.e], wide = Math.min(30, nextX(i) - x + 4);
        let body = '';
        const hollow = c.figure === 'w' || c.figure === 'h';
        let shiftLast = false;
        c.heads.forEach((h, j) => {
          const close = j && h.step - c.heads[j - 1].step === 1 && !shiftLast;
          shiftLast = close;
          const hx = f(x + (close ? (up ? 10 : 10) : 0)), y = yOf(h.step);
          for (let s = -2; s >= h.step; s -= 2) body += `<line class="ledger" x1="${f(x - 9)}" x2="${f(x + 9)}" y1="${yOf(s)}" y2="${yOf(s)}"/>`;
          for (let s = 10; s <= h.step; s += 2) body += `<line class="ledger" x1="${f(x - 9)}" x2="${f(x + 9)}" y1="${yOf(s)}" y2="${yOf(s)}"/>`;
          const dead = event.played.some((p) => p.note.fx?.includes('dn'));
          body += dead ? `<path class="stem" d="M${f(hx - 4)} ${y - 4}l8 8m0-8-8 8"/>` : `<ellipse class="${hollow ? 'hollow' : 'ink'}" cx="${hx}" cy="${y}" rx="${c.figure === 'w' ? 6.4 : 5.4}" ry="${hollow ? 3.6 : 4.2}" transform="rotate(${c.figure === 'w' ? 0 : -22} ${hx} ${y})"/>`;
          if (c.dots) body += `<circle class="ink" cx="${f(+hx + 10)}" cy="${h.step % 2 ? y : y - 5}" r="1.7"/>`;
          // acidente: vale até o fim do compasso, na mesma altura
          const [, letter, sharp, octave] = /^([A-G])([#b]?)(-?\d)$/.exec(h.pitch), sign = { '#': '♯', b: '♭', '': '' }[sharp];
          const written = seen.get(letter + octave) ?? seen.get(letter) ?? '';
          if (sign !== written && !c.tied) {
            seen.set(letter + octave, sign);
            body += `<path class="ink" d="${ACCIDENTAL[sign || '♮'].d}" transform="translate(${f(x - 17 - (j % 2 && c.heads[j].step - c.heads[j - 1].step < 5 ? 8 : 0))} ${f(y - ACCIDENTAL[sign || '♮'].middle * UNIT)}) scale(${UNIT})"/>`;
          }
          if (c.more) {
            const to = i < cells.length - 1 ? xs[i + 1] - 6 : x0 + width + (k < shown.length - 1 ? 14 : -2), dy = up ? 7 : -7;
            body += `<path class="art" d="M${f(+hx + 6)} ${y + dy * 0.6}Q${f((+hx + to) / 2)} ${y + dy * 1.8} ${f(to)} ${y + dy * 0.6}"/>`;
          }
        });
        if (c.figure !== 'w') {
          const from = up ? yOf(c.heads[0].step) - 1.5 : yOf(c.heads.at(-1).step) + 1.5;
          body += `<line class="stem" x1="${stemX(i)}" x2="${stemX(i)}" y1="${from}" y2="${tip}"/>`;
          if (!beamed) for (let t = 0; t < (TAILS[c.figure] ?? 0); t++) body += `<path class="ink" d="${FLAG}" transform="translate(${stemX(i)} ${tip + (up ? 7 : -7) * t}) scale(${UNIT} ${(up ? 1 : -1) * UNIT})"/>`;
          if (c.group && !beamed) body += `<text class="triplet" x="${f(x)}" y="${up ? tip - 5 : tip + 12}">${c.group}</text>`;
        }
        // tablatura: o número da casa em cada corda
        if (!c.tied) for (const p of event.played) {
          const y = line(p.string), text = p.note.fx?.includes('dn') ? '×' : String(p.fret), w = text.length > 1 ? 14 : 9;
          body += `<rect class="tab-hole" x="${f(x - w / 2)}" y="${f(y - 5)}" width="${w}" height="10"/><text class="tab" x="${f(x)}" y="${f(y + 4.2)}">${text}</text>${tabMarks(p, x, y, nextX(i))}`;
        }
        if (!c.tied) body += event.down ? `<path class="stroke" d="M${f(x - 3.5)} ${f(bottom + 21)}v-7h7v7"/>` : `<path class="stroke" d="M${f(x - 3.5)} ${f(bottom + 13.5)}l3.5 8 3.5 -8"/>`;
        if (!c.tied && event.played.some((p) => p.note.fx?.includes('vb'))) body += wave(x + 8, tab - 7, Math.min(34, nextX(i) - x - 12));
        if (names && !c.tied) {
          const midis = event.played.map((p) => p.note.midi);
          if (event.played.length === 1 || new Set(midis.map((m) => m % 12)).size === 1) {
            if (nextX(i) - x > 24) body += `<text class="name" x="${f(x)}" y="${f(tab - 13)}">${noteName(spell(midis[0], key), style)}</text>`;
          } else {
            const chord = chordOf(midis), label = chord && chordTag(chord.root, chord.kind, style, key);
            if (label && label !== named) { body += `<text class="chord-name" x="${f(x - 5)}" y="29">${label}</text>`; named = label; }
          }
        }
        out += `${cut}"${c.e}" data-bar="${n}"><rect class="column" x="${f(x - Math.min(15, wide / 2))}" y="18" width="${f(Math.min(30, wide))}" height="${height - 24}" rx="7"/>${body}</g>`;
      });
      if (beamed) {
        const bar = (a, b, t) => { under += `<path class="beam" d="M${f(a - 0.6)} ${f(tip + (up ? t * 6 : -t * 6 - 4))}H${f(b + 0.6)}v4H${f(a - 0.6)}Z"/>`; };
        bar(+stemX(g.cells[0]), +stemX(g.cells.at(-1)), 0);
        for (let t = 1; t < 3; t++) g.cells.forEach((i, j) => {
          const has = (m) => list[m] && TAILS[list[m].figure] > t;
          if (!has(j)) return;
          if (has(j + 1)) bar(+stemX(i), +stemX(g.cells[j + 1]), t);
          else if (!has(j - 1)) bar(+stemX(i) - (j ? 8 : 0), +stemX(i) + (j ? 0 : 8), t);
        });
        const three = list.find((c) => c.group)?.group;
        if (three) under += `<text class="triplet" x="${f((xs[g.cells[0]] + xs[g.cells.at(-1)]) / 2)}" y="${up ? tip - 4 : tip + 14}">${three}</text>`;
      }
    }
    // trechos abafados e cordas que ficam soando
    for (const [code, label] of [['pm', 'P.M.'], ['lr', 'deixar soar']]) {
      let run = null;
      const close = () => { if (run) under += `<text class="tab-run" x="${f(run.a - 5)}" y="${f(tab - 27)}">${label}</text>${run.b - run.a > label.length * 6 ? `<path class="art dash" d="M${f(run.a + label.length * 5.6)} ${f(tab - 30)}H${f(run.b + 4)}v4"/>` : ''}`; run = null; };
      cells.forEach((c, i) => { if (!c.rest && part.events[c.e].played.some((p) => p.note.fx?.includes(code))) { run ??= { a: xs[i] }; run.b = xs[i]; } else if (!c.tied) close(); });
      close();
    }
  });
  return `<svg class="system" data-row="${row}" viewBox="0 0 ${WIDTH} ${height}">${under}${out}</svg>`;
}

// ---------------------------------------------------------------- o desenho do acorde
// frets: casa por corda (null: não toca); fingers: [{ finger, fret, strings }].
export function chordMarkup(frets, fingers) {
  const pressed = frets.filter(Boolean), low = Math.min(...pressed), high = Math.max(...pressed);
  const base = high <= 4 ? 1 : low, rows = Math.max(4, high - base + 1), gap = 17, tall = 21, x = (s) => 24 + s * gap, y = (r) => 26 + r * tall;
  let out = `<svg class="chord-box" viewBox="0 0 132 ${34 + rows * tall}" aria-hidden="true">`;
  for (let s = 0; s < 6; s++) out += `<line class="staff" x1="${x(s)}" x2="${x(s)}" y1="${y(0)}" y2="${y(rows)}"/>`;
  for (let r = 0; r <= rows; r++) out += `<line class="${!r && base === 1 ? 'nut' : 'staff'}" x1="${x(0)}" x2="${x(5)}" y1="${y(r)}" y2="${y(r)}"/>`;
  if (base > 1) out += `<text class="tab" x="${x(5) + 15}" y="${y(0) + 15}">${base}ª</text>`;
  frets.forEach((fret, s) => {
    if (fret == null) out += `<path class="art" d="M${x(s) - 3.5} ${y(0) - 13}l7 7m0-7-7 7"/>`;
    else if (!fret) out += `<circle class="art" cx="${x(s)}" cy="${y(0) - 9.5}" r="3.8"/>`;
  });
  for (const g of fingers) {
    const cy = y(g.fret - base) + tall / 2, a = Math.min(...g.strings), b = Math.max(...g.strings);
    if (b > a) out += `<rect class="dot" x="${x(a) - 7}" y="${cy - 7}" width="${x(b) - x(a) + 14}" height="14" rx="7"/><text class="dot-number" x="${x(a)}" y="${cy + 4}">${g.finger}</text>`;
    else out += `<circle class="dot" cx="${x(a)}" cy="${cy}" r="7.6"/><text class="dot-number" x="${x(a)}" y="${cy + 4}">${g.finger}</text>`;
  }
  return `${out}</svg>`;
}
