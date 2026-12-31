// As peças da bateria, modeladas em medidas reais: tambores, pratos, estantes e pedais.
// Cada função devolve uma lista de [sólido, material]; as cores ficam em drum-look.ts.
import { rx, ry, rz, mul, spin, add, sub, unit, cross, toward, lathe, rod, tube, curve, box, moved, shift, ring } from './drum-geometry.ts';
import { barZ } from './drum-layout.ts';
const { sin, cos, asin, sqrt, PI, max, min } = Math;

// ---------------------------------------------------------------- ferragens
const wing = (at, d, s = 1) => shift([rod([0, 0, 0], [0, 0.009 * s, 0], 0.0055 * s, 10), ...[-1, 1].map((x) => moved(box([0.012 * s, 0.011 * s, 0.0035 * s], 0.001), [x * 0.01 * s, 0.01 * s, 0], rz(-x * 0.5)))].map((g) => [g, 'cromo']), at, toward(d));
const collar = (x, y, z, r, d = [0, 0, 1]) => [
  [moved(lathe([[r * 0.9, -0.014], [r * 1.35, -0.014], [r * 1.45, -0.01], [r * 1.45, 0.01], [r * 1.35, 0.014], [r * 0.9, 0.014]], 20), [x, y, z]), 'cromo'],
  ...wing([x + d[0] * r * 1.3, y, z + d[2] * r * 1.3], d)];
const rubber = lathe([[0, 0], [0.01, 0], [0.0125, 0.005], [0.011, 0.022], [0.006, 0.028], [0, 0.028]], 12);

export function tripod(x, z, { reach = 0.2, turn = 0, high = 0.27, skip = -1 } = {}) {
  const out = [];
  for (let k = 0; k < 3; k++) {
    if (k === skip) continue;
    const a = turn + (k * 2 * PI) / 3, d = [sin(a), 0, cos(a)], side = [cos(a), 0, -sin(a)], c = [x, 0, z];
    const p = (away, off, y) => add(add(add(c, d, away), side, off), [0, y, 0]);
    for (const s of [-1, 1]) {
      out.push([rod(p(0.014, s * 0.008, high), p(reach, s * 0.005, 0.014), 0.0042, 6), 'cromo']);
      out.push([rod(p(0.012, s * 0.007, 0.1), p(reach * 0.56, s * 0.006, 0.014 + (high - 0.014) * 0.44), 0.0034, 6), 'cromo']);
    }
    out.push([rod(p(reach, -0.008, 0.014), p(reach, 0.008, 0.014), 0.006, 8), 'cromo'], [moved(rubber, p(reach, 0, 0)), 'borracha']);
  }
  const hub = lathe([[0.011, -0.013], [0.0185, -0.013], [0.02, -0.009], [0.02, 0.009], [0.0185, 0.013], [0.011, 0.013]], 20);
  return [...out, [moved(hub, [x, 0.1, z]), 'cromo'], [moved(hub, [x, high, z]), 'cromo'], ...wing([x, 0.1, z + 0.018], [0, 0, 1])];
}

// o que prende um prato: haste, arruela, feltros e borboleta
const holder = (tip, axis) => shift([
  [rod([0, -0.055, 0], [0, 0.04, 0], 0.0038, 10), 'cromo'], [rod([0, -0.022, 0], [0, -0.012, 0], 0.0135, 18), 'cromo'],
  [rod([0, -0.012, 0], [0, -0.001, 0], 0.0165, 20, { round: 0.003 }), 'feltro'], [rod([0, 0.012, 0], [0, 0.021, 0], 0.0155, 20, { round: 0.003 }), 'feltro'],
  ...wing([0, 0.021, 0], [0, 1, 0], 1.25)], tip, toward(axis));

