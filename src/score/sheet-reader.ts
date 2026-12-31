// Lê a imagem de uma página de partitura (clave de sol) só o bastante para dizer
// que nota está num ponto: pautas, armaduras, barras e acidentes. Sem DOM.
// page = { ink: Uint8Array (1 = tinta), w, h }
const ORDER = { '♯': [8, 5, 9, 6, 3, 7, 4], '♭': [4, 7, 3, 6, 2, 5, 1] };
const LETTERS = 'CDEFGAB';

const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

// Tinta por linha da página, seguindo uma inclinação.
function rowsAt({ ink, w, h }, slope) {
  const rows = new Float64Array(h);
  for (let x = (w * 0.15) | 0; x < w * 0.9; x += 7) {
    const shift = Math.round(slope * (x - w / 2));
    for (let y = Math.max(0, -shift); y < Math.min(h, h - shift); y++) rows[y] += ink[(y + shift) * w + x];
  }
  return rows;
}

// Página torta: a inclinação que deixa as linhas da pauta mais nítidas.
function findSlope(page) {
  let best: { score: number; slope: number; rows?: any } = { score: -1, slope: 0 };
  for (let k = -12; k <= 12; k++) {
    const slope = k * 0.0008;
    const rows = rowsAt(page, slope);
    let score = 0;
    for (const n of rows) score += n * n;
    if (score > best.score) best = { score, slope, rows };
  }
  return best;
}

function stavesIn(rows, { w, h }) {
  const full = (w * 0.75) / 7;
  const lines = [];
  for (let y = 0; y < h; y++) {
    if (rows[y] < full * 0.55) continue;
    let end = y;
    let sum = 0;
    let weight = 0;
    while (end < h && rows[end] >= full * 0.4) { sum += rows[end] * end; weight += rows[end]; end++; }
    lines.push({ y: sum / weight, thick: end - y });
    y = end;
  }
  const staves = [];
  for (let i = 0; i + 4 < lines.length;) {
    const five = lines.slice(i, i + 5);
    const gaps = five.slice(1).map((l, k) => l.y - five[k].y);
    const space = median(gaps);
    if (space < h / 20 && gaps.every((g) => Math.abs(g - space) < space * 0.2)) {
      staves.push({ top: five[0].y, bottom: five[4].y, space: (five[4].y - five[0].y) / 4, lines: five.map((l) => l.y), thick: median(five.map((l) => l.thick)) });
      i += 5;
    } else i++;
  }
  return staves;
}

function findStaves(page) {
  const { slope, rows } = findSlope(page);
  const staves = stavesIn(rows, page);
  // papel ondulado: a pauta que ficou borrada nessa inclinação aparece numa vizinha
  if (staves.length) {
    for (const d of [0.0004, -0.0004, 0.0008, -0.0008, 0.0012, -0.0012, 0.0016, -0.0016]) {
      for (const s of stavesIn(rowsAt(page, slope + d), page)) {
        if (staves.every((o) => s.top > o.bottom + o.space || s.bottom < o.top - o.space)) staves.push(s);
      }
    }
    staves.sort((a, b) => a.top - b.top);
  }
  return { staves, slope };
}

// Recorta a faixa da pauta já endireitada e sem as linhas.
export function lift({ ink, w, h }, staff, slope) {
  const pad = Math.round(staff.space * 5);
  const top = Math.round(staff.top) - pad;
  const height = Math.round(staff.bottom) + pad - top;
  const band = new Uint8Array(w * height);
  for (let x = 0; x < w; x++) {
    const shift = Math.round(slope * (x - w / 2)) + top;
    for (let y = 0; y < height; y++) {
      const row = y + shift;
      if (row >= 0 && row < h) band[y * w + x] = ink[row * w + x];
    }
  }
  const raw = band.slice();
  const limit = staff.thick + Math.max(2, staff.space * 0.12);
  // e as linhas suplementares, que encostam nos acidentes das notas agudas
  const ledgers = [1, 2, 3].flatMap((k) => [staff.top - k * staff.space, staff.bottom + k * staff.space]);
  for (const line of [...staff.lines, ...ledgers]) {
    const at = Math.round(line - top);
    for (let x = 0; x < w; x++) {
      let y = [0, -1, 1, -2, 2].map((d) => at + d).find((row) => raw[row * w + x]);
      if (y === undefined) continue;
      let end = y;
      while (raw[(y - 1) * w + x]) y--;
      while (raw[(end + 1) * w + x]) end++;
      if (end - y + 1 <= limit) for (; y <= end; y++) band[y * w + x] = 0;
    }
  }
  return { band, raw, top, height, w };
}

