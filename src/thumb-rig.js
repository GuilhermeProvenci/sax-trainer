// Polegar: três ossos (metacarpo, falange proximal e distal) com os eixos do
// rig: +X dobradiça, +Y ao longo do osso, +Z para o lado da polpa.
// solveThumb() acha a pose que encosta a polpa num ponto, dentro dos limites.
import * as THREE from 'three';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Quanto cada junta gira a partir do repouso (rad) e o custo de usá-la. A base
// abre e fecha ~50 graus e quase não torce; a do meio só dobra (Cooney 1981).
const JOINTS = [
  { min: -0.55, max: 0.55, cost: 0.3 },  // base: fechar para a palma
  { min: -0.5, max: 0.5, cost: 0.3 },    // base: abrir para o lado
  { min: -0.3, max: 0.3, cost: 0.6 },    // base: torção que acompanha a oposição
  { min: -0.15, max: 0.95, cost: 0.3 },  // meio: dobrar
  { min: -0.2, max: 0.2, cost: 0.8 },    // meio: lado
  { min: -0.12, max: 0.12, cost: 1 },    // meio: torção
  { min: -0.3, max: 1.1, cost: 0.2 },    // ponta: dobrar
];
const over = (value, limit) => Math.max(0, value - limit);
// Jeito de pousar: `ease`, a pose em que cada junta descansa (rad); `firm`, quanto cada uma
// puxa de volta; `tilt`, quanto o dedo pode vir inclinado em relação à superfície;
// `side`, quanto a polpa pode virar e encostar de lado (rad);
// `pull`, a força que leva a polpa ao ponto; `avoid`, um ponto do sax que não pode
// entrar no dedo (a ponta do gancho), no espaço da mão.
const FLAT = { ease: JOINTS.map(() => 0), firm: JOINTS.map(() => 1), tilt: 0.25, side: 0.6, pull: 1 };

const about = (q, x, z, y) => {
  const r = v3(x, y, z);
  const angle = r.length();
  if (angle < 1e-9) return q.clone();
  return q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(r.divideScalar(angle), angle));
};

// Tudo no espaço da mão. `rest`: { p0, p1, p2, q0, q1, q2, core, radius }.
function forward(rest, x) {
  const { q0, q1, q2 } = rest;
  const w0 = about(q0, x[0], x[1], x[2]);
  const R0 = w0.clone().multiply(q0.clone().invert());
  const w1 = about(R0.clone().multiply(q1), x[3], x[4], x[5]);
  const R1 = w1.clone().multiply(q1.clone().invert());
  const w2 = about(R1.clone().multiply(q2), x[6], 0, 0);
  const p1 = rest.p1.clone().sub(rest.p0).applyQuaternion(R0).add(rest.p0);
  const p2 = rest.p2.clone().sub(rest.p1).applyQuaternion(R1).add(p1);
  const core = rest.core.clone().applyQuaternion(w2).add(p2);
  return { turns: [w0, w1, w2], p1, p2, core, axis: v3(0, 1, 0).applyQuaternion(w2), pad: v3(0, 0, 1).applyQuaternion(w2) };
}

// O miolo do dedo fica a um raio da superfície; a polpa pode encostar meio de
// lado (como no sax de verdade), mas nunca a unha.
function residuals(rest, x, target, normal, size, hold) {
  const f = forward(rest, x);
  const gap = f.core.clone().addScaledVector(normal, -rest.radius).sub(target).multiplyScalar(hold.pull / (0.012 * size));
  const facing = f.pad.angleTo(normal.clone().negate());
  const out = [
    gap.x, gap.y, gap.z,
    facing * 0.35, over(facing, hold.side) * 5,
    over(Math.abs(f.axis.dot(normal)), hold.tilt) * 4,
  ];
  if (hold.avoid) {
    const near = Math.min(toSegment(hold.avoid, f.p1, f.p2), toSegment(hold.avoid, f.p2, f.core));
    out.push(over(rest.radius * hold.girth, near) * hold.pull * 2 / (0.012 * size));
  }
  JOINTS.forEach(({ min, max, cost }, i) => out.push((x[i] - hold.ease[i]) * cost * hold.firm[i], (over(x[i], max) - over(min, x[i])) * 6));
  return out;
}

function toSegment(p, a, b) {
  const ab = b.clone().sub(a);
  const t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1);
  return ab.multiplyScalar(t).add(a).distanceTo(p);
}

const total = (r) => r.reduce((sum, v) => sum + v * v, 0);

// Levenberg-Marquardt a partir de `start` (a pose anterior: o dedo não pula).
function refine(rest, start, target, normal, size, hold, steps) {
  const N = start.length;
  let x = [...start];
  let r = residuals(rest, x, target, normal, size, hold);
  let c = total(r);
  let damping = 0.05;
  for (let step = 0; step < steps; step++) {
    const J = [];
    for (let j = 0; j < N; j++) {
      const moved = [...x];
      moved[j] += 1e-4;
      const rj = residuals(rest, moved, target, normal, size, hold);
      J.push(rj.map((v, i) => (v - r[i]) / 1e-4));
    }
    const A = J.map((a, i) => J.map((b, j) => a.reduce((s, v, k) => s + v * b[k], 0) + (i === j ? damping : 0)));
    const g = J.map((a) => -a.reduce((s, v, k) => s + v * r[k], 0));
    for (let i = 0; i < N; i++) {          // eliminação de Gauss (A é simétrica positiva)
      for (let k = i + 1; k < N; k++) {
        const m = A[k][i] / A[i][i];
        for (let j = i; j < N; j++) A[k][j] -= m * A[i][j];
        g[k] -= m * g[i];
      }
    }
    for (let i = N - 1; i >= 0; i--) {
      for (let j = i + 1; j < N; j++) g[i] -= A[i][j] * g[j];
      g[i] /= A[i][i];
    }
    const next = x.map((v, i) => v + THREE.MathUtils.clamp(g[i], -0.4, 0.4));
    const rn = residuals(rest, next, target, normal, size, hold);
    const cn = total(rn);
    if (cn < c) {
      const done = c - cn < 1e-5;
      x = next; r = rn; c = cn; damping = Math.max(damping * 0.4, 1e-4);
      if (done) break;
    } else {
      damping *= 5;
      if (damping > 1e4) break;
    }
  }
  return { x, cost: c };
}

// -> { x, cost, turns }. Sem pose anterior, tenta vários começos e fica com o melhor;
// com ela, nenhuma junta gira mais que `step` rad de uma vez.
export function solveThumb(rest, target, normal, size, previous = null, step = Infinity, hold = FLAT) {
  let best;
  if (previous) {
    best = refine(rest, previous, target, normal, size, hold, 4);
    const most = Math.max(...best.x.map((v, i) => Math.abs(v - previous[i])));
    if (most > step) best.x = best.x.map((v, i) => previous[i] + (v - previous[i]) * step / most);
  } else {
    for (const open of [-0.3, 0.3]) {
      for (const flex of [0, 0.5]) {
        const found = refine(rest, [0, open, 0, flex / 2, 0, 0, flex], target, normal, size, hold, 30);
        if (!best || found.cost < best.cost) best = found;
      }
    }
  }
  return { ...best, ...forward(rest, best.x) };
}