// Estante com girafa: do chão (ou da barra dos tons) ao cotovelo, e dele à ponta onde o prato apoia.
export function stand([x, z], top, tip, axis, { turn = 0, onRack = 0 } = {}) {
  const elbow = [x, top, z], low = add(tip, axis, -0.055), d = unit(sub(low, elbow));
  const flat = unit([d[2], 0, -d[0]]);
  const out = onRack ? [[rod([x, onRack - 0.03, z], [x, top, z], 0.01, 16), 'cromo'], ...collar(x, onRack + 0.03, z, 0.0125, flat)]
    : [...tripod(x, z, { turn }), [rod([x, 0.06, z], [x, 0.5, z], 0.0125, 16), 'cromo'], [rod([x, 0.48, z], [x, max(0.55, min(top, 0.8)), z], 0.01, 16), 'cromo'], ...collar(x, 0.5, z, 0.0125, flat)];
  if (!onRack && top > 0.8) out.push([rod([x, 0.76, z], [x, top, z], 0.008, 14), 'cromo'], ...collar(x, 0.77, z, 0.01, flat));
  return [...out,
    [rod(add(elbow, flat, -0.017), add(elbow, flat, 0.017), 0.019, 24), 'cromo'], [rod(add(elbow, flat, -0.019), add(elbow, flat, 0.019), 0.01, 16), 'preto'], ...wing(add(elbow, flat, 0.017), flat, 1.2),
    [rod(add(elbow, d, -0.15), low, 0.0062, 12), 'cromo'], [rod(add(elbow, d, -0.19), add(elbow, d, -0.13), 0.0135, 16), 'preto'],
    [rod(add(low, flat, -0.01), add(low, flat, 0.01), 0.013, 18), 'cromo'], ...wing(add(low, flat, 0.01), flat, 0.8), ...holder(tip, axis)];
}
// braço curto que sai da coluna dos tons (ou da barra) e segura um splash
export function arm(from, tip, axis) {
  const low = add(tip, axis, -0.055), p = [from.x, from.y, from.z];
  const middle = [(p[0] + low[0]) / 2, (p[1] * 2 + low[1]) / 3, p[2] - 0.05];
  return [[rod(add(p, [0, 0, -0.018]), add(p, [0, 0, 0.018]), 0.02, 20), 'cromo'], ...wing(add(p, [0, 0, -0.018]), [0, 0, -1]),
    [tube(curve([p, middle, add(low, [0, -0.09, -0.03]), low], 7), 0.0056, 10), 'cromo'], [rod(add(low, [-0.01, 0, 0]), add(low, [0.01, 0, 0]), 0.012, 16), 'cromo'], ...holder(tip, axis)];
}

// ---------------------------------------------------------------- tambores: origem no meio da pele de cima, eixo em y
// a pele, só a de bater; `depth`: quanto afunda no meio quando leva a batida
export function skin(R, { rings = 9, seg = 56 } = {}) {
  const s = lathe([...Array.from({ length: rings }, (_, i) => [((R - 0.01) * i) / (rings - 1), 0]), [R - 0.003, -0.0015], [R + 0.002, -0.008]], seg, { flip: true });
  return s;
}
// a luz muda junto com a curva: o que a batida soma às normais da pele
export const dentLight = (s, R, depth) => {
  const out = new Float32Array(s.p.length);
  for (let i = 0; i < s.p.length; i += 3) {
    const k = (-3.2 * depth * max(0, 1 - (s.p[i] ** 2 + s.p[i + 2] ** 2) / R ** 2) ** 0.6 * Math.sign(s.n[i + 1])) / R ** 2;
    out[i] = k * s.p[i]; out[i + 2] = k * s.p[i + 2];
  }
  return out;
};
export const dent = (s, R, depth) => { const out = new Float32Array(s.p.length); for (let i = 0; i < s.p.length; i += 3) out[i + 1] = -depth * max(0, 1 - (s.p[i] ** 2 + s.p[i + 2] ** 2) / R ** 2) ** 1.6; return out; };

const hoop = (R, y, up) => [lathe([[R + 0.003, -0.01], [R + 0.0125, -0.01], [R + 0.0145, -0.006], [R + 0.0075, -0.001], [R + 0.0075, 0.013], [R + 0.0125, 0.0165], [R + 0.0115, 0.0195], [R + 0.0045, 0.017], [R + 0.003, 0.01], [R + 0.003, -0.01]].map(([r, h]) => [r, y + up * h]), 56), 'cromo'];
const badge = (R, y, a) => [moved(moved(rod([0, R - 0.0005, 0], [0, R + 0.002, 0], 0.017, 28), [0, 0, 0], rx(PI / 2)), [0, y, 0], ry(a)), 'latao'];

