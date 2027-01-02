// A pauta: a escala inteira do sax ou uma melodia, com notas clicáveis.
import { drift, hold, holding, rest } from '../ui/drift.ts';
import { parsePitch, noteName, staffStep } from '../core/notes.ts';
import { isHairpin } from '../music/dynamics.ts';
import { glide, stopGlide } from '../core/glide.ts';

// Desenhos da Noto Music (licença OFL): 250 unidades = um espaço da pauta.
export const CLEF = 'M314 -801Q300 -854 291 -906Q282 -958 282 -1012Q282 -1059 288 -1100Q295 -1142 307 -1177Q320 -1217 341 -1252Q362 -1288 386 -1311Q409 -1334 427 -1334Q451 -1334 493 -1249Q514 -1206 524 -1156Q534 -1106 534 -1049Q534 -978 515 -908Q496 -837 460 -775Q423 -713 372 -666L407 -498Q422 -500 432 -501Q442 -502 447 -502Q508 -502 556 -468Q604 -433 632 -377Q661 -321 661 -254Q661 -177 622 -116Q582 -54 503 -25Q508 -8 532 117Q538 147 541 164Q544 182 545 195Q546 208 546 225Q546 275 522 314Q497 354 456 376Q414 398 363 398Q311 398 271 378Q231 359 208 324Q185 290 185 245Q185 197 212 165Q238 133 287 133Q329 133 356 164Q382 194 382 236Q382 272 357 299Q332 326 292 326H282Q308 365 364 365Q433 365 472 320Q511 275 511 205Q511 188 507 160Q503 131 493 91Q483 51 478 25Q472 -1 470 -12Q436 -2 390 -2Q304 -2 222 -52Q142 -102 96 -184Q50 -266 50 -361Q50 -451 91 -530Q132 -609 192 -675Q253 -741 314 -801ZM341 -826Q364 -838 390 -870Q416 -903 440 -945Q464 -987 479 -1030Q494 -1072 494 -1106Q494 -1142 483 -1163Q472 -1184 445 -1184Q421 -1184 398 -1162Q376 -1140 358 -1104Q341 -1067 331 -1022Q321 -977 321 -930Q321 -898 328 -872Q334 -846 341 -826ZM495 -55Q593 -97 593 -227Q593 -270 571 -306Q549 -341 512 -362Q475 -383 429 -383ZM398 -379Q371 -373 347 -354Q323 -334 308 -306Q294 -279 294 -248Q294 -223 307 -196Q320 -170 339 -154Q352 -142 365 -136Q380 -129 380 -123Q380 -120 370 -117Q332 -126 302 -151Q271 -176 254 -212Q236 -247 236 -287Q236 -330 254 -370Q271 -410 302 -442Q334 -474 374 -490L345 -641Q229 -547 174 -456Q120 -366 120 -277Q120 -212 154 -156Q188 -100 247 -66Q306 -31 380 -31Q400 -31 420 -35Q441 -39 464 -45Z';
export const ACCIDENTAL = {
  '♯': { d: 'M97 -46V-189L50 -177V-277L97 -290V-486H128V-298L195 -314V-509H226V-322L275 -333V-234L226 -220V-77L275 -89V14L226 26V214H195V34L128 52V247H97V59L50 71V-32ZM195 -70V-214L128 -197V-54Z', middle: -131 },
  '♭': { d: 'M50 -615H81V-225Q118 -262 165 -262Q197 -262 223 -240Q249 -219 249 -178Q249 -146 230 -119Q211 -92 179 -65L110 -6Q91 10 76 26Q61 41 50 55ZM81 -12Q107 -40 125 -64Q143 -87 153 -105Q164 -124 170 -140Q175 -156 175 -170Q175 -198 162 -210Q149 -223 134 -223Q118 -223 102 -212Q87 -200 81 -180Z', middle: -115 },
  '♮': { d: 'M226 -316V221H195V9L50 46V-486H83V-279ZM197 -84V-212L81 -183V-56Z', middle: -132 },
};
// pausas: desenho e metade da largura
export const REST = {
  w: ['M0 -750H330V-630H0Z', 165],      // pendurada na quarta linha
  h: ['M0 -500H330V-620H0Z', 165],      // apoiada na do meio
  q: ['M147 -878 307 -683Q257 -624 230 -581Q203 -538 203 -494Q203 -457 227 -416Q251 -376 303 -314L287 -292Q243 -320 205 -320Q177 -320 163 -302Q149 -283 149 -257Q149 -225 162 -196Q176 -168 199 -142L186 -123Q117 -173 84 -214Q51 -255 51 -303Q51 -346 78 -366Q105 -386 143 -386Q173 -386 221 -363V-365L67 -570Q168 -659 168 -736Q168 -797 104 -878Z', 179],
  e: ['M155 -269 251 -609Q230 -590 204 -582Q177 -574 151 -574Q108 -574 79 -597Q50 -620 50 -663Q50 -691 70 -710Q90 -730 121 -730Q150 -730 168 -712Q187 -693 187 -662Q187 -640 177 -623Q177 -617 189 -617Q244 -617 294 -703H312L191 -269Z', 181],
  s: ['M155 -147 251 -487Q230 -468 204 -460Q177 -452 151 -452Q108 -452 79 -475Q50 -498 50 -541Q50 -569 70 -588Q89 -608 121 -608Q150 -608 168 -590Q187 -571 187 -540Q187 -518 177 -501Q177 -495 189 -495Q230 -495 267 -541L319 -731Q298 -712 272 -704Q245 -696 219 -696Q176 -696 147 -719Q118 -742 118 -785Q118 -813 138 -832Q158 -852 189 -852Q219 -852 237 -833Q255 -814 255 -784Q255 -774 252 -764Q249 -753 245 -745Q245 -739 257 -739Q312 -739 362 -825H380L191 -147Z', 215],
  t: ['M155 4 251 -336Q230 -317 204 -309Q177 -301 151 -301Q108 -301 79 -324Q50 -347 50 -390Q50 -417 70 -437Q90 -457 121 -457Q150 -457 168 -438Q187 -420 187 -389Q187 -367 177 -350Q177 -344 189 -344Q230 -344 267 -390L319 -580Q298 -561 272 -553Q245 -545 219 -545Q176 -545 147 -568Q118 -591 118 -634Q118 -663 138 -682Q158 -701 189 -701Q219 -701 237 -682Q255 -663 255 -633Q255 -623 252 -612Q249 -602 245 -594Q245 -588 257 -588Q298 -588 334 -633L390 -834Q369 -815 342 -807Q316 -799 290 -799Q247 -799 218 -822Q189 -845 189 -888Q189 -917 209 -936Q229 -955 260 -955Q290 -955 308 -936Q326 -917 326 -887Q326 -877 323 -866Q320 -856 316 -848Q316 -842 328 -842Q382 -842 433 -928H451L191 4Z', 250],
};
export const FLAG = 'M0 0H26Q33 41 42 73Q50 104 66 133Q83 163 112 197L152 244Q178 273 202 305Q274 398 274 498Q274 602 186 750H170Q199 691 221 631Q243 572 243 518Q243 491 235 463Q227 434 212 404Q181 343 125 305Q69 266 0 266Z';

