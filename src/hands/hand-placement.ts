// Hand placement for the sax trainer.
//
// Each arm asset (braco-esquerdo.glb / braco-direito.glb, made by
// tools/rig_hands.py) is one rig: upper arm, forearm (head at the elbow), hand
// (head at the wrist) and three bones per finger. In every finger bone +Y runs
// along the bone, +X is the hinge (turning about it curls the finger) and +Z
// faces the pad. Bones and root are named after the PLAYER's side: L_* is the
// left hand. Helper bones (*_h, forearm_a, forearm_b) follow in _followHelpers.
//
// Everything is measured from the instrument instead of assumed:
//   * the tube is sampled from the body mesh at the height of each key, which
//     gives its local axis, radius and the "front" direction each pearl faces;
//   * the hand wraps the tube like a real grip: knuckle line along the tube,
//     beside it, palm facing the tube, thumb on the back. Which side the hand
//     goes to follows from the hand's own chirality (palm toward the tube), so
//     a left hand cannot end up on the wrong side;
//   * the forearm hangs down / back / outward from the wrist, with a limit on
//     how far the wrist may bend;
//   * fingers use an analytic planar IK (MCP + PIP, DIP coupled to PIP) with
//     joint limits, so they curl like fingers and never bend backwards;
//     the thumb lands on its pad: the fleshy side faces the sax and touches the
//     thumb rest / octave key, never the nail or the very tip.
import * as THREE from 'three';
import { solveThumb } from './thumb-rig.ts';

// Number of the last bone of each finger (the thumb starts at 0, its metacarpal).
const SEGMENTS = { thumb: 2, index: 3, middle: 3, ring: 3, pinky: 3 };
const FINGERS = Object.keys(SEGMENTS);
const LONG = ['index', 'middle', 'ring', 'pinky'];
const MAIN = ['index', 'middle', 'ring'];
const HOME = {
  L: { index: 'L1', middle: 'L2', ring: 'L3', pinky: 'G#' },
  R: { index: 'R1', middle: 'R2', ring: 'R3', pinky: 'RPEb' },
};
// Finger whose mark tells which way a key faces.
const FACES_LIKE = {
  L1: 'index', L2: 'middle', L3: 'ring', BIS: 'index', FRONT_F: 'index',
  R1: 'index', R2: 'middle', R3: 'ring', RPEb: 'pinky', RPC: 'pinky',
};

// Keys no fingertip goes to: the hand leans until the first segment of a finger
// presses them. `from`..`to`: which stretch, from the knuckle (0) to the first
// joint (1). Palm keys as in the Woodwind Fingering Guide: D with the knuckle of
// the index, E flat with its first joint, F with the first joint of the middle.
const HAND_KEYS = new Map([
  ['PALM_D', { finger: 'index', from: 0.25, to: 0.7 }],
  ['PALM_Eb', { finger: 'index', from: 0.75, to: 1 }],
  ['PALM_F', { finger: 'middle', from: 0.7, to: 1 }],
  ['SIDE_Bb', { finger: 'index', from: 0.2, to: 0.8 }],
  ['SIDE_C', { finger: 'index', from: 0.2, to: 0.9 }],
  ['SIDE_E', { finger: 'index', from: 0.4, to: 1 }],
]);

// Logical keys whose finger is not the one written in fingering.ts.
const KEY_FINGER = {
  'G#': 'pinky',
  LPC: 'pinky', LPB: 'pinky', LPBb: 'pinky',
  FRONT_F: 'index',
  RPEb: 'pinky', RPC: 'pinky',
  BIS: 'index',
  'ALT_F#': 'ring', 'HIGH_F#': 'middle',
};

// ---- tuning (metres, world space after the sax is normalised to 0.7 m) ----
const TUNE = {
  // How each hand is held. The numbers come from a search that brings every
  // finger pad onto its key, so change them together, not one by one.
  // side / front / along: middle of the knuckles seen from the tube centre (away
  // from the palm side, toward the audience, up the tube). turn: 0 = fingers
  // point at the audience, PI/2 = they cross in front of the tube, palm facing
  // the player. drop: wrist below the knuckles. roll: tilt about the fingers' own
  // direction, + takes the pinky knuckle away from the tube.
  grip: {
    L: { side: 0.051, front: 0.034, along: 0.023, turn: 0.64, drop: 0.29, roll: 0.515 },
    R: { side: 0.0589, front: -0.0643, along: 0.038, turn: -0.2925, drop: 0.3437, roll: 0.69 },
  },
  hover: { index: 0.012, middle: 0.012, ring: 0.012, pinky: 0.006 }, // released fingers float this far above their home key
  letGo: { L: 0, R: 0.7 },       // how fast a leaning hand goes back to its grip when the keys change
  follow: { L: false, R: true }, // released fingers keep their shape when the hand leans to a side key
  curlBack: { R: { index: 0.004, middle: 0.004, ring: 0.009 } }, // metres
  curlBase: { L: 0, R: 0.03 },
  // DIP angle = this * PIP angle; the pinky keeps its last joint firm, so its tip
  // meets the key instead of folding past it
  dipCoupling: { index: 0.7, middle: 0.7, ring: 0.7, pinky: 0.35 },
  mcp: [-0.4, 1.5],      // knuckle flex limits (rad), 0 = in line with the palm
  pip: [0.05, 1.75],     // middle joint flex limits (rad)
  // how far each finger opens sideways from its relaxed spread (rad)
  abduction: { index: 0.45, middle: 0.25, ring: 0.3, pinky: 0.6 },
  wristBendMax: 0.95,    // max angle between forearm line and hand line (rad)
  palmPush: { L: 0.02, R: 0.042 }, // how far the hand may lean to a palm / side key
  basePress: { L: 0.55, R: 0.38 },       // how far a finger may turn at the knuckle to press them (rad)
  flankRadius: { L: 0.0095, R: 0.0095 }, // half the thickness of a finger's first segment
  thumbBack: 0.008,      // thumb pad distance behind the tube surface
  thumbPadAt: 0.6,       // where the pad touches, from the last joint (0) to the tip (1)
  // The right thumb lies under the hook, which rests on it near the last joint:
  // `rise` above (or below) its mark, `across` past it, `press` toward the tube.
  // When the hand goes up to a side key the thumb slides down by `dip` of that.
  // `tip`: the end of the hook, from the mark; the thumb keeps clear of it. Its joints stay a little bent (see
  // FLAT in thumb-rig.ts for the fields of `hold`).
  hook: { rise: -0.0025, across: 0.002, press: -0.001, dip: 0.25, tip: { out: 0.0243, up: 0.0047, side: 0.005 } },
  thumbHold: { R: { ease: [0, 0, 0, 0.2, 0, 0, 0.15], firm: [3, 1.5, 1.5, 10, 8, 1, 12], tilt: 0.65, side: 0.95, pull: 5, girth: 0.85 } },
  // Where along a tall key the finger lands: metres `up` from its middle and `out` of it. The right
  // pinky stays by the rollers between E flat and C and slides from one to the other.
  keyAt: { RPEb: { up: -0.003, out: 0.0011 }, RPC: { up: 0.004, out: 0.0011 } },
  squash: 0.0008,        // how far the flesh gives on contact
  // Direction elbow -> shoulder (upper arm), in the tube frame.
  shoulder: { up: 0.8, back: 0.55, out: 0.3 },
  // The player's body, from the mouthpiece tip (metres; the sax is life size):
  // shoulders `back` behind the mouth, `drop` below it, `halfWidth` to each
  // side; `bodyShift` moves the torso to the player's right (+) or left (-);
  // dropL / dropR: each shoulder's height below the mouth.
  body: { back: 0.07, dropL: 0.2, dropR: 0.2, halfWidth: 0.19, bodyShift: -0.04 },
  // Fallback when there is no mouthpiece: wrist -> shoulder direction (tube frame) and distance as a
  // fraction of hypot(upper arm, forearm) (1.0 = elbow at ~90 deg).
  arm: {
    L: { back: 0.75, up: 0.35, out: 0.45, reach: 1.0 },
    R: { back: 0.7, up: 0.55, out: 0.45, reach: 1.0 },
  },
  // where the elbow hangs, how far it may swivel from there (rad) and how much it resists
  elbowPole: { down: 1.0, out: { L: 0.6, R: 0.25 }, back: { L: 0.2, R: 0.5 }, swivel: 0.9, stay: 0.2 },
  // single-bone fallback: keep the wrist natural vs aim the arm
  armWeights: { wrist: 1.2, forearm: 0.6, upperArm: 1.0 },
};

