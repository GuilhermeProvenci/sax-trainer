// Abre o sax em peças e fecha de novo. Mexe só na posição dos nós (o giro das
// chaves é do SaxMechanism), então uma chave funciona mesmo fora do lugar.
//
// Tudo em unidades do modelo. Cada unidade é um conjunto móvel ou um grupo de peças
// paradas, com dois movimentos: `spread` (o sax inteiro aberto) e `apart` (a peça
// escolhida desmontada em sapatilha, copo, braço, rubi).
import type { Vec3 } from '../core/types.ts';
import * as THREE from 'three';

const v = (x, y, z) => new THREE.Vector3(x, y, z);

// Para onde cada unidade vai com o sax aberto, visto da frente e um pouco da direita.
const SPREAD: Record<string, Vec3> = {
  C_SMALL: [112, 62, 40], B: [86, 40, 34], BIS: [116, 14, 40], A: [84, -4, 34], G: [104, -26, 38], FRONT_F: [86, 74, 34], FRONT_F_LEVER: [58, 92, 26],
  GS_CUP: [70, -30, 40], GS_TOUCH: [104, -64, 40],
  LOW_CS_TOUCH: [118, 10, 10], LOW_B: [138, 0, 30], LOW_BB: [168, 14, 40], LOW_CS_CUP: [-4, -46, 90],
  FS: [-52, 6, 84], F: [-34, 0, 104], E: [-34, -8, 104], D: [-34, -16, 104],
  LOW_C: [-58, -26, 84], LOW_EB: [-112, -14, 6], ALT_FS: [-86, -20, -10],
  HIGH_FS_CUP: [-88, 50, 40], HIGH_FS_TOUCH: [-124, -10, 50],
  SIDE_E: [-150, 40, 40], SIDE_C_TOUCH: [-178, 20, 40], SIDE_C_CUP: [-74, 28, 34], SIDE_BB_TOUCH: [-204, 4, 40], SIDE_BB_CUP: [-74, 6, 34],
  PALM_D: [58, 46, -110], PALM_EB: [92, 66, -96], PALM_F: [128, 84, -80],
  OCT_THUMB: [-70, 44, -40], OCT_SWIVEL: [-46, 50, -16], OCT_BODY: [-64, 66, 6], OCT_NECK_PIN: [-32, 72, 24], OCT_NECK: [-2, 120, 0],
  NECK: [-10, 58, 0], NECK_VENT: [-10, 58, 0], MOUTH: [-54, 75, 0], LIGATURE: [-96, 91, 0], REED: [-64, 49, 0], GUARDS: [104, -46, 30],
};
// Para que lado cada peça sai do tubo: a direção em que a sapatilha se afasta do furo.
const OUT: Record<string, Vec3> = {
  upper: [0.82, 0, 0.57], lower: [0.65, 0, 0.76], side: [-0.83, 0, 0.56], front: [0, 0, 1],
};
const AXIS: Vec3 = [-0.93, 0.36, 0]; // da boquilha, para fora da boca do tudel
const OUT_OF: Record<string, Vec3> = {
  C_SMALL: OUT.upper, B: OUT.upper, BIS: OUT.upper, A: OUT.upper, G: OUT.upper, FRONT_F: OUT.upper, FRONT_F_LEVER: OUT.upper,
  GS_CUP: OUT.lower, GS_TOUCH: [0.7, 0, -0.7], FS: OUT.lower, F: OUT.lower, E: OUT.lower, D: OUT.lower,
  LOW_CS_TOUCH: [0.7, 0, -0.7], LOW_B: OUT.front, LOW_BB: OUT.front, LOW_CS_CUP: OUT.front, LOW_C: OUT.front, LOW_EB: [-0.92, -0.24, -0.3],
  ALT_FS: [-0.92, 0, -0.38], HIGH_FS_CUP: [0.69, 0, 0.72], HIGH_FS_TOUCH: [-0.4, 0, 0.9],
  SIDE_E: [0.4, 0, 0.92], SIDE_C_TOUCH: OUT.side, SIDE_C_CUP: OUT.side, SIDE_BB_TOUCH: OUT.side, SIDE_BB_CUP: OUT.side,
  PALM_D: [0.64, 0, -0.77], PALM_EB: [0.82, 0, -0.57], PALM_F: [0.98, 0, -0.19],
  OCT_THUMB: [-0.9, 0, -0.4], OCT_SWIVEL: [-0.95, 0, 0.3], OCT_BODY: [-0.9, 0.3, 0.3], OCT_NECK_PIN: [-0.7, 0.2, 0.7], OCT_NECK: [-0.1, 1, 0],
  NECK: [-0.05, 1, 0], NECK_VENT: [-0.05, 1, 0], MOUTH: AXIS, LIGATURE: AXIS, REED: [-0.36, -0.93, 0], GUARDS: OUT.front,
};
const LIFT = 30;        // o quanto a peça escolhida sai do tubo ao desmontar
const LIFT_OF = { NECK: 30, MOUTH: 40, LIGATURE: 84, REED: 22, OCT_NECK: 62, GUARDS: 46, OCT_SWIVEL: 14, OCT_BODY: 22, OCT_NECK_PIN: 34, OCT_THUMB: 26 };
// Camadas, da mais perto do furo à mais longe, ao longo de OUT.
const LAYER = { resonator: -20, pad: -11, cup: 0, arm: 13, holder: 23, roller: 28, touch: 29 };

