// A guitarra sem tela: acordes com as notas certas, mão que alcança sem dedo dentro de dedo nem punho torcido, e
// os modelos no mesmo braço. node tools/test_guitar.mjs   (tools/mao-da-guitarra.json: medidas da mão esquerda)
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { CHORDS, STANDARD, chordShapes, fingerings } from '../src/guitar/fretboard.ts';
import { createNeck, elbowOf, solveGrip, wristOf } from '../src/guitar/guitar-grip.ts';
import { FINGER, THUMB, clearances, finger, len, sub, thumb, turn } from '../src/hands/hand-solve.ts';
import { MODELS, modelFor } from '../src/guitar/guitar-models.ts';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const { hand, body } = read('./mao-da-guitarra.json'), base = read('../assets/guitarras/braco.json'), neck = createNeck(base);

for (const id of Object.keys(MODELS)) {
  for (const end of ['glb', 'json', 'webp']) assert.ok(existsSync(new URL(`../assets/guitarras/${id}.${end}`, import.meta.url)), `${id}.${end}`);
  const data = read(`../assets/guitarras/${id}.json`);
  assert.deepEqual(data.neck, base.neck, `${id}: o braço tem de ser o mesmo`);
  data.strings.forEach((s, i) => { assert.deepEqual(s.nut, base.strings[i].nut); assert.deepEqual(s.bridge, base.strings[i].bridge); });
}
assert.equal(modelFor({ sound: 'guitarra-limpa', voice: 'violao-2', title: 'Violão 2' }), 'violao');
assert.equal(modelFor({ sound: 'guitarra-metal', voice: 'solo-1' }), 'metal');
assert.equal(modelFor({ chords: true }), 'classica');

let shapes = 0, tightest = 1, farthest = 0, folded = 0;
for (const kind of Object.keys(CHORDS)) for (let root = 0; root < 12; root++) for (const { frets } of chordShapes(root, kind)) {
  const heard = new Set(frets.flatMap((f, s) => (f == null ? [] : [(STANDARD[s] + f) % 12]))), right = CHORDS[kind].steps.map((n) => (root + n) % 12);
  assert.ok([...heard].every((n) => right.includes(n)), `${root}${kind} ${frets}: nota fora do acorde`);
  if (shapes++ % 3) continue;                     // uma forma em cada três basta para a mão
  const grip = fingerings(new Map(frets.flatMap((f, s) => (f == null ? [] : [[s, f]]))))[0], { x, miss } = solveGrip(hand, neck, body, grip), poses = {}, name = `${root}${kind} ${frets}`;
  for (let n = 1; n <= 4; n++) { const i = FINGER(n); poses[n] = finger(hand.fingers[n], x[i], x[i + 1], x[i + 2], x[i + 3]).p; }
  clearances(hand, poses, thumb(hand.thumb, x, THUMB).p, (gap, a, b) => { tightest = Math.min(tightest, gap); assert.ok(gap > -0.0006, `${name}: dedo ${a} dentro do ${b}, ${(gap * 1000).toFixed(1)} mm`); });
  farthest = Math.max(farthest, ...Object.values(miss));
  assert.ok(Math.max(0, ...Object.values(miss)) < 0.003, `${name}: polpa longe da corda`);
  const { pos, q } = wristOf(x);
  assert.ok(pos[2] < -0.02 && turn(q, [0, 1, 0])[2] > 0.6, `${name}: a mão tem de vir por trás do braço`);
  const elbow = elbowOf(body.shoulder, pos, hand.upper, hand.fore, body.pole), a = sub(body.shoulder, elbow), b = sub(pos, elbow);
  const fold = 180 - Math.acos(a.reduce((t, v, i) => t + v * b[i], 0) / len(a) / len(b)) * 180 / Math.PI;
  folded = Math.max(folded, fold);
  assert.ok(fold > 30 && fold < 112, `${name}: cotovelo dobrado ${fold.toFixed(0)} graus`);
}
console.log(`guitarra: ${shapes} formas de acorde, menor folga entre dedos ${(tightest * 1000).toFixed(1)} mm, polpa mais longe ${(farthest * 1000).toFixed(1)} mm, cotovelo até ${folded.toFixed(0)} graus, ${Object.keys(MODELS).length} modelos`);