// Direction wrist -> elbow in the hand's tube frame: back (-front), out (+side), down (-axis).
const ELBOW = {
  L: { back: 0.55, out: 0.45, down: 0.7 },
  R: { back: 0.45, out: 0.5, down: 0.75 },
};

const v3 = () => new THREE.Vector3();

function perp(v, axis) {
  return v.clone().addScaledVector(axis, -v.dot(axis));
}

function frameMatrix(x, y) {
  const z = new THREE.Vector3().crossVectors(x, y);
  return new THREE.Matrix4().makeBasis(x, y, z);
}

export class HandPlacement {
  handsRoot: any;
  contacts: any;
  keysMeta: any;
  saxBody: any;
  hands: Map<any, any>;
  active: Set<any>;
  enabled: boolean;
  forearmBlend: number;
  tune: any;
  handScale: number;
  _tubeSamples: Float32Array<ArrayBuffer>;
  _keyFront: Map<any, any>;
  _debug: THREE.Group<THREE.Object3DEventMap>;
  restPoints: any;
  _keySurface: any;
  _tip: THREE.Vector3;
  _debugGeo: any;
  _debugMat: any;

  constructor({ handsRoot, contacts, keysMeta, saxBody }) {
    this.handsRoot = handsRoot;
    this.contacts = contacts; // key -> THREE.Vector3|null (world)
    this.keysMeta = keysMeta;
    this.saxBody = saxBody;   // () => THREE.Object3D of the sax (or null while loading)
    this.hands = new Map();
    this.active = new Set();
    this.enabled = true;
    this.forearmBlend = 1;
    this.tune = TUNE;
    // The arms are undersized for this sax; at this scale the hand is ~18 cm
    // from wrist to fingertip, an adult's. TUNE.grip depends on it.
    this.handScale = 1.55;
    this._tubeSamples = null;
    this._keyFront = new Map();
    this._debug = null;
  }

  // ------------------------------------------------------------- registration
  register(side, scene) {
    const root = scene.getObjectByName(`Hand${side}Root`);
    if (!root) return null;
    const hand: Record<string, any> = {
      side,
      scene,
      root,
      ready: false,
      rest: new Map(),
      tips: new Map(),
      current: new Map(),
      rootRest: { pos: root.position.clone(), quat: root.quaternion.clone(), scale: root.scale.clone() },
    };
    root.traverse((o) => { if (o.isBone) hand.rest.set(o.name, o.quaternion.clone()); });
    // [helper, the bone whose turn it halves]
    hand.halves = [...hand.rest.keys()].filter((name) => name.endsWith('_h') && !name.endsWith('forearm_h'))
      .map((name) => [root.getObjectByName(name), root.getObjectByName(name.slice(0, -2))]);
    this.hands.set(side, hand);
    this._build(hand);
    return hand;
  }

  setActive(keys) {
    this.active = new Set(keys);
  }

  // Rest points marked on the sax with the mouse (FingerPicker):
  // { L: { thumb: { p: Vector3, n: Vector3 }, index: ... }, R: { ... } }, world space.
  // A finger that is not pressing a key rests its tip on its point.
  setRestPoints(points) {
    this.restPoints = points ?? { L: {}, R: {} };
    this.rebuild(); // the marks move the whole hand fit
  }

  // Re-measure and re-fit after changing `tune` (e.g. tune.palmSign = { L: -1 }).
  rebuild() {
    this._keyFront.clear();
    this._keySurface?.clear();
    for (const hand of this.hands.values()) {
      hand.posed = false;
      hand.measured = false;
      hand.ready = false;
    }
  }

  update(amount) {
    if (!this.enabled) return;
    for (const hand of this.hands.values()) {
      if (!hand.ready) this._build(hand);
      if (!hand.ready) continue;
      this._pose(hand, amount);
    }
    if (this._debug) this._drawDebug();
  }

  bone(hand, suffix) {
    return hand.root.getObjectByName(`${hand.side}_${suffix}`);
  }

  fingerTip(side, finger) {
    const hand = this.hands.get(side);
    return hand?.ready ? this._tipWorld(hand, finger) : null;
  }

  // ---------------------------------------------------------------- the tube
  _bodyMesh() {
    const root = this.saxBody?.();
    if (!root) return null;
    let best = null;
    root.traverse((o) => {
      if (!o.isMesh) return;
      const name = `${o.name} ${o.userData?.sourceName ?? ''}`;
      const count = o.geometry.getAttribute('position')?.count ?? 0;
      const score = (/corpo ac|campana|alto.?sax/i.test(name) ? 1e9 : 0) + count;
      if (!best || score > best.score) best = { mesh: o, score };
    });
    return best?.mesh ?? null;
  }

  _samples() {
    if (this._tubeSamples) return this._tubeSamples;
    const mesh = this._bodyMesh();
    if (!mesh) return null;
    mesh.updateMatrixWorld(true);
    // World-space triangles (9 floats each) of the body, for slicing.
    const position = mesh.geometry.getAttribute('position');
    const index = mesh.geometry.getIndex();
    const count = index ? index.count : position.count;
    const out = new Float32Array(count * 3);
    const p = v3();
    for (let i = 0; i < count; i++) {
      p.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
      out[i * 3] = p.x; out[i * 3 + 1] = p.y; out[i * 3 + 2] = p.z;
    }
    this._tubeSamples = out;
    return out;
  }

  // Points where the body surface crosses the horizontal plane y, near (x, z).
  _slice(y, x, z, maxR) {
    const t = this._samples();
    const pts = [];
    for (let i = 0; i < t.length; i += 9) {
      const y0 = t[i + 1]; const y1 = t[i + 4]; const y2 = t[i + 7];
      if ((y0 > y && y1 > y && y2 > y) || (y0 < y && y1 < y && y2 < y)) continue;
      if (Math.abs(t[i] - x) > maxR + 0.02 || Math.abs(t[i + 2] - z) > maxR + 0.02) continue;
      for (const [a, b] of [[0, 3], [3, 6], [6, 0]]) {
        const ya = t[i + a + 1]; const yb = t[i + b + 1];
        if ((ya - y) * (yb - y) > 0 || ya === yb) continue;
        const f = (y - ya) / (yb - ya);
        const px = t[i + a] + (t[i + b] - t[i + a]) * f;
        const pz = t[i + a + 2] + (t[i + b + 2] - t[i + a + 2]) * f;
        if (Math.hypot(px - x, pz - z) <= maxR) pts.push([px, pz]);
      }
    }
    return pts;
  }

  // Cross-section of the body at the height of `point`: centre and radius.
  // The slab of body vertices at that height holds the tube wall, the tone
  // hole chimneys under the keys and maybe the bell. Keep only the piece of
  // geometry connected to the point nearest the key (the tube + its chimneys),
  // then take the middle of its extent: chimneys stick out ~5 mm on one side
  // only, so the narrower width is the tube diameter.
  _tubeAt(point) {
    if (!this._samples()) return null;
    const pts = this._slice(point.y, point.x, point.z, 0.07);
    if (pts.length < 12) return null;
    let seed = 0;
    let seedDist = Infinity;
    pts.forEach(([x, z], i) => {
      const d = Math.hypot(x - point.x, z - point.z);
      if (d < seedDist) { seedDist = d; seed = i; }
    });
    // single-linkage flood fill, 5 mm reach
    const inCluster = new Uint8Array(pts.length);
    const stack = [seed];
    inCluster[seed] = 1;
    while (stack.length) {
      const [x, z] = pts[stack.pop()];
      for (let j = 0; j < pts.length; j++) {
        if (inCluster[j]) continue;
        if (Math.abs(pts[j][0] - x) < 0.005 && Math.abs(pts[j][1] - z) < 0.005) {
          inCluster[j] = 1;
          stack.push(j);
        }
      }
    }
    const ring = pts.filter((_, i) => inCluster[i]);
    if (ring.length < 12) return null;
    // Extent along 12 directions; the narrowest width is the bare tube.
    let best = null;
    for (let k = 0; k < 12; k++) {
      const a = (Math.PI * k) / 12;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      let lo = Infinity;
      let hi = -Infinity;
      for (const [x, z] of ring) {
        const t = x * dx + z * dz;
        if (t < lo) lo = t;
        if (t > hi) hi = t;
      }
      if (!best || hi - lo < best.width) best = { width: hi - lo, a };
    }
    // Centre: middle of the narrow direction, and of the perpendicular one
    // after trimming the chimney side (use the narrow half-width as radius).
    const radius = best.width / 2;
    const nx = Math.cos(best.a);
    const nz = Math.sin(best.a);
    const px = -nz;
    const pz = nx;
    let lo = Infinity; let hi = -Infinity; let plo = Infinity; let phi = -Infinity;
    for (const [x, z] of ring) {
      const t = x * nx + z * nz;
      const u = x * px + z * pz;
      lo = Math.min(lo, t); hi = Math.max(hi, t);
      plo = Math.min(plo, u); phi = Math.max(phi, u);
    }
    const tMid = (lo + hi) / 2;
    // the chimneys sit on the key side: anchor the centre one radius from the far side
    const keyU = point.x * px + point.z * pz;
    const uMid = keyU > (plo + phi) / 2 ? plo + radius : phi - radius;
    const cx = nx * tMid + px * uMid;
    const cz = nz * tMid + pz * uMid;
    return { center: new THREE.Vector3(cx, point.y, cz), radius };
  }

