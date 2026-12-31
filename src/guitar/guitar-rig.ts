// A guitarra em cena: o modelo, as seis cordas, a palheta e as duas mãos. Recebe uma parte já digitada
// (fretboard.ts) e, a cada quadro, a hora da música; o resto sai dela.
import type { Vec3, Quat } from '../core/types.ts';
import * as THREE from 'three';
import { GuitarHands } from './guitar-hands.ts';
import { createNeck, solvePick, pickWrist, wristOf, PICK } from './guitar-grip.ts';
import { FINGER, THUMB, SIZE, finger, thumb, solve, clearances, add, sub, mul, conj, turn, fromVector } from '../hands/hand-solve.ts';
import { SCALE, pressAt, fretAt } from './fretboard.ts';
import { createTimeline, gripAt, pickAt, sample, lastBefore } from './guitar-motion.ts';

const TILT = 0.42, LEAN = -0.16;       // o braço sobe; o tampo olha um pouco para cima
const HIP = [-0.11, 1.06, 0.17];       // onde fica a ponte, no corpo de quem toca (m; os pés em y = 0)
// o ombro esquerdo fica atrás o bastante para o cotovelo dobrar perto de 90 graus, e não se fechar
const SHOULDER = { L: [0.24, 1.42, -0.22], R: [-0.19, 1.4, -0.02] };
const POLE = { L: [0.35, -1, -0.3], R: [-1, -0.3, 0.4] };
const SEGMENTS = 44, SIDES = 6;
const PER_SEMITONE = 0.0048;           // quanto a corda anda de lado por semitom de bend
const SEEN = [17, 19.5, 22, 24.5, 27, 29.5];     // Hz: o balanço que o olho pega; o de verdade é um borrão
const RING = [2.6, 2.3, 2, 1.6, 1.3, 1.1];       // s até a corda quase parar

export function guitarSpace() {
  const m = new THREE.Matrix4().makeRotationX(LEAN).multiply(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(Math.sin(TILT), -Math.cos(TILT), 0), new THREE.Vector3(Math.cos(TILT), Math.sin(TILT), 0), new THREE.Vector3(0, 0, 1)));
  return m.setPosition(new THREE.Vector3(...HIP).sub(new THREE.Vector3(0, -SCALE, 0).applyMatrix4(m)));
}
export function bodyOf(space, side) {
  const inverse = space.clone().invert(), turned = new THREE.Matrix4().extractRotation(inverse);
  return { shoulder: new THREE.Vector3(...SHOULDER[side]).applyMatrix4(inverse).toArray(), pole: new THREE.Vector3(...POLE[side]).applyMatrix4(turned).normalize().toArray() };
}
export const gripKey = (g) => (g.fingers.length ? g.fingers.map((f) => `${f.finger}${f.fret}:${f.strings.join('')}`).join(' ') : `solta ${Math.round((g.home ?? pressAt(3)) * 25)}`);

