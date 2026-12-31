// A digitação da guitarra: em que corda e casa cada nota sai, que dedo a prende, quando há pestana e
// para que lado vai a palheta. Contas puras, sem 3D: guitar-rig.ts põe as mãos onde isto manda.
// Cordas: 0 é a mais grave (6ª), 5 a mais aguda (1ª). Dedos: 1 indicador a 4 mínimo.
export const STANDARD = [40, 45, 50, 55, 59, 64];
export const FRETS = 22;
export const SCALE = 0.628;                    // m, do capotraste à ponte
const EPS = 1e-3;
// distância do capotraste ao traste f (m)
export const fretAt = (f) => SCALE * (1 - 2 ** (-f / 12));
// onde a ponta do dedo aperta: perto do traste, do lado do capotraste
export const pressAt = (f) => fretAt(f) - Math.min(0.0095, (fretAt(f) - fretAt(f - 1)) * 0.38);

// Afinação para uma parte que não diz a dela: a padrão, ou a mais comum que alcança a nota mais grave.
export function tuningFor(notes) {
  const low = Math.min(...notes.map((n) => n.midi));
  if (!(low < 40)) return STANDARD;
  if (low === 39) return STANDARD.map((m) => m - 1);
  if (low === 38) return [38, ...STANDARD.slice(1)];
  const down = Math.ceil(38 - low);
  return [38, ...STANDARD.slice(1)].map((m) => m - down);
}

const groupByStart = (notes) => {
  const out = [];
  for (const n of [...notes].sort((a, b) => a.start - b.start || a.midi - b.midi)) {
    if (out.length && n.start - out.at(-1).start < EPS) out.at(-1).notes.push(n);
    else out.push({ start: n.start, notes: [n] });
  }
  return out;
};

// ---------------------------------------------------------------- 1. corda e casa
const MOST = 5;                                // casas entre o dedo mais baixo e o mais alto
function layouts(notes, tuning) {
  const found = [];
  const walk = (i, used, frets) => {
    if (found.length > 400) return;
    if (i === notes.length) { found.push([...frets]); return; }
    for (let s = 0; s < tuning.length; s++) {
      const fret = notes[i].midi - tuning[s];
      if (used & (1 << s) || fret < 0 || fret > FRETS) continue;
      const pressed = [...frets.map(([, f]) => f), fret].filter(Boolean);
      if (pressed.length && Math.max(...pressed) - Math.min(...pressed) > MOST - (Math.min(...pressed) < 5 ? 1 : 0)) continue;
      walk(i + 1, used | (1 << s), [...frets, [s, fret]]);
    }
  };
  walk(0, 0, []);
  return found;
}

function shapeCost(frets) {
  const pressed = frets.map(([, f]) => f).filter(Boolean);
  const strings = frets.map(([s]) => s).sort((a, b) => a - b);
  let cost = 0;
  if (pressed.length) {
    const low = Math.min(...pressed), high = Math.max(...pressed);
    cost += (high - low) ** 2 * 0.12 + Math.max(0, low - 1) * 0.07;
    const fingers = new Set(pressed).size === 1 ? 1 : pressed.filter((f) => f > low).length + 1;
    cost += Math.max(0, fingers - 4) * 6 + pressed.length * 0.12;
    if (pressed.length < frets.length && low > 5) cost += 1.2;      // corda solta com a mão lá em cima: raro
  }
  return cost + (strings.at(-1) - strings[0] + 1 - strings.length) * 0.5;
}

// Dá a cada nota { string, fret }. A corda da transcrição (n.string) vale; sem ela, o caminho em que a mão menos anda.
function place(events, tuning) {
  let states = [{ cost: 0, at: null, back: null }];
  const steps = [];
  for (const [k, event] of events.entries()) {
    const { notes } = event;
    const given = notes.map((n) => (n.string == null ? null : [n.string, n.midi - tuning[n.string]]));
    const valid = given.every((g) => g && g[1] >= 0 && g[1] <= FRETS) && new Set(given.map((g) => g[0])).size === notes.length;
    let played = notes, options = valid ? [given] : layouts(notes, tuning);
    // acorde de piano, que nenhuma mão faz: fica o que cabe, com o baixo e a nota de cima
    while (!options.length && played.length) {
      played = played.length > 2 ? played.filter((_, i) => i !== Math.floor(played.length / 2)) : played.slice(1);
      options = played.length ? layouts(played, tuning) : [[]];
    }
    const wait = k ? event.start - events[k - 1].start : 1;
    const next = options.map((frets) => {
      const pressed = frets.map(([, f]) => f).filter(Boolean);
      const centre = pressed.length ? (Math.min(...pressed) + Math.max(...pressed)) / 2 : null;
      const own = shapeCost(frets);
      let best = null;
      for (const from of states) {
        const jump = centre == null || from.at == null ? 0 : Math.abs(centre - from.at);
        const cost = from.cost + own + Math.max(0, jump - 1) * (0.35 + 0.12 / Math.max(0.12, wait));
        if (!best || cost < best.cost) best = { cost, at: centre ?? from.at, frets, back: from };
      }
      return best;
    }).sort((a, b) => a.cost - b.cost).slice(0, 14);
    steps.push(played);
    if (next.length) states = next;
  }
  let state: any = states[0];
  for (let k = events.length - 1; k >= 0; k--) {
    const kept = steps[k];
    events[k].played = kept.map((n, i) => ({ note: n, string: state.frets[i][0], fret: state.frets[i][1] }));
    state = state.back;
  }
}