  _front(axis) {
    const oct = this.contacts('OCT');
    const section = oct ? this._tubeAt(oct) : null;
    if (!section) return null;
    const back = perp(oct.clone().sub(section.center), axis);
    if (back.lengthSq() < 1e-8) return null;
    return back.normalize().negate();
  }

  // Direction a key's touch piece faces (away from the tube axis), cached.
  _frontOf(key, axis) {
    if (this._keyFront.has(key)) return this._keyFront.get(key);
    const contact = this.contacts(key);
    if (!contact) return null;
    const section = this._tubeAt(contact);
    if (!section) return null;
    let front = perp(contact.clone().sub(section.center), axis);
    if (front.lengthSq() < 1e-8) return null;
    front.normalize();
    this._keyFront.set(key, front);
    return front;
  }

  // -------------------------------------------------------------- calibration
  _build(hand) {
    // Wait for the sax: its load moves handsRoot, and the fit needs the keys.
    if (!this.contacts(HOME[hand.side].index) || !this._samples()) return;
    this.handsRoot.updateMatrixWorld(true);
    if (!hand.measured) {
      if (!this._measure(hand)) return;
      hand.measured = true;
    }
    if (!this._fitBase(hand)) return;
    hand.ready = true;
  }

  _measure(hand) {
    this._reset(hand);
    hand.scene.updateMatrixWorld(true);
    const wrist = this.bone(hand, 'hand');
    const elbow = this.bone(hand, 'forearm');
    if (!wrist || !elbow) return false;

    hand.wristRest = wrist.getWorldPosition(v3());
    hand.reach = hand.wristRest.distanceTo(elbow.getWorldPosition(v3()));
    hand.handQuatRest = wrist.getWorldQuaternion(new THREE.Quaternion());
    hand.handScaleRest = new THREE.Vector3();
    wrist.matrixWorld.decompose(v3(), new THREE.Quaternion(), hand.handScaleRest);
    hand.handFromRoot = wrist.matrixWorld.clone().invert().multiply(hand.root.matrixWorld);

    const knuckle: Record<string, THREE.Vector3> = {};
    const tip: Record<string, THREE.Vector3> = {};
    for (const finger of FINGERS) {
      const base = this.bone(hand, `${finger}_1`);
      if (base) knuckle[finger] = base.getWorldPosition(v3());
      const distal = this.bone(hand, `${finger}_${SEGMENTS[finger]}`);
      if (!distal) continue;
      const t = this._findTip(hand, distal);
      if (!t) continue;
      hand.tips.set(finger, distal.worldToLocal(t.clone()));
      tip[finger] = t;
    }
    if (MAIN.some((f) => !knuckle[f] || !tip[f])) return false;
    hand.knuckleRest = knuckle;

    // The arm mesh runs past the elbow up to the shoulder cut, all rigid on
    // the forearm bone. Measure where that upper-arm part points (elbow ->
    // shoulder stump) in forearm space, so the forearm can be twisted to send
    // it up toward the shoulder instead of hanging down.
    const elbowRest = elbow.getWorldPosition(v3());
    const upperBone = this.bone(hand, 'upperarm');
    hand.upperLen = upperBone ? upperBone.getWorldPosition(v3()).distanceTo(elbowRest) : 0;
    if (upperBone) {
      // Which way the elbow tip sticks out of the shoulder->wrist line in the
      // mesh's own bend, in upper-arm space: the IK must bend the same way.
      const S0 = upperBone.getWorldPosition(v3());
      const line = hand.wristRest.clone().sub(S0).normalize();
      const out = perp(elbowRest.clone().sub(S0), line);
      if (out.lengthSq() > 1e-10) {
        hand.elbowOutLocal = out.normalize()
          .applyQuaternion(upperBone.getWorldQuaternion(new THREE.Quaternion()).invert());
      }
    }
    const stump = this._farthestFrom(hand, hand.wristRest, 0.9);
    if (stump) {
      const upper = stump.sub(elbowRest);
      if (upper.lengthSq() > 1e-8) {
        hand.upperArmLocal = upper.normalize()
          .applyQuaternion(elbow.getWorldQuaternion(new THREE.Quaternion()).invert());
      }
    }

    // Rest frame of the hand and which side its palm is on.
    const across = knuckle.ring.clone().sub(knuckle.index).normalize();
    const forward = perp(knuckle.middle.clone().sub(hand.wristRest), across).normalize();
    const up = new THREE.Vector3().crossVectors(across, forward);
    const knuckleMean = MAIN.reduce((s, f) => s.add(knuckle[f]), v3()).multiplyScalar(1 / MAIN.length);
    let evidence = 0;
    for (const f of LONG) if (tip[f] && knuckle[f]) evidence += tip[f].clone().sub(knuckle[f]).dot(up);
    if (tip.thumb) evidence += 2 * tip.thumb.clone().sub(knuckleMean).dot(up);
    // Chirality decides the palm: with the index->ring line as "across" and
    // wrist->knuckles as "forward", a right palm faces -up, a left palm +up.
    // (The finger-curl evidence is only logged: a hyper-extended rest pose
    // fooled it and flipped the hands.)
    hand.palmSign = this.tune.palmSign?.[hand.side] ?? (hand.side === 'R' ? -1 : 1);
    console.info(`mão ${hand.side}: palmSign ${hand.palmSign} (curvatura sugeria ${evidence >= 0 ? 1 : -1})`);
    hand.restFrame = { across, forward, up };
    const palmWorld = up.clone().multiplyScalar(hand.palmSign);
    hand.palmLocal = palmWorld.clone().applyQuaternion(hand.handQuatRest.clone().invert());

    // A fingertip is a ball of flesh: what reaches the key is its centre, one
    // radius away, so it rests on the key at any angle and never goes through.
    hand.ball = {};
    for (const finger of LONG) {
      const distal = this.bone(hand, `${finger}_3`);
      if (!distal || !tip[finger]) continue;
      const { centre, radius } = this._ballOf(hand, distal);
      hand.tips.set(finger, centre);
      hand.ball[finger] = radius * wrist.getWorldScale(v3()).x;
    }

    // Finger lengths in world units; `ahead`, `deep`, `aside`: the ball from the last joint.
    hand.thumb = this._measureThumb(hand);
    hand.lengths = {};
    const scale = wrist.getWorldScale(v3()).x;
    for (const finger of LONG) {
      const heads = [1, 2, 3].map((i) => this.bone(hand, `${finger}_${i}`)?.getWorldPosition(v3()));
      const pad = hand.tips.get(finger);
      if (heads.some((h) => !h) || !pad) continue;
      hand.lengths[finger] = {
        l1: heads[0].distanceTo(heads[1]), l2: heads[1].distanceTo(heads[2]),
        ahead: pad.y * scale, deep: pad.z * scale, aside: pad.x * scale,
      };
    }
    return true;
  }

  // Centroid of the mesh vertices farther than `fraction` of the max distance
  // from `from` (rest pose): the open end of the arm at the shoulder.
  _farthestFrom(hand, from, fraction) {
    const points = [];
    hand.scene.traverse((mesh) => {
      if (!mesh.isSkinnedMesh) return;
      const position = mesh.geometry.getAttribute('position');
      for (let i = 0; i < position.count; i++) {
        const p = v3().fromBufferAttribute(position, i);
        mesh.applyBoneTransform(i, p);
        p.applyMatrix4(mesh.matrixWorld);
        points.push(p);
      }
    });
    if (!points.length) return null;
    const max = points.reduce((m, p) => Math.max(m, p.distanceTo(from)), 0);
    const far = points.filter((p) => p.distanceTo(from) >= max * fraction);
    return far.reduce((s, p) => s.add(p), v3()).multiplyScalar(1 / far.length);
  }