function lugs(R, H, n, long) {
  const one = [];
  for (const s of [-1, 1]) {
    const y = s < 0 ? -H : 0, low = y - s * (long ? H * 0.5 - 0.004 : 0.052), r = R + 0.0105;
    one.push([rod([0, y + s * 0.012, r], [0, low, r], 0.0024, 8), 'cromo'], [rod([0, y + s * 0.008, r], [0, y + s * 0.017, r], 0.0048, 8), 'cromo'], [moved(box([0.014, 0.006, 0.012], 0.0015), [0, y + s * 0.006, R + 0.011]), 'cromo']);
    if (!long) one.push([moved(lathe([[0, -0.022], [0.0045, -0.021], [0.0075, -0.016], [0.0075, 0.012], [0.006, 0.018], [0, 0.02]], 12), [0, low, R + 0.0125]), 'cromo'], [rod([0, low - s * 0.002, R - 0.001], [0, low - s * 0.002, R + 0.01], 0.007, 12), 'cromo']);
  }
  if (long) one.push([rod([0, -H * 0.86, R + 0.0105], [0, -H * 0.14, R + 0.0105], 0.0052, 12), 'cromo'], ...[0.26, 0.74].map((q) => [rod([0, -H * q, R - 0.001], [0, -H * q, R + 0.01], 0.006, 12), 'cromo']));
  return ring(n, one, PI / n);
}

export function drumBody({ kind, R, H, lugs: n }) {
  const snare = kind === 'caixa';
  const out = [[lathe([[R, -H + 0.004], [R, -0.004]], 64, { scale: 0.22, flip: false }), snare ? 'caixa' : 'casco'], [lathe([[0, -H], [R - 0.01, -H], [R - 0.003, -H + 0.0015], [R + 0.002, -H + 0.008]], 56, { flip: false }), 'pele'], hoop(R, 0, 1), hoop(R, -H, -1), ...lugs(R, H, n, snare), badge(R, -H / 2, 0)];
  if (!snare) return out;
  out.push([moved(box([0.03, 0.075, 0.02], 0.004), [R + 0.008, -H / 2, 0], ry(PI / 2)), 'cromo'], [rod([R + 0.018, 0.03 - H / 2, 0], [R + 0.028, 0.055 - H / 2, 0], 0.004, 10), 'cromo'], [moved(box([0.024, 0.04, 0.014], 0.003), [-R - 0.008, -H / 2 - 0.02, 0], ry(PI / 2)), 'cromo']);
  for (let i = 0; i < 14; i++) { const z = -0.022 + (i * 0.044) / 13; out.push([rod([-0.15, -H - 0.003, z], [0.15, -H - 0.003, z], 0.0009, 4), 'aco']); }      // esteira
  return out;
}

// pés do surdo, já no lugar; `top`: altura da pele
export function floorLegs({ R, H, at }, start = 0.4) {
  const [x, top, z] = at, out = [];
  for (let k = 0; k < 3; k++) {
    const a = start + (k * 2 * PI) / 3, d = [sin(a), 0, cos(a)], p = (r, y) => [x + d[0] * r, y, z + d[2] * r], mid = top - H / 2;
    out.push([tube(curve([p(R + 0.017, mid + 0.06), p(R + 0.017, mid - 0.06), p(R + 0.02, mid - H / 2 + 0.01), p(R + 0.04, mid - H / 2 - 0.05), p(R + 0.046, 0.02)], 6), 0.0048, 10), 'cromo'], [rod(p(R + 0.046, 0.024), p(R + 0.047, 0), 0.01, 14, { end: 0.013 }), 'borracha'],
      [moved(box([0.034, 0.05, 0.012], 0.004), p(R + 0.005, mid - 0.01), ry(a)), 'cromo'], [rod(p(R + 0.01, mid - 0.01), p(R + 0.026, mid - 0.01), 0.012, 16), 'cromo'], ...wing(p(R + 0.026, mid - 0.01), d));
  }
  return out;
}