export function components({ band, raw, w, height }) {
  const seen = new Uint8Array(band.length);
  const out = [];
  const stack = [];
  for (let start = 0; start < band.length; start++) {
    if (!band[start] || seen[start]) continue;
    const c = { x0: w, x1: 0, y0: height, y1: 0, n: 0 };
    seen[start] = 1;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop();
      const x = i % w;
      const y = (i / w) | 0;
      c.n++;
      if (x < c.x0) c.x0 = x;
      if (x > c.x1) c.x1 = x;
      if (y < c.y0) c.y0 = y;
      if (y > c.y1) c.y1 = y;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          let nx = x + dx;
          let ny = y + dy;
          if (nx < 0 || nx >= w || ny < 0 || ny >= height) continue;
          // traço partido pela linha da pauta que foi tirada: atravessa o vão
          for (let k = 0; dy && k < 5 && !band[ny * w + nx] && raw[ny * w + nx] && ny + dy >= 0 && ny + dy < height; k++) ny += dy;
          const j = ny * w + nx;
          if (band[j] && !seen[j]) { seen[j] = 1; stack.push(j); }
        }
      }
    }
    out.push(c);
  }
  return out;
}

// Pelo desenho, não pelo tamanho: cada edição usa uma fonte.
// ♯: duas hastes longas, com tinta em cima à direita e embaixo à esquerda.
// ♮: duas hastes, a esquerda só desce do alto e a direita só chega embaixo.
// ♭: haste à esquerda e barriga embaixo à direita. Notas têm uma haste só.
function accidentalOf(c, { band, w }, space) {
  const width = c.x1 - c.x0 + 1;
  const height = c.y1 - c.y0 + 1;
  if (width < space * 0.45 || width > space * 1.75 || height < space * 1.9 || height > space * 4.8) return null;
  const half = c.x0 + width / 2;
  const stroke = (from, to) => {
    let best = 0;
    for (let x = Math.ceil(from); x < to; x++) {
      let n = 0;
      for (let y = c.y0; y <= c.y1; y++) n += band[y * w + x] | band[y * w + x + 1] | band[y * w + x - 1];
      best = Math.max(best, n);
    }
    return best / height;
  };
  const rows = (from, to) => {
    let top = null;
    let bottom = null;
    for (let y = c.y0; y <= c.y1; y++) {
      for (let x = Math.ceil(from); x < to; x++) if (band[y * w + x]) { top ??= y; bottom = y; break; }
    }
    return top == null ? null : { top: (top - c.y0) / height, bottom: (bottom - c.y0) / height, };
  };
  const left = stroke(c.x0, half);
  const right = stroke(half, c.x1);
  const L = rows(c.x0, c.x0 + width * 0.4);
  const R = rows(c.x0 + width * 0.6, c.x1 + 1);
  if (!L || !R) return null;
  // hastes separadas: boa parte das linhas tem dois traços; pausas só têm um
  let double = 0;
  for (let y = c.y0; y <= c.y1; y++) {
    let runs = 0;
    for (let x = c.x0; x <= c.x1; x++) if (band[y * w + x] && !(x > c.x0 && band[y * w + x - 1])) runs++;
    if (runs > 1) double++;
  }
  const middle = (c.y0 + c.y1) / 2;
  if (left > 0.55 && right > 0.55) {
    if (L.top < 0.1 && L.bottom < 0.88 && R.top > 0.12 && R.bottom > 0.9) return { sign: '♮', y: middle };
    if (R.top < 0.15 && L.bottom > 0.85 && R.bottom > 0.62 && double > height * 0.2) return { sign: '♯', y: middle };
  }
  if (left > 0.75 && right < 0.6 && R.top > 0.3 && R.bottom > 0.62) return { sign: '♭', y: c.y0 + height * (R.top + 2 * R.bottom) / 3 };
  return null;
}