  _measureThumb(hand) {
    const bones = [0, 1, 2].map((i) => this.bone(hand, `thumb_${i}`));
    if (bones.some((b) => !b)) return null;
    const contact = this._padOf(hand, bones[2], this.tune.thumbPadAt);
    hand.tips.set('thumb', contact);
    // Joints in hand space; the core is the middle of the flesh behind the pad.
    const palm = this.bone(hand, 'hand');
    const inverse = palm.getWorldQuaternion(new THREE.Quaternion()).invert();
    const [p0, p1, p2] = bones.map((b) => palm.worldToLocal(b.getWorldPosition(v3())));
    const [q0, q1, q2] = bones.map((b) => inverse.clone().multiply(b.getWorldQuaternion(new THREE.Quaternion())));
    const core = new THREE.Vector3(contact.x, contact.y, 0);
    return { rest: { p0, p1, p2, q0, q1, q2, core, radius: contact.z }, x: null };
  }

  // The ball at the end of a finger: centre in the bone's own space and radius.
  _ballOf(hand, distal) {
    const points = [];
    this._eachVertexOf(hand, distal, (world) => points.push(distal.worldToLocal(world.clone())));
    const length = Math.max(...points.map((q) => q.y));
    const middle = (list, k) => (Math.max(...list.map((q) => q[k])) + Math.min(...list.map((q) => q[k]))) / 2;
    const flesh = points.filter((q) => q.y > length * 0.55 && q.y < length * 0.8);
    const z = middle(flesh, 'z');
    const radius = Math.max(...flesh.map((q) => q.z)) - z;
    return { centre: new THREE.Vector3(middle(flesh, 'x'), length - radius, z), radius };
  }

  // The point of skin on the pad of a last segment that touches, `at` of the way
  // from the joint to the end, in the bone's own space (+Y ahead, +Z pad).
  _padOf(hand, distal, at) {
    const points = [];
    this._eachVertexOf(hand, distal, (world) => points.push(distal.worldToLocal(world.clone())));
    const length = Math.max(...points.map((q) => q.y));
    const flesh = points.filter((q) => Math.abs(q.y - length * at) < length * (1 - at));
    const middle = flesh.reduce((sum, q) => sum + q.x, 0) / flesh.length;
    return new THREE.Vector3(middle, length * at, Math.max(...flesh.map((q) => q.z)));
  }

  // Farthest vertex mostly weighted to the distal bone = the fingertip.
  _findTip(hand, distal) {
    let best = null;
    const head = distal.getWorldPosition(v3());
    this._eachVertexOf(hand, distal, (world) => {
      const d = world.distanceTo(head);
      if (!best || d > best.d) best = { p: world.clone(), d };
    });
    return best?.p ?? null;
  }

  // Calls visit(worldPosition) for the skin vertices that mostly follow `bone`.
  _eachVertexOf(hand, distal, visit) {
    hand.scene.traverse((mesh) => {
      if (!mesh.isSkinnedMesh) return;
      const boneIndex = mesh.skeleton?.bones.indexOf(distal) ?? -1;
      if (boneIndex < 0) return;
      const position = mesh.geometry.getAttribute('position');
      const skinIndex = mesh.geometry.getAttribute('skinIndex');
      const skinWeight = mesh.geometry.getAttribute('skinWeight');
      const world = v3();
      for (let i = 0; i < position.count; i++) {
        let weight = 0;
        for (let c = 0; c < skinIndex.itemSize; c++) {
          if (skinIndex.getComponent(i, c) === boneIndex) weight += skinWeight.getComponent(i, c);
        }
        if (weight < 0.5) continue;
        world.fromBufferAttribute(position, i);
        mesh.applyBoneTransform(i, world);
        world.applyMatrix4(mesh.matrixWorld);
        visit(world);
      }
    });
  }

  // Place the hand rigidly so the knuckles run along the tube beside the home
  // keys, palm toward the tube, fingers pointing to the front.
  _fitBase(hand) {
    const home = HOME[hand.side];
    const sections: Record<string, any> = {};
    const contacts = {};
    // Points marked with the mouse (Low C: all six main fingers pressing) win
    // over the key parts, whose heights are off (they are back levers).
    const marked = (f) => this.restPoints?.[hand.side]?.[f] ?? null;
    for (const f of MAIN) {
      contacts[f] = marked(f)?.p.clone() ?? this.contacts(home[f]);
      if (!contacts[f]) return false;
      let sec = this._tubeAt(contacts[f]);
      // The slice can fail on the lower body (guards, bow): a mark knows its
      // surface normal, so put the tube centre one body radius behind it.
      if ((!sec || sec.radius < 0.012) && marked(f)) {
        const radius = 0.02;
        sec = { center: contacts[f].clone().addScaledVector(marked(f).n, -(radius + 0.007)), radius };
      }
      if (!sec) return false;
      sections[f] = sec;
    }
    const axis = sections.index.center.clone().sub(sections.ring.center).normalize();
    // Front = away from the octave thumb key, which sits on the back.
    const front = this._front(axis);
    if (!front) return false;
    hand.tube = { axis, front };
    // Orientation variant (key G cycles them): 0 normal, 1 rolled 180 deg on
    // the same side, 2 mirrored to the other side, 3 index below the ring.
    const variant = (this.tune.variant?.[hand.side] ?? 0) % 4;
    const flipAcross = variant === 1 || variant === 3;
    const palmSign = hand.palmSign * (variant === 1 || variant === 2 ? -1 : 1);
    const across = axis.clone().multiplyScalar(flipAcross ? 1 : -1);
    // Palm faces the tube, so the hand sits on the side its chirality dictates.
    const side = new THREE.Vector3().crossVectors(across, front).multiplyScalar(-palmSign).normalize();
    hand.tube = { axis, front, side, sections };

    const grip = this.tune.grip[hand.side];
    const targets = MAIN.map((f) => sections[f].center.clone()
      .addScaledVector(side, grip.side).addScaledVector(front, grip.front).addScaledVector(axis, grip.along));

    // Target frame: knuckle line along the tube, wrist out to the side.
    const forward = perp(front.clone().multiplyScalar(Math.cos(grip.turn)).addScaledVector(side, -Math.sin(grip.turn)), across).normalize();
    const src = frameMatrix(hand.restFrame.across, hand.restFrame.forward);
    const { drop } = grip;
    const dst = frameMatrix(
      across.clone().multiplyScalar(Math.cos(drop)).addScaledVector(forward, Math.sin(drop)),
      forward.clone().multiplyScalar(Math.cos(drop)).addScaledVector(across, -Math.sin(drop)),
    );
    const rotation = dst.clone().multiply(src.transpose());
    if (grip.roll) {
      const along = v3().setFromMatrixColumn(dst, 1);
      rotation.premultiply(new THREE.Matrix4().makeRotationAxis(along, grip.roll * hand.palmSign));
    }
    const q = new THREE.Quaternion().setFromRotationMatrix(rotation);

    const restMean = MAIN.reduce((s, f) => s.add(hand.knuckleRest[f]), v3()).multiplyScalar(1 / MAIN.length);
    const targetMean = targets.reduce((s, p) => s.add(p), v3()).multiplyScalar(1 / targets.length);
    const translation = targetMean.clone().sub(restMean.applyMatrix4(rotation));

    hand.baseQuat = q.clone().multiply(hand.handQuatRest).normalize();
    hand.forearmQuat = null; // re-picked on the next pose
    hand.baseWrist = hand.wristRest.clone().applyMatrix4(rotation).add(translation);
    const handWorld = new THREE.Matrix4().compose(hand.baseWrist, hand.baseQuat, hand.handScaleRest);
    const rootWorld = handWorld.multiply(hand.handFromRoot);
    const local = this.handsRoot.matrixWorld.clone().invert().multiply(rootWorld);
    hand.rootBasePos = v3();
    hand.rootBaseQuat = new THREE.Quaternion();
    local.decompose(hand.rootBasePos, hand.rootBaseQuat, v3());

    // Thumb anchors on the back of the tube.
    const back = front.clone().negate();
    if (hand.side === 'L') {
      const oct = this.contacts('OCT');
      const ref = oct ? this._tubeAt(oct) : null;
      const base = ref ?? sections.index;
      const centre = base.center.clone();
      hand.thumbRest = centre.clone().addScaledVector(back, base.radius + this.tune.thumbBack).addScaledVector(axis, -0.012);
    } else {
      // Thumb hook: behind the tube, a bit below the index finger.
      const centre = sections.index.center.clone().lerp(sections.middle.center, 0.4);
      hand.thumbRest = centre.addScaledVector(back, sections.index.radius + this.tune.thumbBack);
    }
    return true;
  }

