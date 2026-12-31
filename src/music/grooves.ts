// Batidas da cena Bateria, na mesma notação das partes de bateria das partituras
// (b bumbo, c caixa, h chimbal, a chimbal aberto, f chimbal com o pé, p crash, l segundo crash, y china, s splash,
// d condução, k cúpula, x condução em cheio, tons do agudo ao grave j t m e, surdos g v;
// + toca junto, > acentua, < toque fantasma).
// Levadas demonstrativas em notação de bateria. Rock e jazz têm forma de 32 compassos;
// pop fica num ciclo curto para praticar o groove.
import { ensemble } from './arrangement.ts';

const BEATS = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25 };

export const DRUM_BPM = { rock: 108, metal: 150, jazz: 190, pop: 95 };

export const GROOVES = {
  rock: {
    meter: '4/4',
    sections: [],
    measures: [],
  },
  metal: {
    meter: '4/4',                // dois bumbos: o que os pés fazem é o assunto
    sections: [],
    measures: [],
  },
  jazz: {
    meter: '12/8',               // o balanço: cada tempo é um grupo de três
    sections: [],
    measures: [],
  },
  pop: {
    meter: '12/8',
    sections: [{ bar: 0, label: 'Abertura' }, { bar: 4, label: 'Tema' }, { bar: 8, label: 'Crescendo' }, { bar: 12, label: 'Final' }],
    measures: [
      'p+be he he h+ce he he h+be he he h+ce he he',
      'h+be he he h+ce he he h+be he he h+ce he he',
      'h+be he he h+ce he he h+be he he h+ce he he',
      'h+be he he h+ce he he h+be he he h+ce he he',
      'h+be he he >h+ce he h+be h+be he he >h+ce he he',
      'h+be he he >h+ce he h+be h+be he he >h+ce he he',
      'h+be he he >h+ce he h+be h+be he he >h+ce he he',
      'h+be he he h+ce he he h+be he he ce te ge',
      'p+be he he >h+ce he h+be h+be he he >h+ce he he',
      'h+be he he >h+ce he h+be h+be he he >h+ce he he',
      'h+be he he >h+ce he h+be h+be he he >h+ce he he',
      'h+be he he h+ce he he h+be he he h+ce he he',
      'h+be he he >h+ce he h+be h+be he he >h+ce he he',
      'h+be he he h+ce he he h+be he he h+ce he he',
      'h+be he he >h+ce he h+be h+be he he >h+ce he he',
      'h+be he he h+ce he he h+be he he ce te ge',
    ],
  },
};

// Rock: 32 compassos. A caixa fica no 2 e no 4 (menos na ponte, em meio-tempo);
// o que muda de uma parte para outra é o bumbo, o prato que conduz e a virada.
const VERSO = '>b+ae ae >c+ae ae b+ae b+ae >c+ae ae';          // a levada: chimbal aberto, na porrada
const FANTASMA = '>b+ae ae >c+ae as <cs b+ae b+ae >c+ae ae';  // toque fantasma antes do 3
const EMPURRA = '>b+ae ae >c+ae as bs ae b+ae >c+ae ae';       // bumbo adiantado
const ABRE = '>b+ae ae >c+ae ae b+as bs b+ae >c+ae ae';         // bumbo dobrado
const REFRAO = 'b+ke de >c+ke de b+ke b+de >c+ke de';         // condução, cúpula nos tempos
const REFRAO2 = 'b+ke de >c+ke b+de ke b+de >c+ke de';
const CHEIO = '>b+xq >c+xq >b+xe b+xe >c+xq';                  // último refrão: condução em cheio
const PONTE = 'b+ge ge ge b+ge >c+ge ge b+ge ge';             // meio-tempo no surdo

