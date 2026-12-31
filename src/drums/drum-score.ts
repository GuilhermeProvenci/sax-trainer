// Bateria escrita: compassos <-> texto das partes (o mesmo que ensemble() lê). Sem DOM.
// Compasso: { beats (em semínimas), hits: [{ at, piece, loud }] }.
import { ensemble } from '../music/arrangement.ts';
import { figures, beatsIn } from '../music/writing.ts';

export const STEP = 0.25;                       // a menor figura: semicolcheia
export const LOUD = { fraco: 0.3, normal: 0.75, acento: 1 };
export const PIECES = [                          // de cima para baixo na pauta; `key`: tecla 0 a 9; `short`: no botão
  { piece: 'y', label: 'China', key: null },
  { piece: 'l', label: 'Segundo crash', short: 'Crash 2', key: null },
  { piece: 's', label: 'Splash', key: 9 },
  { piece: 'p', label: 'Crash', key: 7 },
  { piece: 'r', label: 'Condução', key: 8 },
  { piece: 'k', label: 'Cúpula', key: 0 },
  { piece: 'x', label: 'Condução cheia', short: 'Cheia', key: null },
  { piece: 'a', label: 'Chimbal aberto', short: 'Aberto', key: null },
  { piece: 'h', label: 'Chimbal', key: 6 },
  { piece: 'j', label: 'Tom mais agudo', short: 'Tom fino', key: null },
  { piece: 't', label: 'Tom agudo', short: 'Tom 1', key: 3 },
  { piece: 'm', label: 'Tom médio', short: 'Tom 2', key: 4 },
  { piece: 'e', label: 'Tom grave', short: 'Tom 3', key: null },
  { piece: 'c', label: 'Caixa', key: 2 },
  { piece: 'g', label: 'Surdo', key: 5 },
  { piece: 'v', label: 'Segundo surdo', short: 'Surdo 2', key: null },
  { piece: 'b', label: 'Bumbo', key: 1 },
  { piece: 'f', label: 'Chimbal com o pé', short: 'Com o pé', key: null },
];
const KNOWN = new Set(PIECES.map((p) => p.piece));
const near = (a, b) => Math.abs(a - b) < 1e-4;
const written = { '0.3': '<', '0.75': '', 1: '>' };

export const readBar = (text, meter = '4/4') => ({
  beats: beatsIn(meter),
  hits: ensemble({ measures: [text] }, 0).filter((n) => KNOWN.has(n.hit)).map((n) => ({ at: n.start, piece: n.hit, loud: n.loud })),
});

// Uma voz por força: '>p+bq & <rs cs'
export function writeBar({ beats, hits }) {
  const layers = [];
  for (const [loud, accent] of Object.entries(written).sort((a, b) => Number(b[0]) - Number(a[0]))) {
    const mine = hits.filter((h) => near(h.loud, Number(loud)));
    if (!mine.length) continue;
    const starts = [...new Set<number>(mine.map((h) => Math.round(h.at / STEP) * STEP))].filter((at) => at < beats - 1e-4).sort((a, b) => a - b);
    const tokens = [];
    const rest = (length) => tokens.push(...figures(length).map((f) => `r${f}`));
    if (starts[0] > 1e-4) rest(starts[0]);
    starts.forEach((at, i) => {
      const names = [...new Set(mine.filter((h) => near(Math.round(h.at / STEP) * STEP, at)).map((h) => (h.piece === 'r' ? 'd' : h.piece)))];
      const [first, ...others] = figures((starts[i + 1] ?? beats) - at);
      tokens.push(`${accent}${names.join('+')}${first}`, ...others.map((f) => `r${f}`));
    });
    layers.push(tokens.join(' '));
  }
  return layers.join(' & ') || figures(beats).map((f) => `r${f}`).join(' ');
}

// Notas soltas de uma música ({ start, hit, loud }) repartidas pelos compassos dela.
export function barsOf(notes, lengths, full) {
  const bars = lengths.map((beats) => ({ beats, hits: [] }));
  const end = Math.max(0, ...notes.map((n) => n.start));
  for (let total = lengths.reduce((a, b) => a + b, 0); total <= end + 1e-4; total += full) bars.push({ beats: full, hits: [] });
  let i = 0;
  let from = 0;
  for (const n of [...notes].sort((a, b) => a.start - b.start)) {
    while (i < bars.length - 1 && n.start >= from + bars[i].beats - 1e-4) from += bars[i++].beats;
    if (KNOWN.has(n.hit)) bars[i].hits.push({ at: n.start - from, piece: n.hit, loud: n.loud ?? LOUD.normal });
  }
  return bars;
}

// De volta a notas corridas: [{ start, beats, hit, loud }] e o total de tempos.
export function notesOf(bars) {
  let from = 0;
  const notes = [];
  for (const bar of bars) {
    for (const h of bar.hits) notes.push({ start: from + h.at, beats: STEP, hit: h.piece, loud: h.loud });
    from += bar.beats;
  }
  return { notes: notes.sort((a, b) => a.start - b.start), total: from };
}