const SPACE = 10;              // entre duas linhas
const FLOOR = 100;             // y da primeira linha (Mi4)
const UNIT = SPACE / 250;
const HEIGHT = 150;
const LEFT = 58;               // a música começa depois da clave
const yOf = (step) => FLOOR - (step * SPACE) / 2;
const f = (n) => +n.toFixed(2);

function lines(width) {
  return [0, 2, 4, 6, 8].map((s) => `<line class="staff" x1="6" x2="${width - 6}" y1="${yOf(s)}" y2="${yOf(s)}"/>`).join('')
    + `<path class="ink" d="${CLEF}" transform="translate(12 ${FLOOR}) scale(${UNIT})"/>`;
}

function ledgers(x, step) {
  let out = '';
  for (let s = -2; s >= step; s -= 2) out += `<line class="ledger" x1="${x - 10}" x2="${x + 10}" y1="${yOf(s)}" y2="${yOf(s)}"/>`;
  for (let s = 10; s <= step; s += 2) out += `<line class="ledger" x1="${x - 10}" x2="${x + 10}" y1="${yOf(s)}" y2="${yOf(s)}"/>`;
  return out;
}

const accidental = (sign, x, step) => `<path class="ink" d="${ACCIDENTAL[sign].d}" transform="translate(${f(x)} ${f(yOf(step) - ACCIDENTAL[sign].middle * UNIT)}) scale(${UNIT})"/>`;

function head(x, step, hollow?, wide?) {
  const y = yOf(step);
  const outer = `<ellipse class="${hollow ? 'hollow' : 'ink'}" cx="${x}" cy="${y}" rx="${wide ? 6.6 : 5.6}" ry="${hollow ? 3.7 : 4.4}" transform="rotate(${wide ? 0 : -22} ${x} ${y})"/>`;
  return outer;
}

const spoken = (pitch, style) => `${noteName(pitch, style)}${parsePitch(pitch).octave}`.replace('♯', ' sustenido ').replace('♭', ' bemol ');

// tall: até onde vai o fundo da nota; em grupo, atravessa as pautas de todos
function column(i, x, width, pitch, inner, label?, style?, height = HEIGHT, tall = height) {
  return `<g class="note" data-i="${i}" data-step="${pitch ? staffStep(pitch) : ''}" role="button" tabindex="-1" aria-label="${pitch ? spoken(pitch, style) : 'Pausa'}">
    <rect class="column" x="${f(x - width / 2)}" y="3" width="${f(width)}" height="${tall - 6}" rx="7"/>
    ${inner}${label ? `<text class="name" x="${x}" y="${height - 11}">${noteName(pitch, style)}</text>` : ''}</g>`;
}

// Todas as notas do sax, uma por coluna.
export function scaleMarkup(notes, { style, mastered = () => false }: { style: any; mastered?: (pitch: string) => boolean }) {
  const gap = 35;
  const width = LEFT + notes.length * gap + 10;
  const body = notes.map(({ pitch }, i) => {
    const x = LEFT + gap * (i + 0.5);
    const step = staffStep(pitch);
    const sign = parsePitch(pitch).accidental;
    // com acidente, o par inteiro fica centrado na coluna
    const at = sign ? x + 5 : x;
    return column(i, x, gap - 2, pitch, ledgers(at, step) + head(at, step)
      + (sign ? accidental(sign, at - 19, step) : '')
      + (mastered(pitch) ? `<circle class="mastered" cx="${x}" cy="${HEIGHT - 32}" r="2.6"/>` : ''), true, style);
  }).join('');
  return { width, height: HEIGHT, svg: lines(width) + body };
}

// ---------------------------------------------------------------- melodia
const SYSTEM = 160;            // altura de cada linha de música
const LOUDNESS = 26;           // espaço a mais, embaixo da pauta, para p, f e crescendos
const TAILS = { e: 1, s: 2, t: 3 };
const SHARPS = [['F', 8], ['C', 5], ['G', 9], ['D', 6], ['A', 3], ['E', 7], ['B', 4]];
const FLATS = [['B', 4], ['E', 7], ['A', 3], ['D', 6], ['G', 2], ['C', 5], ['F', 1]];
export const signature = (key) => (key > 0 ? SHARPS.slice(0, key).map((s) => [...s, '♯']) : FLATS.slice(0, -key).map((s) => [...s, '♭']));

const grace = (n) => (n.marks?.includes('ap') ? 14 : 0);      // lugar para a notinha da apojatura