Object.assign(GROOVES.rock, {
  sections: [
    { bar: 0, label: 'Abertura' }, { bar: 4, label: 'Verso' },
    { bar: 12, label: 'Refrão' }, { bar: 20, label: 'Ponte' },
    { bar: 24, label: 'Refrão final' }, { bar: 28, label: 'Final' },
  ],
  measures: [
    // Abertura
    'b+he he he he b+he he he he',
    'b+he he he he b+he he he b+he',
    VERSO,
    'b+he he >c+he he <cs cs >cs cs ts ts ms gs',
    // Verso
    `>p+be${VERSO.slice(5)}`, ABRE, VERSO, 'b+he he >c+he he b+he he >cs cs ts ms',
    VERSO, ABRE, EMPURRA, 'b+he he >c+he he cs cs ts ts ms ms b+gs gs',
    // Refrão
    `>p+be${REFRAO.slice(4)}`, REFRAO2, REFRAO, 'b+de de >c+de de b+de b+de >c+de >p+be',
    'b+de de >c+de de b+de b+de >c+de de', REFRAO2, REFRAO,
    '>cs cs <cs cs >ts ts ts ts >ms ms ms ms >gs gs >b+cs >b+cs',
    // Ponte
    '>p+b+ge ge ge b+ge >c+ge ge te te', PONTE,
    'b+ge ge ge b+ge >c+ge ge te te',
    '<ce <ce ce ce cs cs cs cs >cs >cs >ts >gs',
    // Refrão final
    `>p+b${CHEIO.slice(2)}`, CHEIO, CHEIO,
    'b+de de >c+de de >cs cs ts ts ms gs >b+cs >b+cs',
    // Final
    `>p+be${VERSO.slice(5)}`, FANTASMA,
    '>p+bq >s+bq >cs cs ts ts ms ms >b+gs >b+gs',
    '>p+bw',
  ],
});

// Metal: 24 compassos. Os pés vão do galope às semicolcheias corridas, um bumbo para cada pé;
// na ponte o esquerdo larga o bumbo e marca o tempo no chimbal.
const feet = (hands, kicks) => `${hands} & ${kicks}`;
const GALOPE = 'be bs bs be bs bs be bs bs be bs bs';
const CORRIDO = Array(16).fill('bs').join(' ');
const SOLTO = 'be bs bs rq be bs bs rq';
const ABERTO = '>aq >c+aq aq >c+aq';
const RAPIDO = 'de de >c+de de de de >c+de de';
const CHINA = '>yq >c+yq >yq >c+yq';
Object.assign(GROOVES.metal, {
  sections: [{ bar: 0, label: 'Galope' }, { bar: 8, label: 'Dois bumbos' }, { bar: 16, label: 'Ponte' }, { bar: 20, label: 'Final' }],
  measures: [
    // Galope
    feet('>pq >c+aq aq >c+aq', SOLTO), feet(ABERTO, SOLTO), feet(ABERTO, SOLTO), feet('>aq >c+aq >cs cs ts ts ms ms gs gs', SOLTO),
    feet('>pq >c+aq aq >c+aq', GALOPE), feet(ABERTO, GALOPE), feet(ABERTO, GALOPE), feet('>cs cs cs cs >js js ts ts >ms ms es es >gs gs vs vs', 'bq bq bq bq'),
    // Dois bumbos
    feet(`>p${RAPIDO.slice(1)}`, CORRIDO), feet(RAPIDO, CORRIDO), feet(RAPIDO, CORRIDO), feet('de de >c+de de >s+cq >p+cq', CORRIDO),
    feet(CHINA, CORRIDO), feet(CHINA, CORRIDO), feet(CHINA, CORRIDO), feet('>yq >c+yq >ts ts ms ms >gs gs vs vs', CORRIDO),
    // Ponte: o chimbal com o pé
    feet('>pq dq >c+kq dq', 'bq fq rq fq'), feet('kq dq >c+kq dq', 'be be fq be be fq'), feet('kq dq >c+kq dq', 'bq fq rq fq'), feet('ke de >c+ke de <cs cs cs cs >cs >cs >cs >cs', 'bq fq fq fq'),
    // Final
    feet('>l+pq >c+xq >xq >c+xq', CORRIDO), feet(CHINA, CORRIDO), feet('>js js js js >ts ts ts ts >ms ms ms ms >gs gs vs vs', CORRIDO), '>l+p+bw',
  ],
});