// Bemol de traço fino: ao tirar a linha da pauta, a barriga se solta da haste.
function rejoinFlats(shapes, space) {
  const wide = (c) => c.x1 - c.x0 + 1;
  const tall = (c) => c.y1 - c.y0 + 1;
  const gone = new Set();
  for (const stem of shapes) {
    if (wide(stem) > space * 0.45 || tall(stem) < space * 2 || tall(stem) > space * 3.4) continue;
    const belly = shapes.find((b) => b !== stem && !gone.has(b) && b.x0 - stem.x1 > -space * 0.15 && b.x0 - stem.x1 < space * 0.22
      && wide(b) > space * 0.35 && wide(b) < space * 1.05 && tall(b) > space * 0.6 && tall(b) < space * 1.7
      && b.y0 > stem.y0 + tall(stem) * 0.38 && b.y1 < stem.y1 + space * 0.2 && b.y1 > stem.y1 - space * 0.8);
    if (!belly) continue;
    gone.add(belly);
    Object.assign(stem, { x1: Math.max(stem.x1, belly.x1), y1: Math.max(stem.y1, belly.y1), n: stem.n + belly.n });
  }
  return shapes.filter((c) => !gone.has(c));
}

// Bemol atravessado por uma ligadura: procura a haste e olha só o que está à direita
// dela na metade de baixo, onde fica a barriga. Quem chama confere se há nota ao lado.
function crossedFlats(c, { band, w }, space) {
  const out = [];
  if (c.y1 - c.y0 < space * 1.9 || c.x1 - c.x0 < space * 0.6) return out;
  const on = (x, y) => band[y * w + x];
  for (let x = c.x0; x <= c.x1; x++) {
    let best = null;
    for (let y = c.y0; y <= c.y1; y++) {
      if (!on(x, y)) continue;
      const from = y;
      while (y <= c.y1 && on(x, y)) y++;
      if (!best || y - from > best.y1 - best.y0 + 1) best = { y0: from, y1: y - 1 };
    }
    const tall = best ? best.y1 - best.y0 + 1 : 0;
    if (tall < space * 2 || tall > space * 3.1) continue;
    let x1 = x;
    while (x1 < c.x1 && on(x1 + 1, best.y0 + 2) && on(x1 + 1, best.y0 + Math.round(tall * 0.3))) x1++;
    if (x1 - x > space * 0.4) { x = x1; continue; }
    const wide = Math.round(space * 1.05);
    const cut = best.y0 + Math.round(tall * 0.42);
    const small = { band: new Uint8Array(wide * tall), w: wide };
    let right = 0;
    for (let yy = best.y0; yy <= best.y1; yy++) {
      let gap = 0;
      for (let xx = x; xx < x + wide && gap < space * 0.75; xx++) {
        if (xx > x1 && yy < cut) break;
        if (!on(xx, yy)) { gap++; continue; }
        gap = 0;
        small.band[(yy - best.y0) * wide + xx - x] = 1;
        right = Math.max(right, xx - x);
      }
    }
    const box = { x0: 0, x1: right, y0: 0, y1: tall - 1 };
    const found = accidentalOf(box, small, space);
    // a barriga é oca, não passa do recorte e fecha embaixo, na ponta da haste
    const last = (yy) => { let xx = right; while (xx >= 0 && !small.band[yy * wide + xx]) xx--; return xx; };
    let hollow = 0;
    for (let yy = cut - best.y0; yy < tall; yy++) {
      let runs = 0;
      for (let xx = 0; xx <= right; xx++) if (small.band[yy * wide + xx] && !small.band[yy * wide + xx - 1]) runs++;
      if (runs > 1) hollow++;
    }
    const round = right < wide - 2 && right > space * 0.5 && last(tall - 1 - Math.round(space * 0.08)) < right * 0.62 && last(tall - 1 - Math.round(space * 0.3)) < right * 0.9;
    if (found?.sign === '♭' && round && hollow > tall * 0.2) {
      out.push({ sign: '♭', y: best.y0 + found.y, x0: x, x1: x + right });
      x += right;
    } else x = x1;
  }
  return out;
}

// Quanto de uma cabeça de nota cheia cabe centrada neste ponto (0 a 1).
function headCover({ ink, w, h }, cx, cy, space) {
  let n = 0;
  let all = 0;
  for (let dy = -0.4; dy <= 0.401; dy += 0.1) {
    for (let dx = -0.55; dx <= 0.551; dx += 0.1) {
      // cabeças são inclinadas: sobem para a direita
      if ((dx / 0.6) ** 2 + ((dy + dx * 0.35) / 0.42) ** 2 > 1) continue;
      const x = Math.round(cx + dx * space);
      const y = Math.round(cy + dy * space);
      all++;
      if (x >= 0 && x < w && y >= 0 && y < h) n += ink[y * w + x];
    }
  }
  return n / all;
}