// Junta as notas em compassos e decide acidentes, larguras e grupos de colcheias.
function measure(items, { meter, key, changes, marks, editing, group = false }: { meter?: any; key?: any; changes?: any; marks?: any; editing?: boolean; group?: boolean }) {
  let bars = [];
  items.forEach((item, i) => {
    let bar = bars.at(-1);
    if (bar?.id !== item.bar) {
      const change = changes?.[item.bar] ?? {};
      meter = change.meter ?? meter;
      key = change.key ?? key;
      bar = { id: item.bar, notes: [], meter, key, newMeter: change.meter, newKey: change.key, time: 0, signs: new Map(signature(key).map(([l, , s]) => [l, s])) };
      bars.push(bar);
    }
    const n = { ...item, i, at: bar.time };
    bar.time += item.beats;
    if (n.pitch) {
      const { letter, accidental: sign, octave } = parsePitch(n.pitch);
      n.step = staffStep(n.pitch);
      const written = bar.signs.get(letter + octave) ?? bar.signs.get(letter) ?? '';
      if (sign !== written && !n.tied) {
        n.sign = sign || '♮';
        bar.signs.set(letter + octave, sign);
      }
    }
    n.width = 26 + 12 * n.beats + (n.sign ? 8 : 0) + grace(n);
    bar.notes.push(n);
  });
  // compassos inteiros de pausa, um atrás do outro, viram um só com o número em cima
  bars = bars.reduce((out, bar) => {
    const last = out.at(-1);
    bar.empty = bar.notes.every((n) => !n.pitch) ? 1 : 0;
    if (!editing && !group && bar.empty && last?.empty && bar.newKey == null && !bar.newMeter && !marks?.[bar.id]) last.empty++;
    else out.push(bar);
    return out;
  }, []);
  for (const bar of bars) {
    if (bar.empty > 1) bar.notes = [];
    bar.width = bar.empty > 1 ? 120 : bar.notes.reduce((sum, n) => sum + n.width, 10);
    // num anacruse os tempos contam a partir do fim do compasso
    const [top, bottom] = (bar.meter ?? '4/4').split('/').map(Number);
    const pulse = bottom === 8 && top % 3 === 0 ? 1.5 : 1;
    const late = bar === bars[0] ? Math.max(0, (top * 4) / bottom - bar.time) : 0;
    bar.beams = [];
    let group = null;
    for (const n of bar.notes) {
      const beat = Math.floor((n.at + late + 1e-6) / pulse);
      if (!n.pitch || !TAILS[n.value]) { group = null; continue; }
      if (group?.beat === beat) group.notes.push(n);
      else bar.beams.push(group = { beat, notes: [n] });
    }
    bar.beams = bar.beams.filter((g) => g.notes.length > 1).map((g) => g.notes);
    // quiálteras: junta até completar uma figura inteira
    bar.triplets = [];
    let open = null;
    for (const n of bar.notes) {
      if (!n.triplet) { open = null; continue; }
      if (!open) bar.triplets.push(open = []);
      open.push(n);
      const sum = open.reduce((a, b) => a + b.beats, 0) * 2;
      if (open.length > 2 && Math.abs(sum - Math.round(sum)) < 1e-6) open = null;
    }
  }
  return bars;
}

// Pautas em grupo: a mesma batida cai no mesmo lugar em todas. Cada intervalo entre
// dois ataques tem a largura de quem mais precisa. all: os compassos de cada pauta.
function align(all, marks) {
  const count = Math.max(...all.map((bars) => bars.length));
  for (const bars of all) while (bars.length < count) bars.push({ id: bars.length, notes: [], key: bars.at(-1)?.key ?? 0, meter: bars.at(-1)?.meter, time: 0, empty: 1, width: 10, beams: [], triplets: [] });
  for (let b = 0; b < count; b++) {
    const row = all.map((bars) => bars[b]);
    const spot = (t) => Math.round(t * 1000);
    const times = [...new Set<number>(row.flatMap(({ notes, time }) => [...notes.map((n) => spot(n.at)), spot(time)]))].sort((x, y) => x - y);
    const wide = times.slice(1).map((end, k) => Math.max(8, ...row.flatMap(({ notes }) => notes.filter((n) => spot(n.at) <= times[k] && spot(n.at + n.beats) >= end)
      .map((n) => (n.width * (end - times[k])) / Math.max(1, spot(n.at + n.beats) - spot(n.at))))));
    const signs = new Set<number>(row.flatMap(({ notes }) => notes.filter((n) => n.sign).map((n) => spot(n.at))));
    for (const bar of row) {
      for (const n of bar.notes) {
        n.width = wide.reduce((sum, w, k) => (times[k] >= spot(n.at) && times[k + 1] <= spot(n.at + n.beats) ? sum + w : sum), 0);
        n.nudge = signs.has(spot(n.at));
      }
      bar.width = 10 + wide.reduce((sum, w) => sum + w, 0);
    }
  }
  // pausa de todos ao mesmo tempo vira um número só
  let first = null;
  const drop = new Set();
  for (let b = 0; b < count; b++) {
    const row = all.map((bars) => bars[b]);
    const quiet = row.every((bar) => bar.empty);
    if (quiet && first != null && !marks?.[row[0].id] && row.every((bar) => bar.newKey == null && !bar.newMeter)) { drop.add(b); for (const bars of all) Object.assign(bars[first], { empty: bars[first].empty + 1, notes: [], beams: [], width: 120 }); } else first = quiet ? b : null;
  }
  return all.map((bars) => bars.filter((_, b) => !drop.has(b)));
}

function signatureMarkup(key, x) {
  return signature(key).map(([, step, sign], i) => accidental(sign, x + i * 9, step)).join('');
}

// 12/8 é mais largo que 4/4: sem isto encosta na armadura
const meterWidth = (meter) => (/\d\d/.test(meter) ? 38 : 26);
function meterMarkup(meter, x) {
  const [top, bottom] = meter.split('/');
  return `<text class="meter" x="${x}" y="${yOf(4) - 1}">${top}</text><text class="meter" x="${x}" y="${yOf(0) - 1}">${bottom}</text>`;
}

// Várias pausas seguidas: a barra grossa com o número de compassos.
function longRest(x, width, count) {
  const a = f(x + 18);
  const b = f(x + width - 18);
  const y = yOf(4);
  return `<path class="ink" d="M${a} ${y - 4}H${b}V${y + 4}H${a}Z"/><path class="stem" d="M${a} ${yOf(6)}V${yOf(2)}M${b} ${yOf(6)}V${yOf(2)}"/><text class="rest-count" x="${f(x + width / 2)}" y="${yOf(8) - 8}">${count}</text>`;
}

const barLine = (x) => `<line class="bar" x1="${f(x)}" x2="${f(x)}" y1="${yOf(8)}" y2="${yOf(0)}"/>`;

