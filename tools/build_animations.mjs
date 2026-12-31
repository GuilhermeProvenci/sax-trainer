// Grava em assets/sax-mechanism.glb um clipe por nota ("nota_C4", "nota_F#5"...)
// e "escala_cromatica" (todas em sequência). Chamado por build_mechanism.py;
// rode sozinho depois de mudar digitações, regras ou tempos:
//   node tools/build_animations.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { FINGERINGS } from '../src/sax/fingering.ts';
import { displayToPitch } from '../src/core/notes.ts';
import { solveLinkage } from '../src/sax/sax-linkage.ts';
import { KeyMotion } from '../src/sax/sax-motion.ts';

const FPS = 60;
export const NOTE = { press: 0.1, release: 1.1, end: 1.5 };   // segundos no clipe de uma nota
export const STEP = 0.6;                                       // duração de cada nota na escala
const FILE = new URL('../assets/sax-mechanism.glb', import.meta.url);

const file = readFileSync(FILE);
const jsonLength = file.readUInt32LE(12);
const gltf = JSON.parse(file.subarray(20, 20 + jsonLength));
let bin = file.subarray(28 + jsonLength);

// Refazer em cima de um arquivo já animado: descarta os clipes anteriores.
const base = gltf.asset.extras?.animationBase;
if (base) {
  bin = bin.subarray(0, base.bin);
  gltf.accessors.length = base.accessors;
  gltf.bufferViews.length = base.bufferViews;
}
gltf.asset.extras = { ...gltf.asset.extras, animationBase: { bin: bin.length, accessors: gltf.accessors.length, bufferViews: gltf.bufferViews.length } };
gltf.animations = [];

const chunks = [bin];
let size = bin.length;
function accessor(values, type) {
  const data = Buffer.from(new Float32Array(values).buffer);
  gltf.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: data.length });
  chunks.push(data);
  size += data.length;
  const width = type === 'SCALAR' ? 1 : 4;
  const entry = { bufferView: gltf.bufferViews.length - 1, componentType: 5126, count: values.length / width, type };
  if (type === 'SCALAR') Object.assign(entry, { min: [Math.fround(values[0])], max: [Math.fround(values.at(-1))] });
  gltf.accessors.push(entry);
  return gltf.accessors.length - 1;
}

const assemblies = gltf.nodes.flatMap((node, index) => (node.extras?.axis ? [{ index, ...node.extras }] : []));

// events: [[segundo, teclas], ...]
function addClip(name, events, end) {
  const motion = new KeyMotion();
  const times = [];
  const frames = [];
  let next = 0;
  for (let i = 0; i <= Math.round(end * FPS); i++) {
    if (i) motion.advance(1 / FPS);
    while (next < events.length && events[next][0] <= i / FPS + 1e-6) motion.setKeys(events[next++][1]);
    times.push(i / FPS);
    frames.push(solveLinkage((key) => motion.depth(key)));
  }
  const channels = [];
  const samplers = [];
  const last = frames.length - 1;
  for (const { index, assembly, axis, rest, act } of assemblies) {
    const v = frames.map((f) => f[assembly]);
    if (v.every((x) => x === 0)) continue;                     // parado: vale a pose de repouso do nó
    const keep = v.flatMap((x, i) => (i === 0 || i === last || x !== v[i - 1] || x !== v[i + 1] ? [i] : []));
    const rotation = keep.flatMap((i) => {
      const half = (rest + (act - rest) * v[i]) / 2;
      return [...axis.map((c) => c * Math.sin(half)), Math.cos(half)];
    });
    samplers.push({ input: accessor(keep.map((i) => times[i]), 'SCALAR'), output: accessor(rotation, 'VEC4'), interpolation: 'LINEAR' });
    channels.push({ sampler: samplers.length - 1, target: { node: index, path: 'rotation' } });
  }
  // glTF não aceita animação sem canais: C♯5 (tudo solto) fica parada, mas existe.
  if (!channels.length) {
    const node = gltf.nodes[assemblies[0].index];
    samplers.push({ input: accessor([0, end], 'SCALAR'), output: accessor([...node.rotation, ...node.rotation], 'VEC4'), interpolation: 'LINEAR' });
    channels.push({ sampler: 0, target: { node: assemblies[0].index, path: 'rotation' } });
  }
  gltf.animations.push({ name, channels, samplers });
}

const notes = Object.entries(FINGERINGS);
for (const [label, keys] of notes) addClip(`nota_${displayToPitch(label)}`, [[NOTE.press, keys], [NOTE.release, []]], NOTE.end);
addClip('escala_cromatica', [...notes.map(([, keys], i) => [NOTE.press + i * STEP, keys]), [NOTE.press + notes.length * STEP, []]], NOTE.press + notes.length * STEP + 0.4);

gltf.buffers[0].byteLength = size;
let json = Buffer.from(JSON.stringify(gltf));
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const header = Buffer.alloc(20);
header.write('glTF', 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(28 + json.length + size, 8);
header.writeUInt32LE(json.length, 12); header.write('JSON', 16);
const binHeader = Buffer.alloc(8);
binHeader.writeUInt32LE(size, 0); binHeader.write('BIN\0', 4, 'latin1');
writeFileSync(FILE, Buffer.concat([header, json, binHeader, ...chunks]));
console.log(`${gltf.animations.length} clipes gravados (${notes.length} notas + escala), +${((size - bin.length) / 1024).toFixed(0)} KB`);