// ---------------------------------------------------------------- 2. o que a mão segura de uma vez
// Notas que soam juntas, ou um arpejo sobre cordas diferentes, são um acorde só: a mão monta tudo de uma vez.
function gripsOf(events) {
  const grips = [];
  for (let i = 0; i < events.length;) {
    const held = new Map(), first = events[i];
    const add = (event) => { for (const p of event.played) held.set(p.string, p.fret); };
    const fits = (event, broken) => {
      const all = new Map(held);
      for (const p of event.played) {
        if (all.has(p.string) && all.get(p.string) !== p.fret) return false;
        all.set(p.string, p.fret);
      }
      const pressed = [...all.values()].filter(Boolean);
      if (pressed.length && Math.max(...pressed) - Math.min(...pressed) > 3) return false;
      return !broken || new Set(pressed).size <= 4;
    };
    add(first);
    let j = i + 1, end = Math.max(...first.notes.map((n) => n.start + n.beats));
    while (j < events.length) {
      const event = events[j];
      const rings = event.start < end - 0.02;          // a anterior ainda soa
      // sem ligadura escrita, três cordas seguidas para cima ou para baixo também são um arpejo
      const ahead = events.slice(j - 1, j + 2).map((e) => e.played[0]?.string);
      const rolled = ahead.length === 3 && events[j].start - events[j - 1].start <= 1 && new Set(ahead).size === 3;
      const again = event.played.every((p) => held.get(p.string) === p.fret) && event.start - events[j - 1].start < 2;
      if (!(rings || rolled || again) || !fits(event, !again)) break;
      add(event);
      end = Math.max(end, ...event.notes.map((n) => n.start + n.beats));
      j++;
    }
    grips.push({ start: first.start, end, frets: held, events: events.slice(i, j) });
    i = j;
  }
  for (const [k, g] of grips.entries()) g.end = Math.min(g.end, grips[k + 1]?.start ?? Infinity);
  return grips;
}

// ---------------------------------------------------------------- 3. que dedo
const REST = 0.027;                            // m entre dedos vizinhos à vontade
const WIDEST = [0, 0.056, 0.046, 0.046];       // e o máximo entre um e o seguinte
const BARRE = [0, 0.35, 1.4, 0.7, 1.6];
const homeOf = (finger, fret) => pressAt(fret) - REST * (finger - 1);

export function fingerings(frets) {
  const pressed = [...frets].filter(([, f]) => f > 0).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  if (!pressed.length) return [{ fingers: [], cost: 0, home: null }];
  const found = [];
  const walk = (i, last, fingers, cost) => {
    if (i === pressed.length) {
      let sum = cost;
      const homes = fingers.map((g) => homeOf(g.finger, g.fret));
      const home = homes.reduce((a, b) => a + b, 0) / homes.length;
      // lado a lado na mesma casa os dedos se juntam sem esforço: conta pouco
      let spread = 0;
      const ease = fingers.map((g, k) => {
        if (k) spread += REST * (g.finger - fingers[k - 1].finger) * (g.fret === fingers[k - 1].fret ? 0.3 : 1);
        return pressAt(g.fret) - spread;
      });
      const middle = ease.reduce((a, b) => a + b, 0) / ease.length;
      for (const h of ease) sum += ((h - middle) / 0.012) ** 2 * 0.35;
      found.push({ fingers: fingers.map((g) => ({ ...g, strings: [...g.strings] })), cost: sum, home });
      return;
    }
    const [string, fret] = pressed[i];
    const same = fingers.at(-1);
    // pestana: o mesmo dedo na mesma casa. No meio não pode haver corda que soe solta ou mais atrás.
    if (same && same.fret === fret) {
      const from = Math.min(...same.strings);
      const clear = [...frets].every(([s, f]) => s < from || s > string || f >= fret);
      if (clear) walk(i + 1, last, [...fingers.slice(0, -1), { ...same, strings: [...same.strings, string] }], cost + (same.strings.length === 1 ? BARRE[same.finger] : 0.05) + (string - same.strings.at(-1) - 1) * 0.1);
    }
    for (let finger = last + 1; finger <= 4; finger++) {
      let extra = finger === 4 ? 0.22 : finger === 2 ? 0.05 : 0;
      if (same) {
        const gap = pressAt(fret) - pressAt(same.fret);
        const most = WIDEST.slice(same.finger, finger).reduce((a, b) => a + b, 0);
        if (gap > most) extra += (gap - most) * 400;
        if (gap < (finger - same.finger - 1) * 0.012) extra += 0.5;
      }
      walk(i + 1, finger, [...fingers, { finger, fret, strings: [string] }], cost + extra);
    }
  };
  walk(0, 0, [], 0);
  return found.sort((a, b) => a.cost - b.cost).slice(0, 12);
}