// Hastes de um grupo ligado: todas para o mesmo lado, até a barra inclinada.
function beam(notes) {
  const far = notes.reduce((a, b) => (Math.abs(b.step - 4) > Math.abs(a.step - 4) ? b : a));
  const up = far.step < 4;
  const sign = up ? -1 : 1;
  for (const n of notes) { n.up = up; n.sx = n.x + (up ? 5 : -5); }
  const first = notes[0];
  const last = notes.at(-1);
  const slope = Math.max(-7, Math.min(7, yOf(last.step) - yOf(first.step))) / (last.sx - first.sx);
  const lineAt = (n) => slope * (n.sx - first.sx);
  // a barra fica longe o bastante da nota mais próxima dela
  const base = sign * Math.max(...notes.map((n) => sign * (yOf(n.step) - lineAt(n)))) + sign * 27;
  for (const n of notes) n.end = base + lineAt(n);
  let out = '';
  const bar = (x1, x2, k) => {
    const y = (x) => base + slope * (x - first.sx) - sign * k * 6.5;
    out += `<path class="beam" d="M${f(x1)} ${f(y(x1))}L${f(x2)} ${f(y(x2))}v${-sign * 4}L${f(x1)} ${f(y(x1) - sign * 4)}Z"/>`;
  };
  bar(first.sx - 0.6, last.sx + 0.6, 0);
  for (let k = 1; k < 3; k++) {
    for (let a = 0; a < notes.length; a++) {
      if (TAILS[notes[a].value] <= k) continue;
      let b = a;
      while (notes[b + 1] && TAILS[notes[b + 1].value] > k) b++;
      if (b > a) bar(notes[a].sx - 0.6, notes[b].sx + 0.6, k);
      else if (a) bar(notes[a].sx - 9, notes[a].sx + 0.6, k);
      else bar(notes[a].sx - 0.6, notes[a].sx + 9, k);
      a = b;
    }
  }
  return out;
}

// Sinais de articulação do lado da cabeça; ornamentos e palavras por cima.
const WORDS = { tr: 'tr', mo: '𝆗', gr: '∽', sf: 'sfz', rt: 'rit.', at: 'a tempo' };
function technique(n) {
  const { x, step, marks } = n;
  const head = yOf(step);
  const side = n.up === false ? -1 : 1;           // contrário à haste
  let y = head + side * 10;
  let out = '';
  for (const m of marks) {
    if (m === 'st') { out += `<circle class="ink" cx="${f(x)}" cy="${f(y)}" r="1.8"/>`; y += side * 6; }
    if (m === 'tn') { out += `<path class="art" d="M${f(x - 5)} ${f(y)}h10"/>`; y += side * 6; }
    if (m === 'ac') { out += `<path class="art" d="M${f(x - 5)} ${f(y - 3.5)}L${f(x + 5)} ${f(y)}L${f(x - 5)} ${f(y + 3.5)}"/>`; y += side * 9; }
  }
  let top = Math.min(yOf(8), head, n.end ?? head) - 8;
  for (const m of marks) {
    if (m === 'mc') { out += `<path class="art" d="M${f(x - 4)} ${f(top)}L${f(x)} ${f(top - 8)}L${f(x + 4)} ${f(top)}"/>`; top -= 13; }
    if (m === 'fe') { out += `<path class="art" d="M${f(x - 8)} ${f(top)}Q${f(x)} ${f(top - 15)} ${f(x + 8)} ${f(top)}"/><circle class="ink" cx="${f(x)}" cy="${f(top - 2)}" r="1.8"/>`; top -= 14; }
    if (WORDS[m]) { out += `<text class="tech" x="${f(x)}" y="${f(top)}">${WORDS[m]}</text>`; top -= 12; }
    if (m === 'vb') { const waves = Math.max(3, Math.min(10, Math.round((n.space - 12) / 6))); out += `<path class="art" d="M${f(x - 6)} ${f(top)}q1.5 -4 3 0${'t3 0'.repeat(waves * 2 - 1)}"/>`; top -= 9; }
    if (m === 'ap') out += `<ellipse class="ink" cx="${f(x - 15)}" cy="${f(head - 5)}" rx="3.2" ry="2.4"/><path class="art" d="M${f(x - 12)} ${f(head - 5)}v-18q6 3 6 9M${f(x - 17)} ${f(head - 12)}l10 -7"/>`;
    if (m === 'gl') { const w = Math.max(8, n.space - 16); out += `<path class="art" d="M${f(x + 8)} ${f(head)}l${f(w)} -6"/><text class="tech" x="${f(x + 8 + w / 2)}" y="${f(head - 9)}">gliss.</text>`; }
    if (m === 'tm') { const at = n.value === 'w' ? head - 14 : (head + (n.end ?? head - 30)) / 2; out += [-5, 0, 5].map((d) => `<path class="art" d="M${f((n.sx ?? x) - 5)} ${f(at + d + 2)}l10 -4"/>`).join(''); }
  }
  return out;
}

// Ligadura de expressão: um arco por cima, da nota que abre à que fecha.
function arch(x1, y1, x2, y2) {
  const lift = Math.min(16, 8 + (x2 - x1) / 16);
  const c = f((x1 + x2) / 2);
  const top = Math.min(y1, y2) - lift;
  return `<path class="ink" d="M${f(x1)} ${f(y1)}Q${c} ${f(top - 1.5)} ${f(x2)} ${f(y2)}Q${c} ${f(top + 1.5)} ${f(x1)} ${f(y1)}Z"/>`;
}
const crest = (n) => Math.min(yOf(n.step), n.end ?? 999) - 5;

function noteMarkup(n, { style, names, height, tall, mate = false }: { style?: any; names?: any; height?: number; tall?: number; mate?: boolean }) {
  const { x, step } = n;
  let inner = ledgers(x, step) + head(x, step, 'wh'.includes(n.value), n.value === 'w');
  if (n.sign) inner += accidental(n.sign, x - 18, step);
  if (n.dotted) inner += `<circle class="ink" cx="${f(x + 10.5)}" cy="${yOf(step % 2 ? step : step + 1)}" r="1.7"/>`;
  if (n.value !== 'w') {
    if (n.end == null) {
      n.up = step < 4;
      n.sx = x + (n.up ? 5 : -5);
      const stem = 34 + 9 * Math.max(0, (TAILS[n.value] ?? 0) - 1);
      n.end = yOf(step) + (n.up ? -stem : stem);
      for (let k = 0; k < (TAILS[n.value] ?? 0); k++) {
        inner += `<path class="ink" d="${FLAG}" transform="translate(${f(n.sx)} ${n.end + (n.up ? 8 : -8) * k}) scale(${UNIT} ${(n.up ? 1 : -1) * UNIT})"/>`;
      }
    }
    inner += `<line class="stem" x1="${f(n.sx)}" x2="${f(n.sx)}" y1="${yOf(step) + (n.up ? -1.5 : 1.5)}" y2="${f(n.end)}"/>`;
  }
  if (n.marks) inner += technique(n);
  if (mate) return inner;
  return column(n.i, x, Math.min(32, n.space - 1), n.pitch, inner, names && !n.tied, style, height, tall);
}

