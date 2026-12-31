// Toda montagem possível da bateria: nada se atravessa e a baqueta alcança cada peça.
import assert from 'node:assert/strict';
import { layoutOf, lean, axisOf, pieceFor, lettersOf, aimFor, COUNTS, SIZES } from '../src/drums/drum-layout.ts';
import { heightAt } from '../src/drums/drum-parts.ts';
import { spin, add, sub, dot } from '../src/drums/drum-geometry.ts';
import { solidsOf, inside, local as back } from '../src/drums/drum-path.ts';

const cloud = (s) => {
  const out = [];
  const heights = s.thin ? [null] : [s.low, s.low * 0.75, s.low * 0.5, s.low * 0.25, s.high];
  for (const h of heights) for (const k of s.thin ? [0.3, 0.6, 0.85, 1] : [0.5, 1]) for (let i = 0; i < 24; i++) { const a = (i * Math.PI) / 12; out.push(add(s.at, spin(s.r, [Math.sin(a) * s.R * k, h ?? heightAt(s.spec, s.R * k), Math.cos(a) * s.R * k]))); }
  return out;
};
const line = (a, b, n = 24) => Array.from({ length: n + 1 }, (_, i) => add(a, sub(b, a), i / n));

const options = COUNTS.reduce((list, { id, min, max }) => list.flatMap((o) => Array.from({ length: max - min + 1 }, (_, i) => ({ ...o, [id]: min + i }))), Object.keys(SIZES).map((size) => ({ size })));
const problems = new Map();
const note = (text, stage) => { if (!problems.has(text)) problems.set(text, []); problems.get(text).push(Object.values(stage).join(' ')); };
for (const stage of options) {
  const l = layoutOf(stage);
  const solids = solidsOf(l);
  const clouds = solids.map(cloud);
  solids.forEach((a, i) => solids.forEach((b, j) => { if (i !== j && clouds[i].some((p) => inside(b, p))) note(`${a.id} dentro de ${b.id}`, stage); }));
  for (const c of l.cymbals) {
    if (!c.base) continue;
    const elbow = [c.base[0], c.top, c.base[1]], tip = add(c.at, axisOf(c), -0.055);
    const rackY = l.rack && c.type === 'ataque' ? l.rack.y : 0.05;
    for (const s of solids) if (s.id !== c.id && [...line([c.base[0], rackY, c.base[1]], elbow), ...line(elbow, tip)].some((p) => inside(s, p, 0.004))) note(`estante de ${c.id} dentro de ${s.id}`, stage);
  }
  if (l.rack) for (const s of solids) for (const x of [-l.rack.x, l.rack.x]) if (line([x, 0.05, l.rack.z], [x, l.rack.y, l.rack.z]).some((p) => inside(s, p, 0.015))) note(`barra dentro de ${s.id}`, stage);
  for (const p of l.posts) for (const s of solids) if (!s.id.startsWith('bumbo') && line([p.x, p.from + 0.02, p.z], [p.x, p.y, p.z]).some((q) => inside(s, q, 0.01))) note(`coluna dos tons dentro de ${s.id}`, stage);
  // cada letra tem peça, e a baqueta cai em cima dela
  for (const letter of 'chafrkxpjtmegvlys') for (const side of ['L', 'R']) {
    const p = pieceFor(l, letter, side);
    assert.ok(p, `${letter} sem peça em ${JSON.stringify(stage)}`);
    if (letter === 'f') continue;
    const { target: aim, pitch } = aimFor(l, p, letter, side, heightAt), v = back(lean(p.tilt), sub(aim, p.at)), h = p.kind ? 0 : heightAt(p, Math.hypot(v[0], v[2]));
    assert.ok(Math.hypot(v[0], v[2]) <= p.R && Math.abs(v[1] - h) < 0.006, `${letter}: a baqueta não encosta em ${p.id}`);
    assert.ok(Math.abs(pitch) < 0.7, `${letter}: baqueta em pé demais (${pitch.toFixed(2)})`);
    assert.ok(dot([0, 1, 0], axisOf(p)) > 0.85, `${p.id} deitado demais`);
  }
  assert.ok(lettersOf(l).has('b') && lettersOf(l).size >= 9);
}
for (const [text, list] of problems) console.log(`${text}: ${list.length} montagens, por exemplo ${list[0]}`);
assert.equal(problems.size, 0, 'há peças atravessadas');
console.log(`montagens da bateria: ${options.length} sem nada atravessado`);