// Bumbo: origem no centro, pele de bater em +y (quem monta deita o eixo na direção do baterista).
export const kickSkinAt = (H) => H / 2 + 0.01;
export function kickBody({ R, H }) {
  const wood = (y, s) => [lathe([[R + 0.001, 0], [R + 0.018, 0], [R + 0.021, 0.004], [R + 0.021, 0.04], [R + 0.018, 0.044], [R + 0.001, 0.044], [R + 0.001, 0]].map(([r, h]) => [r, y + s * h]), 72), 'aro'];
  const claw = [];
  for (const s of [-1, 1]) {
    const y = (s * H) / 2, low = y - s * 0.085;
    claw.push([moved(box([0.03, 0.052, 0.005], 0.0018), [0, y + s * 0.004, R + 0.0235]), 'cromo'], [moved(box([0.026, 0.005, 0.022], 0.0018), [0, y + s * 0.031, R + 0.013]), 'cromo'], [rod([0, y - s * 0.012, R + 0.029], [0, low, R + 0.018], 0.0032, 8), 'cromo'], [rod([-0.017, y + s * 0.012, R + 0.03], [0.017, y + s * 0.012, R + 0.03], 0.0036, 8), 'cromo'],
      [moved(lathe([[0, -0.026], [0.0055, -0.024], [0.0092, -0.018], [0.0092, 0.014], [0.0072, 0.022], [0, 0.024]], 14), [0, low, R + 0.016]), 'cromo'], [rod([0, low, R - 0.001], [0, low, R + 0.014], 0.009, 14), 'cromo']);
  }
  const out = [[lathe([[R, -H / 2 + 0.004], [R, H / 2 - 0.004]], 72, { scale: 0.22, flip: false }), 'casco'], wood(H / 2 - 0.012, 1), wood(-H / 2 + 0.012, -1),
    ...ring(10, claw, PI / 10), badge(R, 0.02, PI)];
  for (const s of [-1, 1]) {                   // esporas, perto da frente
    const a = s * 1.95, d = [sin(a), 0, -cos(a)], y = -H * 0.2, p = add([0, y, 0], d, R + 0.004), foot = [s * (R + 0.115), y - 0.13, R + 0.01], back = (k) => add(foot, sub(p, foot), k);
    out.push([rod(add([0, y, 0], d, R - 0.001), add([0, y, 0], d, R + 0.022), 0.021, 20), 'cromo'], [rod(add(p, d, 0.014), back(0.06), 0.0062, 12), 'cromo'], [rod(back(0.1), foot, 0.0085, 12, { end: 0.012 }), 'borracha'], ...wing(add([0, y, 0], d, R + 0.022), d, 1.3));
  }
  return out;
}
// a pele da frente, à parte porque também se mexe; origem no meio dela
export const kickFrontAt = (H) => -H / 2 - 0.014;
export const kickFront = (R, rings = 9) => lathe([...Array.from({ length: rings }, (_, i) => [((R - 0.01) * i) / (rings - 1), 0]), [R - 0.003, 0.0015], [R + 0.002, 0.008]], 72, { flip: false, planar: R });
// o disco de reforço onde o batedor bate
export const kickPatch = (y) => [[rod([0, y + 0.0004, 0], [0, y + 0.0014, 0], 0.032, 28), 'preto']];

