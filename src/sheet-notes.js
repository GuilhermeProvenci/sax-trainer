// Acha as notas de uma página já lida por sheet-reader.js: cabeças, figuras e pausas.
// Sem DOM. Trabalha na faixa de cada pauta, já endireitada.
import { lift, components, noteAt, pitchOf } from './sheet-reader.js';

// Soma acumulada: quanta tinta há num retângulo, em tempo constante.
function table({ band, w, height }) {
  const sum = new Uint32Array((w + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += band[y * w + x];
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row;
    }
  }
  const clampX = (x) => Math.max(0, Math.min(w, Math.round(x)));
  const clampY = (y) => Math.max(0, Math.min(height, Math.round(y)));
  // retângulo [x0, x1) × [y0, y1): fração com tinta
  return (x0, y0, x1, y1) => {
    const a = clampX(x0);
    const b = clampX(x1);
    const c = clampY(y0);
    const d = clampY(y1);
    if (b <= a || d <= c) return 0;
    return (sum[d * (w + 1) + b] - sum[c * (w + 1) + b] - sum[d * (w + 1) + a] + sum[c * (w + 1) + a]) / ((b - a) * (d - c));
  };
}

// O que sobra da tinta onde cabe um retângulo cheio de rx × ry: some haste, linha,
// ligadura e letra fina; ficam cabeças cheias, barras de colcheia e pausas em bloco.
function opened(strip, rx, ry) {
  const { w, height } = strip;
  const full = table({ band: strip.raw, w, height });
  const core = new Uint8Array(w * height);
  for (let y = ry; y < height - ry; y++) {
    for (let x = rx; x < w - rx; x++) {
      if (full(x - rx, y - ry, x + rx + 1, y + ry + 1) > 0.95) core[y * w + x] = 1;
    }
  }
  return core;
}

function blobs(core, w, height) {
  const seen = new Uint8Array(core.length);
  const out = [];
  for (let start = 0; start < core.length; start++) {
    if (!core[start] || seen[start]) continue;
    const b = { x0: w, x1: 0, y0: height, y1: 0, n: 0, sx: 0, sy: 0 };
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop();
      const x = i % w;
      const y = (i / w) | 0;
      b.n++; b.sx += x; b.sy += y;
      b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x);
      b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
      for (const j of [i - 1, i + 1, i - w, i + w, i - w - 1, i - w + 1, i + w - 1, i + w + 1]) {
        if (j >= 0 && j < core.length && core[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
      }
    }
    out.push(b);
  }
  return out;
}


const BEATS = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25, t: 0.125 };
const FEWER = ['q', 'e', 's', 't'];

// Trechos de tinta numa coluna: [{ y0, y1 }]
function runsAt({ raw, w, height }, x, from, to) {
  const out = [];
  let open = null;
  for (let y = Math.max(0, Math.round(from)); y <= Math.min(height - 1, Math.round(to)); y++) {
    if (raw[y * w + Math.round(x)]) { if (open) open.y1 = y; else out.push(open = { y0: y, y1: y }); } else open = null;
  }
  return out;
}

// Buracos fechados: o miolo das mínimas e semibreves.
function holes({ band, w, height }, space) {
  const seen = new Uint8Array(band.length);
  const out = [];
  const limit = space * space * 1.4;
  for (let start = 0; start < band.length; start++) {
    if (band[start] || seen[start]) continue;
    const b = { x0: w, x1: 0, y0: height, y1: 0, n: 0, sx: 0, sy: 0 };
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop();
      const x = i % w;
      const y = (i / w) | 0;
      b.n++; b.sx += x; b.sy += y;
      b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x);
      b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
      if (x > 0 && !band[i - 1] && !seen[i - 1]) { seen[i - 1] = 1; stack.push(i - 1); }
      if (x < w - 1 && !band[i + 1] && !seen[i + 1]) { seen[i + 1] = 1; stack.push(i + 1); }
      if (y > 0 && !band[i - w] && !seen[i - w]) { seen[i - w] = 1; stack.push(i - w); }
      if (y < height - 1 && !band[i + w] && !seen[i + w]) { seen[i + w] = 1; stack.push(i + w); }
    }
    if (b.n > space * space * 0.12 && b.n < limit) out.push(b);
  }
  return out;
}

