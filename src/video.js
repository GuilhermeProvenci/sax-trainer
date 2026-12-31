// Gerar vídeo: o sax, a bateria ou os dois, com ou sem a partitura, tocando o que está aberto. Monta os
// quadros num canvas e grava junto com o som do site (MediaRecorder), enquanto a música toca.
import { melodyMarkup } from './score.js';
import { systemMarkup, span, xOf, HEIGHT } from './drum-staff.js';

export const FORMATS = { wide: { name: 'Deitado', about: 'YouTube', ratio: [16, 9] }, tall: { name: 'Em pé', about: 'Reels, TikTok, Shorts', ratio: [9, 16] }, square: { name: 'Quadrado', about: 'Feed', ratio: [1, 1] } };
// quem aparece: o nome dele sozinho e com a partitura
export const CASTS = { sax: { name: 'Sax', both: 'Sax e partitura', alone: 'Só o sax' }, drums: { name: 'Bateria', both: 'Bateria e partitura', alone: 'Só a bateria' }, duo: { name: 'Os dois', both: 'Os dois e partitura', alone: 'Só os dois' } };
export const LAYOUTS = { both: { name: CASTS.sax.both, about: 'Ao mesmo tempo' }, turns: { name: 'Alternar', about: 'Um de cada vez' }, sax: { name: CASTS.sax.alone, about: '' }, score: { name: 'Só a partitura', about: '' } };
const TYPES = [['video/mp4;codecs=avc1.640028,mp4a.40.2', 'mp4'], ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'mp4'], ['video/mp4', 'mp4'], ['video/webm;codecs=vp9,opus', 'webm'], ['video/webm;codecs=vp8,opus', 'webm'], ['video/webm', 'webm']];
export const recordingType = () => (typeof MediaRecorder === 'undefined' ? null : TYPES.find(([type]) => MediaRecorder.isTypeSupported(type)) ?? null);
export const FPS = 30;

const INK = '#141a3a';
const PAPER = '#f3f6ff';
const GLOW = '#ffc94f';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const LENS = Math.tan(Math.PI / 12);     // metade da altura vista a 1 m (lente de 30°, film.js)
const lerp = (a, b, u) => a + (b - a) * u;
const ease = (u) => u * u * (3 - 2 * u);
const even = (n) => Math.round(n / 2) * 2;

export function sizeOf(format, tall = 1080) {
  const [a, b] = FORMATS[format].ratio;
  const side = Math.min(a, b);
  return [even((tall * a) / side), even((tall * b) / side)];
}

// ---- a partitura como imagem, com a letra do site dentro
let fonts = null;
const load = (url) => fetch(url).then((r) => r.blob()).then((blob) => new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = fail; r.readAsDataURL(blob); }));
const fontCss = () => (fonts ??= Promise.all([['Besley', 'besley'], ['Instrument Sans', 'instrument-sans'], ['Acidentes', 'acidentes']].map(async ([name, file]) => `@font-face{font-family:'${name}';src:url(${await load(`./assets/fonts/${file}.woff2`)});font-weight:100 900}`)).then((all) => all.join('')).catch((error) => { fonts = null; throw error; }));
const STYLE = `svg{color:${INK}}.staff,.ledger,.bar{stroke:${INK};stroke-width:.8}.staff{opacity:.55}.bar{stroke-width:1.1}path.bar{fill:none}.stem{stroke:${INK};stroke-width:1.3}.ink,.beam{fill:${INK}}.hollow{fill:none;stroke:${INK};stroke-width:2.1}
.art{fill:none;stroke:${INK};stroke-width:1.4}.tech{font:italic 700 12px Besley;text-anchor:middle;fill:${INK}}.meter{font:800 21px Besley;text-anchor:middle;fill:${INK}}.column{fill:none}.name{font:550 11.5px 'Instrument Sans',Acidentes;text-anchor:middle;fill:${INK}}.triplet{font:italic 700 11px Besley;text-anchor:middle;fill:${INK}}.bar-number{font:500 9px 'Instrument Sans';fill:#8a7a5c}
.bar-mark{font:600 11px 'Instrument Sans';fill:#7c1230}.rest-count{font:600 17px 'Instrument Sans';text-anchor:middle;fill:${INK}}.loudness{font:italic 800 17px Besley;text-anchor:middle;fill:${INK}}.hairpin{fill:none;stroke:${INK};stroke-width:1.2}.staff-name{font:600 10px 'Instrument Sans';fill:${INK}}
.drum-section{font:650 11px 'Instrument Sans';fill:#1c2f78}.open-hat{fill:none;stroke:${INK};stroke-width:1}.ghost-paren{font:400 13px 'Instrument Sans';text-anchor:middle;fill:${INK}}`;

