// Key mapper v2: choose a logical sax key first, then click its pieces on the
// model. Every logical key gets its own color and a running count. The mapping
// persists in localStorage and exports as keys.json for the pivot pass.
import * as THREE from 'three';
import { KEYS } from './fingering.ts';

const STORAGE = 'sax-trainer.keymap.v2';
const SELECT_COLOR = 0x33ccff;
const HAND_COLORS = { L: 0x2f9dff, R: 0x2fd67b }; // as mesmas do diagrama

// one distinct hue per logical key
const KEY_COLORS = (() => {
  const out = {};
  const ids = Object.keys(KEYS);
  ids.forEach((id, i) => {
    out[id] = new THREE.Color().setHSL((i / ids.length) * 0.92, 0.85, 0.5);
  });
  return out;
})();

export class KeyMapper {
  renderer: any;
  scene: any;
  camera: any;
  controls: any;
  dom: any;
  root: any;
  mapping: any;
  activeKey: any;
  selected: any;
  raycaster: THREE.Raycaster;
  parts: any[];
  _materials: Map<any, any>;
  picking: any;
  keyEl: any;
  listEl: any;
  filterEl: any;
  countEl: any;
  legendEl: any;
  keyParts: any;
  glowing: any;

  constructor({ renderer, scene, camera, controls, dom }) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.controls = controls;
    this.dom = dom;
    this.root = null;
    this.mapping = JSON.parse(localStorage.getItem(STORAGE) ?? '{}'); // partName -> [keyId]
    // saved by an older version: drop logical keys that no longer exist
    for (const [part, keys] of Object.entries<string[]>(this.mapping)) {
      const valid = keys.filter((k) => KEYS[k]);
      if (valid.length) this.mapping[part] = valid;
      else delete this.mapping[part];
    }
    this.activeKey = null;
    this.selected = null;
    this.raycaster = new THREE.Raycaster();
    this.parts = []; // named child nodes of root
    this._materials = new Map(); // mesh -> cloned material
    this._buildUi();
    renderer.domElement.addEventListener('pointerdown', (e) => this._onClick(e));
  }

  attach(root) {
    this.root = root;
    this.picking = false;
    const meshes = [];
    root.traverse((o) => {
      if (o.isMesh && !o.userData.isMechanismFragment) meshes.push(o);
    });
    // stable unique names: node name, deduped with a suffix
    const seen = new Map();
    for (const m of meshes) {
      const base = m.userData.sourceName || m.name || m.parent?.name || 'mesh';
      const n = (seen.get(base) ?? 0) + 1;
      seen.set(base, n);
      m.userData.partName = n === 1 ? base : `${base}~${n}`;
    }
    this.parts = meshes;
    this.parts.sort((a, b) => a.userData.partName.localeCompare(b.userData.partName));
    this._buildPartsList();
    this._applyAllColors();
  }

  get partsCount() {
    return this.parts.length;
  }

  _nameOf(part) {
    return part?.userData?.partName ?? part?.name ?? '';
  }

  // ------------------------------------------------------------- UI
  _buildUi() {
    this.dom.innerHTML = `
      <label style="font-size:12px;color:var(--dim)">Tecla</label>
      <select id="km-key" style="margin-top:4px;width:100%;background:var(--field);color:var(--paper);border:1px solid var(--line);border-radius:6px;padding:6px">
        <option value="">Nenhuma, só olhar</option>
      </select>
      <div id="km-legend" style="display:flex;flex-wrap:wrap;gap:4px;margin-top:8px"></div>
      <input id="km-filter" placeholder="Filtrar peças" style="margin-top:8px;width:100%;background:var(--field);color:var(--paper);border:1px solid var(--line);border-radius:6px;padding:6px">
      <div id="km-list" style="margin-top:6px;max-height:260px;overflow-y:auto;border:1px solid var(--line);border-radius:6px"></div>
      <div style="display:flex;gap:6px;margin-top:8px">
        <button id="km-unassign" style="flex:1;background:var(--field);color:var(--paper);border:1px solid var(--line);border-radius:6px;padding:6px;cursor:pointer">Tirar da tecla</button>
        <button id="km-export" style="flex:1;background:var(--field);color:var(--paper);border:1px solid var(--line);border-radius:6px;padding:6px;cursor:pointer">Exportar keys.json</button>
      </div>
      <button id="km-toggle" style="margin-top:8px;width:100%;background:var(--field);color:var(--paper);border:1px solid var(--line);border-radius:6px;padding:6px;cursor:pointer">Selecionar no sax: desligado</button>
      <div id="km-count" style="font-size:11.5px;color:var(--dim);margin-top:6px"></div>
    `;
    this.keyEl = this.dom.querySelector('#km-key');
    this.listEl = this.dom.querySelector('#km-list');
    this.filterEl = this.dom.querySelector('#km-filter');
    this.countEl = this.dom.querySelector('#km-count');
    this.legendEl = this.dom.querySelector('#km-legend');

    for (const id of Object.keys(KEYS)) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = `${KEYS[id].label} (${KEYS[id].hand === 'L' ? 'esq.' : 'dir.'})`;
      this.keyEl.appendChild(opt);
    }
    this.keyEl.addEventListener('change', () => {
      this.activeKey = this.keyEl.value || null;
    });
    this.filterEl.addEventListener('input', () => this._buildPartsList());
    this.dom.querySelector('#km-unassign').addEventListener('click', () => this._unassignSelected());
    this.dom.querySelector('#km-export').addEventListener('click', () => this._export());
    this.dom.querySelector('#km-toggle').addEventListener('click', () => {
      this.picking = !this.picking;
      this.dom.querySelector('#km-toggle').textContent = 'Selecionar no sax: ' + (this.picking ? 'ligado' : 'desligado');
    });
    this._updateCounts();
  }

  _buildPartsList() {
    const filter = (this.filterEl?.value ?? '').toLowerCase();
    this.listEl.innerHTML = '';
    for (const part of this.parts) {
      const pname = this._nameOf(part);
      const displayName = part.userData.displayName || part.name || pname;
      const keys = this.mapping[pname] ?? [];
      if (filter && !pname.toLowerCase().includes(filter) && !displayName.toLowerCase().includes(filter) && !keys.some((k) => k.toLowerCase().includes(filter))) continue;
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:6px;padding:4px 8px;font-size:11.5px;border-bottom:1px solid var(--line);cursor:pointer';
      if (this.selected === part) row.style.background = 'var(--line)';
      const dot = keys.length
        ? `<span style="width:9px;height:9px;border-radius:50%;background:#${KEY_COLORS[keys[0]].getHexString()};flex:none"></span>`
        : '<span style="width:9px;height:9px;border-radius:50%;background:#333;flex:none"></span>';
      const name = displayName.length > 30 ? displayName.slice(0, 28) + '…' : displayName;
      row.innerHTML = `${dot}<span style="flex:1;color:var(--paper)">${name}</span><span style="color:var(--dim)">${keys.join(' ')}</span>`;
      row.title = `${displayName}\n${pname}`;
      row.addEventListener('click', () => this._select(part, true));
      this.listEl.appendChild(row);
    }
  }

  // ------------------------------------------------------------- 3D interaction
  _onClick(e) {
    if (!this.root) return;
    if (!this.picking) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObject(this.root, true);
    if (!hits.length) return;
    this._select(hits[0].object, false);
  }

  _select(part, fromList) {
    if (this.selected && this.selected !== part) this._render(this.selected);
    this.selected = part;
    this._render(part);
    if (this.activeKey) this._assign(part, this.activeKey, false);
    this._buildPartsList();
    this.listEl.querySelectorAll('div')[0]?.scrollIntoView?.({ block: 'nearest' });
    if (fromList) this._flyTo(part);
  }

  _flyTo(part) {
    const box = new THREE.Box3().setFromObject(part);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length() || 0.05;
    this.controls.target.copy(center);
    const dir = this.camera.position.clone().sub(center).normalize();
    this.camera.position.copy(center).add(dir.multiplyScalar(size * 2.2));
    this.controls.update();
  }

  _assign(part, key, rebuild = true) {
    const pname = this._nameOf(part);
    const arr = this.mapping[pname] ?? [];
    if (!arr.includes(key)) arr.push(key);
    this.mapping[pname] = arr;
    this._persist();
    this._render(part);
    if (rebuild) this._buildPartsList();
  }

  _unassignSelected() {
    if (!this.selected) return;
    delete this.mapping[this._nameOf(this.selected)];
    this._persist();
    this._render(this.selected);
    this._buildPartsList();
  }

  setKeyParts(map) {
    this.keyParts = map ?? {};
  }

  // highlight the parts a set of logical keys should be pressing
  setActiveKeys(keys) {
    if (!this.root) return;
    const keyList = Array.isArray(keys) ? keys : [...keys];
    const wanted = new Map(); // nome da peça -> tecla
    for (const k of keyList) for (const n of this.keyParts?.[k] ?? []) wanted.set(String(n).toLowerCase(), k);
    for (const part of this.parts) {
      const key = wanted.get(this._nameOf(part).toLowerCase());
      const mat = this._meshMaterial(part);
      if (!mat) continue;
      if (key) {
        mat.emissive.setHex(HAND_COLORS[KEYS[key].hand]);
        mat.emissiveIntensity = 0.6;
      } else this._unlit(part, mat);
    }
  }

  // Cor própria do material: o rubi tem um brilho interno que não pode apagar.
  _unlit(mesh, mat) {
    const { emissive, emissiveIntensity } = mat.userData.own;
    mat.emissive.copy(emissive);
    mat.emissiveIntensity = emissiveIntensity;
  }

  // Acende peças com uma cor, por cima do que as teclas acendem; [] apaga.
  glow(meshes, color = 0xefbf5a, strength = 0.35) {
    for (const mesh of this.glowing ?? []) this._unlit(mesh, this._meshMaterial(mesh));
    this.glowing = meshes.filter((mesh) => this._materials.has(mesh));
    for (const mesh of this.glowing) {
      const { emissive } = this._materials.get(mesh);
      emissive.setHex(color);
      this._materials.get(mesh).emissiveIntensity = strength;
    }
  }

  // ------------------------------------------------------------- visuals
  _meshMaterial(o) {
    if (o.material?.isMeshStandardMaterial) {
      if (!this._materials.has(o)) {
        const { emissive, emissiveIntensity } = o.material;
        const mat = o.material.clone();
        mat.userData.own = { emissive: emissive.clone(), emissiveIntensity };
        this._materials.set(o, mat);
      }
      return this._materials.get(o);
    }
    return null;
  }

  _render(part) {
    if (!part) return;
    const keyIds = this.mapping[this._nameOf(part)] ?? [];
    const isSel = this.selected === part;
    part.traverse((o) => {
      if (!o.isMesh) return;
      const mat = this._meshMaterial(o);
      if (!mat) return;
      o.material = mat;
      if (isSel) {
        mat.emissive.setHex(SELECT_COLOR);
        mat.emissiveIntensity = 0.5;
      } else if (keyIds.length) {
        mat.emissive.copy(KEY_COLORS[keyIds[0]]);
        mat.emissiveIntensity = 0.3;
      } else {
        this._unlit(o, mat);
      }
    });
  }

  _applyAllColors() {
    for (const part of this.parts) this._render(part);
    this._updateCounts();
    this._buildLegend();
  }

  _buildLegend() {
    if (!this.legendEl) return;
    this.legendEl.innerHTML = '';
    const per = {};
    for (const keys of Object.values<string[]>(this.mapping)) for (const k of keys) per[k] = (per[k] ?? 0) + 1;
    for (const [key, n] of Object.entries(per)) {
      const chip = document.createElement('span');
      chip.style.cssText = `font-size:10.5px;padding:2px 7px;border-radius:20px;background:#${KEY_COLORS[key].clone().multiplyScalar(0.3).getHexString()};color:#${KEY_COLORS[key].getHexString()}`;
      chip.textContent = `${key} ${n}`;
      this.legendEl.appendChild(chip);
    }
  }

  // ------------------------------------------------------------- persistence
  _persist() {
    localStorage.setItem(STORAGE, JSON.stringify(this.mapping));
    this._updateCounts();
    this._buildLegend();
  }

  _updateCounts() {
    if (!this.countEl) return;
    const per = {};
    for (const keys of Object.values<string[]>(this.mapping)) for (const k of keys) per[k] = (per[k] ?? 0) + 1;
    this.countEl.textContent = `${Object.keys(this.mapping).length} peças mapeadas, ${Object.keys(per).length}/${Object.keys(KEYS).length} teclas`;
  }

  _export() {
    const blob = new Blob([JSON.stringify(this.mapping, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'keys.json';
    a.click();
    URL.revokeObjectURL(a.href);
  }
}