// ask(fila): pede as poses que faltam; elas voltam por rig.learn(key, pose).
export function createGuitarRig({ guitar, data, arms, ask }) {
  const group = new THREE.Group(), space = guitarSpace(), neck = createNeck(data);
  const inside = new THREE.Group();              // tudo que mora no espaço da guitarra
  inside.matrixAutoUpdate = false;
  inside.matrix.copy(space);
  let body = guitar;
  inside.add(body);
  const arms3d = new THREE.Group();
  group.add(inside, arms3d);
  const hands = new GuitarHands(arms3d);
  for (const side of ['L', 'R']) { arms3d.add(arms[side]); hands.register(side, arms[side]); }
  const left = hands.solid.get('L'), right = hands.solid.get('R'), bodies = { L: bodyOf(space, 'L'), R: bodyOf(space, 'R') };

  // ---------------------------------------------------------------- cordas
  const steel = new THREE.MeshStandardMaterial({ color: 0xd9d6cc, metalness: 0.95, roughness: 0.28 });
  const wound = new THREE.MeshStandardMaterial({ color: 0xb9b3a6, metalness: 0.9, roughness: 0.42 });
  const strings = data.strings.map((spec, s) => {
    const geometry = new THREE.BufferGeometry(), rows = SEGMENTS + 3;
    const position = new THREE.BufferAttribute(new Float32Array(rows * SIDES * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const normal = new THREE.BufferAttribute(new Float32Array(rows * SIDES * 3), 3), index = [];
    for (let r = 0; r < rows; r++) for (let k = 0; k < SIDES; k++) {
      const a = (k / SIDES) * Math.PI * 2;
      normal.setXYZ(r * SIDES + k, Math.cos(a), 0, Math.sin(a));
      if (r < rows - 1) { const n = (k + 1) % SIDES, i = r * SIDES; index.push(i + k, i + n, i + SIDES + n, i + k, i + SIDES + n, i + SIDES + k); }
    }
    geometry.setAttribute('position', position).setAttribute('normal', normal);
    geometry.setIndex(index);
    const mesh = new THREE.Mesh(geometry, s < 3 ? wound : steel);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.userData.string = s;
    inside.add(mesh);
    return { spec, mesh, position, radius: spec.radius / 2, fret: 0, shift: 0, still: null };
  });
  // corda s: apertada em `y` (0: solta), empurrada `shift` para o lado, balançando `swing`
  function drawString(s, y, shift, swing) {
    const row = strings[s], { nut, bridge, tail, post } = row.spec, r = row.radius;
    const key = `${y.toFixed(5)} ${shift.toFixed(5)} ${swing.toFixed(6)}`;
    if (row.still === key) return;
    row.still = key;
    const base = neck.stringX(s, y), stop = y ? [base + shift, y, 0.0004 + r] : [nut[0], 0, nut[2] + r];
    const put = (i, x, py, z) => { for (let k = 0; k < SIDES; k++) { const a = (k / SIDES) * Math.PI * 2; row.position.setXYZ(i * SIDES + k, x + Math.cos(a) * r, py, z + Math.sin(a) * r); } };
    put(0, ...tail as Vec3);
    for (let i = 0; i <= SEGMENTS; i++) {
      const t = i / SEGMENTS, away = Math.sin(Math.PI * t) * swing;
      put(i + 1, bridge[0] + (stop[0] - bridge[0]) * t + away, bridge[1] + (stop[1] - bridge[1]) * t, bridge[2] + r + (stop[2] - bridge[2] - r) * t + away * 0.25);
    }
    if (y) { put(SEGMENTS + 2, nut[0], 0, nut[2] + r); row.head = true; } else put(SEGMENTS + 2, ...post as Vec3);
    row.position.needsUpdate = true;
  }
  // do capotraste à tarraxa, parado
  const headOf = (spec, s) => {
    const a = new THREE.Vector3(...spec.nut), b = new THREE.Vector3(...spec.post), long = a.distanceTo(b);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(spec.radius / 2, spec.radius / 2, long, 6), s < 3 ? wound : steel);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.position.z += spec.radius / 2;
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(spec.postRadius + spec.radius * 0.5, spec.postRadius + spec.radius * 0.5, spec.radius * 3.4, 14), s < 3 ? wound : steel);
    coil.position.copy(b);
    coil.rotation.x = Math.PI / 2;
    inside.add(mesh, coil);
    return [mesh, coil];
  };
  let heads = data.strings.map(headOf);
  // outra guitarra no mesmo braço: muda o corpo, onde a corda termina e a tarraxa em que ela se enrola
  function dress(next, strings_) {
    inside.remove(body);
    body = next;
    inside.add(body);
    for (const mesh of heads.flat()) { inside.remove(mesh); mesh.geometry.dispose(); }
    heads = strings_.map(headOf);
    strings_.forEach((spec, s) => { strings[s].spec = spec; strings[s].still = null; });
  }

  // ---------------------------------------------------------------- palheta
  const pick = (() => {
    const shape = new THREE.Shape();               // a ponta em (0, 0), o corpo para cima
    shape.moveTo(0, 0);
    shape.bezierCurveTo(0.0025, 0.0005, 0.0095, 0.0155, 0.0118, 0.0215);
    shape.bezierCurveTo(0.0128, 0.0268, 0.006, 0.029, 0, 0.029);
    shape.bezierCurveTo(-0.006, 0.029, -0.0128, 0.0268, -0.0118, 0.0215);
    shape.bezierCurveTo(-0.0095, 0.0155, -0.0025, 0.0005, 0, 0);
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.0008, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.0004);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial({ color: 0x8c1f2c, roughness: 0.3, clearcoat: 0.6 }));
    const up = new THREE.Vector3(...PICK.up), across = new THREE.Vector3(0, 1, 0).addScaledVector(up, -PICK.up[1]).normalize();
    mesh.userData.rest = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(across, up, new THREE.Vector3().crossVectors(across, up)));
    mesh.castShadow = true;
    inside.add(mesh);
    return mesh;
  })();
  const held = solvePick(right, bodies.R), grasp = pickWrist(held.x);

  function drawPick({ string, lift, muted }) {
    const y = PICK.tip[1] - muted * 0.055, low = Math.max(0, Math.min(5, Math.floor(string)));
    const step = neck.stringX(Math.min(5, low + 1), y) - neck.stringX(low, y) || 0.0102;
    const x = neck.stringX(low, y) + (string - low) * step;
    // o antebraço leva a mão; o punho faz o resto, girando
    const spin = -x * 4.2, z = PICK.tip[2] + lift * 0.012;
    const r = fromVector(0, 0, spin), tip = [x, y, z];
    const wrist = { pos: add(tip, turn(r, sub(grasp.pos, PICK.tip))), q: mul(r, grasp.q) };
    wrist.pos[2] -= muted * 0.004;
    pick.position.set(...tip as Vec3);
    pick.quaternion.set(...r as Quat).multiply(pick.userData.rest);
    hands.pose('R', held.x, wrist, bodies.R, space);
    return wrist;
  }

  // ---------------------------------------------------------------- mão esquerda
  const poses = new Map();                         // chave da posição -> { x, cost, miss }
  let part = null, times = null, shown = null;
  const REST = { fingers: [], home: pressAt(4) };

  // A última junta conferida: a polpa vai exatamente a `spot`, com o punho onde estiver.
  function touch(x, n, wrist, spot, steps = 5) {
    const f = left.fingers[n], i = FINGER(n), local = turn(conj(wrist.q), sub(spot, wrist.pos)), from = [x[i], x[i + 1], x[i + 2], x[i + 3]];
    const found = solve((v) => {
      const tip = finger(f, v[0], v[1], v[2], v[3]).p[3];
      return [(tip[0] - local[0]) * 900, (tip[1] - local[1]) * 900, (tip[2] - local[2]) * 900, (v[0] - from[0]) * 0.25, (v[1] - from[1]) * 0.25, (v[2] - from[2]) * 0.25, (v[3] - from[3]) * 0.4];
    }, from, { steps });
    x.set(found.x, i);
  }
  const tipAt = (x, n, wrist) => { const i = FINGER(n); return add(wrist.pos, turn(wrist.q, finger(left.fingers[n], x[i], x[i + 1], x[i + 2], x[i + 3]).p[3])); };
  // Entre uma posição e outra, e com a corda empurrada, os dedos também não se atravessam: quem está livre abre
  // caminho, e quem aperta não sai do lugar.
  const CLEAR = 0.0002, over = (v, limit) => (v > limit ? v - limit : 0);
  const give = new Float64Array(16);           // o quanto os dedos já cederam: some aos poucos, nunca de um quadro para o outro
  let gaveAt = 0;
  function separate(x, holding, wrist, now) {
    const pose = (v, n) => { const i = (n - 1) * 4; return finger(left.fingers[n], v[i], v[i + 1], v[i + 2], v[i + 3]).p; };
    const own = thumb(left.thumb, x, THUMB).p, from = Array.from<number>(x.subarray(FINGER(1), THUMB)), held = new Set<number>(holding), poses = {};
    const passed = now - gaveAt, keep = passed >= 0 && passed < 0.2 ? Math.exp(-passed / 0.05) : 0;
    gaveAt = now;
    let bent = 0;                            // quem aperta também se desfaz devagar, sem a polpa sair da corda
    for (let i = 0; i < 16; i++) { give[i] *= keep; if (held.has((i >> 2) + 1)) bent = Math.max(bent, Math.abs(give[i])); }
    const start = from.map((v, i) => v + give[i]);
    // e nenhum dedo solto passa por dentro do braço da guitarra
    const under = (p) => over(0.0085, neck.gap(add(wrist.pos, turn(wrist.q, p))));
    let worst = 1, deep = 0;
    for (let n = 1; n <= 4; n++) { poses[n] = pose(start, n); if (!held.has(n)) for (let k = 1; k < 4; k++) deep = Math.max(deep, under(poses[n][k])); }
    clearances(left, poses, own, (gap) => { worst = Math.min(worst, gap); });
    if (worst < 0 || deep > 0.0002 || bent > 0.004) {
      const tips = [...held].map((n) => [n, pose(from, n)[3]]);
      const { x: found } = solve((v) => {
        const out = [], at = {};
        for (let n = 1; n <= 4; n++) { at[n] = pose(v, n); for (let k = 1; k < 4; k++) out.push(held.has(n) ? 0 : under(at[n][k]) * 500); }
        clearances(left, at, own, (gap) => out.push(over(CLEAR + 0.0002, gap) * 900));
        for (let i = 0; i < 16; i++) out.push((v[i] - from[i]) * 0.22, (v[i] - start[i]) * 0.3);
        for (const [n, tip] of tips) for (let k = 0; k < 3; k++) out.push((at[n][3][k] - tip[k]) * 900);
        return out;
      }, start, { steps: 6, done: 1e-3 });
      for (let i = 0; i < 16; i++) give[i] = found[i] - from[i];
      x.set(found, FINGER(1));
    } else x.set(start, FINGER(1));      // a pose medida acima, com o resto do desvio, que já some
  }
  const poseOf = (grip) => poses.get(gripKey(grip));

  // O que a mão faz com as notas da posição nesta hora: along (semitons de slide), walk (os metros disso) e
  // push (dedo -> metros que ele empurra a corda). Antes da nota vale o começo dela; depois, desfaz-se.
  function efforts(grip, now) {
    const push = new Map();
    let along = 0, walk = 0;
    if (!times || !grip.notes) return { along, walk, push };
    const k = Math.max(0, lastBefore(grip.notes, now, (p) => p.t));
    for (let i = k; i >= 0 && grip.notes[i]?.t === grip.notes[k].t; i--) {
      const p = grip.notes[i];
      if (!p.finger) continue;
      const u = Math.max(0, Math.min(1, (now - p.t) / p.seconds)), late = Math.max(0, 1 - Math.max(0, now - p.end) / 0.18), fade = late * late * (3 - 2 * late);
      const slide = sample(p.slide, u) * fade, bend = sample(p.bend, u) * fade * PER_SEMITONE;
      if (Math.abs(slide) > Math.abs(along)) { along = slide; walk = pressAt(p.fret) - pressAt(Math.max(1, p.fret + slide)); }
      if (bend) push.set(p.finger, Math.max(-0.014, Math.min(0.014, bend)) * (p.string > 2 ? -1 : 1));
    }
    return { along, walk, push };
  }
  function drawLeft(now) {
    const at = times && gripAt(times, now);
    const a = at ? times.grips[at.from] : REST, b = at ? times.grips[at.to] : REST;
    const A = poseOf(a) ?? shown, B = poseOf(b) ?? A;
    if (!A) return new Map();
    const t = B === A || a === b ? 1 : at.t, x = new Float64Array(SIZE);
    for (let i = 0; i < SIZE; i++) x[i] = A.x[i] + (B.x[i] - A.x[i]) * t;
    const moving = t < 1, air = moving ? Math.sin(Math.PI * t) : at?.over > 0.5 ? Math.min(0.5, (at.over - 0.5) * 1.5) : 0;
    // slides e bends entram e saem junto com a troca: a mão já chega recuada para escorregar até a casa
    const here = efforts(b, now), left0 = a === b ? here : efforts(a, now), walk = left0.walk + (here.walk - left0.walk) * t;
    const wrist = wristOf(x), pressed = new Map(), stays = new Set();
    wrist.pos[1] += walk;
    for (const g of b.fingers) {
      const was = moving && a.fingers.find((o) => o.finger === g.finger);
      if (!was || was.fret !== g.fret || !was.strings.some((s) => g.strings.includes(s))) continue;
      // dedo que fica: não solta a corda enquanto os outros mudam
      stays.add(g.finger);
      if (g.strings.length > 1) continue;
      const p = tipAt(A.x, g.finger, wristOf(A.x)), q = tipAt(B.x, g.finger, wristOf(B.x));
      p[1] += left0.walk; q[1] += here.walk;
      touch(x, g.finger, wrist, add(p, sub(q, p), t));
    }
    if (air) for (let n = 1; n <= 4; n++) if (!stays.has(n)) { x[FINGER(n) + 1] -= air * 0.24; x[FINGER(n) + 2] -= air * 0.1; }
    for (const g of b.fingers) {
      const push = here.push.get(g.finger) ?? 0;
      if (push && !moving && g.strings.length === 1) { const tip = tipAt(x, g.finger, wrist); touch(x, g.finger, wrist, [tip[0] + push, tip[1], tip[2]]); }
      if (!moving || stays.has(g.finger)) for (const s of g.strings) pressed.set(s, { y: -pressAt(Math.max(1, g.fret + here.along)), fret: Math.max(1, g.fret + here.along), shift: moving ? 0 : push });
    }
    separate(x, b.fingers.filter((g) => !moving || stays.has(g.finger)).map((g) => g.finger), wrist, now);
    hands.pose('L', x, wrist, bodies.L, space);
    if (!moving && B) shown = B;
    return { pressed, wrist, x };
  }

  // ---------------------------------------------------------------- o que soa em cada corda
  let rows = [[], [], [], [], [], []];
  function drawStrings(pressed, now, quiet) {
    for (let s = 0; s < 6; s++) {
      const k = lastBefore(rows[s], now, (p) => p.t), p = rows[s][k];
      const hold = pressed.get(s), y = hold ? -Math.max(fretAt(Math.round(hold.fret)), 0) : 0;
      let swing = 0;
      if (p && !quiet) {
        const age = now - p.t, dies = p.dead ? 0.03 : p.muted ? 0.09 : RING[s] * 0.45;
        const fade = Math.exp(-age / dies) * (now > p.end ? Math.exp(-(now - p.end) / 0.035) : 1);
        if (fade > 0.004) swing = 0.0019 * (0.5 + 0.5 * p.loud) * fade * Math.cos(2 * Math.PI * SEEN[s] * age) * (s < 3 ? 1 : 0.75);
      }
      drawString(s, y, hold?.shift ?? 0, swing);
    }
  }

  // ---------------------------------------------------------------- parte e quadro
  // part: de arrangeFrets(); at(tempo) -> segundos na mesma régua de update(now). null: só repouso.
  function setPart(next, at = (t) => t) {
    part = next;
    times = next && createTimeline(next, at);
    rows = [[], [], [], [], [], []];
    for (const e of times?.events ?? []) for (const p of e.played) if (p.seconds) (times.grips[e.grip].notes ??= []).push(p);
    for (const e of times?.events ?? []) for (const p of e.played) rows[p.string].push({ ...p, muted: e.muted, dead: e.dead, loud: e.loud });
    wanted(0);
  }
  // as poses que faltam, a partir de `now`, cada uma uma vez
  function wanted(now) {
    const list = times?.grips ?? [], from = Math.max(0, lastBefore(list, now, (g) => g.t)), queue = new Map();
    for (const g of [...list.slice(from), ...list.slice(0, from), REST]) {
      const key = gripKey(g);
      if (!poses.has(key) && !queue.has(key)) queue.set(key, { key, grip: { fingers: g.fingers.map(({ finger: n, fret, strings: on }) => ({ finger: n, fret, strings: on })), home: g.home } });
    }
    ask([...queue.values()]);
  }
  // quiet: a música está parada nesta hora; nada balança
  function update(now, quiet = false) {
    const { pressed = new Map(), wrist, x }: { pressed?: Map<any, any>; wrist?: any; x?: any } = (drawLeft(now) as any) ?? {};
    const hand = drawPick(times ? pickAt(times, now) : { string: 2.5, lift: 1, muted: 0 });
    drawStrings(pressed, now, quiet);
    return { left: wrist, right: hand, state: x };
  }

  // Chapas invisíveis sobre a escala, para o clique: qual corda e casa há num ponto da guitarra.
  function spotAt(point) {
    const [x, y] = point.clone().applyMatrix4(space.clone().invert()).toArray();
    if (y > 0.004 || y < -SCALE - 0.01) return null;
    let string = 0;
    for (let s = 1; s < 6; s++) if (Math.abs(neck.stringX(s, y) - x) < Math.abs(neck.stringX(string, y) - x)) string = s;
    if (Math.abs(neck.stringX(string, y) - x) > 0.008) return null;
    let fret = 0;
    while (fret < data.frets && fretAt(fret) < -y - 0.001) fret++;
    return { string, fret: -y > fretAt(data.frets) + 0.004 ? 0 : fret };
  }

  // a posição em que a mão esquerda está (ou para onde vai) nesta hora
  const gripNow = (now) => (times?.grips.length ? times.grips[gripAt(times, now).to] : REST);
  return {
    gripNow, bodies, has: (grip) => poses.has(gripKey(grip)),
    group, inside, space, hands, neck, dress, setPart, update, wanted, spotAt, gripKey,
    numbers: { hand: left, neck: data, body: bodies.L },
    learn(key, pose) { poses.set(key, pose); shown ??= pose; },
    get missing() { return (times?.grips ?? []).filter((g) => !poseOf(g)).length; },
    get times() { return times; },
    poses,
  };
}