const GHOST = 0.1;
const GHOST_BODY = 0.17;

const kindOf = (mesh, padBox) => {
  const source = mesh.userData.sourceName ?? '';
  const material = mesh.material.name;
  if (material === 'pad_leather') return 'pad';
  if (material === 'ruby') return 'touch';
  if (material === 'black plastic.001') return 'roller';
  if (source.startsWith('valve lids')) return 'cup';
  if (/^(sax key|keys, right|Keys, left)/.test(source)) return 'holder';
  if (padBox && source.startsWith('peças novas brass') && padBox.containsBox(boxOf(mesh))) return 'resonator';
  return 'arm';
};
// na oitava, cada conjunto é uma peça com nome
const OCTAVE_KIND = { OCT_THUMB: 'thumb', OCT_SWIVEL: 'swivel', OCT_BODY: 'vent', OCT_NECK_PIN: 'pin', OCT_NECK: 'octave' };
// peças paradas que têm nome próprio
const STATIC_KIND: [RegExp, string][] = [[/^Tudel/, 'neck'], [/^Espiga/, 'tenon'], [/^Cortiça/, 'cork'], [/^Suportes da chave/, 'holders'], [/^Furo de oitava do tudel/, 'neckVent'], [/^Furo de oitava do corpo/, 'bodyVent'],
  [/^mouth piece_black/, 'mouth'], [/^mouth piece_Material/, 'reed'], [/^mouth piece_brass\.001/, 'ligature']];
const boxOf = (mesh) => {
  mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox.clone().translate(mesh.position);
};
// O ponto da peça mais perto do meio dela: o centro de um braço torto fica no ar.
const middleOf = ({ attributes: { position }, boundingBox }) => {
  const center = boundingBox.getCenter(v(0, 0, 0));
  const best = v(0, 0, 0);
  const p = v(0, 0, 0);
  let near = Infinity;
  for (let i = 0; i < position.count; i++) {
    const d = p.fromBufferAttribute(position, i).distanceToSquared(center);
    if (d < near) { near = d; best.copy(p); }
  }
  return best;
};
const staticUnit = (source) => {
  if (/^(alto sax|peças novas|Encaixe)/.test(source)) return 'BODY';
  if (source.startsWith('valves_')) return 'HOLES';
  if (source.startsWith('mouth piece_Material')) return 'REED';
  if (source.startsWith('mouth piece_brass')) return 'LIGATURE';
  if (source.startsWith('mouth piece')) return 'MOUTH';
  if (/^large valve|^Cylinder\.0(17|18|19|20|21)/.test(source)) return 'GUARDS';
  if (/^(Tudel|Espiga|Cortiça|Suportes da chave)/.test(source)) return 'NECK';
  if (source === 'Furo de oitava do tudel') return 'NECK_VENT';
  if (source === 'Furo de oitava do corpo') return 'BODY_VENT';
  if (/^(Cylinder\.011|Plane\.068)/.test(source)) return 'THUMBS';
  if (source.startsWith('BezierCircle')) return 'STRAP';
  return 'POSTS';
};

const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