const BENDING = { 1: 1.6, 2: 0.5, 3: 0, 4: 0.8 };
function chooseFingers(grips) {
  let states = [{ cost: 0, pick: null, home: null, back: null }];
  for (const [k, grip] of grips.entries()) {
    let options = fingerings(grip.frets);
    if (!options.length) {                      // mais dedos do que há: solta os do meio
      const some = [...grip.frets].filter(([, f]) => f > 0).sort((a, b) => a[1] - b[1]);
      while (!options.length && some.length) { some.splice(Math.floor(some.length / 2), 1); options = fingerings(new Map(some)); }
    }
    const wait = k ? Math.max(0.06, grip.start - grips[k - 1].start) : 1;
    const inside = grip.events.flatMap((e) => e.played);
    const bends = new Set(inside.filter((p) => p.note.fx?.some((f) => /^[brnpq]\d/.test(f))).map((p) => p.string));
    const before = grips[k - 1]?.events.at(-1).played ?? [];
    const slides = new Set(before.filter((p) => p.note.fx?.includes('gl')).map((p) => p.string));
    const next = options.map((pick) => {
      const own = pick.cost + pick.fingers.reduce((sum, g) => sum + (g.strings.some((s) => bends.has(s)) ? BENDING[g.finger] : 0), 0);
      let best = null;
      for (const from of states) {
        let cost = from.cost + own;
        if (pick.home != null && from.home != null) cost += Math.abs(pick.home - from.home) / 0.03 * (0.5 + 0.1 / wait);
        for (const g of pick.fingers) {
          const was = from.pick?.fingers.find((o) => o.finger === g.finger);
          const there = from.pick?.fingers.find((o) => o.fret === g.fret && o.strings.some((s) => g.strings.includes(s)));
          if (there && there.finger === g.finger) cost -= 0.35;
          else if (there) cost += 0.5;           // trocar de dedo na mesma nota
          else if (was && was.fret === g.fret && wait < 0.4) cost += 0.45;     // o mesmo dedo pulando de corda
          else if (was && wait < 0.4) cost += 0.6;
          if (g.strings.some((s) => slides.has(s)) && !was?.strings.some((s) => g.strings.includes(s))) cost += 2.5;
        }
        if (!best || cost < best.cost) best = { cost, pick, home: pick.home ?? from.home, back: from };
      }
      return best;
    }).sort((a, b) => a.cost - b.cost);
    states = next.length ? next : states;
  }
  let state: any = states[0];
  for (let k = grips.length - 1; k >= 0; k--) {
    grips[k].fingers = state.pick?.fingers ?? [];
    grips[k].home = state.home;
    state = state.back;
  }
}

// ---------------------------------------------------------------- 4. a palheta
// Batida de acorde segue o tempo: para baixo no tempo, para cima no contratempo. Nota a nota alterna quando
// é rápida; devagar, ou abafada e pesada, é sempre para baixo.
function strokes(events, beat) {
  let last = null, down = true;
  for (const event of events) {
    const strings = event.played.map((p) => p.string).sort((a, b) => a - b);
    if (!strings.length) { event.down = true; continue; }
    const gap = last == null ? 9 : (event.start - last) * beat;
    if (strings.length > 2 || (strings.length === 2 && gap > 0.2)) {
      const grid = gap < 0.22 ? 0.5 : 1;
      const phase = event.start / grid;
      const off = Math.abs(phase - Math.round(phase)) > 0.1;
      down = !off || gap > 0.55;
    } else down = gap > 0.19 ? true : !down;
    event.down = down;
    last = event.start;
  }
}

