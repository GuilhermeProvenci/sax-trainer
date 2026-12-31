// Das páginas lidas à música: junta as pautas em compassos, descobre a fórmula de
// compasso e diz de quais compassos não tem certeza. Sem DOM: roda também no worker.
import { restLength } from './sheet-digits.ts';
import { readStaff, toBars, tokenOf, beatsOf } from './sheet-notes.ts';

const METERS: [number, string][] = [[4, '4/4'], [3, '3/4'], [2, '2/4'], [1.5, '3/8']];
const REST = { 4: 'rw', 3: 'rh.', 2: 'rh', 1.5: 'rq.' };
const near = (a, b) => Math.abs(a - b) < 1e-6;
const sumOf = (events): number => events.reduce((n, e) => n + beatsOf(e), 0);
// pausas que completam `beats` tempos
const fill = (beats) => {
  const out = [];
  for (const [name, size] of [['h', 2], ['q', 1], ['e', 0.5], ['s', 0.25]] as [string, number][]) while (beats > size - 1e-6) { out.push(`r${name}`); beats -= size; }
  return out;
};

// Compasso que não fecha: se um único conserto simples resolve a conta, é ele.
function mend(events, full) {
  const extra = sumOf(events) - full;
  // dois compassos inteiros juntos: falta a barra entre eles, não há o que consertar
  const turns = (extra + full) / full;
  if (!events.length || near(turns, Math.round(turns))) return;
  // todas as notas iguais (escalas, arpejos): vale a figura que enche o compasso
  const each = full / events.length;
  const same = events.filter((e) => near(beatsOf(e), each));
  if (events.length > 5 && events.every((e) => e.pitch) && same.length > events.length * 0.4) {
    for (const e of events) { e.value = same[0].value; e.dotted = same[0].dotted; }
    return;
  }
  const fixes = [];
  events.forEach((e, k) => {
    if (!e.pitch) return;
    const beside = [events[k - 1], events[k + 1]].filter((n) => n?.pitch);
    // ponto de staccato lido como ponto de aumento
    if (e.dotted && near(beatsOf(e) / 3, extra)) fixes.push(() => { e.dotted = false; });
    // colcheia no meio de semicolcheias, e o contrário: uma barra a mais ou a menos
    if (e.value === 'e' && !e.dotted && near(extra, 0.25) && beside.some((n) => n.value === 's')) fixes.push(() => { e.value = 's'; });
    if (e.value === 's' && near(extra, -0.25) && beside.length && beside.every((n) => n.value === 'e' && !n.dotted)) fixes.push(() => { e.value = 'e'; });
    // vão entre traços que pareceu uma cabeça vazia
    if (e.value === 'h' && near(beatsOf(e), extra) && beside.length === 2 && beside.every((n) => 'st'.includes(n.value))) fixes.push(() => { events.splice(k, 1); });
  });
  if (fixes.length === 1) fixes[0]();
}

// O caminho com as repetições, "1-8 1-6 9-20", ou null se é direto do começo ao fim.
function roadOf(rows, spots, total) {
  const road = [];
  let from = 1;                 // próximo compasso a tocar
  let back = 1;                 // para onde o ritornelo volta
  rows.forEach(({ staff }, line) => {
    const here = spots.filter((s) => s.line === line);
    for (const r of [...staff.repeats ?? []].sort((a, b) => a.x - b.x)) {
      if (!r.end) { back = here.find((s) => s.x > r.x)?.first ?? back; continue; }
      const last = here.filter((s) => s.x < r.x).at(-1)?.last;
      if (!last || last < from) continue;
      const ending = r.ending && spots.find((s) => s.line > line - r.ending.up || (s.line === line - r.ending.up && s.x > r.ending.x))?.first;
      const until = ending && ending > back && ending <= last ? ending - 1 : last;
      road.push([from, last], [back, until]);
      from = back = last + 1;
    }
  });
  if (!road.length) return null;
  if (from <= total) road.push([from, total]);
  return road.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(' ');
}

