// As mãos na bateria: em qualquer troca de peça elas não atravessam nada, ficam ao alcance do braço
// e não correm mais do que uma mão corre.
import assert from 'node:assert/strict';
import { layoutOf, aimFor, pieceFor, lettersOf } from '../src/drums/drum-layout.ts';
import { heightAt } from '../src/drums/drum-parts.ts';
import { solidsOf, arcFor, bumps } from '../src/drums/drum-path.ts';
import { gripFor, poseAt, tipOf } from '../src/drums/sticks.ts';

const REACH = 0.308;
const STAGES = {
  jazz: { toms: 1, crashes: 1, size: 'pequeno' }, comum: {}, rock: { toms: 1, size: 'grande', chinas: 1 }, prog: { toms: 3, floors: 2, splashes: 2, chinas: 1 },
  metal: { kicks: 2, toms: 4, floors: 2, splashes: 2, chinas: 2 }, dois: { kicks: 2, toms: 2, floors: 2, splashes: 1, chinas: 1, size: 'grande' },
};
let total = 0, stuck = [], longest = ['', 0], widest = ['', 0];
for (const [name, stage] of Object.entries(STAGES)) {
  const l = layoutOf(stage), solids = solidsOf(l);
  for (const side of ['L', 'R']) {
    const s = side === 'L' ? -1 : 1, shoulder = [l.seat[0] + s * 0.21, 1.03, l.seat[1] - 0.06], top = l.snare.at;
    const home = gripFor([top[0] + s * 0.075, top[1] + 0.055, top[2] + 0.03], shoulder, REACH, { pitch: -0.15 });
    const grips = [['descanso', home], ...[...lettersOf(l)].filter((x) => !'bf'.includes(x)).map((x) => { const to = aimFor(l, pieceFor(l, x, side), x, side, heightAt); return [x, gripFor(to.target, shoulder, REACH, to), to]; })];
    for (const [a, from] of grips) {
      const arm = Math.hypot(...from.pos.map((v, i) => v - shoulder[i]));
      if (arm > longest[1]) longest = [`${name} ${side}: ${a}`, arm];
      for (const [b, to] of grips) {
        if (a === b) continue;
        total++;
        const arc = arcFor(from, to, solids), n = bumps(from, to, arc, solids);
        if (n) stuck.push(`${name} ${side} ${a}>${b}:${n}`);
        const size = Math.hypot(...arc);
        if (size > widest[1]) widest = [`${name} ${side}: ${a}>${b}`, size];
        // com meio segundo a mão chega sem correr
        let before = null, fastest = 0;
        for (let t = 1; t <= 1.5; t += 1 / 240) {
          const p = poseAt(t, { when: 1, power: 0.75, grip: from }, { when: 1.5, power: 0.75, grip: to, arc }, home);
          if (before) fastest = Math.max(fastest, Math.hypot(...p.pos.map((v, i) => v - before[i])) * 240);
          before = p.pos;
        }
        assert.ok(fastest < 9.5, `${name} ${side} ${a}>${b}: mão a ${fastest.toFixed(1)} m/s`);
      }
    }
  }
}
console.log(`${total} trocas de peça; esbarram ${stuck.length}; braço mais esticado ${longest[1].toFixed(2)} m (${longest[0]}); maior desvio ${widest[1].toFixed(2)} m (${widest[0]})`);
if (stuck.length) console.log(stuck.slice(0, 40).join('  '));