// Ritornelos: dois pontos nos espaços do meio, de um lado da barra.
// -> [{ x, end: true, ending: onde começa a casa 1, { x, up: linhas acima } | null } | { x, end: false }]
function findRepeats(page, staves, k, shapes, base, slope) {
  const staff = staves[k];
  const { space, bars } = staff;
  const dots = shapes.map((c) => ({
    x: (c.x0 + c.x1) / 2, wide: (c.x1 - c.x0 + 1) / space, tall: (c.y1 - c.y0 + 1) / space, step: (base - (c.y0 + c.y1) / 2) / (space / 2),
  })).filter((c) => c.wide > 0.2 && c.wide < 0.8 && c.tall > 0.2 && c.tall < 0.8);
  const out = [];
  for (const low of dots) {
    if (Math.abs(low.step - 3) > 0.45 || !dots.some((d) => Math.abs(d.step - 5) < 0.45 && Math.abs(d.x - low.x) < space * 0.25)) continue;
    const near = (from, to) => bars.find((b) => b.x0 - low.x > from * space && b.x0 - low.x < to * space);
    // barra grossa encostada em outra coisa não está na lista: mede a tinta ali
    const thick = (side) => {
      let run = 0;
      for (let d = Math.round(space * 0.6); d < space * 2; d++) {
        const x = Math.round(low.x + side * d);
        let n = 0;
        for (let y = Math.round(staff.top); y <= staff.bottom; y++) n += page.ink[Math.round(y + slope * (x - page.w / 2)) * page.w + x];
        run = n > (staff.bottom - staff.top) * 0.95 ? run + 1 : 0;
        if (run > space * 0.22) return { x1: x };
      }
      return null;
    };
    const known = near(0.3, 1.8) ? 1 : near(-2.4, -0.3) ? -1 : 0;
    const right = known > 0 ? near(0.3, 1.8) : known ? null : thick(1);
    const left = known < 0 || (!known && !right && thick(-1));
    if (right) out.push({ x: low.x, end: true, ending: firstEnding(page, staves, k, right.x1, slope) });
    else if (left) out.push({ x: low.x, end: false });
  }
  return out;
}

// O colchete da casa 1: linha reta acima da pauta que acaba na barra do ritornelo e
// tem um gancho para baixo na outra ponta.
function firstEnding(page, staves, k, end, slope) {
  const { ink, w } = page;
  const staff = staves[k];
  const { space, top } = staff;
  const on = (x, y) => ink[Math.round(y) * w + Math.round(x)];
  for (let up = 0.6; up < 8; up += 1 / space) {
    for (let from = end + space * 1.2; from > end - space * 2.5; from -= space * 0.3) {
      const y0 = top - up * space + slope * (from - w / 2);
      if (y0 < space || !on(from, y0)) continue;
      let y = y0;
      let x = from;
      for (; x > staff.left; x--) {
        const next = [0, -1, 1].find((d) => on(x - 1, y + d));
        if (next == null) {
          // falha de impressão de poucos pontos
          const skip = [2, 3, 4, 5, 6].find((d) => on(x - d, y));
          if (!skip) break;
          x -= skip - 1;
          continue;
        }
        y += next;
        if (Math.abs(y - y0 + slope * (from - x)) > space * 0.2) break;
      }
      if (from - x < space * 3) continue;
      // gancho: desce da ponta, e só da ponta
      let down = 0;
      while (down < space * 4 && [0, 1, 2, 3].some((d) => on(x + d, y + down))) down++;
      let middle = 0;
      const half = (x + from) / 2;
      const line = y0 - slope * (from - half);
      for (let d = -Math.round(space * 0.7); d <= space * 0.7; d++) middle += on(half, line + d);
      if (middle > space * 0.36) continue;       // grosso assim é barra de colcheia
      if (down > space * 0.8) return { x, up: 0 };
      // sem gancho e desde o começo da linha: o colchete vem da linha de cima
      const above = staves[k - 1];
      if (x > staff.left + space * 12 || !above?.bars.length) continue;
      const found = firstEnding(page, staves, k - 1, above.bars.at(-1).x1, slope);
      if (found) return { x: found.x, up: found.up + 1 };
    }
  }
  return null;
}