// pages: [{ ink, w, h, read }], já com linkKeys. Devolve os dados que arrange() entende,
// mais `doubts` (números dos compassos que não fecharam), ou null se não dá para confiar.
export function songFromPages(pages) {
  const rows = pages.flatMap((page, i) => page.read.staves.map((staff) => ({ page, i, staff })));
  const lines = rows.map(({ page, staff }) => readStaff(page, page.read, staff));

  // a fórmula de compasso em que mais compassos fecham sozinhos
  // notas e pausa longa sem barra no meio: são dois compassos
  const whole = toBars(lines, Infinity).flatMap((b) => (b.long && b.events.length ? [{ ...b, long: undefined }, { ...b, events: [] }] : [b]));
  const natural = whole.filter((b) => !b.long && b.events.some((e) => e.pitch)).map((b) => b.sum);
  const [full, meter] = METERS.reduce((best, m) => (natural.filter((s) => near(s, m[0])).length > natural.filter((s) => near(s, best[0])).length ? m : best));

  // ritornelo entre dois compassos da mesma linha
  const startOf = (b) => b.events[0]?.x ?? b.long?.x ?? 0;
  const turn = (a, b) => a.line === b.line && rows[a.line].staff.repeats?.some((r) => r.x > startOf(a) && r.x < startOf(b));

  const bars = [];
  for (const bar of whole) {
    if (!bar.long) mend(bar.events, full);
    // compasso comprido demais (uma barra que passou despercebida): corta onde enche
    let open = null;
    let sum = 0;
    for (const e of bar.long || !bar.events.length ? [null] : bar.events) {
      if (!open || sum >= full - 1e-6) { bars.push(open = { ...bar, events: [] }); sum = 0; }
      if (e) { open.events.push(e); sum += beatsOf(e); }
    }
    // barra que não existe corta um compasso em dois: cola de volta se os dois couberem
    const [a, b] = bars.slice(-2);
    if (b && !turn(a, b) && !a.long && !b.long && a.line === b.line && sumOf(a.events) < full - 1e-6 && sumOf(a.events) + sumOf(b.events) <= full + 1e-6) {
      a.events.push(...b.events);
      bars.pop();
    }
  }

  const measures = [];
  const marks = {};
  const places = [];
  const keys = {};
  const doubts = [];
  let key = null;
  let notes = 0;
  const spots = [];             // onde cada compasso está: { line, x, first, last }
  for (const [k, bar] of bars.entries()) {
    const number = measures.length + 1;
    spots.push({ line: bar.line, x: startOf(bar), first: number, last: number });
    const { page, i, staff } = rows[bar.line];
    const x = bar.events[0]?.x ?? bar.long?.x ?? staff.left;
    const sign = staff.keys.filter((s) => s.x < x).at(-1) ?? staff.keys[0];
    const now = sign?.count ? (sign.kind === '♭' ? -sign.count : sign.count) : 0;
    if (now !== key) keys[number] = key = now;
    if (bar.long || !bar.events.length || bar.events.every((e) => e.slash)) {
      const long = bar.long && restLength(page, page.read, staff, bar.long.x);
      if (bar.long && !long) marks[number] = 'pausa longa';     // não deu para ler quantos compassos
      for (let i = 0; i < (long || 1); i++) { measures.push(REST[full]); places.push([]); }
      spots.at(-1).last = measures.length;
      continue;
    }
    const missing = full - sumOf(bar.events);
    // compasso de entrada, ou cortado em dois por um ritornelo: é curto mesmo
    const short = missing > 1e-6 && (!k || (bars[k + 1] && turn(bar, bars[k + 1])) || turn(bars[k - 1], bar));
    if (!near(missing, 0) && !short) doubts.push(number);
    measures.push([...bar.events.map(tokenOf), ...(short ? [] : fill(missing))].join(' '));
    places.push(bar.events.map((e) => {
      if (!e.pitch) return null;
      notes++;
      return [i, Math.round(e.x), Math.round(staff.bottom - (e.step * staff.space) / 2 + page.read.slope * (e.x - page.w / 2))];
    }));
  }
  for (const n of doubts) marks[n] = 'conferir';
  const written = measures.filter((m) => m !== REST[full]).length;
  if (notes < 8 || doubts.length > written * 0.5) return null;
  const order = roadOf(rows, spots, measures.length);
  return { ...(order && { order }), meter, bpm: 100, keys, measures, places, marks, doubts };
}
