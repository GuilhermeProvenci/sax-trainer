// A partitura recolhida anda devagar para o lado atrás do marcador, só para a frente, e para quando manda parar.
// uso: node tools/test_drift.mjs
import assert from 'node:assert/strict';
import { drift, hold, rest } from '../src/ui/drift.ts';

let frames = [], clock = 0;
globalThis.window = { matchMedia: () => ({ matches: false }) };
performance.now = () => clock;
globalThis.requestAnimationFrame = (run) => frames.push(run);
globalThis.cancelAnimationFrame = () => { frames = []; };
const el = { scrollLeft: 0, addEventListener() {}, getBoundingClientRect: () => ({ left: 0, width: 1000 }) };
// marcador a 120 px por segundo, uma nota a cada 0,3 s
let most = 0, worst = 0; const step = 16;
const play = (from, to) => { for (clock = from; clock < to; clock += step) {
  if (Math.floor(clock / 300) !== Math.floor((clock - step) / 300)) drift(el, 350 + clock / 1000 * 120 - el.scrollLeft);
  const before = el.scrollLeft, now = frames; frames = []; for (const run of now) run(clock);
  most = Math.max(most, el.scrollLeft - before); assert.ok(el.scrollLeft >= before, 'nunca volta');
  worst = Math.max(worst, 350 + clock / 1000 * 120 - el.scrollLeft);
} };
play(0, 20000);
assert.ok(most < 5, `sem saltos: no máximo ${most.toFixed(1)} px por quadro`);
assert.ok(worst < 700, `o marcador não chega à borda (${worst.toFixed(0)} de 1000)`);
const at = el.scrollLeft; hold(el, 400); play(20000, 20300);
assert.equal(el.scrollLeft, at, 'depois do salto, espera');
rest(el); play(20304, 20310);
assert.ok(frames.length <= 1);
console.log('folha recolhida: desliza sem saltos');
