// node tools/test_film_kit.mjs — as câmeras do vídeo da bateria em várias montagens e a pauta dela em tira e em página.
import assert from 'node:assert/strict';
import { layoutOf } from '../src/drums/drum-layout.ts';
import { KIT, onStage, kitCameras, duoCameras, KIT_CAMERAS, DUO_CAMERAS } from '../src/video/film-kit.ts';
import { drumRows, shotAt } from '../src/video/video.ts';

const near = (a, b) => a.every((n, i) => Math.abs(n - b[i]) < 1e-9);
assert.ok(near(onStage([0, 0, 0]), KIT.at) && near(onStage([1, 2, 3]), [KIT.at[0] - 1, KIT.at[1] + 2, KIT.at[2] - 3]), 'a bateria de frente para a plateia');

const bars = Array.from({ length: 40 }, (_, i) => ({ bar: i, t: i * 4 }));
let shots = 0;
for (const kicks of [1, 2]) for (const toms of [0, 1, 2, 3, 4]) for (const floors of [1, 2]) for (const size of ['pequeno', 'medio', 'grande']) {
  const layout = layoutOf({ kicks, toms, floors, size, crashes: 1 + (toms > 1), splashes: toms % 3, chinas: kicks - 1 });
  const kit = kitCameras(layout), duo = duoCameras(layout, { hands: { shots: [{ a: { at: [0, 0, 0], az: 0, el: 0, dist: 300 } }] }, calm: { shots: null } });
  for (const id of Object.keys(KIT_CAMERAS)) assert.ok(kit[id], `falta a câmera ${id}`);
  for (const id of Object.keys(DUO_CAMERAS)) assert.ok(duo[id], `falta a câmera ${id}`);
  for (const camera of [kit.cinema, kit.calm, kit.seat, kit.feet, duo.cinema, duo.stage, duo.split.split[1]]) for (let t = 0; t < 160; t += 5) {
    const { a, b = a, u } = shotAt({ bars, from: 0, to: 160 }, camera, t, 0.5);
    assert.ok(u >= 0 && u <= 1);
    for (const s of [a, { ...a, ...b }]) {
      assert.ok([...s.at, s.az, s.el, s.dist].every(Number.isFinite), 'plano incompleto');
      if (s.meters) assert.ok(s.at[1] + s.dist * Math.sin((s.el * Math.PI) / 180) > KIT.at[1] + 0.1, 'câmera embaixo do chão');
    }
    shots++;
  }
}

const bar = (beats, ...hits) => ({ beats, hits: hits.map(([at, piece]) => ({ at, piece, loud: 0.75 })) });
const list = [bar(4, [0, 'b'], [0, 'h'], [1, 'c'], [2.5, 'b']), bar(4), bar(3, [0.5, 'h'], [1, 'c']), bar(4, [0, 'p'], [3.75, 'c']), bar(4, [0, 'b'])];
const from = [0, 4, 8, 11, 15];
const drum = { bars: list, meter: '4/4', sections: [{ bar: 2, label: 'Refrão & fim' }], time: (n, at) => from[n] + at };
for (const [first, last] of [[0, 4], [1, 3], [2, 2]]) for (const how of [{ tape: true, lineWidth: 1500 }, { lineWidth: 820 }, { lineWidth: 410 }]) {
  const { rows, moments, width, tall } = drumRows(drum, first, last, how);
  assert.equal(rows.length, Math.ceil((last - first + 1) / (how.lineWidth === 410 ? 1 : 2)));
  assert.equal(moments[0].t, from[first], 'o destaque começa no começo do trecho');
  for (let i = 1; i < moments.length; i++) assert.ok(moments[i].t > moments[i - 1].t && (moments[i].row > moments[i - 1].row || moments[i].x > moments[i - 1].x), 'o destaque anda para a frente');
  assert.ok(moments.every((m) => m.x > 0 && m.x < width) && tall === 160);
  assert.ok(new Set(moments.map((m) => m.t)).has(from[Math.min(1, last)]) || first > 1, 'compasso vazio também marca');
  if (how.tape) rows.forEach((r, i) => assert.ok(Math.abs(r.x - rows.slice(0, i).reduce((sum, p) => sum + p.w, 0)) < 1e-9, 'a tira não tem emenda'));
  assert.ok(rows.every((r) => r.markup.includes('class="system"')));
}
console.log(`vídeo da bateria: ok, ${shots} quadros`);
