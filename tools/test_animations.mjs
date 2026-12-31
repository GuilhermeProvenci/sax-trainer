// node tools/test_animations.mjs — cada nota tem clipe, chega na pose certa e volta ao repouso?
import { readFileSync } from 'node:fs';
import { FINGERINGS } from '../src/sax/fingering.ts';
import { displayToPitch } from '../src/core/notes.ts';
import { solveLinkage } from '../src/sax/sax-linkage.ts';

const b = readFileSync(new URL('../assets/sax-mechanism.glb', import.meta.url));
const n = b.readUInt32LE(12);
const g = JSON.parse(b.subarray(20, 20 + n));
const bin = b.subarray(28 + n);
let bad = 0;
const check = (ok, text) => { if (!ok) { bad++; console.log('FALHA', text); } };
check(b.readUInt32LE(8) === b.length && g.buffers[0].byteLength === bin.length, 'tamanho do GLB');

function read(i) {
  const a = g.accessors[i];
  const at = bin.byteOffset + g.bufferViews[a.bufferView].byteOffset;
  return new Float32Array(b.buffer.slice(at, at + a.count * (a.type === 'SCALAR' ? 4 : 16)));
}
// Ângulo do nó em torno do próprio eixo, no instante t.
function angleAt(channel, sampler, t) {
  const time = read(sampler.input);
  const q = read(sampler.output);
  let i = 0;
  while (i < time.length - 2 && time[i + 1] < t) i++;
  const f = Math.min(Math.max((t - time[i]) / (time[i + 1] - time[i]), 0), 1);
  const angle = (k) => {
    const axis = g.nodes[channel.target.node].extras.axis;
    return 2 * Math.atan2(axis.reduce((s, c, d) => s + c * q[4 * k + d], 0), q[4 * k + 3]);
  };
  return angle(i) + (angle(i + 1) - angle(i)) * f;
}
function checkPose(clip, t, keys, what) {
  const state = solveLinkage(new Set(keys));
  const channels = new Map(clip.channels.map((c) => [c.target.node, c]));
  g.nodes.forEach((node, i) => {
    if (!node.extras?.axis) return;
    const { assembly, rest, act } = node.extras;
    const c = channels.get(i);
    const angle = c ? angleAt(c, clip.samplers[c.sampler], t) : rest;
    check(Math.abs(angle - (rest + (act - rest) * state[assembly])) < 1e-3, `${clip.name} ${what}: ${assembly}`);
  });
}
const clips = new Map(g.animations.map((a) => [a.name, a]));
const notes = Object.entries(FINGERINGS);
const scale = clips.get('escala_cromatica');
notes.forEach(([label, keys], i) => {
  const clip = clips.get(`nota_${displayToPitch(label)}`);
  if (!clip) { check(false, `sem clipe: ${label}`); return; }
  checkPose(clip, 0, [], 'início');
  checkPose(clip, 0.8, keys, 'apertada');
  checkPose(clip, 1.5, [], 'fim');
  checkPose(scale, 0.1 + i * 0.6 + 0.5, keys, `escala/${label}`);
});
console.log(`${notes.length} notas, ${clips.size} clipes, ${bad} falha(s)`);
process.exit(bad ? 1 : 0);