// Página lida: { staves: [{ …, signs, bars, keys }], slope }
export function readPage(page) {
  const { staves, slope } = findStaves(page);
  for (const staff of staves) {
    const { space } = staff;
    const strip = lift(page, staff, slope);
    const base = staff.bottom - strip.top;
    const stepOf = (y) => (base - y) / (space / 2);
    staff.signs = [];
    const shapes = rejoinFlats(components(strip), space);
    for (const c of shapes) {
      const found = accidentalOf(c, strip, space);
      if (!found) {
        for (const f of crossedFlats(c, strip, space)) staff.signs.push({ crossed: true, reminder: false, sign: f.sign, step: stepOf(f.y), x: (f.x0 + f.x1) / 2, x0: f.x0, x1: f.x1 });
        continue;
      }
      // entre parênteses é só lembrete do que a armadura já diz
      const reminder = shapes.some((p) => p !== c && p.x0 < c.x0 && p.x1 < c.x0 + space * 0.4 && c.x0 - p.x1 < space * 0.4
        && p.x1 - p.x0 < space * 0.75 && p.y1 - p.y0 > (c.y1 - c.y0) * 0.7 && p.y1 - p.y0 < space * 4.6 && p.y0 < c.y0 + space && p.y1 > c.y1 - space * 1.2
        && !accidentalOf(p, strip, space));
      staff.signs.push({ reminder, sign: found.sign, step: stepOf(found.y), x: (c.x0 + c.x1) / 2, x0: c.x0, x1: c.x1 });
    }
    staff.signs.sort((a, b) => a.x - b.x);
    for (const s of staff.signs) {
      let best: { score: number; step?: number } = { score: 0.8 };
      for (let step = Math.round(s.step) - 1; step <= Math.round(s.step) + 1; step++) {
        for (let d = 0.6; d <= 1.7; d += 0.08) {
          const x = s.x1 + d * space;
          const score = headCover(page, x, staff.bottom - (step * space) / 2 + slope * (x - page.w / 2), space) - Math.abs(step - s.step) * 0.06;
          if (score > best.score) best = { score, step };
        }
      }
      s.head = best.step ?? null;
    }
    // onde já há um sinal lido inteiro, o atravessado é ele mesmo de novo
    const same = (a, b) => a !== b && a.x0 <= b.x1 && b.x0 <= a.x1 && Math.abs(a.step - b.step) < 3;
    staff.signs = staff.signs.filter((s, i, all) => !s.crossed || (s.head != null && !all.some((o, k) => same(o, s) && (!o.crossed || k < i))));
    // dois sinais no mesmo lugar: é um só, colado no próprio parêntese
    staff.signs.forEach((s, i) => {
      const twin = staff.signs[i + 1];
      if (twin && twin.x0 <= s.x1 && Math.abs(twin.step - s.step) < 1.5 && s.x1 - s.x0 + twin.x1 - twin.x0 < space * 2.2) s.reminder = twin.reminder = true;
    });
    // barras: coluna cheia da primeira à quinta linha, sem passar muito delas
    const y4 = Math.round(staff.top - strip.top);
    const y0 = Math.round(base);
    staff.bars = [];
    for (let x = 0; x < page.w; x++) {
      let n = 0;
      for (let y = y4; y <= y0; y++) n += strip.raw[y * page.w + x] | strip.raw[y * page.w + Math.min(page.w - 1, x + 1)];
      if (n < (y0 - y4 + 1) * 0.95) continue;
      let beyond = 0;
      for (let d = Math.round(space * 0.4); d < space; d++) beyond += strip.raw[(y4 - d) * page.w + x] + strip.raw[(y0 + d) * page.w + x];
      if (beyond > space * 0.25) continue;
      const last = staff.bars.at(-1);
      if (last && x - last.x1 <= 2) last.x1 = x; else staff.bars.push({ x0: x, x1: x });
    }
    // haste de nota também vai de ponta a ponta, mas tem cabeça ou barra de colcheia ao lado
    const beside = (x) => {
      let n = 0;
      for (let y = y4 - Math.round(space * 0.3); y <= y0 + space * 0.3; y++) n += strip.band[y * page.w + Math.max(0, Math.min(page.w - 1, Math.round(x)))];
      return n / (y0 - y4);
    };
    const lone = (b) => b && b.x1 - b.x0 < space;
    staff.bars = staff.bars.filter((b, i, all) => {
      const pairLeft = lone(all[i - 1]) && b.x0 - all[i - 1].x1 < space * 0.9;    // barra dupla
      const pairRight = lone(all[i + 1]) && all[i + 1].x0 - b.x1 < space * 0.9;
      return lone(b) && (pairLeft || beside(b.x0 - space * 0.3) < 0.09) && (pairRight || beside(b.x1 + space * 0.3) < 0.09);
    });
    // onde começa a pauta: a linha que aparece inteira primeiro (falhas de impressão contam pouco)
    staff.left = Math.min(...staff.lines.map((line) => {
      const at = Math.round(line - strip.top);
      const on = (x) => strip.raw[at * page.w + x] || strip.raw[(at + 1) * page.w + x] || strip.raw[(at - 1) * page.w + x];
      let hits = 0;
      const reach = Math.round(space * 2);
      for (let x = 0; x < page.w; x++) {
        hits += on(x) ? 1 : 0;
        if (x >= reach && on(x - reach)) hits--;
        if (hits > reach * 0.85) return x - reach;
      }
      return page.w;
    }));
    staff.repeats = findRepeats(page, staves, staves.indexOf(staff), shapes, base, slope);
    // a clave de sol passa bem da pauta, em cima e embaixo; a de fá cabe nela
    let out = 0;
    for (let x = Math.round(staff.left); x < staff.left + space * 3; x++) {
      for (let k = 0.3; k < 2.2; k += 0.05) out += strip.raw[Math.round(base + k * space) * page.w + x] ?? 0;
    }
    staff.bass = out < space * 4;
  }
  // a página toda costuma ter a mesma clave: uma pauta sozinha diferente foi lida errado
  const low = staves.filter((s) => s.bass).length;
  if (staves.length > 3 && (low === 1 || low === staves.length - 1)) for (const s of staves) s.bass = low > 1;
  for (const staff of staves) staff.keys = findKeys(staff);
  linkKeys(staves);
  return { staves, slope, w: page.w };
}