// ---------------------------------------------------------------- pratos: origem no furo, onde o prato balança
// proporções: cúpula, altura dela, curva do corpo e o quanto ele cai só perto da borda
const SHAPE: Record<string, [number, number, number, number]> = { ataque: [0.27, 0.086, 0.104, 1.7], conducao: [0.275, 0.11, 0.087, 1.7], splash: [0.283, 0.094, 0.102, 1.7], chimbal: [0.258, 0.096, 0.079, 1.7] };
const THICK = 0.0016;
const profiles = new Map();
export function cymbalProfile(type, R) {
  const key = `${type}${R}`;
  if (!profiles.has(key)) profiles.set(key, type === 'china' ? chinaProfile(R) : plateProfile(R, ...SHAPE[type]));
  return profiles.get(key);
}
function plateProfile(R, bell_, rise_, bow_, power) {
  const bell = bell_ * R, rise = rise_ * R, bow = bow_ * R, top = (r) => bow + rise * sqrt(max(0, 1 - (r / (bell * 1.06)) ** 2)), edge = top(bell);
  const rs = [...Array.from({ length: 7 }, (_, i) => 0.006 + ((bell - 0.006) * i) / 6), ...Array.from({ length: 12 }, (_, i) => bell + ((R - bell) * (i + 1)) / 12)];
  const y0 = top(0.006);
  return rs.map((r) => [r, (r <= bell ? top(r) : edge * (1 - ((r - bell) / (R - bell)) ** power)) - y0]);
}
// china: montada de cabeça para baixo, a cúpula reta para baixo e a borda virada
function chinaProfile(R) {
  const rs = [0.006, 0.02, 0.034, 0.04, 0.046, ...Array.from({ length: 9 }, (_, i) => 0.055 + ((0.76 * R - 0.055) * i) / 8), ...Array.from({ length: 6 }, (_, i) => R * (0.78 + 0.044 * i))];
  const body = (r) => 0.03 * (max(0, r - 0.04) / (0.72 * R)) ** 1.5, high = body(0.76 * R);
  return rs.map((r, i) => [r, (i < 3 ? [-0.016, -0.016, -0.015][i] : i === 3 ? -0.004 : r / R > 0.765 ? high + 0.004 - 0.03 * max(0, (r / R - 0.77) / 0.23) ** 1.4 : body(r)) + 0.016]);
}
export function heightAt({ type, R }, r) {
  const p = cymbalProfile(type, R), i = max(1, p.findIndex((q) => q[0] >= min(r, R)));
  const [a, b] = [p[i - 1], p[i]];
  return a[1] + ((b[1] - a[1]) * (min(r, R) - a[0])) / (b[0] - a[0]);
}
export function cymbalPlate({ type, R }) {
  const p = cymbalProfile(type, R);
  return [[lathe([...p, ...[...p].reverse().map(([r, y]) => [r, y - THICK])], 88, { crease: 50, flip: true }), type === 'china' ? 'china' : 'prato']];
}

// ---------------------------------------------------------------- pedais
// No espaço do pedal a origem é o chão embaixo do eixo, +z para o baterista. A ponta da sapata puxa
// a corrente, que desce do lado da pele e gira a came: o batedor vai para a frente.
export const PEDAL: Record<string, number> = { press: 0.1, board: 0.28, cam: 0.036, axle: 0.15, shaft: 0.165, off: 0.062, heel: 0.026, x: 0.022, link: 0.01, links: 14, arm: 0.028, armAt: 0.4, springAt: 0.04, springX: 0.084 };
PEDAL.hinge = PEDAL.board * cos(PEDAL.press) - PEDAL.cam;
PEDAL.toe = PEDAL.heel + PEDAL.board * sin(PEDAL.press);        // altura da ponta com o pé no fundo
const TILT = asin((PEDAL.off - 0.022) / PEDAL.shaft);           // inclinação do batedor encostado na pele
PEDAL.reach = PEDAL.shaft * cos(TILT);                          // quanto o batedor avança por rad

// quanto a sapata se inclina quando a ponta está `up` acima do fundo
export const boardAngle = (up) => asin((PEDAL.toe - PEDAL.heel + up) / PEDAL.board);
// a haste da mola: altura da ponta do braço para o batedor `back` rad atrás da pele
export const springTop = (back) => PEDAL.axle + PEDAL.arm * sin(PEDAL.armAt - back);