// Um valor que anda até o alvo num tempo certo, com espera.
class Glide {
  to: any;
  t: any;
  value: any;
  wait: any;
  time: any;
  from: any;

  constructor(value) { Object.assign(this, { value, from: value, to: value, t: 1, wait: 0, time: 1 }); }

  go(to, time, wait = 0) {
    if (to === this.to && (this.t >= 1 ? this.value === to : true)) return;
    // sem tempo: chega no próximo quadro
    Object.assign(this, { from: this.value, to, t: 0, wait: time && wait, time: time || 1e-6 });
  }

  step(dt) {
    if (this.t >= 1) return false;
    if (this.wait > 0) { this.wait -= dt; return true; }
    this.t = Math.min(1, this.t + dt / this.time);
    this.value = this.t === 1 ? this.to : this.from + (this.to - this.from) * ease(this.t);
    return true;
  }
}

export class Exploder {
  root: any;
  material: any;
  units: Map<any, any>;
  focused: Set<any>;

  // material(mesh): o material só daquela peça, que pode ser apagado sem apagar as outras
  constructor(root, assemblies, material) {
    this.root = root;
    this.material = material;
    this.units = new Map();
    this.focused = null;
    for (const { id, node } of assemblies) {
      const pad = node.children.find((o) => o.material?.name === 'pad_leather');
      // folga: o ressonador fica rente à sapatilha
      const box = pad && boxOf(pad).expandByScalar(1.5);
      this._add(id, [node], node.children.filter((o) => o.isMesh).map((mesh) => ({ mesh, kind: OCTAVE_KIND[id] ?? kindOf(mesh, box) })));
    }
    const loose = new Map();
    for (const mesh of root.children) {
      if (!mesh.isMesh) continue;
      const id = staticUnit(mesh.userData.sourceName ?? '');
      if (!loose.has(id)) loose.set(id, []);
      loose.get(id).push(mesh);
    }
    for (const [id, meshes] of loose) this._add(id, meshes, meshes.map((mesh) => ({ mesh, kind: STATIC_KIND.find(([name]) => name.test(mesh.userData.sourceName))?.[1] ?? null })));
  }

  _add(id, nodes, parts) {
    const out = v(...(OUT_OF[id] ?? OUT.front)).normalize();
    const unit = {
      id, out,
      nodes: nodes.map((node) => ({ node, base: node.position.clone() })),
      parts: parts.map(({ mesh, kind }) => {
        mesh.userData.unit = id;
        const layer = LAYER[kind] ?? 0;
        return { mesh, kind, base: mesh.position.clone(), off: out.clone().multiplyScalar(layer), nested: !nodes.includes(mesh) };
      }),
      spread: v(...(SPREAD[id] ?? [0, 0, 0])),
      lift: out.clone().multiplyScalar(LIFT_OF[id] ?? (OUT_OF[id] ? LIFT : 0)),
      path: v(0, 0, 0), before: v(0, 0, 0), turn: new Glide(1),
      open: new Glide(0), apart: new Glide(0), solid: new Glide(1),
    };
    this.units.set(id, unit);
    return unit;
  }

  // amount 0..1: o sax inteiro aberto. As de cima saem primeiro, em onda.
  spread(amount, time = 0.9, wave = 0.5) {
    this.focused = null;
    for (const unit of this.units.values()) {
      unit.open.go(amount, time, wave * this._rank(unit));
      unit.apart.go(0, Math.min(time, 0.5));
      unit.solid.go(1, Math.min(time, 0.4));
    }
  }

  // Por onde a peça sai: o caminho dela, ou o que o mecanismo escolhido pede.
  _path({ id, lift }, own: Record<string, Vec3> = {}) { return own[id] ? v(...own[id]) : lift; }

  _rank(unit) {
    const { y } = this.center(unit.id, true);
    return THREE.MathUtils.clamp((200 - y) / 400, 0, 1);
  }