export function findHeads(page, read, staff) {
  const { space } = staff;
  const strip = lift(page, staff, read.slope);
  const { w, height } = strip;
  const base = staff.bottom - strip.top;
  const r = Math.max(2, Math.round(space * 0.24));
  const heads = [];
  for (const b of blobs(opened(strip, r, r), w, height)) {
    heads.push({
      x: b.sx / b.n,
      step: (base - b.sy / b.n) / (space / 2),
      width: (b.x1 - b.x0 + 1 + 2 * r) / space,
      tall: (b.y1 - b.y0 + 1 + 2 * r) / space,
    });
  }
  return { strip, heads: heads.sort((a, b) => a.x - b.x) };
}

// Tudo o que tem duração na pauta, da esquerda para a direita:
// { x, value, dotted, pitch | null, step, stem } | { x, bar } | { x, bars: n | 0, digit }
export function readStaff(page, read, staff) {
  const { space } = staff;
  const { strip, heads: found } = findHeads(page, read, staff);
  // nota com colchete às vezes lembra um acidente: se tem cabeça cheia dentro, é nota
  const solid = (h) => h.width > 1.02 && h.width < 1.75 && h.tall > 0.82 && h.tall < 1.45;
  const signs = staff.signs.filter((s) => s.key || !found.some((h) => solid(h) && h.x > s.x0 + 1 && h.x < s.x1 - 1 && Math.abs(h.step - s.step) < 4.5));
  staff.signs = signs;
  const { band, raw, w } = strip;
  const base = staff.bottom - strip.top;
  const yOf = (step) => base - (step * space) / 2;
  const start = Math.max(staff.keys[0].x + space * 0.4, staff.left + space * 4.4);
  const shapes = components(strip).map((c) => ({
    ...c, width: (c.x1 - c.x0 + 1) / space, tall: (c.y1 - c.y0 + 1) / space,
    x: (c.x0 + c.x1) / 2, step: (base - (c.y0 + c.y1) / 2) / (space / 2),
    dense: c.n / ((c.x1 - c.x0 + 1) * (c.y1 - c.y0 + 1)),
  }));
  // barra grossa de vários compassos de pausa
  const block = (x) => found.some((b) => b.width > 2.5 && b.width < 6.5 && b.tall > 0.5 && b.tall < 1.9 && Math.abs(b.step - 4) < 0.8 && Math.abs(b.x - x) < b.width * space * 0.6);
  const inSign = (x, y) => signs.some((s) => x > s.x0 - 1 && x < s.x1 + 1 && Math.abs(y - yOf(s.step)) < space * 2);

  // haste: a corrida vertical mais longa colada num dos lados da cabeça
  const stemOf = (x, step) => {
    const y = yOf(step);
    let best = null;
    for (const side of [-1, 1]) {
      for (let d = 0.35; d <= 0.95; d += 0.05) {
        const col = Math.round(x + side * d * space);
        for (const way of [-1, 1]) {
          let end = Math.round(y);
          let miss = 0;
          while (end > 0 && end < strip.height - 1 && miss < 2) {
            end += way;
            miss = raw[end * w + col] || raw[end * w + col + 1] || raw[end * w + col - 1] ? 0 : miss + 1;
          }
          const length = Math.abs(end - y) / space;
          // sobe pela direita, desce pela esquerda
          if (length > 2 && way === -side && (!best || length > best.length + 0.1)) best = { x: col, way, end, length };
        }
      }
    }
    return best;
  };

  // traço que atravessa a pauta exatamente de ponta a ponta é barra de compasso
  const wall = ({ x }) => [-1, 0, 1].some((d) => {
    const run = runsAt(strip, x + d, yOf(12), yOf(-4)).find((r) => r.y0 < yOf(7.8) && r.y1 > yOf(0.2));
    return run && Math.abs(run.y0 - yOf(8)) < space * 0.35 && Math.abs(run.y1 - yOf(0)) < space * 0.35;
  });

  // barras de colcheia ou colchetes presos na ponta da haste
  const tailsOf = (stem) => {
    const from = stem.way > 0 ? stem.end - space * 2 : stem.end - space * 0.3;
    const to = stem.way > 0 ? stem.end + space * 0.3 : stem.end + space * 2;
    let most = 0;
    for (const side of [-1, 1]) {
      const layers = [0.3, 0.42, 0.54].map((d) => runsAt(strip, stem.x + side * d * space, from, to)
        .map((run) => (run.y1 - run.y0 + 1) / space)
        .reduce((sum, t) => sum + (t < 0.3 ? 0 : t < 1.05 ? 1 : t < 1.8 ? 2 : t < 2.6 ? 3 : 0), 0));
      const n = layers.sort()[1];
      most = Math.max(most, n);
    }
    return most;
  };

  const nearLine = (y) => { const k = (base - y) / space; return Math.abs(k - Math.round(k)) < 0.2; };
  // contorno de cabeça vazada: tinta em volta toda e miolo claro
  const ringed = (x, step) => {
    const y = yOf(step);
    let best = 0;
    for (let shift = -0.2; shift <= 0.21; shift += 0.1) {
      for (const size of [0.86, 1, 1.14]) {
        let on = 0;
        let all = 0;
        for (let k = 0; k < 24; k++) {
          const t = (k / 24) * 2 * Math.PI;
          const dx = Math.cos(t) * 0.6 * size;
          const dy = Math.sin(t) * 0.42;
          const px = Math.round(x + (shift + dx) * space);
          const py = Math.round(y + (dy - dx * 0.28) * space);
          // em cima de uma linha da pauta não dá para saber de quem é a tinta
          const own = [0, -1, 1].some((d) => band[(py + d) * w + px] || band[py * w + px + d]);
          if (!own && raw[py * w + px] && nearLine(py)) continue;
          all++;
          if (own) on++;
        }
        if (all > 12) best = Math.max(best, on / all);
      }
    }
    return best > 0.9;
  };

  // semibreve fica sozinha; número dentro de moldura e letra, não
  const crowded = (x, step) => {
    let on = 0;
    let all = 0;
    for (let dy = -1.3; dy <= 1.3; dy += 0.1) {
      for (let dx = -1.6; dx <= 1.6; dx += 0.1) {
        if ((dx / 1.05) ** 2 + (dy / 0.75) ** 2 < 1) continue;
        all++;
        on += band[Math.round(yOf(step) + dy * space) * w + Math.round(x + dx * space)] ?? 0;
      }
    }
    return on / all > 0.14;
  };

  // duas hastes ligadas por uma barra de colcheia
  const joined = (a, b) => {
    let on = 0;
    let all = 0;
    const [from, to] = a.x < b.x ? [a, b] : [b, a];
    for (let x = from.x; x <= to.x; x += 2) {
      const y = from.end + ((to.end - from.end) * (x - from.x)) / (to.x - from.x);
      all++;
      if (runsAt(strip, x, y - space * 0.8, y + space * 0.8).some((r) => r.y1 - r.y0 > space * 0.35)) on++;
    }
    return on > all * 0.85;
  };

  const events = [];
  const addNote = (x, step, hollow) => {
    const near = Math.round(step);
    const stem = stemOf(x, near);
    if (!hollow && !stem) return;
    if (hollow && (stem ? wall(stem) : ((near < -4 || near > 12) && events.some((e) => Math.abs(e.x - x) < space * 4)) || crowded(x, near))) return;
    const n = noteAt(page, read, x, staff.bottom - (near * space) / 2 + read.slope * (x - w / 2));
    const tails = hollow ? 0 : tailsOf(stem);
    const value = hollow ? (stem ? 'h' : 'w') : FEWER[Math.min(3, tails)];
    events.push({ x, step: near, value, stem, pitch: n && pitchOf(n), plain: n && pitchOf({ ...n, accidental: n.plain }), source: n?.source });
  };
  for (const h of found) {
    if (h.x < start || !solid(h) || Math.abs(h.step - Math.round(h.step)) > 0.36) continue;
    addNote(h.x, h.step, false);
  }
  for (const b of [...holes(strip, space), ...holes({ ...strip, band: raw }, space)]) {
    const x = b.sx / b.n;
    const y = b.sy / b.n;
    const wide = (b.x1 - b.x0 + 1) / space;
    const tall = (b.y1 - b.y0 + 1) / space;
    const step = (base - y) / (space / 2);
    if (x < start || inSign(x, y) || wide < 0.4 || wide > 1.35 || tall < 0.3 || tall > 0.95 || Math.abs(step - Math.round(step)) > 0.36 || step < -7 || step > 17) continue;
    // miolo de acidente, vão de colchete e barra de repetição também são buracos
    if (events.some((e) => e.pitch && Math.abs(e.x - x) < space * 1.1) || signs.some((s) => x > s.x0 - space * 0.9 && x < s.x1 + space * 0.7 && Math.abs(y - yOf(s.step)) < space * 2.4)) continue;
    if (block(x)) continue;       // é o número de uma pausa longa
    let walled = false;
    for (let d = -space * 0.9; d <= space * 0.9 && !walled; d += 2) walled = wall({ x: x + d });
    if (walled || !ringed(x, Math.round(step))) continue;
    addNote(x, step, true);
  }

  const stemAt = (x) => events.some((e) => e.stem && Math.abs(e.stem.x - x) < space * 0.45);
  for (const c of shapes) {
    if (c.x < start || inSign(c.x, (c.y0 + c.y1) / 2) || events.some((e) => e.pitch && e.x > c.x0 - 2 && e.x < c.x1 + 2 && c.tall > 1)) continue;
    const mid = Math.abs(c.step - 4);
    if (c.width < 0.4 && c.tall > 3.8 && c.tall < 4.5 && mid < 0.5 && !stemAt(c.x)) events.push({ x: c.x, bar: true });
    else if (c.width > 1 && c.width < 1.6 && c.tall > 1.85 && c.tall < 2.45 && mid < 0.6 && c.dense < 0.55) events.push({ x: c.x, value: 'e', pitch: null });
    else if (c.width > 0.9 && c.width < 1.6 && c.tall > 2.8 && c.tall < 3.5 && mid < 0.7 && c.dense < 0.55) events.push({ x: c.x, value: 'q', pitch: null });
    else if (c.width > 1 && c.width < 1.6 && c.tall > 1.25 && c.tall < 1.8 && mid < 0.5 && c.dense < 0.45) events.push({ x: c.x, value: 'q', pitch: null, slash: true });
    else if (c.width > 1.3 && c.width < 2.3 && c.tall > 0.5 && c.tall < 1 && c.dense > 0.7 && c.step > 3.9 && c.step < 5.9) events.push({ x: c.x, value: c.step > 5 ? 'w' : 'h', pitch: null });
    else if (c.width > 3 && c.width < 7 && c.tall > 3.4 && c.tall < 4.8 && mid < 0.6 
      && found.some((b) => b.width > 2.5 && b.tall > 0.5 && b.tall < 1.9 && Math.abs(b.step - 4) < 0.8 && b.x > c.x0 && b.x < c.x1)) events.push({ x: c.x, long: c });
  }
  for (const b of staff.bars) if (!stemAt((b.x0 + b.x1) / 2) && !events.some((e) => e.bar && Math.abs(e.x - (b.x0 + b.x1) / 2) < space * 0.4)) events.push({ x: (b.x0 + b.x1) / 2, bar: true });

  // semicolcheia sozinha é colcheia com o colchete lido em dobro; as de verdade vêm ligadas
  for (const e of events) {
    if ((e.value === 's' || e.value === 't') && !events.some((o) => o !== e && 'est'.includes(o.value) && o.stem && e.stem && o.stem.way === e.stem.way && Math.abs(o.x - e.x) < space * 4 && Math.abs(o.x - e.x) > space * 0.6 && joined(o.stem, e.stem))) e.value = 'e';
  }

  // pontos de aumento
  for (const c of shapes) {
    if (c.width < 0.25 || c.width > 0.75 || c.tall < 0.25 || c.tall > 0.75 || c.dense < 0.6) continue;
    const y = (c.y0 + c.y1) / 2;
    const owner = events.filter((e) => e.value && e.x < c.x && c.x - e.x < space * 2 && c.x - e.x > space * 0.75
      && Math.abs(y - (e.pitch ? yOf(e.step) : yOf(5))) < space * 0.95).at(-1);
    if (owner && !events.some((e) => e !== owner && e.value && e.x > owner.x + space * 0.3 && e.x < c.x)) owner.dotted = true;
  }
  events.sort((a, b) => a.x - b.x);
  // oitava opcional, entre parênteses, na mesma haste: fica uma nota só
  for (let i = events.length - 1; i > 0; i--) {
    const [a, b] = [events[i - 1], events[i]];
    if (!a.pitch || !b.pitch || Math.abs(a.x - b.x) > space * 0.6) continue;
    const keepLow = !!staff.bass;
    events.splice((a.step < b.step) === keepLow ? i : i - 1, 1);
  }

  // o acidente só vale até a barra seguinte, e aqui há barras que a leitura da página não viu
  let raised = new Map();
  let beats = 0;
  for (const e of events) {
    if (e.bar || beats >= 4) { raised = new Map(); beats = 0; }
    if (!e.value) continue;
    beats += beatsOf(e);
    if (!e.pitch) continue;
    if (e.source === 'note') raised.set(e.step, e.pitch);
    else e.pitch = raised.get(e.step) ?? e.plain;
  }

  // ligaduras: um arco fino que sai de uma cabeça e chega na seguinte, igual a ela
  const notes = events.filter((e) => e.value);
  // fora da pauta vale a tinta toda: ali o arco se confunde com linha suplementar
  const sky = band.slice();
  for (let y = 0; y < strip.height; y++) if (y < yOf(8) - space * 0.3 || y > yOf(0) + space * 0.3) sky.set(raw.subarray(y * w, (y + 1) * w), y * w);
  const thin = (x, from, to) => runsAt({ raw: sky, w, height: strip.height }, x, from, to).filter((r) => r.y1 - r.y0 < space * 0.42);
  const arc = (x0, x1, step) => {
    const y = yOf(step);
    const middle = Math.round((x0 + x1) / 2);
    for (const side of [-1, 1]) {
      const a = Math.min(y + side * space * 0.4, y + side * space * 2.3);
      const b = Math.max(y + side * space * 0.4, y + side * space * 2.3);
      for (const seed of [middle, middle - Math.round(space * 0.45), middle + Math.round(space * 0.45)]) {
        for (const first of thin(seed, a, b)) {
          const reach = [-1, 1].map((way) => {
            let at = (first.y0 + first.y1) / 2;
            let x = seed;
            let miss = 0;
            let last = seed;
            // rente a uma linha da pauta o arco some junto com ela por um pedaço
            const hidden = () => Math.abs((((base - at) / space) % 1 + 1.5) % 1 - 0.5) < 0.22;
            while (x > x0 - space && x < x1 + space && miss < space * (hidden() ? 1.2 : 0.5)) {
              x += way;
              const next = thin(x, a - space * 0.3, b + space * 0.3).find((r) => at > r.y0 - 2.5 && at < r.y1 + 2.5);
              if (next) { at = (next.y0 + next.y1) / 2; miss = 0; last = x; } else miss++;
            }
            return { last, drop: ((first.y0 + first.y1) / 2 - at) * side };
          });
          const span = reach[1].last - reach[0].last;
          // comprida o bastante e curvada na direção das cabeças
          if (span > (x1 - x0) * 0.72 && span > space * 0.8 && reach[0].last < x0 + space * 0.6 && reach[1].last > x1 - space * 0.6 && reach[0].drop + reach[1].drop > space * 0.12) return true;
        }
      }
    }
    return false;
  };
  // a que vem da linha de cima chega na primeira nota
  if (notes[0]?.pitch) notes[0].tieIn = arc(Math.max(start, notes[0].x - space * 1.6), notes[0].x - space * 0.5, notes[0].step);
  notes.forEach((e, i) => {
    const next = notes[i + 1];
    if (!e.pitch) return;
    if (!next) {
      const edge = events.filter((b) => b.bar).at(-1)?.x ?? e.x + space * 2;
      if (edge - e.x < space * 9) e.tie = arc(e.x + space * 0.6, edge, e.step);
    }
    else if (next.pitch && next.step === e.step && next.source !== 'note') {
      e.tie = arc(e.x + space * 0.6, next.x - space * 0.6, e.step);
      if (e.tie) next.pitch = e.pitch;     // o acidente vale também do outro lado da barra
    }
  });
  return events;
}

