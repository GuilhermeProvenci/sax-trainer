// As mesmas mãos do sax (assets/braco-*.glb), medidas para a guitarra e postas na pose que guitar-grip.js
// calcula: ombro parado, cotovelo pendurado, punho e dedos exatamente onde o cálculo mandou.
import * as THREE from 'three';
import { HandPlacement } from '../hands/hand-placement.ts';
import { FINGER, THUMB, finger, thumb, mul, conj, turn } from '../hands/hand-solve.ts';
import { elbowOf } from './guitar-grip.ts';

const NAMES = { 1: 'index', 2: 'middle', 3: 'ring', 4: 'pinky' };
const v3 = (a) => new THREE.Vector3(...a);
const quat = (q) => new THREE.Quaternion(...q);
const frame = (along, out) => {          // base com +Y ao longo do osso e +X para `out`
  const y = along.clone().normalize(), x = out.clone().addScaledVector(y, -out.dot(y)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
};

export class GuitarHands extends HandPlacement {
  declare solid: Map<any, any>;

  constructor(handsRoot) {
    super({ handsRoot, contacts: () => null, keysMeta: {}, saxBody: () => null });
    this.solid = new Map();                // lado -> medidas em números, em metros
  }

  _build(hand) { hand.ready = this._measure(hand); if (hand.ready) this.solid.set(hand.side, this._numbers(hand)); }

  _numbers(hand) {
    const k = this.handScale, palm = this.bone(hand, 'hand');
    const inverse = palm.getWorldQuaternion(new THREE.Quaternion()).invert();
    const place = (b) => palm.worldToLocal(b.getWorldPosition(v3([0, 0, 0]))).multiplyScalar(k).toArray();
    const facing = (b) => inverse.clone().multiply(b.getWorldQuaternion(new THREE.Quaternion())).toArray();
    const fingers = {};
    const flexOf = (a, b) => {             // quanto um osso já vem dobrado em relação ao anterior, na dobradiça dele
      const q = mul(conj(a), b);
      return 2 * Math.atan2(q[0] * Math.sign(q[3] || 1), Math.abs(q[3]));
    };
    for (const [n, name] of Object.entries(NAMES)) {
      const bones = [1, 2, 3].map((i) => this.bone(hand, `${name}_${i}`)), q = bones.map(facing), size = hand.lengths[name];
      const y = turn(q[0], [0, 1, 0]), out = hand.side === 'L' ? -y[2] : y[2];
      fingers[n] = {
        p1: place(bones[0]), q1: q[0], l1: size.l1, l2: size.l2, r12: mul(conj(q[0]), q[1]), r23: mul(conj(q[1]), q[2]),
        thick: this._thickness(hand, bones, hand.ball[name]),
        rest: [Math.asin(out), flexOf(q[0], q[1]), flexOf(q[1], q[2])], tip: hand.tips.get(name).clone().multiplyScalar(k).toArray(), radius: hand.ball[name],
      };
    }
    const { rest } = hand.thumb, at = (p) => p.clone().multiplyScalar(k).toArray();
    const [q0, q1, q2] = [rest.q0, rest.q1, rest.q2].map((q) => q.toArray());
    const [p0, p1, p2] = [rest.p0, rest.p1, rest.p2].map(at);
    const bone = (q, a, b) => turn(conj(q), b.map((v, i) => v - a[i]));
    const between = (n, t) => fingers[n].p1.map((v) => v * t);
    return {
      side: hand.side, fingers, upper: hand.upperLen, fore: hand.reach,
      thumb: { p0, q0, r01: mul(conj(q0), q1), r12: mul(conj(q1), q2), d1: bone(q0, p0, p1), d2: bone(q1, p1, p2), core: at(rest.core), radius: rest.radius * k, thick: this._thickness(hand, [0, 1, 2].map((i) => this.bone(hand, `thumb_${i}`)), rest.radius * k).slice(1) },
      palm: [between(1, 0.8), between(1, 0.5), between(3, 0.75), between(4, 0.8)],
    };
  }

  // Meia largura do dedo, de lado a lado, medida na malha: no meio do primeiro osso, nas duas juntas e na ponta.
  _thickness(hand, bones, ball) {
    const mesh = hand.solidMesh ??= (() => { let found; hand.scene.traverse((o) => { if (o.isSkinnedMesh) found ??= o; }); return found; })();
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes, owner = hand.owner ??= Array.from({ length: position.count }, (_, i) => {
      let best = 0, weight = 0;
      for (let j = 0; j < 4; j++) { const w = skinWeight.getComponent(i, j); if (w > weight) { weight = w; best = skinIndex.getComponent(i, j); } }
      return best;
    });
    mesh.skeleton.update();
    const list = mesh.skeleton.bones, wide = [[], [], []], v = v3([0, 0, 0]);
    const at = bones.map((b) => b.getWorldPosition(v3([0, 0, 0]))), axis = bones.map((b) => v3([1, 0, 0]).applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion())));
    const along = bones.map((b, k) => (k < 2 ? at[k + 1].clone().sub(at[k]) : at[2].clone().sub(at[1]).multiplyScalar(0.6)));
    owner.forEach((bone, i) => {
      const k = bones.findIndex((b) => list[bone] === b || list[bone].name === `${b.name}_h`);
      if (k < 0) return;
      v.fromBufferAttribute(position, i);
      mesh.applyBoneTransform(i, v);
      v.applyMatrix4(mesh.matrixWorld).sub(at[k]);
      const t = v.dot(along[k]) / along[k].lengthSq(), side = Math.abs(v.dot(axis[k]));
      if (k === 0 && t > 0.3 && t < 0.75) wide[0].push(side);
      if ((k === 0 && t > 0.75) || (k === 1 && t < 0.35)) wide[1].push(side);
      if ((k === 1 && t > 0.6) || (k === 2 && t < 0.4)) wide[2].push(side);
    });
    const edge = (list_) => { list_.sort((a, b) => a - b); return list_[Math.floor(list_.length * 0.9)] ?? ball; };
    return [...wide.map(edge), ball];
  }

  // Põe a mão inteira na pose. state: vetor de hand-solve.js; wrist: { pos, q } e body: { shoulder, pole },
  // no espaço da guitarra; space: a matriz dela no mundo de handsRoot.
  pose(side, state, wrist, body, space) {
    const hand = this.hands.get(side), solid = this.solid.get(side);
    if (!solid) return null;
    const turnBy = new THREE.Quaternion().setFromRotationMatrix(space);
    const W = v3(wrist.pos).applyMatrix4(space), S = v3(body.shoulder).applyMatrix4(space);
    const E = v3(elbowOf(body.shoulder, wrist.pos, solid.upper, solid.fore, body.pole)).applyMatrix4(space);
    const Q = turnBy.clone().multiply(quat(wrist.q));
    const [upper, fore, palm] = ['upperarm', 'forearm', 'hand'].map((n) => this.bone(hand, n));
    const rest = hand.arm ??= this._armRest(hand, upper, fore);
    // braço: do ombro ao cotovelo, com a ponta do cotovelo para o lado oposto ao punho, como na malha
    const up = frame(E.clone().sub(S), E.clone().sub(W)).multiply(rest.upper);
    // antebraço: o giro natural da mão, com o osso apontado para o punho
    const neutral = Q.clone().multiply(hand.rest.get(palm.name).clone().invert());
    const now = v3([0, 0, 0]).copy(palm.position).normalize().applyQuaternion(neutral);
    const down = new THREE.Quaternion().setFromUnitVectors(now, W.clone().sub(E).normalize()).multiply(neutral);
    const root = hand.root, base = root.quaternion;
    upper.quaternion.copy(base.clone().invert().multiply(up));
    fore.quaternion.copy(up.clone().invert().multiply(down));
    palm.quaternion.copy(down.clone().invert().multiply(Q));
    const scale = root.scale.x;
    const reach = upper.position.clone().multiplyScalar(scale).applyQuaternion(base)
      .add(fore.position.clone().multiplyScalar(scale).applyQuaternion(up)).add(palm.position.clone().multiplyScalar(scale).applyQuaternion(down));
    root.position.copy(W).sub(reach);
    for (const [n, name] of Object.entries(NAMES)) {
      const i = FINGER(Number(n)), { q } = finger(solid.fingers[n], state[i], state[i + 1], state[i + 2], state[i + 3]);
      this.bone(hand, `${name}_1`).quaternion.fromArray(q[0]);
      this.bone(hand, `${name}_2`).quaternion.fromArray(mul(conj(q[0]), q[1]));
      this.bone(hand, `${name}_3`).quaternion.fromArray(mul(conj(q[1]), q[2]));
    }
    const { q } = thumb(solid.thumb, state, THUMB);
    [q[0], mul(conj(q[0]), q[1]), mul(conj(q[1]), q[2])].forEach((r, i) => this.bone(hand, `thumb_${i}`).quaternion.fromArray(r));
    this._followHelpers(hand);
    hand.elbow = E;
    return hand;
  }

  _armRest(hand, upper, fore) {
    this._reset(hand);
    hand.scene.updateMatrixWorld(true);
    const at = (b) => b.getWorldPosition(v3([0, 0, 0])), turned = upper.getWorldQuaternion(new THREE.Quaternion());
    const out = hand.elbowOutLocal.clone().applyQuaternion(turned);
    return { upper: frame(at(fore).sub(at(upper)), out).invert().multiply(turned) };
  }

  // Todas as malhas da mão, para luz, sombra e desvanecer o braço.
  meshes() { return [...this.hands.values()].flatMap((h) => { const out = []; h.scene.traverse((o) => { if (o.isSkinnedMesh) out.push(o); }); return out; }); }
}