// A sapata deitada, da dobradiça (origem) para -z.
export function board(width = 0.084) {
  const L = PEDAL.board, out = [[moved(box([width, 0.006, L - 0.012], 0.002, 0.86), [0, 0.006, -L / 2]), 'aco'], [rod([-width / 2, 0, 0], [width / 2, 0, 0], 0.005, 12), 'cromo'], [moved(box([width * 0.74, 0.003, 0.048], 0.001, 0.95), [0, 0.01, -0.04]), 'preto']];
  for (let k = 0; k < 8; k++) out.push([moved(box([width * (0.78 - 0.012 * k), 0.003, 0.0085], 0.0012), [0, 0.0102, -0.085 - k * 0.021]), 'preto']);
  return [...out, [moved(box([width * 0.5, 0.013, 0.018], 0.003), [0, 0.012, -L + 0.012]), 'cromo'], [moved(box([0.02, 0.012, 0.016], 0.002), [0, -0.001, -L + 0.004]), 'cromo'], ...[-1, 1].map((s) => [rod([s * 0.013, 0.018, -L + 0.012], [s * 0.013, 0.0205, -L + 0.012], 0.0035, 10), 'preto'])];
}
// um elo da corrente, em pé; os elos alternam largo e estreito
export const chainLink = (wide) => [...[-1, 1].map((s) => moved(box([0.0014, 0.0125, 0.0062], 0.0006), [s * (wide ? 0.0042 : 0.0026), 0, 0])), rod([-0.0055, 0.0045, 0], [0.0055, 0.0045, 0], 0.0017, 7)].map((g) => [g, 'aco']);
export const heelPlate = (z) => [[moved(box([0.078, 0.015, 0.078], 0.004), [0, 0.0145, z + 0.042]), 'aco'], [moved(box([0.06, 0.003, 0.05], 0.001), [0, 0.023, z + 0.044]), 'preto'], ...[-1, 1].map((s) => [moved(box([0.01, 0.022, 0.014], 0.002), [s * 0.046, 0.018, z]), 'cromo'])];

export function kickPedal() {
  const { axle, cam, shaft, x, hinge, springX, springAt } = PEDAL;
  const still = [[moved(box([0.104, 0.005, hinge + 0.135], 0.002), [0, 0.0045, (hinge + 0.03) / 2]), 'preto'], ...heelPlate(hinge)];
  for (const s of [-1, 1]) still.push([moved(box([0.013, axle - 0.01, 0.022], 0.003), [s * 0.05, axle / 2, 0]), 'aco'], [rod([s * 0.0425, axle, 0], [s * 0.0585, axle, 0], 0.0155, 22), 'cromo'], [moved(box([0.016, 0.01, 0.05], 0.003), [s * 0.05, 0.011, 0]), 'aco']);
  still.push([moved(box([0.044, 0.014, 0.034], 0.003), [0, 0.01, -0.043]), 'aco'], [moved(box([0.036, 0.007, 0.02], 0.002), [0, 0.034, -0.05]), 'cromo'], [moved(box([0.036, 0.006, 0.014], 0.002), [0.068, 0.012, 0.026]), 'aco'], [rod([springX, 0.012, 0.026], [springX, springAt, 0.026], 0.0035, 8), 'cromo']);
  // gira com o eixo, desenhado na hora da batida: came, haste, batedor e o braço da mola
  const beater = [0, shaft * cos(TILT), -shaft * sin(TILT)], along = (r) => [x, r * cos(TILT), -r * sin(TILT)], c = [x, beater[1], beater[2]];
  const turning = [[rod([-0.062, 0, 0], [springX + 0.006, 0, 0], 0.0055, 14), 'cromo'],
    [moved(lathe([[0.006, -0.007], [cam - 0.004, -0.007], [cam - 0.004, -0.0035], [cam - 0.001, -0.0045], [cam - 0.001, 0.0045], [cam - 0.004, 0.0035], [cam - 0.004, 0.007], [0.006, 0.007]], 40), [0, 0, 0], rz(PI / 2)), 'aco'],
    ...Array.from({ length: 5 }, (_, k) => { const a = (k * 2 * PI) / 5; return [rod([-0.0072, 0.02 * sin(a), 0.02 * cos(a)], [0.0072, 0.02 * sin(a), 0.02 * cos(a)], 0.0045, 12), 'preto']; }),
    [moved(box([0.02, 0.03, 0.024], 0.004), [x, 0.004, 0], rx(-TILT)), 'cromo'], [rod(along(-0.03), along(shaft - 0.004), 0.0032, 10), 'cromo'], [rod(along(0.07), along(0.088), 0.0085, 16), 'cromo'], ...wing([x + 0.01, 0.004, 0], [1, 0, 0], 0.8),
    [rod(add(c, [0, 0, 0.004]), add(c, [0, 0, -0.022]), 0.0265, 32, { round: 0.006 }), 'feltro'], [rod(add(c, [0, 0, 0.004]), add(c, [0, 0, 0.021]), 0.0235, 32, { round: 0.004 }), 'preto'],
    [moved(box([0.006, 0.01, 0.036], 0.002), [springX, 0.014 * sin(PEDAL.armAt), 0.014 * cos(PEDAL.armAt)], rx(-PEDAL.armAt)), 'cromo']];
  return { still, turning };
}
// mola em pé, da origem para cima, no comprimento que tem com o batedor na pele
export function spring() {
  const L = springTop(0) - PEDAL.springAt;
  return [[tube(Array.from({ length: 121 }, (_, i) => [0.0072 * cos((i / 120) * 22 * PI), (i / 120) * L, 0.0072 * sin((i / 120) * 22 * PI)]), 0.0011, 5), 'cromo']];
}

