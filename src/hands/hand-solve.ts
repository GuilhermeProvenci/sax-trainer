// Mão inteira por mínimos quadrados: punho, quatro dedos e polegar resolvidos juntos, para as polpas
// caírem onde devem com as juntas dentro do que uma mão faz. Contas em vetores simples, sem 3D:
// quem mede o esqueleto e gira os ossos é guitar-hands.ts.
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const conj = (q) => [-q[0], -q[1], -q[2], q[3]];
export const turn = (q, v) => {
  const [x, y, z, w] = q, [a, b, c] = v;
  const tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a);
  return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx];
};
const spin = (axis, angle) => { const q = [0, 0, 0, Math.cos(angle / 2)]; q[axis] = Math.sin(angle / 2); return q; };
export const fromVector = (x, y, z) => { const a = Math.hypot(x, y, z); if (a < 1e-9) return [0, 0, 0, 1]; const s = Math.sin(a / 2) / a; return [x * s, y * s, z * s, Math.cos(a / 2)]; };
export const slerp = (a, b, t) => {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = d < 0 ? -1 : 1; d = Math.min(1, d * s);
  const w = Math.acos(d);
  const [p, q] = w < 1e-4 ? [1 - t, t * s] : [Math.sin((1 - t) * w) / Math.sin(w), (Math.sin(t * w) / Math.sin(w)) * s];
  const out = a.map((v, i) => v * p + b[i] * q), l = Math.hypot(...out);
  return out.map((v) => v / l);
};
// base de eixos (colunas x, y, z) para quatérnio
export function fromAxes(x, y, z) {
  const t = x[0] + y[1] + z[2];
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
}

// Vetor de estado: punho (3), giro do punho (3), dedos 1 a 4 (abrir, dobrar base, meio e ponta), polegar (7).
export const FINGER = (n) => 6 + (n - 1) * 4;
export const THUMB = 22;
export const SIZE = 29;
// limites de cada junta, contados da mão reta (rad)
export const LIMITS = { open: 0.36, base: [-0.35, 1.5], middle: [0.03, 1.85], end: [-0.4, 1.2] };
const THUMB_LIMITS = [[-0.6, 0.6], [-0.6, 0.6], [-0.35, 0.35], [-0.2, 0.95], [-0.2, 0.2], [-0.12, 0.12], [-0.45, 1.1]];
const over = (v, limit) => (v > limit ? v - limit : 0);
const outside = (v: number, [a, b]: number[]) => over(v, b) - over(a, v);

// hand: { fingers: { 1..4: { p1, q1, l1, l2, r12, r23, rest: [base, meio, ponta], tip, radius } }, thumb: { p0, p1, p2, q0, q1, q2, core, radius } }
// Um dedo no espaço da mão. -> { q: [3 giros], p: [base, meio, ponta, bola da ponta] }
export function finger(f, open, base, middle, end) {
  const w1 = mul(mul(spin(2, open), f.q1), spin(0, base));
  const p2 = add(f.p1, turn(w1, [0, f.l1, 0]));
  const w2 = mul(mul(w1, f.r12), spin(0, middle));
  const p3 = add(p2, turn(w2, [0, f.l2, 0]));
  const w3 = mul(mul(w2, f.r23), spin(0, end));
  return { q: [w1, w2, w3], p: [f.p1, p2, p3, add(p3, turn(w3, f.tip))] };
}
export function thumb(t, x, at = 0) {
  const w0 = mul(t.q0, fromVector(x[at], x[at + 2], x[at + 1]));
  const w1 = mul(mul(w0, t.r01), fromVector(x[at + 3], x[at + 5], x[at + 4]));
  const w2 = mul(mul(w1, t.r12), spin(0, x[at + 6]));
  const p1 = add(t.p0, turn(w0, t.d1));
  const p2 = add(p1, turn(w1, t.d2));
  return { q: [w0, w1, w2], p: [t.p0, p1, p2, add(p2, turn(w2, t.core))] };
}