  // ---------------------------------------------------------------- posing
  _reset(hand) {
    this._resetBones(hand);
    hand.root.position.copy(hand.rootRest.pos);
    hand.root.quaternion.copy(hand.rootRest.quat);
    hand.root.scale.copy(hand.rootRest.scale).multiplyScalar(this.handScale);
    hand.current.clear();
  }

  _resetBones(hand) {
    hand.root.traverse((o) => {
      const q = o.isBone ? hand.rest.get(o.name) : null;
      if (q) o.quaternion.copy(q);
    });
  }

  _pose(hand, amount) {
    hand.palmOffset = this._lean(hand, amount); // reads the last pose, so it goes first
    this._resetBones(hand);
    hand.root.position.lerp(hand.rootBasePos, amount);
    hand.root.quaternion.slerp(hand.rootBaseQuat, amount);
    hand.root.position.add(hand.palmOffset);
    this.handsRoot.updateMatrixWorld(true);
    this._aimForearm(hand, amount);
    this.handsRoot.updateMatrixWorld(true);
    this._solveFingers(hand, amount);
    this._followHelpers(hand);
    hand.scene.updateMatrixWorld(true);
    hand.posed = true;
  }

  // Helper bones: *_h turns half of its joint, so a fold keeps its volume;
  // forearm_a does not twist and forearm_b twists half, so the forearm wrings
  // along its whole length, like the real radius and ulna, not at the elbow.
  _followHelpers(hand) {
    for (const [helper, bone] of hand.halves) helper.quaternion.copy(hand.rest.get(bone.name)).slerp(bone.quaternion, 0.5);
    const forearm = this.bone(hand, 'forearm');
    const still = this.bone(hand, 'forearm_a');
    if (!forearm || !still) return;
    const rest = hand.rest.get(forearm.name);
    const turn = rest.clone().invert().multiply(forearm.quaternion);
    const twist = new THREE.Quaternion(0, turn.y, 0, turn.w).normalize();
    still.quaternion.copy(forearm.quaternion).multiply(twist.invert());
    this.bone(hand, 'forearm_b').quaternion.copy(still.quaternion).slerp(forearm.quaternion, 0.5);
    this.bone(hand, 'forearm_h').quaternion.copy(rest).slerp(still.quaternion, 0.5);
  }

  // The hand shifts a little toward whatever its fingers do not reach: palm and
  // side keys, the far pinky keys. It closes the gaps left by the last pose and
  // always tends back to the grip. Fingers and thumb are solved after it, so they
  // stay on whatever they are holding.
  _lean(hand, amount) {
    hand.lean ??= v3();
    const gaps = [];
    if (hand.posed) {
      for (const key of this.active) {
        if (this.keysMeta[key]?.hand !== hand.side) continue;
        const finger = this._fingerOf(key);
        if (HAND_KEYS.has(key)) {
          const spot = this._baseSpot(hand, key);
          if (spot) gaps.push(spot.to.sub(spot.at));
        } else if (finger && finger !== 'thumb' && hand.debugTargets?.has(finger)) {
          const miss = hand.debugTargets.get(finger).clone().sub(this._tipWorld(hand, finger));
          if (miss.length() > 0.0004) gaps.push(miss);
        }
      }
    }
    // On a new set of keys the hand first lets go of the old lean, so a note looks
    // the same whichever note it comes from.
    const held = [...this.active].filter((key) => this.keysMeta[key]?.hand === hand.side).join();
    if (hand.held !== held) { hand.held = held; hand.letGo = this.tune.letGo[hand.side]; }
    hand.lean.multiplyScalar(1 - amount * Math.max(gaps.length ? 0.03 : 0.5, hand.letGo));
    hand.letGo *= 1 - amount * 0.25;
    for (const gap of gaps) hand.lean.addScaledVector(gap, amount * 0.7 / gaps.length);
    return hand.lean.clampLength(0, this.tune.palmPush[hand.side]).clone();
  }

  // The point of a finger's first segment nearest a palm / side key (`at`), and
  // where that point has to go to press it (`to`).
  _baseSpot(hand, key) {
    const { finger, from, to } = HAND_KEYS.get(key);
    const spot = this._keySpot(key, hand);
    if (!spot) return null;
    const [a, b] = [1, 2].map((i) => this.bone(hand, `${finger}_${i}`).getWorldPosition(v3()));
    // these touch pieces are tall: any height of theirs will do
    const half = Math.max(0, this._halfHeight(key) - 0.004);
    let best = null;
    for (let i = 0; i <= 6; i++) {
      const at = a.clone().lerp(b, from + (to - from) * (i / 6));
      const goal = spot.p.clone().addScaledVector(spot.n, this.tune.flankRadius[hand.side]);
      goal.addScaledVector(hand.tube.axis, THREE.MathUtils.clamp(at.clone().sub(goal).dot(hand.tube.axis), -half, half));
      const gap = goal.distanceTo(at);
      if (!best || gap < best.gap) best = { at, to: goal, gap };
    }
    return best;
  }

  // Turn a finger at its knuckle until its first segment lies on the key.
  _pressWithBase(hand, finger, amount) {
    const keys = [...this.active].filter((key) => HAND_KEYS.get(key)?.finger === finger && this.keysMeta[key]?.hand === hand.side);
    hand.press ??= {};
    const before = hand.press[finger] ?? new THREE.Quaternion();
    const goal = new THREE.Quaternion();
    const bone = this.bone(hand, `${finger}_1`);
    if (keys.length) {
      const root = bone.getWorldPosition(v3());
      const from = v3();
      const to = v3();
      for (const key of keys) {
        const spot = this._baseSpot(hand, key);
        if (!spot) continue;
        from.add(spot.at.sub(root).normalize());
        to.add(spot.to.sub(root).normalize());
      }
      goal.setFromUnitVectors(from.normalize(), to.normalize());
      const turn = 2 * Math.acos(Math.min(1, Math.abs(goal.w)));
      // another finger holds a key, so the hand cannot shift much: this one opens more
      const busy = [...this.active].some((key) => this.keysMeta[key]?.hand === hand.side && !HAND_KEYS.has(key) && this._fingerOf(key) !== 'thumb');
      const limit = busy ? 0.6 : this.tune.basePress[hand.side];
      if (turn > limit) goal.slerp(new THREE.Quaternion(), 1 - limit / turn);
    }
    const now = before.clone().slerp(goal, amount);
    hand.press[finger] = now;
    if (Math.abs(now.w) > 1 - 1e-9) return;
    const parent = bone.parent.getWorldQuaternion(new THREE.Quaternion());
    const world = now.clone().multiply(bone.getWorldQuaternion(new THREE.Quaternion()));
    bone.quaternion.copy(parent.invert().multiply(world)).normalize();
    bone.updateMatrixWorld(true);
  }

  _halfHeight(key) {
    const spot = this._keySurface?.get(key);
    if (!spot) return 0;
    spot.half ??= new THREE.Box3().setFromObject(spot.mesh).getSize(v3()).y / 2;
    return spot.half;
  }

  _aimForearm(hand, amount) {
    const forearm = this.bone(hand, 'forearm');
    const handBone = this.bone(hand, 'hand');
    if (!forearm || !handBone || this.forearmBlend <= 0) return;
    const upper = this.bone(hand, 'upperarm');
    if (upper && hand.upperLen) {
      this._solveArm(hand, upper, forearm, handBone);
      return;
    }
    // Bones are reset every frame, so the forearm gets its full target pose
    // here (no per-frame `amount`, which would never accumulate); smoothing
    // comes from the root and the fingertips, which persist between frames.
    hand.forearmQuat ??= this._pickForearm(hand, handBone);
    const restWorld = forearm.getWorldQuaternion(new THREE.Quaternion());
    const parentWorld = forearm.parent.getWorldQuaternion(new THREE.Quaternion());
    const world = restWorld.slerp(hand.forearmQuat, this.forearmBlend);
    forearm.quaternion.copy(parentWorld.invert().multiply(world)).normalize();
    this.handsRoot.updateMatrixWorld(true);

    // Slide the arm back so the wrist stays on its fitted point...
    const wristNow = handBone.getWorldPosition(v3());
    const target = hand.baseWrist.clone().add(hand.palmOffset ?? v3());
    hand.root.position.add(target.sub(wristNow));
    this.handsRoot.updateMatrixWorld(true);
    // ...and keep the palm where it was fitted (the wrist bends, the hand doesn't).
    const forearmNow = forearm.getWorldQuaternion(new THREE.Quaternion());
    handBone.quaternion.copy(forearmNow.invert().multiply(hand.baseQuat)).normalize();
    handBone.updateMatrixWorld(true);
  }