// A armadura só muda depois de barra dupla e continua nas linhas seguintes. Usa as
// vizinhas para corrigir a linha em que ela foi lida errado (traço por cima, acidente
// da primeira nota contado junto, sinal falhado).
export function linkKeys(staves) {
  const same = (a, b) => (a.kind ?? null) === (b.kind ?? null) && a.count === b.count;
  staves.forEach((staff, i) => {
    const next = staves[i + 1]?.keys[0];
    const after = staves[i + 2]?.keys[0] ?? next;
    if (staff.keys.length > 1 && next && same(next, staff.keys[0]) && same(after, next)) {
      for (const s of staff.signs) if (s.key && s.x > staff.keys[0].x) s.key = false;
      staff.keys.length = 1;
    }
    // sem pauta acima, quem manda são as duas de baixo (se o tom não muda nesta mesma linha)
    const alone = !i && staff.keys.length === 1 && staff.unread == null && next && staves[2] && same(next, after);
    const last = staves[i - 1]?.keys.at(-1) ?? (alone ? next : null);
    const [first] = staff.keys;
    if (!last || same(first, last)) return;
    const before = staves[i - 1];
    if (before && before.unread != null && before.unread > last.x && (next ? same(next, first) : first.count)) {
      before.keys.push({ ...first, x: before.unread });
      return;
    }
    // três linhas seguidas dizendo o mesmo: a troca é que passou despercebida
    if (i && first.count && staves[i + 2] && same(next, first) && same(after, first)) return;
    const { space, left, bass } = staff;
    const end = left + space * (bass ? 5 : 4.6) + space * last.count;
    let x = left + space * 2.2;
    for (const s of staff.signs) {
      if (s.key && s.x <= first.x) s.key = false;
      if (s.x > end || (s.step < -1 || s.step > 10)) continue;
      const order = ORDER[last.kind]?.slice(0, last.count) ?? [];
      s.key = s.sign === last.kind && order.some((o) => Math.abs(s.step + (bass ? 2 : 0) - o) < 0.9);
      if (s.key) x = Math.max(x, s.x1);
    }
    staff.keys[0] = { ...first, kind: last.kind, count: last.count, x: last.count ? Math.max(x, left + space * (3.6 + last.count * 0.8)) : x };
  });
}