  // Uma peça em destaque: o resto volta para o lugar e fica só a sombra dele.
  // carried: o que sai do lugar com ela; own: caminhos só deste mecanismo.
  focus({ parts, also, with: carried, shade, lift: own = {} }, apart, time = 0.8) {
    this.focused = new Set([...parts, ...carried]);
    const linked = new Set(also);
    for (const unit of this.units.values()) {
      const chosen = this.focused.has(unit.id);
      const solid = chosen || linked.has(unit.id);
      unit.open.go(0, time);
      const path = this._path(unit, own);
      if (!path.equals(unit.path)) {
        // já fora do lugar por outro mecanismo: passa de um caminho ao outro
        unit.before.lerpVectors(unit.before, unit.path, unit.turn.value);
        if (!unit.apart.value) unit.before.copy(path);
        unit.path = path;
        unit.turn = new Glide(0);
        unit.turn.go(1, time);
      }
      unit.apart.go(chosen && apart ? 1 : 0, time, chosen && apart ? time * 0.35 : 0);
      unit.solid.go(solid ? 1 : shade ?? (unit.id === 'BODY' ? GHOST_BODY : GHOST), time * 0.6);
    }
  }

  // dt em segundos. Diz se algo ainda se mexe.
  step(dt) {
    let moving = false;
    for (const unit of this.units.values()) {
      const { open, apart, turn, solid } = unit;
      const moved = [open.step(dt), apart.step(dt), turn.step(dt)].some(Boolean);
      const faded = solid.step(dt);
      if (moved) this._place(unit);
      if (faded) this._fade(unit);
      moving ||= moved || faded;
    }
    return moving;
  }

  _place({ nodes, parts, spread, before, path, turn, open, apart }) {
    const away = before.clone().lerp(path, turn.value);
    for (const { node, base } of nodes) node.position.copy(base).addScaledVector(spread, open.value).addScaledVector(away, apart.value);
    for (const { mesh, base, off, nested } of parts) if (nested) mesh.position.copy(base).addScaledVector(off, apart.value);
  }

  _fade({ parts, solid }) {
    const ghost = solid.value < 1;
    for (const { mesh } of parts) {
      const material = this.material(mesh);
      if (!material) continue;
      material.opacity = solid.value;
      if (material.transparent === ghost) continue;
      material.transparent = ghost;
      material.forceSinglePass = true;    // em dois passes o three remonta o material a cada quadro
      material.depthWrite = !ghost;
      material.needsUpdate = true;
    }
  }

  isSolid(id) { return (this.units.get(id)?.solid.to ?? 0) === 1; }

  // Caixa das unidades, no espaço do modelo; home: onde elas moram, sem abrir.
  box(ids, home = false, only = null) {
    const box = new THREE.Box3();
    for (const id of ids) {
      const unit = this.units.get(id);
      if (!unit) continue;
      for (const { mesh, nested, kind } of unit.parts) {
        if (only && kind !== only) continue;
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        const own = mesh.geometry.boundingBox.clone().translate(nested ? unit.nodes[0].base : v(0, 0, 0));
        box.union(home ? own : own.translate(unit.spread.clone().multiplyScalar(unit.open.to)));
      }
    }
    return box;
  }

  // Onde a peça fica e até onde ela vai ao se desmontar.
  reach({ parts, with: carried, fixed, lift: own }) {
    const box = this.box([...parts, ...carried], true);
    if (fixed) return box;
    for (const id of [...parts, ...carried]) {
      const { out, parts: pieces } = this.units.get(id);
      const path = this._path(this.units.get(id), own);
      for (const { kind, nested } of pieces) {
        const moved = this.box([id], true, kind);
        box.union(moved.translate(path.clone().addScaledVector(out, nested ? LAYER[kind] ?? 0 : 0)));
      }
    }
    return box;
  }

  center(id, home = false) { return this.box([id], home).getCenter(v(0, 0, 0)); }

  // Meio de cada tipo de pedaço da peça desmontada, no espaço da cena, para os nomes.
  pieces(ids) {
    const found = new Map();
    for (const id of ids) {
      for (const { mesh, kind } of this.units.get(id)?.parts ?? []) {
        if (!kind || kind === 'holder' || found.has(kind)) continue;
        found.set(kind, mesh);
      }
    }
    return [...found].map(([kind, mesh]) => {
      mesh.userData.middle ??= middleOf(mesh.geometry);
      return { kind, point: mesh.localToWorld(mesh.userData.middle.clone()) };
    });
  }

  meshes(ids, kind = null) {
    return ids.flatMap((id) => (this.units.get(id)?.parts ?? []).filter((p) => !kind || p.kind === kind || (kind === 'touch' && p.kind === 'holder')).map((p) => p.mesh));
  }
}