// Jazz: 32 compassos (tema, tema, ponte, volta). Cada compasso tem quatro tempos de três
// colcheias, e é montado em vozes: o prato, os pés e a caixa conversando por baixo.
const beats = (cells, line) => line.split(' ').map((c) => cells[c]).join(' ');
const RIDE = { d: 'dq.', s: 'dq de', k: 'kq.', l: 'kq de', p: 'pq.', y: 'sq.', x: 'xq.' };
const FOOT = { _: 'rq.', h: 'hq.' };
const COMP = {
  _: 'rq.',
  o: 'rq <ce',          // toque fantasma na última colcheia do tempo
  a: 'rq >ce',          // empurrão acentuado
  b: 'rq be',           // "bomba" no bumbo
  g: '<cq.',
  t: '<ce <ce ce',
  q: 'ge rq',
  m: 'rq me',
  n: 'te rq',
};
const PENA = '<bq. <bq. <bq. <bq.';                        // bumbo de leve em todo tempo
const swing = (ride, comp, feet = '_ h _ h') => [beats(RIDE, ride), beats(FOOT, feet), beats(COMP, comp), PENA].join(' & ');
const tema = (ride, comp) => swing(ride, comp);
const ponte = (comp) => swing('k l k l', comp);

Object.assign(GROOVES.jazz, {
  sections: [{ bar: 0, label: 'Tema' }, { bar: 8, label: 'Conversa' }, { bar: 16, label: 'Ponte' }, { bar: 24, label: 'Volta' }],
  measures: [
    // Tema
    tema('p s d s', '_ _ _ o'), tema('d s d s', '_ o _ _'), tema('d s d s', '_ _ o o'), tema('d s d s', '_ a _ _'),
    tema('d s d s', '_ o _ o'), tema('d s d s', 'b _ _ o'), tema('d s d s', '_ o a _'),
    'dq. h+dq de >s+bq. >cq ce',
    // Conversa: a caixa e o bumbo respondem mais
    tema('y s d s', '_ o _ a'), tema('d s d s', 'o b o _'), tema('d s d s', 'g o _ a'), tema('d s d s', '_ b _ t'),
    tema('d s d s', 'o o a b'), tema('d s d s', 'g _ t o'), tema('d s d s', 'a b a b'),
    'ce <ce ce te te te me me me ge ge ge',
    // Ponte: sobe para a cúpula, com os tons
    ponte('_ n _ m'), ponte('_ m _ q'), ponte('n _ m _'), ponte('t _ q q'),
    ponte('_ n _ m'), ponte('o n o q'), ponte('n m q a'),
    '<ce <ce <ce <ce <ce <ce ce ce ce >ce >ce >ce',
    // Volta, com o prato em cheio e o final
    tema('p s d s', '_ o _ o'), tema('d s d s', 'b _ a _'), tema('y s d s', '_ a _ a'), tema('d s d s', 'g o t o'),
    tema('x s x s', 'a b _ a'), tema('x s x s', 't _ a b'),
    '>s+bq. >cq ce >s+bq. >cq ce',
    '>p+bw.',
  ],
});

// mão principal de cada peça: esquerda na caixa, direita no chimbal/pratos/tons
export const HAND = { c: 'L', h: 'R', a: 'R', p: 'L', l: 'R', y: 'R', s: 'R', r: 'R', j: 'R', t: 'R', m: 'R', e: 'R', g: 'R', v: 'R', k: 'R', x: 'R' };
const PRIORITY = { c: 4, p: 3, l: 3, y: 3, s: 3, h: 2, a: 2, r: 2, j: 1, t: 1, m: 1, e: 1, g: 1, v: 1, k: 2, x: 3 };
const FEET = 'bf';

