// Pés, chimbal, pratos e peles da bateria 3D: batem na hora do som e não dão saltos.
import assert from 'node:assert/strict';
import { Swing, SWINGS, skinAt, bassAt, withSkin, BASS, kickAt, KICK, splitFeet, hatAt, withFootHat, Queue } from '../src/drums/drum-motion.ts';

// batedor: na pele na hora exata, recuado antes, sem salto, também em semicolcheias rápidas
for (const kicks of [[1, 1.14, 1.9, 3], [1, 1.09, 1.18, 1.27, 1.36], [0.5, 2.5]]) {
  let was = null, now = 0;
  const q = new Queue();
  for (const when of kicks) q.add({ when });
  for (; now <= 4; now += 1 / 240) {
    const [last, next] = q.at(now), back = kickAt(now, last?.when, next?.when);
    assert.ok(Number.isFinite(back) && back >= -1e-6 && back <= KICK.wind + 1e-6, `batedor em ${back} aos ${now.toFixed(3)}`);
    if (was != null) assert.ok(Math.abs(back - was) < 0.16, `salto de ${(back - was).toFixed(2)} rad aos ${now.toFixed(3)}`);
    was = back;
  }
  kicks.forEach((t, i) => {
    assert.ok(kickAt(t - 1e-4, kicks[i - 1], t) < 0.02, `batedor longe da pele em ${t}`);
    const gap = Math.min(0.09, t - (kicks[i - 1] ?? -1));
    assert.ok(kickAt(t - gap * 0.45, kicks[i - 1], t) > 0.12, `batedor não recuou antes de ${t}`);
  });
}

// pés: semínimas só com o direito; semicolcheias rápidas alternam a partir do direito
const bass = (...times) => times.map((t) => ({ t, piece: 'b' }));
const feet = (notes, beat, two) => splitFeet(notes, beat, two).map((n) => n.foot ?? '-').join('');
assert.equal(feet(bass(0, 1, 2, 3), 0.5), 'RRRR');
assert.equal(feet(bass(0, 0.25, 0.5, 0.75, 1), 60 / 165), 'RLRLR');
assert.equal(feet(bass(0, 0.25, 0.5, 0.75), 60 / 60), 'RRRR');
assert.equal(feet(bass(0, 0.25, 0.5), 60 / 165, false), 'RRR');
assert.equal(feet([...bass(0), { t: 0.25, piece: 'f' }, ...bass(0.25)], 60 / 165), 'R-R', 'o pé esquerdo está no chimbal');

// chimbal: fechado no 'h' e no 'f', aberto no 'a', subindo antes do toque de pé
const events = [{ when: 1, piece: 'h' }, { when: 1.5, piece: 'a', until: 2 }, { when: 2, piece: 'h' }, { when: 3, piece: 'f' }, { when: 3.5, piece: 'f' }, { when: 4, piece: 'a', until: 4.4 }];
const q = new Queue();
events.forEach((e) => q.add(e));
let was = 0, lifted = 0;
for (let now = 0; now < 6; now += 1 / 240) {
  const open = hatAt(now, ...q.at(now));
  assert.ok(open >= -1e-6 && open <= 1 + 1e-6, `chimbal em ${open}`);
  assert.ok(Math.abs(open - was) < 0.2, `salto no chimbal aos ${now.toFixed(3)}`);
  if (now > 2.7 && now < 3) lifted = Math.max(lifted, open);
  was = open;
}
assert.equal(was, 0);
assert.ok(lifted > 0.5, 'o pé não levantou antes de bater');
events.forEach((e, i) => {
  const open = hatAt(e.when - 1e-4, events[i - 1] ?? null, e);
  assert.ok(e.piece === 'a' ? open > 0.98 : open < 0.03, `${e.piece} em ${e.when}: abertura ${open.toFixed(2)}`);
});

// marcar 2 e 4 só onde o chimbal está livre
const groove = [{ start: 0, hit: 'r' }, { start: 1, hit: 'h' }, { start: 2, hit: 'r' }];
assert.deepEqual(withFootHat(groove, 'contra', 4).filter((n) => n.hit === 'f').map((n) => n.start), [3]);
assert.equal(withFootHat(groove, 'nao', 4), groove);

// pratos: balançam, param e nunca passam do limite, nem com uma metralhadora de batidas
for (const [name, spec] of Object.entries(SWINGS)) {
  const s = new Swing(spec);
  s.hit(0, 1, 1);
  let top = 0;
  for (let t = 0; t < 1; t += 1 / 60) { s.step(1 / 60); top = Math.max(top, Math.hypot(s.x, s.z)); }
  assert.ok(top > spec.size * 0.5 && top < spec.size * 1.3, `${name}: balançou ${top.toFixed(3)} rad`);
  for (let k = 0; k < 40; k++) { s.hit(0.3, 1, 1); for (let i = 0; i < 6; i++) s.step(1 / 60); assert.ok(Math.hypot(s.x, s.z) <= s.limit + 1e-9, `${name} passou do limite`); }
  for (let t = 0; t < 14; t += 1 / 30) s.step(1 / 30);
  assert.ok(Math.hypot(s.x, s.z) < 0.004, `${name} não parou`);
}
const s = new Swing(SWINGS.ataque);
s.hit(0, 1, 1); s.step(0.02);
assert.ok(s.x > 0, 'a borda batida tem de descer');
assert.ok(skinAt(0, 1) === 1 && Math.abs(skinAt(0.5, 1)) < 0.01);

// bumbo: a pele parte do plano na hora do som, chega ao fundo logo, volta passando do plano e para
let most = 0, when = 0, least = 0;
for (let t = 0; t < 0.7; t += 0.001) { const k = bassAt(t, 1); if (k > most) { most = k; when = t; } least = Math.min(least, k); }
assert.ok(bassAt(0, 1) === 0 && Math.abs(most - 1) < 0.001 && when < 0.03 && least < -0.3 && Math.abs(bassAt(0.6, 1)) < 0.01, `pele do bumbo: ${most} aos ${when}, ${least}`);
assert.ok(bassAt(0, 1, -0.5) === -0.5 && Math.abs(bassAt(0.1, 1, -0.5) - bassAt(0.1, 1)) < 0.01, 'a batida nova parte de onde a pele estava');
// e o batedor nunca a atravessa, nem quando ela vem para fora
for (let push = -BASS.depth; push <= BASS.depth; push += 0.001) for (let back = 0; back <= 1; back += 0.01) assert.ok(withSkin(back, push / 0.16) >= -push / 0.16 - 1e-9, `batedor dentro da pele: ${back} ${push}`);
console.log('movimento da bateria: ok');
