// Monta a bateria pedida (drum-layout.ts) com as peças de drum-parts.ts e mexe nela: baquetas, os dois
// pés, chimbal, pratos e peles. Tudo segue o relógio do som que se ouve, em segundos.
// Não usa canvas nem áudio: tools/test_drum_rig.mjs roda isto fora do navegador.
import type { Vec3 } from '../core/types.ts';
import * as THREE from 'three';
import { layoutOf, lean, axisOf, aimFor, pieceFor, lettersOf } from './drum-layout.ts';
import { merge, moved, shift, mul, rx, ry, spin, add } from './drum-geometry.ts';
import * as part from './drum-parts.ts';
import { Swing, SWINGS, SWING_OF, skinAt, bassAt, withSkin, BASS, kickAt, hatAt, HAT_GAP, Queue } from './drum-motion.ts';
import { gripFor, poseAt } from './sticks.ts';
import { solidsOf, arcFor } from './drum-path.ts';

const { PEDAL, HAT } = part;

const UNDER = 0.5;             // rad que a esquerda levanta debaixo da direita

export function createRig(materials) {
  const group = new THREE.Group();
  group.name = 'bateria';
  let layout = null;
  let parts = new Map();          // peça -> { spec, node, swing, skin, hitAt, power }
  let feet = {};                  // R e L: { queue, axle, board, spring, chain, id }
  let hat = null;
  let sticks = {};
  let targets = [];               // formas simples, fora da cena, para o clique
  let still = null;               // o que não se mexe
  let solids = [];                // o espaço das peças, para as mãos desviarem

  const meshOf = (data, material) => {
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) g.setAttribute(name, new THREE.BufferAttribute(data[name], size));
    g.setIndex(new THREE.BufferAttribute(data.index, 1));
    const mesh = new THREE.Mesh(g, materials[material] ?? new THREE.MeshStandardMaterial({ name: material }));
    mesh.name = material;
    mesh.castShadow = material !== 'tapete';
    mesh.receiveShadow = true;
    return mesh;
  };
  function node(name, items, at: Vec3 = [0, 0, 0], yaw = 0, parent = group) {
    const n = new THREE.Group();
    n.name = name;
    n.position.set(...at);
    n.rotation.y = yaw;
    for (const [material, data] of Object.entries(merge(items))) n.add(meshOf(data, material));
    parent.add(n);
    return n;
  }
  // pele com a forma "batida" guardada na malha
  function skinNode(R, depth, r, at: Vec3, parent, { shape = part.skin(R), material = 'pele', light = false } = {}) {
    const turned = moved(shape, [0, 0, 0], r), mesh = meshOf(merge([[turned, material]])[material], material);
    const lay = (d) => { for (let i = 0; i < d.length; i += 3) d.set(spin(r, [d[i], d[i + 1], d[i + 2]]), i); return [new THREE.BufferAttribute(d, 3)]; };
    mesh.geometry.morphAttributes.position = lay(part.dent(shape, R, depth));
    if (light) mesh.geometry.morphAttributes.normal = lay(part.dentLight(shape, R, depth));
    mesh.geometry.morphTargetsRelative = true;
    mesh.updateMorphTargets();
    mesh.position.set(...at);
    parent.add(mesh);
    return mesh;
  }
  // para o clique basta um cilindro
  function target(letter, side, R, H, at, r) {
    const g = new THREE.CylinderGeometry(R, R, H, 20);
    const m = new THREE.Matrix4().set(r[0], r[1], r[2], at[0], r[3], r[4], r[5], at[1], r[6], r[7], r[8], at[2], 0, 0, 0, 1);
    const mesh = new THREE.Mesh(g);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(m);
    mesh.matrixWorld.copy(m);
    mesh.userData = { letter, side, R };
    targets.push(mesh);
  }

  function build(stage) {
    clear();
    layout = layoutOf(stage);
    const { kicks, toms, snare, floors, cymbals, rack, posts, anchor, seat } = layout;
    const fixed = [...part.posts(posts), ...part.snareStand(snare), ...part.seat(seat)];
    if (rack) fixed.push(...part.rackBar(rack));

    // tambores: balançam no suporte e a pele afunda
    const letters = [...lettersOf(layout)];
    for (const spec of [...toms, snare, ...floors]) {
      const r = lean(spec.tilt), body = node(spec.id, shift(part.drumBody(spec), [0, 0, 0], r), spec.at);
      parts.set(spec.id, { spec, node: body, swing: new Swing(SWINGS[spec.kind]), skin: skinNode(spec.R, spec.R * 0.075, r, [0, 0, 0], body), hitAt: -9, power: 0 });
      if (spec.kind === 'tom') fixed.push(...part.tomArm(anchor(spec.at), spec, r));
      if (spec.kind === 'surdo') fixed.push(...part.floorLegs(spec));
      const letter = letters.find((l) => 'cjtmegv'.includes(l) && pieceFor(layout, l) === spec);
      target(letter, null, spec.R + 0.012, spec.H, add(spec.at, spin(r, [0, -spec.H / 2, 0])), r);
    }

    // bumbos deitados, cada um com o seu pedal
    for (const k of kicks) {
      const r = mul(ry(k.yaw), rx(Math.PI / 2)), axis = spin(r, [0, 1, 0]), c: Vec3 = [k.x, k.y, k.z], face = part.kickSkinAt(k.H);
      const body = node(k.id, shift(part.kickBody(k), [0, 0, 0], r), c);
      const on = (d) => axis.map((v) => v * d) as Vec3;
      parts.set(k.id, {
        spec: k, node: body, swing: new Swing(SWINGS.bumbo), hitAt: -9, power: 0, push: 0, left: [0, 0], axis, face,
        skin: skinNode(k.R, BASS.depth, r, on(face), body, { light: true }),
        front: skinNode(k.R, BASS.front, r, on(part.kickFrontAt(k.H)), body, { shape: part.kickFront(k.R), material: 'frente', light: true }),
        patch: node('reforco', shift(part.kickPatch(0), [0, 0, 0], r), on(face), 0, body),
      });
      const side = k.side < 0 ? 'L' : 'R';
      target('b', side, k.R + 0.02, k.H + 0.05, c, r);
      const at = add(add([k.x, 0, k.z], axis, face + PEDAL.off), spin(ry(k.yaw), [PEDAL.x, 0, 0]), -1);
      feet[side] = pedal(at, k.yaw, fixed);
      feet[side].drum = parts.get(k.id);
      target('b', side, 0.07, 0.3, add(add(at, axis, 0.14), [0, 0.05, 0]), r);
    }

    for (const c of cymbals) {
      const r = lean(c.tilt), axis = axisOf(c);
      parts.set(c.id, { spec: c, node: node(c.id, shift(part.cymbalPlate(c), [0, 0, 0], r), c.at), swing: new Swing(SWINGS[c.type]), hitAt: -9, power: 0 });
      fixed.push(...(c.base ? part.stand(c.base, c.top, c.at, axis, { turn: c.turn, onRack: rack && c.type === 'ataque' ? rack.y : 0 }) : part.arm(anchor(c.at) ?? { x: 0, y: c.at[1] - 0.2, z: c.at[2] - 0.05 }, c.at, axis)));
      const letter = { conducao: 'r', china: 'y', splash: 's', ataque: c.id === 'ataqueD' && cymbals.some((o) => o.id === 'ataqueE') ? 'l' : 'p' }[c.type];
      target(letter, c.id.endsWith('E') || c.id === 'splash0' ? 'L' : 'R', c.R, 0.03, c.at, r);
    }

    buildHat(fixed);
    const wide = Math.max(2.3, layout.reach * 1.9);
    fixed.push(...part.rug(wide, 1.86, 0.27));
    still = node('fixo', fixed);
    solids = solidsOf(layout);
    buildSticks(seat);
    return layout;
  }

  function pedal(at: Vec3, yaw, fixed) {
    const { still: base, turning } = part.kickPedal();
    fixed.push(...shift(base, at, ry(yaw)));
    const place = new THREE.Group();
    place.name = 'pedal';
    place.position.set(...at);
    place.rotation.y = yaw;
    group.add(place);
    const chain = [0, 1].map((wide) => {
      const link = meshOf(merge(part.chainLink(wide)).aco, 'aco');
      const many = new THREE.InstancedMesh(link.geometry, link.material, PEDAL.links / 2);
      many.name = 'aco';
      many.castShadow = true;
      many.frustumCulled = false;
      place.add(many);
      return many;
    });
    return {
      queue: new Queue(), place, chain, back: 0,
      axle: node('eixo', turning, [0, PEDAL.axle, 0], 0, place),
      board: node('sapata', part.board(), [0, PEDAL.heel, PEDAL.hinge], 0, place),
      spring: node('mola', part.spring(), [PEDAL.springX, PEDAL.springAt, 0.026], 0, place),
    };
  }
  const _m = new THREE.Matrix4(), _e = new THREE.Euler();
  // `back`: rad do batedor para trás da pele. A corrente enrola na came e traz a ponta da sapata.
  function posePedal(foot, back) {
    foot.back = back;
    const up = PEDAL.cam * back, toe = PEDAL.toe + up, hang = PEDAL.axle - toe;
    foot.axle.rotation.x = back;
    foot.board.rotation.x = part.boardAngle(up);
    foot.spring.scale.y = (part.springTop(back) - PEDAL.springAt) / (part.springTop(0) - PEDAL.springAt);
    for (let i = 0; i < PEDAL.links; i++) {
      const s = 0.004 + i * PEDAL.link, round = Math.max(0, (s - hang) / PEDAL.cam), r = PEDAL.cam + 0.001;
      _m.makeRotationFromEuler(_e.set(round, 0, 0));
      _m.setPosition(0, s < hang ? toe + s : PEDAL.axle + r * Math.sin(round), -r * Math.cos(round));
      foot.chain[i % 2].setMatrixAt(i >> 1, _m);
    }
    for (const c of foot.chain) c.instanceMatrix.needsUpdate = true;
  }

  function buildHat(fixed) {
    const { at: [x, y, z], R, yaw } = layout.hat, spec = layout.hat;
    const plate = part.cymbalPlate(spec), low = part.heightAt(spec, R);           // a borda fica abaixo do furo
    fixed.push(...shift(part.hatStand(y, yaw), [x, 0, z]), ...shift(plate.map(([g, m]) => [moved(g, [0, 0, 0], rx(Math.PI)), m]), [x, y + low - 0.0022, z]));
    const cup = y - low;                         // altura do furo do prato de cima, fechado
    spec.cup = cup;
    hat = {
      queue: new Queue(), open: 0,
      top: node('chimbal', plate, [x, cup, z]),
      rod: node('haste', part.hatRod(cup, yaw), [x, 0, z]),
      board: node('sapata-chimbal', part.board(0.08), add([x, PEDAL.heel, z], spin(ry(yaw), [0, 0, HAT.hinge])), yaw),
    };
    hat.board.rotation.order = 'YXZ';
    parts.set(spec.id, { spec, node: hat.top, swing: new Swing(SWINGS.chimbal), hitAt: -9, power: 0 });
    target('h', 'R', R, 0.05, [x, y, z], [1, 0, 0, 0, 1, 0, 0, 0, 1]);
    target('f', 'L', 0.075, 0.3, add([x, 0.05, z], spin(ry(yaw), [0, 0, 0.15])), mul(ry(yaw), rx(Math.PI / 2)));
  }

  // ---------------------------------------------------------------- baquetas
  function buildSticks([x, z]) {
    const items = part.stick(), top = layout.snare.at;
    for (const side of ['L', 'R']) {
      const s = side === 'L' ? -1 : 1, shoulder = [x + s * 0.21, 1.03, z - 0.06];
      const stick = node(`baqueta-${side}`, items);
      stick.rotation.order = 'YXZ';
      for (const m of stick.children) m.frustumCulled = false;
      const home = gripFor([top[0] + s * 0.075, top[1] + 0.055, top[2] + 0.03], shoulder, part.STICK_REACH, { pitch: -0.15 });
      sticks[side] = { node: stick, shoulder, home, queue: new Queue() };
    }
  }
  const aims = new Map(), arcs = new Map();
  // o caminho de uma empunhadura a outra; `key` diz de onde a onde, para não procurar de novo
  function arc(key, a, b) {
    if (!arcs.has(key)) arcs.set(key, arcFor(a, b, solids));
    return arcs.get(key);
  }
  function aim(letter, side, place = null) {
    const piece = pieceFor(layout, letter, place ?? side), key = `${piece?.id}${letter}${side}`;
    if (!piece || letter === 'b' || letter === 'f') return null;
    if (!aims.has(key)) {
      const p = piece === layout.hat ? { ...piece, at: [piece.at[0], piece.cup + (letter === 'a' ? HAT_GAP : 0), piece.at[2]] } : piece;
      aims.set(key, aimFor(layout, p, letter, side, part.heightAt));
    }
    return aims.get(key);
  }

  // ---------------------------------------------------------------- gestos marcados
  // letter: a da partitura; side: a mão; place: qual das peças iguais (L ou R), se não a da mão; foot: o pé do bumbo; when: hora do som; until: quando o chimbal fecha
  interface Gesture { letter: string; side?: string | null; place?: string | null; foot?: string | null; when: number; power?: number; until?: number }
  function plan({ letter, side = null, place = null, foot = null, when, power = 0.75, until }: Gesture) {
    if (!layout) return;
    if (letter === 'b') (feet[foot] ?? feet['R']).queue.add({ when, power });
    if ('haf'.includes(letter)) hat.queue.add({ when, piece: letter, until });
    const stick = sticks[side], to = stick && aim(letter, side, place);
    if (!to) return;
    const { queue, home, shoulder } = stick;
    const from = queue.list.at(-1) ?? queue.last, key = `${side}${to.piece.id}${letter}`;
    const grip = gripFor(to.target, shoulder, part.STICK_REACH, to);
    // de onde ela vem: do último toque ou, se faz tempo, do descanso
    const near = from && when - from.when < 1.4;
    // braços cruzados: com a direita no chimbal, a esquerda toca a caixa por baixo dela, sem subir tanto
    const other = sticks[side === 'L' ? 'R' : 'L'].queue, close = [other.last, ...other.list].filter((x) => x && Math.abs(x.when - when) < 0.45);
    const under = side === 'L' && letter === 'c', over = side === 'R' && 'ha'.includes(letter);
    if (over) for (const x of close) if (x.key.endsWith('c')) x.low = UNDER;
    const low = under && close.some((x) => /[ha]$/.test(x.key)) ? UNDER : undefined;
    queue.add({ when, power, key, grip, low, along: to.along, arc: near ? arc(`${from.key}>${key}`, from.grip, grip) : arc(`${side}>${key}`, home, grip), home: arc(`${key}>${side}`, grip, home) });
  }
  function cancel(after) {
    for (const q of [...Object.values(feet), ...Object.values(sticks), hat]) q?.queue.cancel(after);
  }
  // esquece tudo que estava marcado (o relógio mudou)
  function reset() {
    for (const q of [...Object.values(feet), ...Object.values(sticks), hat]) if (q) q.queue = new Queue();
    for (const p of parts.values()) p.hitAt = -9;
    before = null;
  }
  // a batida soou: a peça reage
  function strike({ letter, side = null, place = null, foot = null, power = 0.75 }, now) {
    if (!layout) return;
    const piece = pieceFor(layout, letter, letter === 'b' ? foot : place ?? side), p = piece && parts.get(piece.id);
    if (!p) return;
    if (p.front) p.left = [p.skin, p.front].map((m) => m.morphTargetInfluences[0]);
    p.hitAt = now;
    p.power = power;
    if (letter === 'b') { p.swing.hit(0, 1, power); return; }
    if (letter === 'f') { p.swing.damp(0.2); return; }
    const { target: to } = aim(letter, side ?? 'R', place);
    p.swing.hit(to[0] - piece.at[0], to[2] - piece.at[2], power * (SWING_OF[letter] ?? 1));
  }

  // bumbo: a pele de bater com o reforço, e a da frente logo depois, para o mesmo lado
  function moveBass(p, since) {
    const k = bassAt(since, p.power, p.left[0]);
    p.push = BASS.depth * k;
    p.skin.morphTargetInfluences[0] = k;
    p.patch.position.set(...p.axis.map((v) => v * (p.face - p.push)));
    p.front.morphTargetInfluences[0] = bassAt(since - BASS.air, p.power, p.left[1]);
  }

  let before = null;
  function update(now) {
    if (!layout) return;
    const dt = before == null ? 0 : Math.min(0.1, Math.max(0, now - before));
    before = now;
    for (const p of parts.values()) {
      p.swing.step(dt);
      p.node.rotation.x = p.swing.x;
      p.node.rotation.z = p.swing.z;
      if (p.front) moveBass(p, now - p.hitAt);
      else if (p.skin) p.skin.morphTargetInfluences[0] = skinAt(now - p.hitAt, p.power);
    }
    for (const foot of Object.values<any>(feet)) {
      const [last, next] = foot.queue.at(now);
      posePedal(foot, withSkin(kickAt(now, last?.when, next?.when), foot.drum.push / PEDAL.reach));
    }
    const open = hatAt(now, ...hat.queue.at(now) as [any, any]);
    hat.open = open;
    if (open < 0.1) parts.get('chimbal').swing.damp(Math.exp(-dt * 22));      // o pé fechado abafa
    hat.top.position.y = layout.hat.cup + open * HAT_GAP;
    hat.rod.position.y = open * HAT_GAP;
    hat.board.rotation.x = part.boardAngle(open * HAT_GAP);
    for (const s of Object.values<any>(sticks)) {
      const [last, next] = s.queue.at(now), pose = poseAt(now, last, next, s.home);
      s.node.position.set(...pose.pos);
      s.node.rotation.set(-(pose.pitch + pose.raise), pose.yaw, 0);
    }
  }

  function clear() {
    group.traverse((o: any) => { if (o.isMesh) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
    for (const t of targets) t.geometry.dispose();
    group.clear();
    parts = new Map(); feet = {}; sticks = {}; targets = []; hat = null; layout = null; before = null; still = null; solids = [];
    aims.clear(); arcs.clear();
  }

  return {
    group, build, plan, cancel, reset, strike, update, aim, clear,
    get layout() { return layout; },
    get targets() { return targets; },
    get sticks() { return sticks; },
    get feet() { return feet; },
    get hat() { return hat; },
    get still() { return still; },
    partFor: (letter, side) => parts.get(pieceFor(layout, letter, side)?.id),
  };
}