function measureBeats(measure) {
  let total = 0;
  for (const token of measure.split(' & ')[0].trim().split(/\s+/)) {
    const found = /([whqes])(\.*)$/.exec(token);
    if (found) total += BEATS[found[1]] * (2 - 0.5 ** found[2].length);
  }
  return total;
}

// Escolhe a baqueta de cada toque: mãos diferentes quando duas peças soam juntas,
// tons alternando as mãos nas viradas.
function withHands(raw) {
  const out = [];
  let last = null;               // último toque de virada: tons, surdo ou caixa sozinha
  for (let i = 0; i < raw.length;) {
    const time = raw[i].start;
    let j = i;
    while (j < raw.length && Math.abs(raw[j].start - time) < 1e-6) j++;
    const group = raw.slice(i, j).map((n) => ({ ...n, side: FEET.includes(n.hit) ? null : HAND[n.hit] ?? 'R' }));
    const used = new Set();
    const order = [...group].sort((a, b) => (PRIORITY[b.hit] ?? 0) - (PRIORITY[a.hit] ?? 0));
    const riding = group.some((n) => 'haplyrdskx'.includes(n.hit));
    const cymbal = group.some((n) => 'rkx'.includes(n.hit));
    for (const n of order) {
      if (n.hit === 'h' && cymbal) { n.hit = 'f'; n.side = null; }     // a mão está na condução: o chimbal é do pé
      if (!n.side) continue;
      const rolls = 'jtmegv'.includes(n.hit) || (n.hit === 'c' && !riding);
      if (rolls && last && time - last.start <= 0.25 + 1e-6) n.side = last.side === 'R' ? 'L' : 'R';
      if (used.has(n.side)) n.side = n.side === 'R' ? 'L' : 'R';
      used.add(n.side);
      if (rolls) last = { side: n.side, start: time };
    }
    out.push(...group);
    i = j;
  }
  out.sort((a, b) => a.start - b.start);
  // com um ataque de cada lado, a direita bate no que fica mais perto do que vem depois
  out.forEach((n, i) => {
    if (n.hit !== 'p' || n.side !== 'R') return;
    const next = out.slice(i + 1).find((m) => m.side === 'R' && m.start > n.start);
    if (next && next.start - n.start < 1.5 && 'ha'.includes(next.hit)) n.place = 'L';
  });
  return out;
}

// Toques soltos ({ start, beats, hit, loud }) com a mão de cada um (nenhuma: é do pé).
export const drumNotes = (raw) => withHands(raw).map((n) => ({
  t: n.start,
  beats: n.beats,
  piece: n.hit,
  side: n.side ?? null,
  ...(n.place && { place: n.place }),      // qual dos pratos iguais, se não o do lado da mão
  loud: n.loud ?? 0.75,
}));

const cache = new Map();

// Notas da batida: [{ t (tempos de semínima), piece, side, loud }] e duração total.
export function grooveNotes(name) {
  if (cache.has(name)) return cache.get(name);
  const groove = GROOVES[name];
  if (!groove) return null;
  const [top, bottom] = groove.meter.split('/').map(Number);
  const full = (top * 4) / bottom;
  let total = 0;
  for (const measure of groove.measures) {
    const length = measureBeats(measure);
    if (Math.abs(length - full) > 1e-6) console.warn(`batida ${name}: compasso com ${length} tempos (esperado ${full}): ${measure}`);
    total += length;
  }
  const result = {
    name,
    bpm: DRUM_BPM[name],
    meter: groove.meter,
    total,
    notes: drumNotes(ensemble({ measures: groove.measures, meter: groove.meter }, 0)),
  };
  cache.set(name, result);
  return result;
}