// notes: [{ start, beats, midi, string?, fx, loud, glide }]; beat: segundos por tempo.
// -> { tuning, events: [{ start, down, played: [{ note, string, fret, finger }] }], grips: [{ start, end, fingers, frets }] }
export function arrangeFrets(notes, { tuning = null, beat = 0.5 } = {}) {
  const pitched = notes.filter((n) => n.midi != null);
  const strings = tuning ?? tuningFor(pitched);
  const events = groupByStart(pitched);
  if (!events.length) return { tuning: strings, events, grips: [], fit: 0 };
  // o que passa da extensão sobe ou desce uma oitava na mão; o som é o da banda, e não muda
  const top = strings.at(-1) + FRETS;
  for (const e of events) {
    e.notes = e.notes.map((n) => {
      let { midi } = n;
      while (midi < strings[0]) midi += 12;
      while (midi > top) midi -= 12;
      return midi === n.midi ? n : { ...n, midi, string: null };
    }).filter((n, i, all) => all.findIndex((o) => o.midi === n.midi && (o.string ?? -1) === (n.string ?? -1)) === i);
  }
  place(events, strings);
  const grips = gripsOf(events);
  chooseFingers(grips);
  strokes(events, beat);
  for (const [k, grip] of grips.entries()) for (const event of grip.events) {
    event.grip = k;
    for (const p of event.played) p.finger = grip.fingers.find((g) => g.fret === p.fret && g.strings.includes(p.string))?.finger ?? 0;
  }
  return { tuning: strings, events, grips };
}

// ---------------------------------------------------------------- acordes
// As notas de cada tipo, a partir da fundamental.
export const CHORDS = {
  '': { name: 'maior', steps: [0, 4, 7] }, m: { name: 'menor', steps: [0, 3, 7] }, 7: { name: 'com sétima', steps: [0, 4, 7, 10] },
  m7: { name: 'menor com sétima', steps: [0, 3, 7, 10] }, maj7: { name: 'com sétima maior', steps: [0, 4, 7, 11] },
  sus4: { name: 'com quarta', steps: [0, 5, 7] }, sus2: { name: 'com nona', steps: [0, 2, 7] }, dim: { name: 'diminuto', steps: [0, 3, 6] }, 5: { name: 'de força', steps: [0, 7] },
};

// As formas que se aprendem: as abertas de cada nota (0 = Dó) e as que andam pelo braço, contadas da
// casa da fundamental (na 6ª, na 5ª ou na 4ª corda).
const OPEN = {
  '': { 0: 'x32010', 2: 'xx0232', 4: '022100', 5: '133211', 7: '320003', 9: 'x02220' },
  m: { 2: 'xx0231', 4: '022000', 9: 'x02210' },
  7: { 0: 'x32310', 2: 'xx0212', 4: '020100', 7: '320001', 9: 'x02020', 11: 'x21202' },
  m7: { 2: 'xx0211', 4: '022030', 9: 'x02010' },
  maj7: { 0: 'x32000', 2: 'xx0222', 4: '021100', 5: 'xx3210', 7: '320002', 9: 'x02120' },
  sus4: { 0: 'x33011', 2: 'xx0233', 4: '022200', 7: '330013', 9: 'x02230' },
  sus2: { 0: 'x30013', 2: 'xx0230', 9: 'x02200' },
  dim: { 2: 'xx0131' },
  5: { 2: 'xx023x', 4: '022xxx', 9: 'x022xx' },
};
const MOVE = {
  '': ['022100', 'x02220', 'xx0232'], m: ['022000', 'x02210', 'xx0231'], 7: ['020100', 'x02020', 'xx0212'], m7: ['020000', 'x02010', 'xx0211'],
  maj7: ['0211xx', 'x02120', 'xx0222'], sus4: ['022200', 'x02230', 'xx0233'], sus2: ['x02200', 'xx0230'], dim: ['x0121x', 'xx0131'], 5: ['022xxx', 'x022xx', 'xx023x'],
};
const readShape = (text, up = 0) => [...text].map((c) => (c === 'x' ? null : Number(c) + up));

// As formas de um acorde (root: 0 Dó a 11 Si), da mais perto do capotraste para a mais longe:
// [{ frets: [null | casa] x 6, notes: [{ string, midi }] }]
export function chordShapes(root, kind = '') {
  const shapes = OPEN[kind][root] ? [readShape(OPEN[kind][root])] : [];
  for (const text of MOVE[kind]) {
    const base = [...text].findIndex((c) => c !== 'x');
    const up = (((root - STANDARD[base]) % 12) + 12) % 12;
    if (up) shapes.push(readShape(text, up));
  }
  const at = (frets) => Math.min(...frets.filter(Boolean));
  return shapes.filter((f, i) => shapes.findIndex((o) => o.join() === f.join()) === i).sort((a, b) => at(a) - at(b))
    .map((frets) => ({ frets, notes: frets.flatMap((f, string) => (f == null ? [] : [{ string, midi: STANDARD[string] + f }])) }));
}