  // The player's shoulders, from where the mouth is: the mouthpiece tip. The
  // mesh's upper arm ends at a cut short of the real shoulder joint, so this
  // is where that cut goes. Body frame: forward = the way the bell/pearls face
  // (+front), up = world up, the player's right = forward x up.
  _shoulderPoint(hand) {
    const tip = this._mouthTip();
    if (!tip || !hand.tube) return null;
    const b = this.tune.body;
    const up = new THREE.Vector3(0, 1, 0);
    const forward = perp(hand.tube.front.clone(), up).normalize();
    const right = new THREE.Vector3().crossVectors(forward, up).normalize();
    return tip.clone()
      .addScaledVector(forward, -b.back)
      .addScaledVector(up, -(hand.side === 'R' ? b.dropR : b.dropL))
      .addScaledVector(right, (hand.side === 'R' ? 1 : -1) * b.halfWidth)
      .addScaledVector(right, b.bodyShift);
  }

  // Mouthpiece tip (world): the end of the mouthpiece/reed farthest from the body.
  _mouthTip() {
    if (this._tip) return this._tip;
    const root = this.saxBody?.();
    if (!root) return null;
    const box = new THREE.Box3();
    root.traverse((o) => {
      const name = `${o.name} ${o.userData?.sourceName ?? ''}`;
      if (o.isMesh && /boquilha|palheta|mouth ?piece/i.test(name)) box.expandByObject(o);
    });
    if (box.isEmpty()) return null;
    const saxBox = new THREE.Box3().setFromObject(root);
    const saxCenter = saxBox.getCenter(v3());
    // the tip is the mouthpiece box corner farthest (horizontally) from the sax centre
    const c = box.getCenter(v3());
    const dir = perp(c.clone().sub(saxCenter), new THREE.Vector3(0, 1, 0)).normalize();
    const half = box.getSize(v3()).multiplyScalar(0.5);
    this._tip = c.addScaledVector(dir, Math.abs(dir.x) * half.x + Math.abs(dir.z) * half.z);
    return this._tip;
  }

  // Elbow for a shoulder S and a wrist W. With both fixed the elbow can still go
  // around the line between them: it hangs down and out, and swivels as far as
  // it helps to keep the wrist straight, as people do.
  _elbow(hand, S, W, neutral) {
    const { axis, front, side } = hand.tube;
    const p = this.tune.elbowPole;
    const L1 = hand.upperLen;
    const L2 = hand.reach;
    const c = Math.min(W.distanceTo(S), 0.98 * (L1 + L2));
    const dir = W.clone().sub(S).normalize();
    const cosA = THREE.MathUtils.clamp((L1 * L1 + c * c - L2 * L2) / (2 * L1 * c), -1, 1);
    const sinA = Math.sqrt(1 - cosA * cosA);
    const hint = v3().addScaledVector(axis, -p.down).addScaledVector(side, p.out[hand.side]).addScaledVector(front, -p.back[hand.side]);
    const hang = perp(hint, dir).normalize();
    const straight = new THREE.Vector3(0, 1, 0).applyQuaternion(neutral);
    const at = (swivel) => {
      const pole = hang.clone().applyAxisAngle(dir, swivel);
      const E = S.clone().addScaledVector(dir, L1 * cosA).addScaledVector(pole, L1 * sinA);
      const bend = straight.angleTo(W.clone().sub(E));
      return { E, pole, bend, cost: bend * bend + p.stay * swivel * swivel };
    };
    let swivel = 0;
    for (let step = p.swivel / 4; step > 0.005; step /= 2) {
      for (let k = 0; k < 4; k++) {
        const next = [swivel - step, swivel + step].filter((a) => Math.abs(a) <= p.swivel)
          .find((a) => at(a).cost < at(swivel).cost);
        if (next === undefined) break;
        swivel = next;
      }
    }
    return at(swivel);
  }

  // Two-bone arm (upper arm + forearm): shoulder anchored behind/above the
  // wrist, elbow bending down and out, forearm twisted so the wrist stays as
  // close to its natural bend as possible. Wrist and palm stay on the fit.
  _solveArm(hand, upper, forearm, handBone) {
    const { axis, front, side } = hand.tube;
    const t = this.tune.arm[hand.side];
    const L1 = hand.upperLen;
    const L2 = hand.reach;
    const W = hand.baseWrist.clone().add(hand.palmOffset ?? v3());
    let S = this._shoulderPoint(hand);
    if (!S) {
      const toShoulder = v3().addScaledVector(front, -t.back).addScaledVector(axis, t.up)
        .addScaledVector(side, t.out).normalize();
      S = W.clone().addScaledVector(toShoulder, Math.hypot(L1, L2) * t.reach);
    }

    // Move the whole rig so the shoulder sits on S.
    hand.root.position.add(S.clone().sub(upper.getWorldPosition(v3())));
    this.handsRoot.updateMatrixWorld(true);

    const handRestLocal = hand.rest.get(handBone.name) ?? new THREE.Quaternion();
    // how the forearm would lie with a straight wrist
    const neutral = hand.baseQuat.clone().multiply(handRestLocal.clone().invert());
    const { E, pole } = this._elbow(hand, S, W, neutral);

    const swing = (bone, from, to) => {
      const q = new THREE.Quaternion().setFromUnitVectors(from.normalize(), to.normalize());
      const world = q.multiply(bone.getWorldQuaternion(new THREE.Quaternion()));
      const parent = bone.parent.getWorldQuaternion(new THREE.Quaternion());
      bone.quaternion.copy(parent.invert().multiply(world)).normalize();
      this.handsRoot.updateMatrixWorld(true);
    };
    swing(upper, forearm.getWorldPosition(v3()).sub(S), E.clone().sub(S));
    // Roll the upper arm about itself so the mesh's elbow tip points to the
    // pole side (otherwise the crease can face out = elbow bent backwards).
    if (hand.elbowOutLocal) {
      const upAxis = E.clone().sub(S).normalize();
      const now = perp(hand.elbowOutLocal.clone().applyQuaternion(upper.getWorldQuaternion(new THREE.Quaternion())), upAxis);
      const want = perp(pole, upAxis);
      if (now.lengthSq() > 1e-10 && want.lengthSq() > 1e-10) {
        now.normalize();
        want.normalize();
        const angle = Math.atan2(upAxis.dot(new THREE.Vector3().crossVectors(now, want)), now.dot(want));
        const world = new THREE.Quaternion().setFromAxisAngle(upAxis, angle)
          .multiply(upper.getWorldQuaternion(new THREE.Quaternion()));
        const parent = upper.parent.getWorldQuaternion(new THREE.Quaternion());
        upper.quaternion.copy(parent.invert().multiply(world)).normalize();
        this.handsRoot.updateMatrixWorld(true);
      }
    }
    const elbowNow = forearm.getWorldPosition(v3());
    swing(forearm, handBone.getWorldPosition(v3()).sub(elbowNow), W.clone().sub(elbowNow));

    // Forearm twist (pronation) that keeps the wrist closest to natural.
    const twistAxis = W.clone().sub(elbowNow).normalize();
    const base = forearm.getWorldQuaternion(new THREE.Quaternion());
    let best = { q: base, d: Infinity };
    // limited to +-70 deg: more than that twists the elbow skin
    for (let k = -7; k <= 7; k++) {
      const q = new THREE.Quaternion().setFromAxisAngle(twistAxis, (k * Math.PI) / 18).multiply(base);
      const d = 2 * Math.acos(Math.min(1, Math.abs(q.dot(neutral))));
      if (d < best.d) best = { q, d };
    }
    const parent = forearm.parent.getWorldQuaternion(new THREE.Quaternion());
    forearm.quaternion.copy(parent.invert().multiply(best.q)).normalize();
    this.handsRoot.updateMatrixWorld(true);

    // Clean up any residual error so the wrist is exactly on the fit, then the palm.
    hand.root.position.add(W.clone().sub(handBone.getWorldPosition(v3())));
    this.handsRoot.updateMatrixWorld(true);
    const forearmNow = forearm.getWorldQuaternion(new THREE.Quaternion());
    handBone.quaternion.copy(forearmNow.invert().multiply(hand.baseQuat)).normalize();
    handBone.updateMatrixWorld(true);
    hand.debugArm = { S, E, W };
  }

