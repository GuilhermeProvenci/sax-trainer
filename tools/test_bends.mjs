// O bend: sobe no tempo pedido, seja a nota curta ou longa, e pN e qN já começam em cima.
// uso: node tools/test_bends.mjs
import assert from 'node:assert/strict';
import { BEND, pitchCurve, setBendTime } from '../src/audio/guitar-tones.ts';

const rise = (curve, seconds, size) => curve.findIndex((v) => v >= size * 0.95) / (curve.length - 1) * seconds;
for (const ms of [40, 80, 200]) {
  setBendTime(ms / 1000);
  for (const seconds of [0.6, 1.5, 4]) for (const fx of ['b2', 'b4', 'r2']) {
    const took = rise(pitchCurve([fx], seconds), seconds, Number(fx[1]) / 2) * 1000;
    assert.ok(took <= ms + 12 && took >= ms * 0.5, `${fx} de ${seconds} s em ${ms} ms: levou ${took.toFixed(0)}`);
  }
}
setBendTime(BEND);
const held = pitchCurve(['p2'], 1), down = pitchCurve(['q2'], 1);
assert.ok(held.every((v) => Math.abs(v - 1) < 1e-6), 'p2 fica em cima');
assert.ok(Math.abs(down[0] - 1) < 1e-6 && Math.abs(down.at(-1)) < 1e-6, 'q2 desce');
const short = pitchCurve(['b2'], 0.08);
assert.ok(Math.abs(short.at(-1) - 1) < 0.01, 'em nota muito curta ainda chega');
console.log('bends: no tempo pedido');