// Junta os acontecimentos de várias pautas em compassos de `full` tempos. Barra coberta
// por outro sinal não some: o compasso fecha sozinho quando completa.
export function toBars(lines, full = 4) {
  const bars = [];
  let open = null;
  let sum = 0;
  lines.forEach((events, line) => {
    open = null;
    for (const e of events) {
      if (e.bar) { open = null; continue; }
      if (!open || (sum >= full - 1e-6 && (e.value || e.long)) || (open.long && e.value)) { bars.push(open = { line, events: [] }); sum = 0; }
      if (e.long) { open.long = e.long; continue; }
      open.events.push(e);
      sum += beatsOf(e);
    }
  });
  // ligadura que passa de uma linha para a outra
  lines.slice(1).forEach((events, i) => {
    const last = lines[i].filter((e) => e.value).at(-1);
    const first = events.find((e) => e.value);
    if (!last?.pitch || !first?.pitch) { if (last) last.tie = false; return; }
    // de alturas diferentes só com o arco visto dos dois lados: o acidente atravessa a barra
    last.tie = last.step === first.step && first.source !== 'note' && !!(first.pitch === last.pitch ? last.tie || first.tieIn : last.tie && first.tieIn);
    if (last.tie) first.pitch = last.pitch;
  });
  for (const b of bars) b.sum = b.events.reduce((n, e) => n + beatsOf(e), 0);
  return bars;
}

// "B5q.~" etc., no formato de songs.js
export const tokenOf = (e) => `${e.pitch ? e.pitch : 'r'}${e.value}${e.dotted ? '.' : ''}${e.pitch && e.tie ? '~' : ''}`;
export const beatsOf = (e) => BEATS[e.value] * (e.dotted ? 1.5 : 1);