function tie(x1, x2, step, up) {
  const side = up ? 1 : -1;      // do lado oposto à haste
  const y = yOf(step) + side * 7;
  const bow = Math.min(9, 4 + (x2 - x1) / 14) * side;
  const c = f((x1 + x2) / 2);
  return `<path class="ink" d="M${f(x1)} ${y}Q${c} ${f(y + bow + side * 1.4)} ${f(x2)} ${y}Q${c} ${f(y + bow - side * 1.4)} ${f(x1)} ${y}Z"/>`;
}

// Níveis e hairpins, por linha. spots: compasso -> { row, end, notes: [[tempo, x], …] }
function loudness(dynamics, spots, rows) {
  const out = rows.map(() => '');
  const y = FLOOR + 45;
  const drawn = [...spots.keys()];
  const place = ({ bar, at }) => {
    // compasso engolido por uma pausa comprida: vale o lugar do símbolo dela
    if (!spots.has(bar)) { const { row, notes } = spots.get(drawn.findLast((id) => id < bar) ?? drawn[0]); return { row, x: notes[0][1] }; }
    const { row, end, length, notes } = spots.get(bar);
    const k = notes.findLastIndex(([t]) => t <= at + 1e-6);
    const [t0, x0] = notes[Math.max(0, k)];
    const [t1, x1] = notes[k + 1] ?? [length, end];
    return { row, x: x0 + ((x1 - x0) * Math.max(0, at - t0)) / Math.max(1e-6, t1 - t0) };
  };
  dynamics.forEach((d, i) => {
    if (!spots.has(d.bar)) return;
    const from = place(d);
    if (!isHairpin(d.mark)) { out[from.row] += `<text class="loudness" x="${f(from.x)}" y="${y}">${d.mark}</text>`; return; }
    const before = dynamics[i - 1];
    const next = dynamics[i + 1];
    const to = next ? place(next) : { row: rows.length - 1, x: rows.at(-1).right };
    // não encosta nas letras das pontas
    let x1 = from.x - 4;
    if (before && spots.has(before.bar) && !isHairpin(before.mark)) { const b = place(before); if (b.row === from.row) x1 = Math.max(x1, b.x + 7 + 5.5 * before.mark.length); }
    const pieces = [];
    for (let row = from.row; row <= to.row; row++) {
      const a = row === from.row ? x1 : rows[row].left;
      const b = row === to.row ? to.x - 5 - 5.5 * (next?.mark.length ?? 0) : rows[row].right - 6;
      if (b - a > 6) pieces.push({ row, a, b });
    }
    const total = pieces.reduce((sum, p) => sum + p.b - p.a, 0);
    let done = 0;
    for (const { row, a, b } of pieces) {
      const open = (x) => 5 * (d.mark === '<' ? x / total : 1 - x / total);
      const [h1, h2] = [open(done), open(done += b - a)];
      out[row] += `<path class="hairpin" d="M${f(a)} ${f(y - 5 - h1)}L${f(b)} ${f(y - 5 - h2)}M${f(a)} ${f(y - 5 + h1)}L${f(b)} ${f(y - 5 + h2)}"/>`;
    }
  });
  return out;
}

