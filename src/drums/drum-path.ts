// O espaço que cada peça ocupa e o caminho das mãos entre elas, sem esbarrar. Só números.
import { lean } from './drum-layout.ts';
import { heightAt } from './drum-parts.ts';
import { mul, rx, ry, sub } from './drum-geometry.ts';
import { between, tipOf } from './sticks.ts';

// leva um ponto para os eixos da peça
export const local = (r, v) => [r[0] * v[0] + r[3] * v[1] + r[6] * v[2], r[1] * v[0] + r[4] * v[1] + r[7] * v[2], r[2] * v[0] + r[5] * v[1] + r[8] * v[2]];

// cada peça como um cilindro no eixo dela; pratos, como uma casca fina
export const solidOf = (p) => (p.kind
  ? { id: p.id, at: p.at, r: lean(p.tilt), R: p.R + 0.015, low: -p.H - 0.02, high: 0.02 }
  : { id: p.id, at: p.at, r: lean(p.tilt), R: p.R, low: heightAt(p, p.R) - 0.004, high: 0.012, thin: true, spec: p });
export const solidsOf = (layout) => [
  ...layout.pieces.map(solidOf),
  ...layout.kicks.map((k) => ({ id: k.id, at: [k.x, k.y, k.z], r: mul(ry(k.yaw), rx(Math.PI / 2)), R: k.R + 0.03, low: -k.H / 2 - 0.035, high: k.H / 2 + 0.035 })),
];
export function inside(s, point, gap = 0) {
  const v = local(s.r, sub(point, s.at)), d = Math.hypot(v[0], v[2]);
  if (d > s.R + gap) return false;
  if (s.thin) { const h = heightAt(s.spec, Math.min(d, s.R)); return v[1] < h + 0.004 + gap && v[1] > h - 0.006 - gap; }
  return v[1] > s.low - gap && v[1] < s.high + gap;
}

// Pontos da mão à ponta e a folga de cada um: a mão é grossa, a baqueta fina.
const ALONG = [[-0.07, 0.012], [0, 0.035], [0.08, 0.02], [0.16, 0.006], [0.24, 0.006], [0.308, 0.006]];
const STEPS = Array.from({ length: 13 }, (_, i) => (i + 1) / 14);
export function bumps(a, b, arc, solids, raise = 0.33) {
  let n = 0;
  for (const k of STEPS) {
    const pose = { ...between(a, b, k, arc), raise };
    pose.pos[1] += 0.065 * raise;
    for (const [far, gap] of ALONG) { const p = tipOf(pose, far); for (const s of solids) if (inside(s, p, gap)) n++; }
  }
  return n;
}
// Desvios possíveis, do mais curto ao mais longo: por cima e recuando para o corpo.
const WAYS = [0.02, 0.06, 0.11, 0.17, 0.24, 0.32, 0.42].flatMap((up) => [0, 0.08, 0.17, 0.28].map((back) => [0, up, back])).sort((a, b) => a[1] + 0.8 * a[2] - b[1] - 0.8 * b[2]);
export function arcFor(a, b, solids) {
  const distance = Math.hypot(...sub(a.pos, b.pos));
  if (distance < 0.05) return [0, 0, 0];
  let best = null, least = Infinity;
  for (const way of WAYS) {
    if (way[1] < 0.1 * distance) continue;
    const n = bumps(a, b, way, solids);
    if (n < least) { least = n; best = way; }
    if (!n) break;
  }
  return best;
}