// ---------------------------------------------------------------- chimbal, no lugar dele com o eixo em x = z = 0
export const HAT = { chainTop: 0.125, hinge: 0.012 + PEDAL.board * cos(PEDAL.press) };
export function hatStand(y, yaw) {
  const foot = (items) => shift(items, [0, 0, 0], ry(yaw));
  return [...tripod(0, 0, { turn: PI / 3 + 0.35, high: 0.25, skip: 2 }), [rod([0, 0.035, 0], [0, 0.46, 0], 0.0125, 16), 'cromo'], [rod([0, 0.44, 0], [0, y - 0.03, 0], 0.0095, 16), 'cromo'], ...collar(0, 0.46, 0, 0.0125, [1, 0, 0]),
    [rod([0, y - 0.036, 0], [0, y - 0.022, 0], 0.024, 24, { end: 0.03 }), 'preto'], [rod([0, y - 0.022, 0], [0, y - 0.012, 0], 0.017, 20), 'feltro'], ...foot([...heelPlate(HAT.hinge), ...[-1, 1].map((s) => [rod([s * 0.036, 0.012, HAT.hinge + 0.01], [s * 0.017, 0.03, 0.01], 0.0032, 8), 'cromo'])])];
}
// haste, presilha e corrente: sobem junto com o prato de cima (que apoia em `cup`)
export const hatRod = (cup, yaw) => [[rod([0, HAT.chainTop, 0], [0, cup + 0.225, 0], 0.0031, 10), 'cromo'], [rod([0, cup + 0.003, 0], [0, cup + 0.011, 0], 0.0165, 20, { round: 0.003 }), 'feltro'], [rod([0, cup + 0.011, 0], [0, cup + 0.052, 0], 0.008, 16), 'cromo'], [rod([0, cup + 0.014, 0], [0, cup + 0.02, 0], 0.0125, 18), 'cromo'], [rod([0, cup - 0.012, 0], [0, cup - 0.003, 0], 0.014, 18), 'cromo'], ...wing([0, cup + 0.04, 0.007], [0, 0, 1], 1.1),
  ...Array.from({ length: 7 }, (_, k) => shift(chainLink(k % 2), spin(ry(yaw), [0, PEDAL.toe + 0.004 + k * 0.0105, 0.012 * (1 - k / 6)]), ry(yaw))).flat()];

