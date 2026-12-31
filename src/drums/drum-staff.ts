// A pauta da bateria, com os mesmos traços da pauta do sax: mãos com haste para cima,
// pés com haste para baixo, barras por tempo. Devolve SVG em texto; sem DOM.
import { REST, FLAG } from '../score/score.ts';

const SPACE = 10, FLOOR = 100, UNIT = SPACE / 250;
export const WIDTH = 888, HEIGHT = 148;
const LEFT = 46;                                  // depois da clave
export const yOf = (step) => FLOOR - (step * SPACE) / 2;
const f = (n) => +n.toFixed(2);
const near = (a, b) => Math.abs(a - b) < 1e-4;

// onde cada peça se escreve (0: primeira linha)
export const STEPS = { f: -1, b: 1, v: 2, g: 3, e: 4, c: 5, m: 6, t: 7, j: 8, r: 8, k: 8, x: 8, h: 9, a: 9, p: 10, s: 11, l: 12, y: 13 };
const FEET = 'bf';                                // os pés: haste para baixo
// a peça de uma altura da pauta. `pen`: a última escolhida, para as que dividem a mesma linha;
// `has`: as peças que o kit tem (uma que ele não tem vira a vizinha)
export function pieceAt(y, pen, has = new Set()) {
  const step = Math.round((FLOOR - y) / (SPACE / 2));
  if (step <= -1) return 'f';
  if (step <= 1 || (step === 2 && !has.has('v'))) return 'b';
  if (step === 2) return 'v';
  if (step === 4 && has.has('e')) return 'e';
  if (step <= 4) return 'g';
  if (step === 5) return 'c';
  if (step === 6) return 'm';
  if (step === 7) return 't';
  if (step === 8) return pen === 'k' || pen === 'x' || pen === 'j' ? pen : 'r';   // a mesma linha: vale a peça escolhida
  if (step === 9) return pen === 'a' ? 'a' : 'h';
  if (step === 10) return 'p';
  if (step >= 13 && has.has('y')) return 'y';
  return step >= 12 && has.has('l') ? 'l' : 's';
}

// `per` compassos por linha; a primeira linha abre espaço para a fórmula
export const span = (row, per, wide = WIDTH) => { const left = LEFT + (row ? 0 : 26); return { left, width: (wide - 8 - left) / per }; };
export function xOf(row, per, k, at, beats, wide = WIDTH) {
  const { left, width } = span(row, per, wide);
  return left + k * width + 18 + (at / beats) * (width - 30);
}
// ponto da pauta -> { k: compasso na linha, raw: tempo dentro dele }
export function timeAt(row, per, x, beatsOf) {
  const { left, width } = span(row, per);
  const k = Math.floor((x - left) / width);
  const beats = beatsOf(k);
  return beats == null ? null : { k, raw: ((x - left - k * width - 18) / (width - 30)) * beats };
}