const MATE = 112;             // altura da pauta de quem toca junto
// mates: outras pautas embaixo da principal, [{ label, items, key, changes }]
// lineWidth: largura de cada linha; sem ela a música vai numa linha só.
// loop: { from, to }, compassos que se repetem, com fundo marcado.
// editing: as pausas também são clicáveis, e as compridas aparecem compasso a compasso.
export function melodyMarkup(items, { style, meter = null, key = 0, changes = null, names = true, lineWidth = 0, numbers = null, marks = null, dynamics = null, loop = null, editing = false, mates = [], label = '' }) {
  const height = SYSTEM + (dynamics?.length ? LOUDNESS : 0);
  const all = [measure(items, { meter, key, changes, marks, editing, group: mates.length > 0 }), ...mates.map((m) => measure(m.items, { meter, key: m.key, changes: m.changes, group: true }))];
  const [bars, ...parts] = mates.length ? align(all, marks) : all;
  // o mesmo espaço em todas para armadura e compasso, que podem ser diferentes
  bars.forEach((bar, b) => {
    const row = [bar, ...parts.map((list) => list[b])];
    bar.keyRoom = Math.max(...row.map((one) => Math.abs(one.key))) * 9;
    bar.turn = row.some((one) => one.newKey != null);
    for (const one of row) Object.assign(one, { keyRoom: bar.keyRoom, turn: bar.turn });
  });
  const tall = height + mates.length * MATE + (mates.length ? 24 : 0);
  const opening = (bar, first) => LEFT - 6 + bar.keyRoom + (bar.meter && (first || bar.newMeter) ? meterWidth(bar.meter) : 0);
  const inline = (bar) => (bar.turn ? bar.keyRoom + 4 : 0) + (bar.newMeter ? meterWidth(bar.newMeter) : 0);
  const systems = [];
  if (lineWidth) lineWidth = Math.max(lineWidth, ...bars.map((bar, i) => opening(bar, !i) + bar.width + 16));
  for (const bar of bars) {
    const line = systems.at(-1);
    const extra = inline(bar);
    if (line && (!lineWidth || line.used + extra + bar.width + 14 <= lineWidth)) {
      line.bars.push(bar);
      line.used += extra + bar.width;
      line.fixed += extra;
    } else {
      const start = opening(bar, !systems.length);
      systems.push({ bars: [bar], used: start + bar.width, fixed: start });
    }
  }

  const last = bars.at(-1);
  const rows = [];
  const spots = new Map();
  const places = [];             // onde fica cada compasso desenhado, para a marca andar no tempo
  let width = lineWidth;
  let pending = null;            // ligadura que passa para a linha seguinte
  let slur = null;               // ligadura de expressão aberta
  systems.forEach((line, row) => {
    const free = line.used - line.fixed;
    let stretch = lineWidth ? (lineWidth - 14 - line.fixed) / free : 1;
    if (row === systems.length - 1 || stretch > 1.9) stretch = Math.min(stretch, 1.15);
    const end = lineWidth || f(line.used + 14);
    width = Math.max(width, end);
    let x = LEFT - 6;
    let out = '';
    let shade = null;            // trecho que se repete: [começo, fim] nesta linha
    let over = '';               // barras, ligaduras e quiálteras ficam por cima
    line.bars.forEach((bar, b) => {
      const inLoop = loop && bar.id <= loop.to && bar.id + Math.max(1, bar.empty) > loop.from;
      if (inLoop) shade ??= [b ? x : 6];
      if (b) out += barLine(x);
      if (b ? bar.turn : bar.keyRoom) { if (!b || bar.newKey != null) out += signatureMarkup(bar.key, x + (b ? 5 : 0)); x += bar.keyRoom + (b ? 4 : 0); }
      if (bar.meter && (bar.newMeter || (!b && !row))) { const wide = meterWidth(bar.meter); out += meterMarkup(bar.meter, x + wide / 2); x += wide; }
      if (numbers) out += `<text class="bar-number" data-bar="${bar.id}" x="${f((b ? x : LEFT - 6) + 2)}" y="${yOf(0) + 15}">${numbers[bar.id]}</text>`;
      if (marks?.[bar.id]) out += `<text class="bar-mark" x="${f(x + 4)}" y="16">${marks[bar.id]}</text>`;
      if (bar.empty > 1) out += longRest(x, bar.width * stretch, bar.empty);
      let at = x + 8 * stretch;
      for (const n of bar.notes) {
        n.space = n.width * stretch;
        n.x = f(at + (n.sign || n.nudge ? 8 : 0) + grace(n) + 13 * Math.min(stretch, 1.4));
        at += n.space;
      }
      // pausa do compasso inteiro fica no meio dele
      if (bar.empty && bar.notes.length === 1) bar.notes[0].x = f(x + (bar.width * stretch) / 2);
      places.push({ bar, row, left: x, right: x + bar.width * stretch, mates: parts.map((list) => list[bars.indexOf(bar)]) });
      x += bar.width * stretch;
      spots.set(bar.id, { row, end: x, length: bar.time, notes: bar.notes.length ? bar.notes.map((n) => [n.at, n.x]) : [[0, x - bar.width * stretch + 20]] });
      if (inLoop) shade[1] = x;
      for (const group of bar.beams) over += beam(group);
      for (const n of bar.notes) {
        if (!n.pitch) {
          const [d, half] = REST[n.value];
          const sign = `<path class="ink" d="${d}" transform="translate(${f(n.x - half * UNIT)} ${FLOOR}) scale(${UNIT})"/>${n.dotted ? `<circle class="ink" cx="${f(n.x + 9)}" cy="${yOf(5)}" r="1.7"/>` : ''}`;
          // a pausa também se escolhe: clique nela para ouvir/recomeçar dali
          out += column(n.i, n.x, Math.min(32, n.space - 1), null, sign, false, style, height, tall);
          pending = null;
          continue;
        }
        out += noteMarkup(n, { style, names, height, tall });
        if (n.marks?.includes('sl')) slur = { x: n.x, y: crest(n), row };
        if (n.marks?.includes('el') && slur) {
          over += slur.row === row ? arch(slur.x, slur.y, n.x, crest(n)) : arch(n.x - 24, crest(n), n.x, crest(n));
          slur = null;
        }
        if (n.tied && pending) {
          over += pending.row === row ? tie(pending.x + 5, n.x - 5, n.step, n.up ?? true) : tie(n.x - 20, n.x - 5, n.step, n.up ?? true);
        }
        const next = items[n.i + 1];
        pending = next?.tied ? { x: n.x, row } : null;
        if (pending && next.bar !== bar.id && bar === line.bars.at(-1)) over += tie(n.x + 5, x - 1, n.step, n.up ?? true);
      }
      for (const group of bar.triplets) {
        const beamed = bar.beams.find((g) => group.every((n) => g.includes(n)));
        const mid = f((group[0].x + group.at(-1).x) / 2);
        const y = beamed ? f((group[0].end + group.at(-1).end) / 2 + (group[0].up ? -5 : 13)) : Math.min(yOf(8), ...group.map((n) => (n.pitch ? Math.min(yOf(n.step), n.end ?? 999) : 999))) - 7;
        over += `<text class="triplet" x="${mid}" y="${y}">3</text>`;
      }
    });
    const right = f(x);
    out += line.bars.at(-1) === last
      ? `${barLine(right - 1)}<rect class="ink" x="${f(right + 2)}" y="${yOf(8)}" width="3.5" height="${yOf(0) - yOf(8)}"/>`
      : barLine(right);
    let below = '';
    if (mates.length) {
      const from = bars.indexOf(line.bars[0]);
      mates.forEach((mate, m) => { below += `<g class="mate" transform="translate(0 ${height + m * MATE - 6})">${mateRow(parts[m].slice(from, from + line.bars.length), { items: mate.items, label: mate.label, stretch, right, first: !row, end: line.bars.at(-1) === last })}</g>`; });
      below += `<path class="bar" d="M6 ${yOf(8)}V${height + (mates.length - 1) * MATE - 6 + yOf(0)}"/><text class="staff-name" x="8" y="36">${label}</text>`;
    }
    rows.push({ left: LEFT, right, below, svg: `${shade ? `<rect class="loop" x="${f(shade[0])}" y="20" width="${f(shade[1] - shade[0])}" height="${tall - 24}"/>` : ''}${lines(right + 11.5)}${out}${over}` });
  });
  const extra = dynamics?.length ? loudness(dynamics, spots, rows) : [];
  const svg = rows.map((r, row) => `<g class="system" transform="translate(0 ${row * tall})">${r.svg}${extra[row] ?? ''}${r.below}</g>`).join('');
  // edges: onde a música começa e acaba em cada linha, fora a clave; keep: muda de tom ou compasso ali
  const edges = systems.map((_, row) => { const mine = places.filter((p) => p.row === row); return { left: mine[0].left, right: mine.at(-1).right, keep: !!row && (mine[0].bar.newKey != null || !!mine[0].bar.newMeter) }; });
  return { width, height: systems.length * tall, svg, tall, track: trackOf(items, places), edges };
}