// Armadura: acidentes colados, na ordem de sempre, depois da clave ou de barra dupla.
function findKeys(staff) {
  const { space, signs, bars } = staff;
  const after = (x, reach) => {
    let at = x;
    const run = [];
    for (const s of signs) {
      if (s.x0 < x || s.step < 0 || s.step > 10) continue;
      if (s.x0 - at > (run.length ? 0.9 : reach) * space) break;
      run.push(s);
      at = s.x1;
    }
    // bequadros que cancelam a armadura velha vêm antes da nova
    const naturals = run.findIndex((s) => s.sign !== '♮');
    const skip = naturals < 0 ? 0 : naturals;
    const kind = run[skip]?.sign;
    let n = 0;
    while (skip + n < run.length && run[skip + n].sign === kind && ORDER[kind] && Math.abs(run[skip + n].step + (staff.bass ? 2 : 0) - ORDER[kind][n]) < 0.9) n++;
    if (n) for (const s of run.slice(0, skip + n)) s.key = true;
    return { x: n ? run[skip + n - 1].x1 : x, kind: n ? kind : null, count: n, naturals: run.length > 0 && run[0].sign === '♮' };
  };
  const keys = [after(staff.left + space * 2.2, staff.bass ? 5 : 3.6)];
  bars.forEach((bar, i) => {
    const next = bars[i + 1];
    if (!next || next.x0 - bar.x1 > space * 0.9) return;
    const key = after(next.x1, 1.6);
    if (key.count || key.naturals) keys.push(key);
    else staff.unread = next.x1;       // barra dupla: pode haver uma troca ilegível
  });
  return keys;
}

// Ponto da página -> { letter, accidental, octave, pitch, x, y, staff, source }
// source: 'note' (acidente ao lado), 'bar' (vindo antes no compasso) ou 'key'.
export function noteAt(page, read, px, py) {
  const { ink, w, h } = page;
  const flat = py - read.slope * (px - w / 2);
  let staff = null;
  let near = Infinity;
  read.staves.forEach((s) => {
    const d = Math.max(s.top - flat, flat - s.bottom, 0);
    if (d < near) { near = d; staff = s; }
  });
  if (!staff || near > staff.space * 5) return null;
  const { space } = staff;
  // encaixa na cabeça de nota mais próxima do clique
  const yAt = (step, x) => staff.bottom - (step * space) / 2 + read.slope * (x - w / 2);
  const cover = (cx, cy) => headCover(page, cx, cy, space);
  const guess = (staff.bottom - flat) / (space / 2);
  let best = { score: 0, x: px, step: Math.round(guess) };
  for (let step = Math.round(guess) - 2; step <= Math.round(guess) + 2; step++) {
    for (let dx = -1.1; dx <= 1.1; dx += 0.1) {
      const x = px + dx * space;
      const score = cover(x, yAt(step, x)) - Math.abs(dx) * 0.08 - Math.abs(step - guess) * 0.05;
      if (score > best.score) best = { score, x, step };
    }
  }
  if (best.score < 0.55) best = { ...best, x: px, step: Math.round(guess) };
  const { x, step } = best;
  const bar = staff.bars.filter((b) => b.x1 < x - space * 0.4).at(-1)?.x1 ?? 0;
  const own = staff.signs.filter((s) => !s.key && !s.reminder && (s.head == null ? Math.abs(s.step - step) < 0.95 : s.head === step) && s.x < x);
  const beside = own.filter((s) => x - s.x1 < space * 1.7).at(-1);
  const index = step + 2 - (staff.bass ? 12 : 0);        // 0 = Dó4
  const letter = LETTERS[((index % 7) + 7) % 7];
  const octave = 4 + Math.floor(index / 7);
  const key = staff.keys.filter((k) => k.x < x).at(-1);
  const inKey = key?.kind && ORDER[key.kind].slice(0, key.count).some((s) => (((s + 2) % 7) + 7) % 7 === ((index % 7) + 7) % 7);
  const found = beside ?? own.filter((s) => s.head != null && s.x > bar).at(-1);
  const accidental = found ? found.sign : inKey ? key.kind : '♮';
  return { letter, octave, accidental, plain: inKey ? key.kind : '♮', source: beside ? 'note' : found ? 'bar' : 'key', x, y: yAt(step, x), space, step };
}

export const pitchOf = ({ letter, accidental, octave }) => letter + ({ '♯': '#', '♭': 'b' }[accidental] ?? '') + octave;