// ---------------------------------------------------------------- um dedo não entra no outro
// Cada osso é um tubo que afina da junta à ponta, com a largura medida na malha (thick, em metros).
// A folga é a distância entre as peles: negativa, um está dentro do outro.
// Sem criar vetores: isto roda milhões de vezes por posição.
const T = new Float64Array(5 * 3 * 8);     // dedo, osso: dois pontos e as duas meias larguras
function tube(k, i, a, b, ra, rb) { const o = (k * 3 + i) * 8; T[o] = a[0]; T[o + 1] = a[1]; T[o + 2] = a[2]; T[o + 3] = b[0] - a[0]; T[o + 4] = b[1] - a[1]; T[o + 5] = b[2] - a[2]; T[o + 6] = ra; T[o + 7] = rb - ra; }
function apart(m, n) {
  const ux = T[m + 3], uy = T[m + 4], uz = T[m + 5], vx = T[n + 3], vy = T[n + 4], vz = T[n + 5], wx = T[m] - T[n], wy = T[m + 1] - T[n + 1], wz = T[m + 2] - T[n + 2];
  const uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz, uw = ux * wx + uy * wy + uz * wz, vw = vx * wx + vy * wy + vz * wz, det = uu * vv - uv * uv;
  let s = det > 1e-12 ? Math.max(0, Math.min(1, (uv * vw - vv * uw) / det)) : 0.5;
  const t = Math.max(0, Math.min(1, (uv * s + vw) / vv));
  s = Math.max(0, Math.min(1, (uv * t - uw) / uu));
  const x = wx + ux * s - vx * t, y = wy + uy * s - vy * t, z = wz + uz * s - vz * t;
  return Math.sqrt(x * x + y * y + z * z) - T[m + 6] - T[m + 7] * s - T[n + 6] - T[n + 7] * t;
}
const PAIRS = [[1, 2], [2, 3], [3, 4], [1, 3], [2, 4]];
// poses: { 1..4: pontos do dedo }, thumbAt: pontos do polegar (ou nada); visit(folga, a, b, osso de a, osso de b), sempre na
// mesma ordem. Até a metade do primeiro osso os dedos são uma mão só, e não contam.
export function clearances(hand, poses, thumbAt, visit) {
  for (let n = 1; n <= 4; n++) {
    const p = poses[n], r = hand.fingers[n].thick;
    tube(n, 0, mix(p[0], p[1], 0.5), p[1], r[0], r[1]);
    tube(n, 1, p[1], p[2], r[1], r[2]);
    tube(n, 2, p[2], p[3], r[2], r[3]);
  }
  for (const [a, b] of PAIRS) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) visit(apart((a * 3 + i) * 8, (b * 3 + j) * 8), a, b, i, j);
  if (!thumbAt) return;
  const r = hand.thumb.thick;
  tube(0, 0, thumbAt[1], thumbAt[2], r[0], r[1]);
  tube(0, 1, thumbAt[2], thumbAt[3], r[1], r[2]);
  for (const n of [1, 2, 3]) for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) visit(apart(i * 8, (n * 3 + j) * 8), 0, n, i, j);
}

// Levenberg-Marquardt com derivadas numéricas. cost(x) -> lista de resíduos (sempre do mesmo tamanho).
export function solve(cost, start, { steps = 30, done = 1e-6, most = 0.35, scale }: { steps?: number; done?: number; most?: number; scale?: ArrayLike<number> } = {}) {
  const N = start.length;
  let x = Float64Array.from(start), r = cost(x), c = 0, damping = 0.02;
  for (const v of r) c += v * v;
  const M = r.length, J = Array.from({ length: N }, () => new Float64Array(M)), A = Array.from({ length: N }, () => new Float64Array(N + 1));
  for (let step = 0; step < steps; step++) {
    for (let j = 0; j < N; j++) {
      const h = 1e-5 * (scale?.[j] ?? 1), keep = x[j];
      x[j] = keep + h;
      const rj = cost(x);
      x[j] = keep;
      const row = J[j];
      for (let i = 0; i < M; i++) row[i] = (rj[i] - r[i]) / h;
    }
    const H = J.map((a, i) => { const row = new Float64Array(N + 1); for (let j = i; j < N; j++) { const b = J[j]; let s = 0; for (let k = 0; k < M; k++) s += a[k] * b[k]; row[j] = s; } let g = 0; for (let k = 0; k < M; k++) g -= a[k] * r[k]; row[N] = g; return row; });
    let better = false;
    for (let tries = 0; tries < 6 && !better; tries++) {
      for (let i = 0; i < N; i++) { for (let j = i; j < N; j++) { A[i][j] = H[i][j]; A[j][i] = H[i][j]; } A[i][i] = H[i][i] * (1 + damping) + 1e-6; A[i][N] = H[i][N]; }
      for (let i = 0; i < N; i++) for (let k = i + 1; k < N; k++) { const m = A[k][i] / A[i][i]; if (m) for (let j = i; j <= N; j++) A[k][j] -= m * A[i][j]; }
      const next = Float64Array.from(x);
      const d = new Float64Array(N);
      for (let i = N - 1; i >= 0; i--) { let s = A[i][N]; for (let j = i + 1; j < N; j++) s -= A[i][j] * d[j]; d[i] = s / A[i][i]; }
      for (let i = 0; i < N; i++) { const cap = most * (scale?.[i] ?? 1); next[i] += Math.max(-cap, Math.min(cap, d[i])); }
      const rn = cost(next);
      let cn = 0;
      for (const v of rn) cn += v * v;
      if (cn < c) { better = true; const gain = c - cn; x = next; r = rn; c = cn; damping = Math.max(1e-5, damping * 0.3); if (gain < done * c) return { x, cost: c }; } else damping *= 6;
    }
    if (!better) break;
  }
  return { x, cost: c };
}

// Quanto custa cada junta fora do conforto e, muito mais, fora do limite. `soft`: a pose à vontade.
export function comfort(hand, x, out, { base = 0.55, middle = 0.95, open = 0, firm = 0.35, thumb: ease = [0, 0, 0, 0.1, 0, 0, 0.1] } = {}) {
  for (let n = 1; n <= 4; n++) {
    const i = FINGER(n), f = hand.fingers[n];
    const a = x[i], b = x[i + 1] + f.rest[0], m = x[i + 2] + f.rest[1], e = x[i + 3] + f.rest[2];
    out.push((a - open) * firm * 1.6, (b - base) * firm * 0.7, (m - middle) * firm * 0.7, (e - 0.55 * m) * firm);
    out.push(over(Math.abs(a), LIMITS.open) * 14, outside(b, LIMITS.base) * 14, outside(m, LIMITS.middle) * 14, outside(e, LIMITS.end) * 14);
  }
  THUMB_LIMITS.forEach((limit, k) => { const v = x[THUMB + k]; out.push((v - ease[k]) * firm * (k === 2 || k === 4 || k === 5 ? 1.6 : 0.8), outside(v, limit) * 14); });
}