  // The arm mesh is rigid on the forearm bone (elbow bend included), so pick
  // the forearm's world orientation that best balances: wrist near its natural
  // (rest) bend, forearm going down/back/out from the wrist, upper arm rising
  // toward the shoulder. Brute force over ~240 rotations around the neutral.
  _pickForearm(hand, handBone) {
    const { axis, front, side } = hand.tube;
    const e = ELBOW[hand.side];
    const s = this.tune.shoulder;
    const wantDown = v3().addScaledVector(front, -e.back).addScaledVector(side, e.out)
      .addScaledVector(axis, -e.down).normalize();               // wrist -> elbow
    const wantUpper = v3().addScaledVector(axis, s.up).addScaledVector(front, -s.back)
      .addScaledVector(side, s.out).normalize();                  // elbow -> shoulder
    const handRestLocal = hand.rest.get(handBone.name) ?? new THREE.Quaternion();
    const neutral = hand.baseQuat.clone().multiply(handRestLocal.clone().invert());
    const toWristLocal = handBone.position.clone().normalize();  // elbow -> wrist, forearm space
    const upperLocal = hand.upperArmLocal;

    const score = (q) => {
      const wristDev = 2 * Math.acos(Math.min(1, Math.abs(q.dot(neutral))));
      if (wristDev > this.tune.wristBendMax) return Infinity;
      const down = toWristLocal.clone().applyQuaternion(q).negate().angleTo(wantDown);
      const up = upperLocal ? upperLocal.clone().applyQuaternion(q).angleTo(wantUpper) : 0;
      const w = this.tune.armWeights;
      return w.wrist * wristDev + w.forearm * down + w.upperArm * up;
    };
    let best = { q: neutral.clone(), s: score(neutral) };
    const n = 40;
    for (let i = 0; i < n; i++) {
      // Fibonacci sphere of rotation axes
      const y = 1 - (2 * (i + 0.5)) / n;
      const r = Math.sqrt(1 - y * y);
      const phi = i * Math.PI * (3 - Math.sqrt(5));
      const ax = new THREE.Vector3(Math.cos(phi) * r, y, Math.sin(phi) * r);
      for (const angle of [0.2, 0.4, 0.6, 0.8, 1.0, 1.2]) {
        const q = new THREE.Quaternion().setFromAxisAngle(ax, angle).multiply(neutral);
        const sc = score(q);
        if (sc < best.s) best = { q, s: sc };
      }
    }
    return best.q;
  }

  // ---------------------------------------------------------------- fingers
  _fingerOf(key) {
    if (HAND_KEYS.has(key)) return null;
    if (KEY_FINGER[key]) return KEY_FINGER[key];
    const raw = String(this.keysMeta[key]?.finger ?? '').toLowerCase();
    return FINGERS.find((f) => raw.startsWith(f)) ?? null;
  }

  _targets(hand) {
    const { axis } = hand.tube;
    const home = HOME[hand.side];
    const byFinger = new Map();
    for (const key of this.active) {
      if (this.keysMeta[key]?.hand !== hand.side) continue;
      const finger = this._fingerOf(key);
      if (!finger) continue;
      if (!byFinger.has(finger)) byFinger.set(finger, []);
      byFinger.get(finger).push(key);
    }

    const targets = new Map();
    const normals = new Map();
    const spotsNow = new Map();
    const marked = this.restPoints?.[hand.side] ?? {};
    const based = new Set([...this.active].filter((key) => this.keysMeta[key]?.hand === hand.side).map((key) => HAND_KEYS.get(key)?.finger));
    for (const finger of FINGERS) {
      const keys = byFinger.get(finger) ?? [];
      if (finger === 'thumb') {
        const rest = marked.thumb ?? { p: hand.thumbRest, n: hand.tube.front.clone().negate() };
        const contact = (keys.includes('OCT') && this._surfaceOf('OCT', rest.n)) || rest;
        normals.set(finger, contact.n);
        spotsNow.set(finger, contact.p);
        const { rise, across, press, dip } = this.tune.hook;
        const lift = Math.max(0, hand.palmOffset?.dot(axis) ?? 0); // the hand goes up to a side key
        targets.set(finger, hand.side === 'R'
          ? contact.p.clone().addScaledVector(axis, rise - dip * lift).addScaledVector(hand.tube.side, -across).addScaledVector(contact.n, -press)
          : contact.p);
        continue;
      }
      // One finger covers two keys only when they touch (B and bis): press
      // between them. Otherwise it takes the one nearest its home key.
      const base = this._keySpot(home[finger], hand);
      const spots = keys.map((key) => this._keySpot(key, hand)).filter(Boolean)
        .sort((a, b) => a.p.distanceTo(base?.p ?? a.p) - b.p.distanceTo(base?.p ?? b.p));
      const [spot = null, next] = spots;
      if (spot && next && spot.p.distanceTo(next.p) < 0.02) spot.p.lerp(next.p, 0.5);
      const at = spot ?? base ?? marked[finger];
      if (!at) continue;
      normals.set(finger, at.n);
      spotsNow.set(finger, at.p);
      const target = at.p.clone().addScaledVector(at.n, hand.ball[finger] + (spot ? -this.tune.squash : this.tune.hover[finger]));
      // a free finger goes along when the hand leans, instead of stretching back
      if (!spot && this.tune.follow[hand.side] && hand.palmOffset) target.add(hand.palmOffset);
      // and it curls back a little toward the hand instead of staying stretched over the key
      // more so while its base presses a side key, or the tip would run into the F key
      const back = !spot && (based.has(finger) ? this.tune.curlBase[hand.side] : this.tune.curlBack[hand.side]?.[finger]);
      if (back) target.addScaledVector(this.bone(hand, `${finger}_1`).getWorldPosition(v3()).sub(target).normalize(), back);
      targets.set(finger, target);
    }
    hand.thumbNormal = normals.get('thumb');
    hand.normals = normals;
    hand.spots = spotsNow;
    return targets;
  }

  _solveFingers(hand, amount) {
    const targets = this._targets(hand);
    const palm = hand.palmLocal.clone().applyQuaternion(this.bone(hand, 'hand').getWorldQuaternion(new THREE.Quaternion()));
    hand.debugTargets = targets;
    for (const [finger, target] of targets) {
      let current = hand.current.get(finger);
      if (!current) current = this._tipWorld(hand, finger) ?? target.clone();
      current.lerp(target, amount);
      hand.current.set(finger, current);
      if (finger === 'thumb') {
        hand.thumbNormalNow = (hand.thumbNormalNow ?? hand.thumbNormal.clone()).lerp(hand.thumbNormal, amount).normalize();
        this._solveThumb(hand, current, hand.thumbNormalNow, amount < 1 ? amount * 0.6 : Infinity);
      } else {
        this._solveFinger(hand, finger, current, palm);
        if (finger === 'index' || finger === 'middle') this._pressWithBase(hand, finger, amount);
      }
    }
  }

  _tipWorld(hand, finger) {
    const distal = this.bone(hand, `${finger}_${SEGMENTS[finger]}`);
    const local = hand.tips.get(finger);
    return distal && local ? distal.localToWorld(local.clone()) : null;
  }