// ---------------------------------------------------------------- o que segura os tons
export function posts(list) {
  return list.flatMap(({ x, z, y, from }) => [[moved(box([0.06, 0.012, 0.05], 0.004), [x, from + 0.003, z]), 'cromo'], [rod([x, from - 0.01, z], [x, y + 0.015, z], 0.0125, 18), 'cromo'], ...collar(x, from + 0.022, z, 0.0125, [0, 0, -1])]);
}
// do ponto de apoio até o casco do tom
export function tomArm(from, { at, R, H }, r) {
  const p = [from.x, from.y, from.z], middle = add(at, spin(r, [0, -H / 2, 0])), out = unit([p[0] - middle[0], 0, p[2] - middle[2]]);
  const plate = add(middle, spin(r, [out[0] * (R + 0.01), 0, out[2] * (R + 0.01)])), end = add(plate, out, 0.012), side = unit(cross(out, [0, 1, 0]));
  return [[rod(add(p, side, -0.018), add(p, side, 0.018), 0.019, 22), 'cromo'], ...wing(add(p, side, 0.018), side, 1.2), [rod(p, end, 0.0088, 14), 'cromo'], [moved(box([0.052, 0.07, 0.014], 0.004), plate, mul(r, ry(Math.atan2(-out[0], -out[2])))), 'cromo']];
}
// barra da frente, para três tons ou mais; os pratos de ataque sobem das pontas dela
export function rackBar(rack) {
  const bar = Array.from({ length: 25 }, (_, i) => { const x = -rack.x + (2 * rack.x * i) / 24; return [x, rack.y, barZ(rack, x)]; });
  return [[tube(bar, 0.019, 16), 'cromo'], ...[-1, 1].flatMap((s) => {
    const x = s * rack.x, z = rack.z;
    return [[rod([x, 0.02, z], [x, rack.y + 0.03, z], 0.019, 20), 'cromo'], [rod([x, rack.y - 0.035, z], [x, rack.y + 0.035, z], 0.029, 24), 'preto'], ...wing([x + s * 0.028, rack.y, z], [s, 0, 0], 1.6), [rod([x, 0.02, z - 0.19], [x, 0.02, z + 0.19], 0.016, 16), 'cromo'], ...[-0.19, 0.19].map((d) => [rod([x, 0, z + d], [x, 0.034, z + d], 0.02, 18), 'borracha']), [rod([x, 0.005, z], [x, 0.06, z], 0.027, 20), 'preto']];
  })];
}
export function snareStand({ at: [x, top, z], R, H, tilt }) {
  const under = top - H - 0.02, c = [x, 0, z - 0.012];
  const out = [...tripod(x, z, { reach: 0.185, high: 0.24 }), [rod([x, 0.05, z], [x, under - 0.045, z], 0.0115, 16), 'cromo'], ...collar(x, 0.3, z, 0.0115), [rod([x - 0.02, under - 0.04, z], [x + 0.02, under - 0.04, z], 0.017, 20), 'cromo']];
  for (let k = 0; k < 3; k++) {
    const a = PI / 3 + (k * 2 * PI) / 3, d = [sin(a), 0, cos(a)], y = under - tilt[0] * d[2] * 0.17, p = (r, h) => [c[0] + d[0] * r, h, c[2] + d[2] * r];
    out.push([tube(curve([p(0.012, under - 0.03), p(0.1, y - 0.012), p(R - 0.002, y - 0.006), p(R + 0.02, y + 0.02)], 6), 0.0052, 10), 'cromo'], [rod(p(R, y - 0.004), p(R + 0.022, y + 0.026), 0.0088, 12), 'borracha']);
  }
  return out;
}

// ---------------------------------------------------------------- banco, tapete e baqueta
export const seat = ([x, z]) => [...tripod(x, z, { reach: 0.23, turn: PI, high: 0.22 }), [rod([x, 0.04, z], [x, 0.455, z], 0.0145, 18), 'cromo'], ...collar(x, 0.33, z, 0.0145),
  [moved(lathe([[0, 0.45], [0.15, 0.45], [0.168, 0.456], [0.174, 0.47], [0.174, 0.492], [0.166, 0.508], [0.14, 0.516], [0.06, 0.512], [0, 0.51]], 48), [x, 0, z]), 'couro'], [moved(lathe([[0.1735, 0.468], [0.1765, 0.4705], [0.1735, 0.473]], 48, { flip: false }), [x, 0, z]), 'cromo']];
export function rug(wide, deep, z) {
  const s = moved(box([wide, 0.008, deep], 0.003), [0, -0.004, z]);
  for (let i = 0; i < s.uv.length / 2; i++) { s.uv[i * 2] = s.p[i * 3] / wide + 0.5; s.uv[i * 2 + 1] = (s.p[i * 3 + 2] - z) / deep + 0.5; }
  return [[s, 'tapete']];
}
// a mão segura na origem; a ponta fica em +z
export const STICK_REACH = 0.308;
export const stick = () => [[moved(lathe([[0, -0.102], [0.0052, -0.101], [0.0068, -0.097], [0.0072, -0.09], [0.0072, 0.165], [0.0066, 0.205], [0.0052, 0.25], [0.0036, 0.283], [0.0031, 0.29], [0.0036, 0.2925], [0.005, 0.297], [0.0052, 0.3005], [0.0042, 0.305], [0.002, 0.3075], [0, STICK_REACH]], 16, { crease: 50 }), [0, 0, 0], rx(PI / 2)), 'madeira']];