// Só os compassos from a to, com o tom e o compasso que valem ali.
export function cutBars({ items, key = 0, meter = null, changes, numbers, marks, dynamics }, from, to) {
  const inside = {};
  for (const [bar, change] of Object.entries(changes ?? {}).sort((a, b) => a[0] - b[0])) {
    if (Number(bar) <= from) { key = change.key ?? key; meter = change.meter ?? meter; } else if (Number(bar) <= to) inside[bar] = change;
  }
  const first = items.findIndex((i) => i.bar >= from);
  return { first: Math.max(0, first), items: items.filter((i) => i.bar >= from && i.bar <= to), key, meter, changes: inside, numbers, marks, dynamics: dynamics?.filter((d) => d.bar >= from && d.bar <= to) };
}

// Um pedaço de pauta (o miolo do SVG) já em pontos: desenhar o vetor a cada quadro pesaria.
async function paint(node, x, y, w, tall, scale) {
  const css = await fontCss() + STYLE;
  const img = new Image();
  const url = URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(w * scale)}" height="${Math.ceil(tall * scale)}" viewBox="${x} ${y} ${Math.ceil(w * scale) / scale} ${Math.ceil(tall * scale) / scale}"><style>${css}</style>${new XMLSerializer().serializeToString(node)}</svg>`], { type: 'image/svg+xml' }));
  img.src = url;
  try { await img.decode(); } finally { URL.revokeObjectURL(url); }
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * scale);
  c.height = Math.ceil(tall * scale);
  c.getContext('2d').drawImage(img, 0, 0);
  return c;
}
const parse = (markup) => new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`, 'text/html');

// tape: uma tira só, feita das linhas emendadas (desenhar tudo num vetor só pesaria demais).
// scale: pontos da imagem por unidade da pauta.
async function engrave(part, mates, { lineWidth, names, scale, style, label, tape = false }) {
  const { width, tall, svg, track, edges } = melodyMarkup(part.items, { ...part, style, names, lineWidth, ...(mates.length && { mates, label }) });
  const doc = parse(svg);
  const tiles = [];
  const shift = [];             // quanto cada linha anda para o lado na tira
  let end = 0;
  const systems = [...doc.querySelectorAll('.system')];
  for (const [row, system] of systems.entries()) {
    const { left, right, keep } = edges[row];
    // na tira, a clave e a armadura só aparecem no começo e onde mudam
    const from = tape && row ? (keep ? 50 : left) : 0;
    const to = tape ? right + (row === systems.length - 1 ? 8 : 0) : width;
    system.removeAttribute('transform');
    const w = to - from;
    const c = await paint(system, from, 0, w, tall, scale);
    shift[row] = tape ? end - from : 0;
    tiles.push({ c, x: tape ? end : 0, y: tape ? 0 : row * tall, w: c.width / scale, h: c.height / scale });
    end += w;
  }
  return { width: tape ? end : width, tall, rows: tape ? 1 : systems.length, tiles, track, shift };
}

// A pauta da bateria, do compasso `first` ao `last`, no mesmo formato da do sax. time(compasso, tempo): quando soa.
const BAR = 290;              // largura de um compasso na tira
export function drumRows({ bars, meter, sections, time }, first, last, { lineWidth, tape }) {
  const per = tape || lineWidth > 700 ? 2 : 1;
  const rows = [], moments = [];
  let end = 0;
  for (let at = first; at <= last; at += per) {
    const row = rows.length, some = bars.slice(at, Math.min(at + per, last + 1));
    const wide = tape ? span(row, per, 0).left + 8 + per * BAR : lineWidth;
    const { left, width } = span(row, per, wide);
    const from = tape && row ? left : 0;
    const to = tape ? left + some.length * width + (at + per > last ? 8 : 0) : wide;
    const shift = tape ? end - from : 0;
    some.forEach((bar, k) => {
      const hits = [...new Set(bar.hits.map((h) => h.at))].sort((a, b) => a - b);
      if (!hits.length || hits[0] > 1e-3) hits.unshift(0);
      for (const h of hits) moments.push({ t: time(at + k, h), x: xOf(row, per, k, h, bar.beats, wide) + shift, row: tape ? 0 : row, note: bar.hits.length > 0, wide: 20 });
    });
    rows.push({ markup: systemMarkup(some, { row, per, first: at, meter, sections, wide }), from, w: to - from, x: tape ? end : 0 });
    end += to - from;
  }
  return { rows, moments, width: tape ? end : lineWidth, tall: HEIGHT + 12 };
}
async function engraveDrums(drum, first, last, { lineWidth, scale, tape }) {
  const { rows, moments, width, tall } = drumRows(drum, first, last, { lineWidth, tape });
  const tiles = [];
  for (const [row, { markup, from, w, x }] of rows.entries()) {
    const system = parse(markup).querySelector('.system');
    for (const mark of system.querySelectorAll('.drum-cursor, .drum-ghost')) mark.remove();      // só da tela
    const body = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    body.append(...system.childNodes);
    const c = await paint(body, from, -12, w, tall, scale);
    tiles.push({ c, x, y: tape ? 0 : row * tall, w: c.width / scale, h: c.height / scale });
  }
  return { width, tall, rows: tape ? 1 : rows.length, tiles, moments, scale };
}

// Tudo o que o quadro precisa saber da música, no relógio da gravação (em tempos já com o andamento).
// drum: a bateria (drum-desk.js, filmed); staff: de quem é a partitura; from e to: os compassos.
export async function prepare({ part, mates, starts, lengths, style, label, drum, from: a, to: b }, { format, layout, names, height, staff }) {
  const [w, h] = sizeOf(format, height);
  const moments = ({ track, shift, rows }) => part.items.flatMap((item, k) => (track.get(k) ?? []).map((stop) => ({
    t: starts[part.first + k] + (item.beats ? (stop.t / item.beats) * lengths[part.first + k] : 0), x: stop.x + shift[stop.row], row: rows === 1 ? 0 : stop.row, note: !!item.pitch, wide: item.pitch ? 30 : 22,
  }))).sort((a, b) => a.t - b.t);
  const panel = layout === 'both' && format === 'tall';
  const sheet = {};
  const drums = staff === 'drums' && drum;
  const make = async (lineWidth, scale, tape) => { if (drums) return engraveDrums(drum, a, b, { lineWidth, scale, tape }); const drawn = await engrave(part, mates, { lineWidth, names, scale, style, label, tape }); return { ...drawn, scale, moments: moments(drawn) }; };
  const staffs = drums ? 1 : 1 + mates.length * 0.7;
  if (layout === 'both' && !panel) { const k = (h * 0.235 * Math.min(1.6, staffs)) / (160 * staffs + 10); sheet.strip = await make(1500, k, true); }
  if (panel || layout === 'turns' || layout === 'score') {
    // em pé, menos música por linha para a nota ficar grande
    const units = { wide: 820, square: 520, tall: 410 }[format];
    sheet.page = await make(units, (w * 0.9) / units);
  }
  const bars = [];
  // batida sem música: quem marca os compassos é a bateria
  if (!part) {
    for (let n = a; n <= b; n++) bars.push({ bar: n, t: drum.time(n, 0) });
    return { ...sheet, panel, bars, w, h, from: bars[0].t, to: drum.time(b, drum.bars[b].beats) };
  }
  part.items.forEach((item, k) => { if (bars.at(-1)?.bar !== item.bar) bars.push({ bar: item.bar, t: starts[part.first + k] }); });
  const last = part.first + part.items.length - 1;
  return { ...sheet, panel, bars, w, h, from: starts[part.first], to: starts[last] + lengths[last] };
}

const lastAt = (list, t) => { let a = 0; let b = list.length; while (a < b) { const m = (a + b) >> 1; if (list[m].t <= t + 1e-6) a = m + 1; else b = m; } return a - 1; };

function highlight(c, x, y, w, h, k) {
  c.save();
  c.globalAlpha *= k;
  c.fillStyle = GLOW;
  c.beginPath();
  c.roundRect(x, y, w, h, Math.min(w, h) / 4);
  c.fill();
  c.restore();
}
const put = (c, sheet, ox, oy, k, seen) => {
  for (const tile of sheet.tiles) {
    const x = ox + tile.x * k;
    const y = oy + tile.y * k;
    if (x > seen.x + seen.w || x + tile.w * k < seen.x || y > seen.y + seen.h || y + tile.h * k < seen.y) continue;
    c.drawImage(tile.c, x, y, tile.w * k, tile.h * k);
  }
};

// Uma linha só, que corre por baixo do sax. t em tempos.
function drawStrip(c, { strip: s }, w, h, t) {
  const k = s.scale;
  const tall = s.tall * k + 10;
  const top = h - tall;
  c.save();
  c.shadowColor = 'rgba(0,0,0,.65)';
  c.shadowBlur = h * 0.035;
  c.fillStyle = PAPER;
  c.fillRect(-20, top, w + 40, tall + 20);
  c.restore();
  const i = lastAt(s.moments, t);
  const a = s.moments[Math.max(0, i)];
  const b = s.moments[i + 1];
  const x = i < 0 ? a.x : b ? lerp(a.x, b.x, clamp((t - a.t) / Math.max(1e-6, b.t - a.t))) : a.x;
  // no começo e no fim a tira para, sem mostrar o vazio
  const ox = Math.max(Math.min(w * 0.36 - x * k, 0), Math.min(0, w - s.width * k - 12));
  c.save();
  c.beginPath();
  c.rect(0, top, w, tall);
  c.clip();
  if (i >= 0) highlight(c, ox + (a.x - a.wide / 2) * k, top + 5 + 3 * k, a.wide * k, (s.tall - 6) * k, 1);
  put(c, s, ox, top + 5, k, { x: 0, y: top, w, h: tall });
  for (const side of [ox < -1 ? 0 : null, ox + s.width * k > w + 1 ? 1 : null]) {
    if (side == null) continue;
    const g = c.createLinearGradient(side ? w : 0, 0, side ? w * 0.9 : w * 0.1, 0);
    g.addColorStop(0, 'rgba(20,28,74,.8)');
    g.addColorStop(1, 'rgba(20,28,74,0)');
    c.fillStyle = g;
    c.fillRect(side ? w * 0.9 : 0, top, w * 0.1, tall);
  }
  c.restore();
}

// A folha com várias linhas; ao mudar de linha ela sobe devagar. seconds: segundos por tempo.
function drawPage(c, { page: s }, x0, y0, w, h, t, seconds) {
  const k = s.scale;
  c.save();
  c.beginPath();
  c.rect(x0, y0, w, h);
  c.clip();
  const paper = c.createLinearGradient(x0, y0, x0 + w, y0 + h);
  paper.addColorStop(0, '#fbfcff');
  paper.addColorStop(1, '#e9eeff');
  c.fillStyle = paper;
  c.fillRect(x0, y0, w, h);
  const i = lastAt(s.moments, t);
  const now = s.moments[Math.max(0, i)];
  let since = i;
  while (since > 0 && s.moments[since - 1].row === now.row) since--;
  const turn = ease(clamp(((t - (s.moments[Math.max(0, since)]?.t ?? 0)) * seconds) / 0.7));
  const line = s.tall * k;
  const whole = s.rows * line;
  // a linha tocada fica um pouco acima do meio, com a próxima sempre à vista
  const goal = (row) => (whole <= h * 0.94 ? (h - whole) / 2 : clamp(h * 0.42 - (row + 0.5) * line, h - whole - h * 0.04, h * 0.04));
  const before = since > 0 ? s.moments[since - 1].row : now.row;
  const oy = y0 + lerp(goal(before), goal(now.row), turn);
  const ox = x0 + (w - s.width * k) / 2;
  if (i >= 0) highlight(c, ox + (now.x - now.wide / 2) * k, oy + (now.row * s.tall + 3) * k, now.wide * k, (s.tall - 6) * k, 1);
  put(c, s, ox, oy, k, { x: x0, y: y0, w, h });
  c.restore();
}

// Que plano de câmera vale agora: { a, b, u }. Cada um dura compassos inteiros, 3 s ou mais.
export function shotAt({ bars, from, to }, camera, t, seconds) {
  const { shots } = camera;
  if (camera.orbit) return { a: camera.orbit((t - from) * seconds), u: 0 };
  if (!shots) {
    // volta lenta: vai e volta, sem emenda
    const s = (t - from) * seconds;
    return { a: { at: [0, -4, 0], az: 10 + 32 * Math.sin(s / 9), el: 4 + 2 * Math.sin(s / 13), dist: 870 + 30 * Math.sin(s / 11), envY: s * 0.14, whole: true }, u: 0 };
  }
  const length = bars.length > 1 ? ((bars.at(-1).t - from) / (bars.length - 1)) * seconds : 4;
  const each = Math.max(1, Math.ceil(3 / length));
  const k = Math.max(0, lastAt(bars, t));
  const n = Math.floor(k / each);
  const start = bars[n * each].t;
  const end = bars[(n + 1) * each]?.t ?? to;
  return { ...shots[n % shots.length], u: clamp((t - start) / Math.max(1e-6, end - start)) };
}

// Desenha um quadro. t: tempo da música; clock: segundos do filme; film: a cena 3D ou null.
export function drawFrame(c, sheet, { layout, camera, every, film, t, clock, seconds }) {
  const { w, h, panel, bars, from } = sheet;
  c.globalAlpha = 1;
  const sax = (x, y, width, height, room = 0) => {
    // tela dividida: um de cada lado, ou um em cima do outro quando ela é estreita
    if (camera.split) {
      const gap = even(h * 0.004), down = height > width * 0.85;
      const [half, high] = down ? [width, even((height * (1 - room) - gap) / 2)] : [even((width - gap) / 2), height];
      c.fillStyle = '#04060f';
      c.fillRect(x, y, width, height);
      camera.split.forEach((one, i) => view(one, x + (down ? 0 : i * (width - half)), y + (down ? i * (high + gap) : 0), half, high, down ? 0 : room));
      return;
    }
    view(camera, x, y, width, height, room);
  };
  const view = (camera, x, y, width, height, room) => {
    if (!film) { const g = c.createRadialGradient(x + width / 2, y + height / 2, 0, x + width / 2, y + height / 2, Math.max(width, height) * 0.7); g.addColorStop(0, '#3650a8'); g.addColorStop(0.5, '#1c2f78'); g.addColorStop(1, '#0b1233'); c.fillStyle = g; c.fillRect(x, y, width, height); return; }
    const { a, b = a, u } = shotAt(sheet, camera, t, seconds);
    const v = ease(u) * 0.35 + u * 0.65;
    const shot = { ...a };
    for (const key of ['az', 'el', 'dist', 'envY']) shot[key] = lerp(a[key], b[key] ?? a[key], v);
    shot.at = a.at.map((n, i) => lerp(n, (b.at ?? a.at)[i], v));
    // mais longe quando a tela é estreita, ou quando a tira cobre o pé
    const narrow = a.fit ? 0 : Math.max(0, 1 - width / height);
    if (a.fit) shot.dist = Math.max(shot.dist, a.fit / (LENS * (width / height)));
    shot.dist *= (1 + narrow * (a.whole ? 0.96 : 0.5)) * (a.macro ? 1 : 1 + room * (a.whole ? 1.1 : 0.4));
    if (room) shot.shift = [0, room * 0.46];
    c.drawImage(film.render(shot, even(width), even(height), clock), x, y, width, height);
  };
  if (layout === 'sax') sax(0, 0, w, h);
  else if (layout === 'score') drawPage(c, sheet, 0, 0, w, h, t, seconds);
  else if (layout === 'both') {
    if (panel) {
      const cut = even(h * 0.62);
      sax(0, 0, w, cut);
      drawPage(c, sheet, 0, cut, w, h - cut, t, seconds);
      const g = c.createLinearGradient(0, cut - h * 0.03, 0, cut);
      g.addColorStop(0, 'rgba(4,6,15,0)');
      g.addColorStop(1, 'rgba(4,6,15,.55)');
      c.fillStyle = g;
      c.fillRect(0, cut - h * 0.03, w, h * 0.03);
    } else {
      sax(0, 0, w, h, (sheet.strip.tall * sheet.strip.scale + 10) / h);
      drawStrip(c, sheet, w, h, t);
    }
  } else {
    // alternar: começa no sax; a troca é uma passagem curta em cima da barra de compasso
    const k = Math.max(0, lastAt(bars, t));
    const turn = Math.floor(k / every);
    const since = (t - bars[turn * every].t) * seconds;
    const pass = turn ? clamp(since / 0.4) : 1;
    const one = (n) => (n % 2 ? drawPage(c, sheet, 0, 0, w, h, t, seconds) : sax(0, 0, w, h));
    if (pass < 1) one(turn - 1);
    c.globalAlpha = pass;
    // desenhar a folha por cima, já com a transparência certa
    one(turn);
    c.globalAlpha = 1;
  }
  // abre e fecha no escuro
  const lead = clamp(1 - clock / 0.6);
  if (lead > 0) { c.fillStyle = `rgba(4,6,15,${lead})`; c.fillRect(0, 0, w, h); }
}

export function fadeOut(c, w, h, amount) {
  c.fillStyle = `rgba(4,6,15,${clamp(amount)})`;
  c.fillRect(0, 0, w, h);
}

// Grava o canvas com o som. -> { stop(): Promise<Blob>, extension }
export function record(canvas, sound, { height }) {
  const [type, extension] = recordingType();
  const stream = canvas.captureStream(FPS);
  for (const track of sound.getAudioTracks()) stream.addTrack(track);
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: height >= 1080 ? 14e6 : 7e6, audioBitsPerSecond: 192000 });
  const chunks = [];
  let failed = null;
  recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
  recorder.onerror = ({ error }) => { failed = error ?? new Error('A gravação falhou.'); };
  recorder.start(1000);
  return {
    extension,
    stop: () => new Promise((done, fail) => {
      const end = () => {
        for (const track of stream.getVideoTracks()) track.stop();
        if (failed) fail(failed); else done(new Blob(chunks, { type: type.split(';')[0] }));
      };
      if (recorder.state === 'inactive') { end(); return; }
      recorder.onstop = end;
      recorder.stop();
    }),
  };
}
