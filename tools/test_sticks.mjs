// A ponta da baqueta encosta na peça na hora do toque, e o movimento não dá saltos.
import { gripFor, poseAt, tipOf } from '../src/drums/sticks.ts';

const REACH = 0.3;
const shoulder = [0.1, 0.9, 0.9];
const pieces = { snare: [-0.45, 0.52, 0.45], hihat: [-0.7, 0.66, 0.4], floor: [0.34, 0.58, 0.45], crash: [0.55, 0.76, 0.22] };
const home = { pos: [0, 0.8, 0.6], yaw: Math.PI };
let fails = 0;
const check = (ok, text) => { if (!ok) { fails++; console.log('FALHOU:', text); } };

// semicolcheias, pausas e trocas de peça
const strikes = [['snare', 1, 1], ['snare', 1.14, 0.3], ['floor', 1.5, 0.75], ['crash', 1.9, 1], ['hihat', 2.2, 0.75], ['snare', 5, 0.75]]
  .map(([name, when, power]) => ({ name, when, power, grip: gripFor(pieces[name], shoulder, REACH) }));

let before = null;
let worst = 0;
for (let now = 0; now <= 7; now += 1 / 240) {
  const i = strikes.findIndex((s) => s.when > now);
  const next = i < 0 ? null : strikes[i];
  const last = strikes[(i < 0 ? strikes.length : i) - 1] ?? null;
  const pose = poseAt(now, last, next, home);
  const tip = tipOf(pose, REACH);
  check(tip.every(Number.isFinite), `posição inválida em ${now.toFixed(3)}`);
  if (before) worst = Math.max(worst, Math.hypot(...tip.map((v, k) => v - before[k])));
  before = tip;
}
// 240 quadros por segundo: 4 cm por quadro já são quase 10 m/s na ponta
check(worst < 0.045, `salto de ${(worst * 100).toFixed(1)} cm num quadro`);

strikes.forEach((s, i) => {
  const at = (now, last, next) => tipOf(poseAt(now, last, next, home), REACH);
  const hit = at(s.when, strikes[i - 1] ?? null, s);
  const off = Math.hypot(...hit.map((v, k) => v - pieces[s.name][k]));
  check(off < 0.002, `${s.name} em ${s.when}: ponta a ${(off * 100).toFixed(1)} cm`);
  const early = at(s.when - 0.04, strikes[i - 1] ?? null, s);
  check(early[1] > pieces[s.name][1] + 0.015, `${s.name} em ${s.when}: não vem de cima`);
});

console.log(`baquetas: ${fails} falha(s)`);
process.exit(fails ? 1 : 0);