export function headMarkup(piece, x) {
  const y = yOf(STEPS[piece]);
  // com o pé: o mesmo x do chimbal, embaixo da pauta
  if (piece === 'f') return `<path class="stem" d="M${x - 4.5} ${y - 4.5}l9 9m0-9-9 9"/>`;
  // china: o x com a aba virada por cima
  if (piece === 'y') return `<path class="stem" d="M${x - 4.5} ${y - 4.5}l9 9m0-9-9 9M${x - 7} ${y - 3}l2.5-4.5h9l2.5 4.5"/>`;
  if (piece === 'p' || piece === 'l') return `<path class="stem" d="M${x - 4.5} ${y - 4.5}l9 9m0-9-9 9"/><path class="ledger" d="M${x - 10} ${y}h20"/>`;
  // splash: o mesmo x, pequeno e cercado, acima do crash
  if (piece === 's') return `<path class="stem" d="M${x - 3.5} ${y - 3.5}l7 7m0-7-7 7"/><path class="open-hat" d="M${x} ${y - 7}l7 7-7 7-7-7z"/>`;
  if (piece === 'h' || piece === 'a') return `<path class="stem" d="M${x - 4.5} ${y - 4.5}l9 9m0-9-9 9"/>${piece === 'a' ? `<circle class="open-hat" cx="${x}" cy="${y}" r="6.6"/>` : ''}`;
  if (piece === 'r') return `<path class="ink" d="M${x} ${y - 5}l6 5-6 5-6-5z"/>`;
  // condução: cúpula é o losango vazado; batida em cheio leva um x dentro
  if (piece === 'k') return `<path class="open-hat" d="M${x} ${y - 6}l7 6-7 6-7-6z"/>`;
  if (piece === 'x') return `<path class="open-hat" d="M${x} ${y - 7}l9 7-9 7-9-7z"/><path class="stem" d="M${x - 3.5} ${y - 3.5}l7 7m0-7-7 7"/>`;
  return `<ellipse class="ink" cx="${x}" cy="${y}" rx="5.6" ry="4.4" transform="rotate(-22 ${x} ${y})"/>`;
}

const rest = (figure, x) => {
  const [d, half] = REST[figure];
  return `<path class="ink" d="${d}" transform="translate(${f(x - half * UNIT)} ${FLOOR}) scale(${UNIT})"/>`;
};
const flags = (length) => (length < 0.4 ? 2 : length < 0.9 ? 1 : 0);
const dotted = (length) => near(length, 0.75) || near(length, 1.5) || near(length, 0.375);

// Uma voz de um tempo do compasso: cabeças, hastes, pontos, barra ou colchetes.
function group(notes, x, up) {
  let out = '';
  const beamed = notes.length > 1 && notes.every((n) => flags(n.length));
  const tip = up
    ? Math.min(...notes.flatMap((n) => n.hits.map((h) => yOf(STEPS[h.piece]) - 28)), yOf(8) - 18)
    : yOf(1) + 30;
  for (const n of notes) {
    const at = x(n.at);
    const ys = n.hits.map((h) => yOf(STEPS[h.piece]));
    const stem = f(at + (up ? 5 : -5));
    for (const h of n.hits) {
      out += headMarkup(h.piece, f(at));
      if (h.loud < 0.5) out += `<text class="ghost-paren" x="${f(at)}" y="${yOf(STEPS[h.piece]) + 4}">(&#8201;&#8201;&#8201;&#8201;&#8201;)</text>`;
    }
    out += `<line class="stem" x1="${stem}" x2="${stem}" y1="${up ? Math.max(...ys) - 1.5 : Math.min(...ys) + 1.5}" y2="${tip}"/>`;
    if (dotted(n.length)) out += `<circle class="ink" cx="${f(at + 10.5)}" cy="${Math.min(...ys) - (STEPS[n.hits[0].piece] % 2 ? 0 : 5)}" r="1.7"/>`;
    if (n.hits.some((h) => h.loud >= 0.9)) {
      const y = up ? tip - 8 : tip + 9;
      out += `<path class="art" d="M${f(at - 5)} ${y - 3.5}L${f(at + 5)} ${y}L${f(at - 5)} ${y + 3.5}"/>`;
    }
    if (!beamed) for (let k = 0; k < flags(n.length); k++) out += `<path class="ink" d="${FLAG}" transform="translate(${stem} ${tip + (up ? 8 : -8) * k}) scale(${UNIT} ${(up ? 1 : -1) * UNIT})"/>`;
  }
  if (!beamed) return out;
  const bar = (a, b, k) => { out += `<path class="beam" d="M${f(a)} ${tip + (up ? k * 6.5 : -k * 6.5 - 4)}H${f(b)}v4H${f(a)}Z"/>`; };
  const sx = notes.map((n) => x(n.at) + (up ? 5 : -5));
  bar(sx[0] - 0.6, sx.at(-1) + 0.6, 0);
  notes.forEach((n, i) => {
    if (flags(n.length) < 2) return;
    if (notes[i + 1] && flags(notes[i + 1].length) > 1) bar(sx[i] - 0.6, sx[i + 1] + 0.6, 1);
    else if (!notes[i - 1] || flags(notes[i - 1].length) < 2) bar(i ? sx[i] - 9 : sx[i] - 0.6, i ? sx[i] + 0.6 : sx[i] + 9, 1);
  });
  return out;
}