// Onde a marca passa em cada item: [{ t: tempos depois do começo dele, x, row }]. Numa pausa ela
// anda a cada batida e a cada entrada de quem toca junto.
function trackOf(items, places) {
  const starts = [];
  const byBar = new Map();
  items.reduce((time, item, i) => { starts[i] = time; if (!byBar.has(item.bar)) byBar.set(item.bar, []); byBar.get(item.bar).push(i); return time + item.beats; }, 0);
  const track = new Map();
  for (const { bar, row, left, right, mates } of places) {
    const [top, bottom] = (bar.meter ?? '4/4').split('/').map(Number);
    const beat = bottom === 8 && top % 3 === 0 && top > 3 ? 1.5 : 1;
    const many = Math.max(1, bar.empty);
    const inside = Array.from({ length: many }, (_, k) => byBar.get(bar.id + k) ?? []).flat();
    if (!inside.length) continue;
    const start = starts[inside[0]];
    const length = starts[inside.at(-1)] + items[inside.at(-1)].beats - start;
    // lugares certos: as notas de todas as pautas; a pausa de compasso inteiro, no meio, não conta
    const known = new Map([[Math.round(length * 1000), right - (many > 1 ? 18 : 8)]]);
    for (const one of [bar, ...mates]) if (one && !(one.empty && one.notes.length < 2)) for (const n of one.notes) known.set(Math.round(n.at * 1000), n.x);
    if (!known.has(0)) known.set(0, left + (many > 1 ? 24 : 21));
    const fixed = [...known].sort((a, b) => a[0] - b[0]);
    const xAt = (t) => {
      const k = Math.max(0, fixed.findLastIndex(([at]) => at <= t * 1000 + 1));
      const [t0, x0] = fixed[k];
      const [t1, x1] = fixed[k + 1] ?? fixed[k];
      return x0 + (t1 > t0 ? ((x1 - x0) * (t * 1000 - t0)) / (t1 - t0) : 0);
    };
    const entries = mates.flatMap((m) => m?.notes.filter((n) => n.pitch).map((n) => n.at) ?? []);
    for (const i of inside) {
      const from = starts[i] - start;
      const to = from + items[i].beats;
      const stops = new Set([Math.round(from * 1000)]);
      if (!items[i].pitch) {
        for (let t = Math.ceil(from / beat + 1e-6) * beat; t < to - 1e-3; t += beat) stops.add(Math.round(t * 1000));
        for (const t of entries) if (t > from + 1e-3 && t < to - 1e-3) stops.add(Math.round(t * 1000));
      }
      track.set(i, [...stops].sort((a, b) => a - b).map((at) => ({ t: at / 1000 - from, x: xAt(at / 1000), row })));
    }
  }
  return track;
}

// A linha de uma das pautas de baixo: só o desenho, nas mesmas posições da principal.
function mateRow(bars, { items, label, stretch, right, first, end }) {
  let x = LEFT - 6;
  let out = `<text class="staff-name" x="8" y="36">${label}</text>`;
  let over = '';
  let pending = null;
    let slur = null;
  bars.forEach((bar, b) => {
    if (b) out += barLine(x);
    if (b ? bar.turn : bar.keyRoom) { if (!b || bar.newKey != null) out += signatureMarkup(bar.key, x + (b ? 5 : 0)); x += bar.keyRoom + (b ? 4 : 0); }
    if (bar.meter && (bar.newMeter || (!b && first))) { const wide = meterWidth(bar.meter); out += meterMarkup(bar.meter, x + wide / 2); x += wide; }
    if (bar.empty > 1) out += longRest(x, bar.width * stretch, bar.empty);
    let at = x + 8 * stretch;
    for (const n of bar.notes) {
      n.space = n.width * stretch;
      n.x = f(at + (n.nudge ? 8 : 0) + grace(n) + 13 * Math.min(stretch, 1.4));
      at += n.space;
    }
    if (bar.empty && bar.notes.length === 1) bar.notes[0].x = f(x + (bar.width * stretch) / 2);
    x += bar.width * stretch;
    for (const group of bar.beams) over += beam(group);
    for (const n of bar.notes) {
      if (!n.pitch) {
        const [d, half] = REST[n.value];
        out += `<path class="ink" d="${d}" transform="translate(${f(n.x - half * UNIT)} ${FLOOR}) scale(${UNIT})"/>${n.dotted ? `<circle class="ink" cx="${f(n.x + 9)}" cy="${yOf(5)}" r="1.7"/>` : ''}`;
        pending = null;
        continue;
      }
      out += noteMarkup(n, { mate: true });
      if (n.marks?.includes('sl')) slur = { x: n.x, y: crest(n) };
      if (n.marks?.includes('el') && slur) { over += arch(slur.x, slur.y, n.x, crest(n)); slur = null; }
      if (n.tied) over += tie(pending == null ? n.x - 20 : pending + 5, n.x - 5, n.step, n.up ?? true);
      const next = items[n.i + 1];
      pending = next?.tied ? n.x : null;
      if (pending != null && next.bar !== bar.id && bar === bars.at(-1)) over += tie(n.x + 5, x - 1, n.step, n.up ?? true);
    }
    for (const group of bar.triplets) {
      const y = Math.min(yOf(8), ...group.map((n) => (n.pitch ? Math.min(yOf(n.step), n.end ?? 999) : 999))) - 5;
      over += `<text class="triplet" x="${f((group[0].x + group.at(-1).x) / 2)}" y="${y}">3</text>`;
    }
  });
  out += end ? `${barLine(right - 1)}<rect class="ink" x="${f(right + 2)}" y="${yOf(8)}" width="3.5" height="${yOf(0) - yOf(8)}"/>` : barLine(right);
  return `${lines(right + 11.5)}${out}${over}`;
}

export const VERDICTS = { on: '', early: '‹', behind: '›', joined: '=', wrong: '×', missed: '–' };

export class Score {
  el: any;
  current: number;
  tall: any;
  track: any;
  page: boolean;
  line: number;