  // The knuckle swings the finger sideways (about the palm normal) until the
  // target lies in the plane where the finger curls; in that plane knuckle and
  // middle joint are solved, and the last joint follows the middle one.
  _solveFinger(hand, finger, target, palm) {
    const size = hand.lengths[finger];
    if (!size) return;
    const bones = [1, 2, 3].map((i) => this.bone(hand, `${finger}_${i}`));
    const toTarget = target.clone().sub(bones[0].getWorldPosition(v3()));

    // Hinge at rest, turned by `swing` about the palm normal: solve
    // a + b cos + c sin = aside for the target to be in the curl plane.
    const hinge = new THREE.Vector3(1, 0, 0).applyQuaternion(bones[0].getWorldQuaternion(new THREE.Quaternion()));
    const flat = perp(hinge, palm);
    const turned = new THREE.Vector3().crossVectors(palm, flat);
    const a = toTarget.dot(palm) * hinge.dot(palm) - size.aside;
    const b = toTarget.dot(flat);
    const c = toTarget.dot(turned);
    const middle = Math.atan2(c, b);
    const half = Math.acos(THREE.MathUtils.clamp(-a / Math.hypot(b, c), -1, 1));
    const wrap = (t) => Math.atan2(Math.sin(t), Math.cos(t));
    const swings = [wrap(middle + half), wrap(middle - half)].sort((p, q) => Math.abs(p) - Math.abs(q));
    const limit = this.tune.abduction[finger];
    const n = hinge.applyAxisAngle(palm, THREE.MathUtils.clamp(swings[0], -limit, limit)).normalize();
    const ahead = new THREE.Vector3().crossVectors(palm, n).normalize(); // straight finger
    const down = new THREE.Vector3().crossVectors(n, ahead);             // toward the palm

    const x = toTarget.dot(ahead);
    const y = toTarget.dot(down);
    const k = 1 + this.tune.dipCoupling[finger];
    const reach = (t) => {
      const [s, e] = [Math.sin(t * k), Math.cos(t * k)];
      const wx = size.l1 + size.l2 * Math.cos(t) + size.ahead * e - size.deep * s;
      const wy = size.l2 * Math.sin(t) + size.ahead * s + size.deep * e;
      return { wx, wy, error: Math.abs(Math.hypot(wx, wy) - Math.hypot(x, y)) };
    };
    const [low, high] = this.tune.pip;
    let bend = low;
    let step = (high - low) / 24;
    for (let i = 1; i <= 24; i++) if (reach(low + step * i).error < reach(bend).error) bend = low + step * i;
    for (let i = 0; i < 6; i++) {
      step /= 2;
      for (const t of [bend - step, bend + step]) {
        if (t >= low && t <= high && reach(t).error < reach(bend).error) bend = t;
      }
    }
    const { wx, wy } = reach(bend);
    const [mcpMin, mcpMax] = this.tune.mcp;
    const knuckle = THREE.MathUtils.clamp(Math.atan2(y, x) - Math.atan2(wy, wx), mcpMin, mcpMax);

    const parent = bones[0].parent.getWorldQuaternion(new THREE.Quaternion());
    [knuckle, knuckle + bend, knuckle + bend * k].forEach((angle, i) => {
      const along = ahead.clone().multiplyScalar(Math.cos(angle)).addScaledVector(down, Math.sin(angle));
      const world = new THREE.Quaternion().setFromRotationMatrix(frameMatrix(n, along));
      bones[i].quaternion.copy(parent.invert().multiply(world)).normalize();
      parent.copy(world);
    });
    bones[0].updateMatrixWorld(true);
  }

  // Point and normal on a key's touch piece, seen from outside along `normal`.
  // Kept in the piece's own space, so it goes down with the key when pressed.
  _surfaceOf(key, normal, centre = this.contacts(key), near = Infinity) {
    this._keySurface ??= new Map();
    let spot = this._keySurface.get(key);
    if (spot === null) return null;
    if (!spot) {
      const root = this.saxBody?.();
      if (!centre || !root) return null;
      const ray = new THREE.Raycaster(centre.clone().addScaledVector(normal, 0.03), normal.clone().negate(), 0, 0.06);
      const hit = ray.intersectObject(root, true).find((h) => h.face && h.object.visible && h.point.distanceTo(centre) < near);
      if (!hit) { this._keySurface.set(key, null); return null; }
      const n = hit.face.normal.clone();
      const world = n.clone().transformDirection(hit.object.matrixWorld);
      if (world.dot(normal) < 0) { n.negate(); world.negate(); }
      // a facet of a gem is not the way the key faces
      if (world.angleTo(normal) < 0.5) n.copy(normal).transformDirection(hit.object.matrixWorld.clone().invert());
      spot = { mesh: hit.object, p: hit.object.worldToLocal(hit.point.clone()), n };
      this._keySurface.set(key, spot);
    }
    return {
      p: spot.mesh.localToWorld(spot.p.clone()),
      n: spot.n.clone().transformDirection(spot.mesh.matrixWorld),
    };
  }

  // Where a finger lands on a key: the outer face of its touch piece, which
  // sinks with the key.
  _keySpot(key, hand) {
    const contact = this.contacts(key);
    if (!contact) return null;
    const at = this.tune.keyAt[key];
    if (at) contact.addScaledVector(hand.tube.axis, at.up);
    const facing = this.restPoints?.[hand.side]?.[FACES_LIKE[key]]?.n ?? this._frontOf(key, hand.tube.axis) ?? hand.tube.front;
    const spot = this._surfaceOf(key, facing, contact, 0.009) ?? { p: contact, n: facing.clone() };
    if (at) spot.p.addScaledVector(spot.n, at.out);
    return spot;
  }

  // The fingers holding a key right now: where each one presses, and the way
  // to the side of the sax where that hand comes from.
  pressing() {
    const out = new Map();
    for (const key of this.active) {
      const hand = this.hands.get(this.keysMeta[key]?.hand);
      if (!hand?.ready) continue;
      const part = HAND_KEYS.get(key);
      const finger = part?.finger ?? this._fingerOf(key);
      const point = part ? this.contacts(key) : hand.spots?.get(finger);
      if (finger && point) out.set(part ? key : hand.side + finger, { id: part ? key : hand.side + finger, side: hand.side, finger, base: !!part, point: point.clone(), out: hand.tube.side.clone().multiplyScalar(0.05) });
    }
    return [...out.values()];
  }

  // Thumb: the pad lies on the surface at `target` (outward normal `normal`).
  _solveThumb(hand, target, normal, step) {
    const thumb = hand.thumb;
    if (!thumb) return;
    const palm = this.bone(hand, 'hand');
    const size = 1 / palm.getWorldScale(v3()).x; // world metres -> hand units
    const point = palm.worldToLocal(target.clone().addScaledVector(normal, -this.tune.squash));
    const n = normal.clone().applyQuaternion(palm.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
    let hold = this.tune.thumbHold[hand.side];
    const mark = this.restPoints?.[hand.side]?.thumb;
    if (hold && mark) {
      const { out, up, side } = this.tune.hook.tip;
      hold = { ...hold, avoid: palm.worldToLocal(mark.p.clone().addScaledVector(mark.n, out).addScaledVector(hand.tube.axis, up).addScaledVector(hand.tube.side, side)) };
    }
    const pose = solveThumb(thumb.rest, point, n, size, thumb.x, step, hold);
    thumb.x = pose.x;
    thumb.cost = pose.cost;
    let parent = new THREE.Quaternion();
    pose.turns.forEach((world, i) => {
      this.bone(hand, `thumb_${i}`).quaternion.copy(parent.clone().invert().multiply(world)).normalize();
      parent = world;
    });
    this.bone(hand, 'thumb_0').updateMatrixWorld(true);
  }

  // ---------------------------------------------------------------- debug
  // Spheres on every finger target (green = pressing, yellow = hovering),
  // tube centres (blue) and the thumb anchors (magenta). Toggle with setDebug.
  setDebug(scene, on) {
    if (this._debug) { this._debug.removeFromParent(); this._debug = null; }
    if (!on) return;
    this._debug = new THREE.Group();
    this._debug.name = '__handDebug';
    scene.add(this._debug);
  }

  _drawDebug() {
    const g = this._debug;
    g.clear();
    this._debugGeo ??= new THREE.SphereGeometry(1, 10, 6);
    this._debugMat ??= new Map();
    const ball = (p, color, size = 0.003) => {
      if (!this._debugMat.has(color)) this._debugMat.set(color, new THREE.MeshBasicMaterial({ color, depthTest: false }));
      const m = new THREE.Mesh(this._debugGeo, this._debugMat.get(color));
      m.renderOrder = 999;
      m.scale.setScalar(size);
      m.position.copy(p);
      g.add(m);
    };
    for (const hand of this.hands.values()) {
      if (!hand.ready) continue;
      for (const s of Object.values<any>(hand.tube.sections)) ball(s.center, 0x3399ff, 0.004);
      ball(hand.thumbRest, 0xff33cc);
      if (hand.debugArm) {
        ball(hand.debugArm.S, 0xff3333, 0.008); // shoulder
        ball(hand.debugArm.E, 0xff8800, 0.007); // elbow
      }
      for (const [finger, t] of hand.debugTargets ?? []) {
        const pressing = [...this.active].some((k) => this.keysMeta[k]?.hand === hand.side && this._fingerOf(k) === finger);
        ball(t, pressing ? 0x33ff66 : 0xffcc33);
      }
    }
  }
}