function voice(hits, beats, unit, x, up) {
  let out = '';
  for (let start = 0; start < beats - 1e-4; start += unit) {
    const end = Math.min(beats, start + unit);
    const inside = hits.filter((h) => h.at >= start - 1e-4 && h.at < end - 1e-4);
    const onsets = [...new Set<number>(inside.map((h) => +h.at.toFixed(3)))].sort((a, b) => a - b);
    const figure = (length) => (length >= 0.9 ? 'q' : length >= 0.4 ? 'e' : 's');
    // o bumbo não leva pausas: a página fica limpa, como se escreve para bateria
    if (!onsets.length) { if (up && hits.length) out += rest(figure(end - start), x(start + (end - start) / 4)); continue; }
    if (up && onsets[0] > start + 1e-4) out += rest(figure(onsets[0] - start), x(start));
    out += group(onsets.map((at, i) => ({ at, length: (onsets[i + 1] ?? end) - at, hits: inside.filter((h) => near(h.at, at)) })), x, up);
  }
  return out;
}

// Uma linha da música. bars: os `per` (ou menos) compassos dela; first: o número do primeiro.
export function systemMarkup(bars, { row, per, first, meter, sections = [], wide = WIDTH }) {
  const { left, width } = span(row, per, wide);
  const end = left + bars.length * width;
  const [top, bottom] = meter.split('/').map(Number);
  const unit = bottom === 8 && top % 3 === 0 && top > 3 ? 1.5 : 1;
  let out = `<svg class="system" data-row="${row}" viewBox="0 -12 ${wide} ${HEIGHT + 12}">`;
  out += '<rect class="drum-cursor" hidden y="30" width="20" height="104" rx="7"/>';
  out += [0, 2, 4, 6, 8].map((s) => `<line class="staff" x1="6" x2="${f(end)}" y1="${yOf(s)}" y2="${yOf(s)}"/>`).join('');
  out += `<path class="ink" d="M16 ${yOf(6)}h4v${2 * SPACE}h-4zM25 ${yOf(6)}h4v${2 * SPACE}h-4z"/>`;
  if (!row) out += `<text class="meter" x="52" y="${yOf(4) - 2}">${top}</text><text class="meter" x="52" y="${yOf(0) - 2}">${bottom}</text>`;
  bars.forEach((bar, k) => {
    const x = (at) => xOf(row, per, k, at, bar.beats, wide);
    const x0 = left + k * width;
    const section = sections.find((s) => s.bar === first + k);
    out += `<text class="bar-number" x="${f(x0 + 3)}" y="${yOf(8) - 7}">${first + k + 1}</text>`;
    if (section) out += `<text class="drum-section" x="${f(x0 + 3)}" y="1">${String(section.label).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`;
    if (!bar.hits.length) out += `<path class="ink" d="${REST.w[0]}" transform="translate(${f(x0 + width / 2 - 7)} ${FLOOR}) scale(${UNIT})"/>`;
    else {
      out += voice(bar.hits.filter((h) => !FEET.includes(h.piece)), bar.beats, unit, x, true);
      out += voice(bar.hits.filter((h) => FEET.includes(h.piece)), bar.beats, unit, x, false);
    }
    out += `<line class="bar" x1="${f(x0 + width)}" x2="${f(x0 + width)}" y1="${yOf(8)}" y2="${yOf(0)}"/>`;
  });
  return `${out}<g class="drum-ghost ghost"></g></svg>`;
}