  constructor(el, onPick) {
    this.el = el;
    this.current = -1;
    const pick = (event) => {
      const note = event.target.closest?.('.note');
      if (note?.dataset.i) onPick(Number(note.dataset.i));
    };
    el.addEventListener('click', pick);
    el.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') pick(event);
    });
  }

  // fill: a pauta ocupa a largura toda; senão mantém o tamanho e rola de lado
  // page: várias linhas, que rolam para baixo
  // head: o alto da folha, na mesa de escrever
  render({ width, height, svg, tall, track = null }: { width: number; height: number; svg: string; tall?: number; track?: any }, { fill = false, page = false, label, head = null }: { fill?: boolean; page?: boolean; label: string; head?: string | null }) {
    this.tall = tall;
    this.track = track;
    this.page = page;
    this.el.classList.toggle('fill', fill);
    this.el.classList.toggle('page', page);
    const drawing = `<svg viewBox="0 0 ${width} ${height}" style="--w:${width};--h:${height}" role="group" aria-label="${label}">${svg}</svg>`;
    this.el.innerHTML = head == null ? drawing : `<div class="leaf">${head}${drawing}</div>`;
    this.current = -1;
    stopGlide(this.el);
    rest(this.el);
    this.line = null;
    this.el.scrollLeft = this.el.scrollTop = 0;
    this.el.querySelector('.note')?.setAttribute('tabindex', '0');
  }

  note(i) { return this.el.querySelector(`.note[data-i="${i}"]`); }

  // follow: tocando. A cada linha nova a folha desce uma linha, devagar, e a que
  // acabou de passar continua à vista logo acima.
  setCurrent(i, { follow = false } = {}) {
    this.unmark();
    this.current = i;
    const note = this.note(i);
    if (!note) return;
    this.el.querySelector('.note[tabindex="0"]')?.setAttribute('tabindex', '-1');
    note.setAttribute('tabindex', '0');
    note.classList.add('current');
    this.bring(note, follow);
  }

  unmark() {
    this.el.querySelector('.note.current')?.classList.remove('current');
    this.el.querySelector('.wait')?.remove();
  }

  // Tocando, a marca segue também a ligadura e as pausas; `current` continua na última nota.
  // k: qual das paradas da pausa (ver trackOf).
  pass(i, k = 0) {
    const note = this.note(i);
    if (note?.dataset.step) { this.unmark(); note.classList.add('current'); this.bring(note, true); return; }
    const stop = this.track?.get(i)?.[k];
    const system = stop && this.el.querySelectorAll('.system')[stop.row];
    if (!system) return;
    this.unmark();
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    for (const [name, value] of Object.entries({ class: 'wait', x: stop.x - 11, y: 3, width: 22, height: this.tall - 6, rx: 7 })) rect.setAttribute(name, value);
    system.prepend(rect);
    this.bring(rect, true);
  }

  // Traz para a vista o que está sendo tocado ou escolhido.
  bring(note, follow) {
    const box = note.getBoundingClientRect();
    const view = this.el.getBoundingClientRect();
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (this.page) {
      const line = this.el.scrollTop + box.top - view.top;
      const newLine = Math.abs(line - (this.line ?? -1e9)) > 4;
      const hidden = box.top < view.top || box.bottom > view.bottom;
      this.line = line;
      if (follow ? newLine : hidden) glide(this.el, line - Math.min(box.height * 1.08, view.height * 0.3), follow ? null : 450);
      return;
    }
    if (box.left < view.left + 40 || box.right > view.left + view.width * 0.7) {
      if (!holding(this.el)) {
        hold(this.el);
        this.el.scrollTo({ left: this.el.scrollLeft + box.left - view.left - view.width * 0.3, behavior });
      }
    } else if (follow && !holding(this.el)) drift(this.el, box.left);
    if (!follow) rest(this.el);
  }

  // A nota mais perto deste ponto da folha, mesmo fora da pauta: para arrastar uma seleção.
  near({ clientX, clientY }) {
    let best = null;
    for (const system of this.el.querySelectorAll('.system')) {
      const row = system.getBoundingClientRect();
      const down = Math.max(row.top - clientY, clientY - row.bottom, 0);
      if (!best || down < best.down) best = { down, system };
    }
    let found = null;
    for (const note of best?.system.querySelectorAll('.note[data-i]') ?? []) {
      const box = note.querySelector('.column').getBoundingClientRect();
      const far = Math.abs((box.left + box.right) / 2 - clientX);
      if (!found || far < found.far) found = { far, i: Number(note.dataset.i) };
    }
    return found?.i ?? null;
  }

  // Fundo do trecho marcado, das notas a até b; sem a, some.
  area(a, b) {
    for (const old of this.el.querySelectorAll('.area')) old.remove();
    if (a == null) return;
    for (const system of this.el.querySelectorAll('.system')) {
      const boxes = [...system.querySelectorAll('.note[data-i]')].filter((n) => Number(n.dataset.i) >= a && Number(n.dataset.i) <= b).map((n) => n.querySelector('.column'));
      if (!boxes.length) continue;
      const at = (box, name) => Number(box.getAttribute(name));
      const left = Math.min(...boxes.map((x) => at(x, 'x'))) - 2;
      const right = Math.max(...boxes.map((x) => at(x, 'x') + at(x, 'width'))) + 2;
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      for (const [name, value] of Object.entries({ class: 'area', x: left, y: 8, width: right - left, height: this.tall - 14, rx: 8 })) rect.setAttribute(name, value);
      system.prepend(rect);
    }
  }

  // Que nota se escreveria aqui: { i, step, on }. on: o ponto cai em cima da nota que já existe.
  spot(event) {
    const svg = this.el.querySelector('svg');
    if (!svg || !this.tall || !svg.contains(event.target)) return null;
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const row = Math.floor(at.y / this.tall);
    const step = Math.round(((FLOOR - (at.y - row * this.tall)) * 2) / SPACE);
    const system = svg.querySelectorAll('.system')[row];
    if (!system || step < -7 || step > 15) return null;
    let best = null;
    for (const note of system.querySelectorAll('.note')) {
      const box = note.querySelector('.column');
      const x = Number(box.getAttribute('x')) + Number(box.getAttribute('width')) / 2;
      const far = Math.abs(x - at.x);
      if (!best || far < best.far) best = { far, x, note };
    }
    if (!best || best.far > 70) return null;
    const own = best.note.dataset.step;
    return { i: Number(best.note.dataset.i), step, x: best.x, system, on: own !== '' && Math.abs(Number(own) - step) < 2 };
  }

  // A nota fantasma, onde o clique vai escrever.
  ghost(spot, hollow = false) {
    this.el.querySelector('.ghost')?.remove();
    if (!spot || spot.on) return;
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('class', 'ghost');
    g.innerHTML = ledgers(spot.x, spot.step) + head(spot.x, spot.step, hollow, false);
    spot.system.append(g);
  }

  mark(i, kind) { this.note(i)?.classList.add(kind); }

  // Tocando no tempo: a cor e um sinal em cima da nota. kind null apaga.
  judge(i, kind) {
    const note = this.note(i);
    if (!note) return;
    note.classList.remove(...Object.keys(VERDICTS).map((k) => `j-${k}`));
    note.querySelector('.verdict')?.remove();
    if (!kind) return;
    note.classList.add(`j-${kind}`);
    const box = note.querySelector('.column');
    if (!VERDICTS[kind] || !box) return;
    const sign = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    sign.setAttribute('class', 'verdict');
    sign.setAttribute('x', Number(box.getAttribute('x')) + Number(box.getAttribute('width')) / 2);
    sign.setAttribute('y', Number(box.getAttribute('y')) + 12);
    sign.textContent = VERDICTS[kind];
    note.append(sign);
  }
}
