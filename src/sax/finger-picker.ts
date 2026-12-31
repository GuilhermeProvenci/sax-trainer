// Marcar com o mouse, no sax, onde cada dedo descansa quando não está
// apertando tecla. Os pontos ficam no espaço local do sax (não dependem de
// câmera nem de escala), salvos no navegador e, pelo botão "Salvar no
// projeto", em assets/finger-rest.json (o serve.mjs grava esse arquivo).
import * as THREE from 'three';
import { assetUrl } from '../core/assets.ts';

const STORAGE = 'sax-trainer.finger-rest.v1';
const FILE_URL = assetUrl('finger-rest.json');
const SAVE_URL = './api/finger-rest';

export const FINGER_SLOTS = [
  { id: 'L.thumb', side: 'L', finger: 'thumb', label: 'Dedão esquerdo' },
  { id: 'L.index', side: 'L', finger: 'index', label: 'Indicador esquerdo' },
  { id: 'L.middle', side: 'L', finger: 'middle', label: 'Médio esquerdo' },
  { id: 'L.ring', side: 'L', finger: 'ring', label: 'Anelar esquerdo' },
  { id: 'L.pinky', side: 'L', finger: 'pinky', label: 'Mindinho esquerdo' },
  { id: 'R.thumb', side: 'R', finger: 'thumb', label: 'Dedão direito' },
  { id: 'R.index', side: 'R', finger: 'index', label: 'Indicador direito' },
  { id: 'R.middle', side: 'R', finger: 'middle', label: 'Médio direito' },
  { id: 'R.ring', side: 'R', finger: 'ring', label: 'Anelar direito' },
  { id: 'R.pinky', side: 'R', finger: 'pinky', label: 'Mindinho direito' },
];

const COLORS = {
  thumb: 0xff4fa3, index: 0x3fa9ff, middle: 0x40d97a, ring: 0xffc233, pinky: 0xb57bff,
};

const css = (hex) => `#${new THREE.Color(hex).getHexString()}`;

export class FingerPicker {
  renderer: any;
  camera: any;
  scene: any;
  dom: any;
  saxRoot: any;
  onChange: any;
  points: any;
  active: any;
  showMarkers: boolean;
  raycaster: THREE.Raycaster;
  markers: THREE.Group<THREE.Object3DEventMap>;
  listEl: any;
  hintEl: any;
  statusEl: any;
  _ballGeo: any;

  constructor({ renderer, camera, scene, dom, saxRoot, onChange }) {
    this.renderer = renderer;
    this.camera = camera;
    this.scene = scene;
    this.dom = dom;
    this.saxRoot = saxRoot; // THREE.Object3D do sax (sem as mãos)
    this.onChange = onChange;
    this.points = {}; // id -> { p: [x,y,z], n: [x,y,z] } no espaço local do sax
    this.active = null;
    this.showMarkers = true;
    this.raycaster = new THREE.Raycaster();
    this.markers = new THREE.Group();
    this.markers.name = '__fingerRestMarkers';
    scene.add(this.markers);
    this._buildUi();
    this._bindPointer();
    this._load();
  }

  // ------------------------------------------------------------ dados
  async _load() {
    let data = null;
    try { data = JSON.parse(localStorage.getItem(STORAGE) ?? 'null'); } catch { /* ignore */ }
    if (!data) {
      try {
        const res = await fetch(FILE_URL, { cache: 'no-store' });
        if (res.ok) data = await res.json();
      } catch { /* sem arquivo ainda */ }
    }
    this.points = data?.points ?? {};
    this._refresh();
  }

  _persist() {
    localStorage.setItem(STORAGE, JSON.stringify(this._payload()));
  }

  _payload() {
    return {
      version: 1,
      space: 'sax-local',
      note: 'Ponto de descanso de cada dedo no sax (coordenadas locais do modelo do sax).',
      points: this.points,
    };
  }

  // Pontos em coordenadas de mundo, por mão: { L: { thumb: {p, n} }, R: {...} }
  worldPoints() {
    const out = { L: {}, R: {} };
    this.saxRoot.updateMatrixWorld(true);
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(this.saxRoot.matrixWorld);
    for (const slot of FINGER_SLOTS) {
      const entry = this.points[slot.id];
      if (!entry) continue;
      const p = new THREE.Vector3(...entry.p).applyMatrix4(this.saxRoot.matrixWorld);
      const n = new THREE.Vector3(...entry.n).applyMatrix3(normalMatrix).normalize();
      out[slot.side][slot.finger] = { p, n };
    }
    return out;
  }

  // ------------------------------------------------------------ UI
  _buildUi() {
    const btn = 'background:var(--field);color:var(--paper);border:1px solid var(--line);border-radius:6px;padding:6px;cursor:pointer;font-size:12px';
    this.dom.innerHTML = `
      <div style="font-size:11.5px;color:var(--dim);margin-bottom:8px">
        Servem para ajustar as mãos: os polegares descansam nas marcas deles, e os
        outros dedos usam a marca para saber para que lado a chave aponta.
        Escolha um dedo e clique no sax.
        Arrastar continua girando a câmera. <kbd>Esc</kbd> cancela.
      </div>
      <div id="fp-list" style="display:grid;grid-template-columns:1fr 1fr;gap:4px"></div>
      <div id="fp-hint" style="font-size:11.5px;color:var(--brass);margin-top:8px;min-height:16px"></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px">
        <button id="fp-clear-one" style="${btn}">Apagar este</button>
        <button id="fp-clear-all" style="${btn}">Limpar tudo</button>
        <button id="fp-toggle" style="${btn}">Ocultar marcadores</button>
        <button id="fp-download" style="${btn}">Baixar JSON</button>
        <button id="fp-save" style="${btn};grid-column:1/-1;color:var(--right)">Salvar no projeto</button>
      </div>
      <div id="fp-status" style="font-size:11.5px;color:var(--dim);margin-top:6px"></div>
    `;
    this.listEl = this.dom.querySelector('#fp-list');
    this.hintEl = this.dom.querySelector('#fp-hint');
    this.statusEl = this.dom.querySelector('#fp-status');
    this.dom.querySelector('#fp-clear-one').addEventListener('click', () => {
      if (!this.active) return;
      delete this.points[this.active];
      this._changed();
    });
    this.dom.querySelector('#fp-clear-all').addEventListener('click', () => {
      if (!confirm('Apagar a posição de todos os dedos?')) return;
      this.points = {};
      this._changed();
    });
    this.dom.querySelector('#fp-toggle').addEventListener('click', (e) => {
      this.showMarkers = !this.showMarkers;
      this.markers.visible = this.showMarkers;
      e.target.textContent = this.showMarkers ? 'Ocultar marcadores' : 'Mostrar marcadores';
    });
    this.dom.querySelector('#fp-download').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(this._payload(), null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'finger-rest.json';
      a.click();
      URL.revokeObjectURL(a.href);
    });
    this.dom.querySelector('#fp-save').addEventListener('click', () => this._saveToProject());
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.active) this._setActive(null);
    });
  }

  _refresh() {
    this.listEl.innerHTML = '';
    for (const slot of FINGER_SLOTS) {
      const done = !!this.points[slot.id];
      const on = this.active === slot.id;
      const b = document.createElement('button');
      b.style.cssText = `display:flex;align-items:center;gap:6px;text-align:left;font-size:11.5px;padding:5px 6px;border-radius:6px;cursor:pointer;
        background:${on ? 'var(--line)' : 'var(--field)'};color:var(--paper);border:1px solid ${on ? 'var(--brass)' : 'var(--line)'}`;
      b.innerHTML = `<span style="width:9px;height:9px;border-radius:50%;flex:none;background:${css(COLORS[slot.finger])};opacity:${done ? 1 : 0.35}"></span>
        <span style="flex:1">${slot.label}</span><span style="color:${done ? 'var(--right)' : 'var(--dim)'}">${done ? '✓' : ''}</span>`;
      b.addEventListener('click', () => this._setActive(on ? null : slot.id));
      this.listEl.appendChild(b);
    }
    const missing = FINGER_SLOTS.filter((s) => !this.points[s.id]).length;
    this.statusEl.textContent = missing ? `${10 - missing}/10 dedos marcados` : 'Todos os 10 dedos marcados';
    this._drawMarkers();
    this.onChange?.(this.worldPoints());
  }

  _setActive(id) {
    this.active = id;
    const slot = FINGER_SLOTS.find((s) => s.id === id);
    this.hintEl.textContent = slot ? `Clique no sax: ${slot.label}` : '';
    this.renderer.domElement.style.cursor = slot ? 'crosshair' : '';
    this._refresh();
  }

  _changed() {
    this._persist();
    this._refresh();
  }

  async _saveToProject() {
    this.statusEl.textContent = 'Salvando…';
    try {
      const res = await fetch(SAVE_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(this._payload(), null, 2),
      });
      if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
      this.statusEl.textContent = 'Salvo em assets/finger-rest.json';
    } catch (e) {
      this.statusEl.textContent = `Não salvou (${e.message}). Use "Baixar JSON".`;
    }
  }

  // ------------------------------------------------------------ mouse
  _bindPointer() {
    const el = this.renderer.domElement;
    let down = null;
    el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
    el.addEventListener('pointerup', (e) => {
      if (!this.active || !down || e.button !== 0) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > 5) return; // foi arrasto de câmera
      this._pick(e);
    });
  }

  // As marcas só aparecem com esta seção aberta nos Ajustes.
  syncVisible() {
    const open = !!this.dom.closest('details')?.open && !this.dom.closest('[hidden]');
    this.markers.visible = open && this.showMarkers;
    if (!open && this.active) this._setActive(null);
  }

  _pick(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObject(this.saxRoot, true).find((h) => h.object.visible && h.face);
    if (!hit) {
      this.hintEl.textContent = 'Nada do sax nesse ponto, tente de novo.';
      return;
    }
    const normalWorld = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    if (normalWorld.dot(this.raycaster.ray.direction) > 0) normalWorld.negate();
    this.saxRoot.updateMatrixWorld(true);
    const inv = this.saxRoot.matrixWorld.clone().invert();
    const p = hit.point.clone().applyMatrix4(inv);
    const n = normalWorld.clone().transformDirection(inv).normalize();
    this.points[this.active] = { p: p.toArray().map((v) => +v.toFixed(5)), n: n.toArray().map((v) => +v.toFixed(4)) };
    const next = FINGER_SLOTS.find((s) => !this.points[s.id]);
    this._persist();
    this._setActive(next?.id ?? null);
  }

  // ------------------------------------------------------------ marcadores
  _drawMarkers() {
    for (const child of [...this.markers.children] as any[]) {
      child.removeFromParent();
      child.material?.map?.dispose?.();
      child.material?.dispose?.();
    }
    this._ballGeo ??= new THREE.SphereGeometry(1, 14, 10);
    const world = this.worldPoints();
    for (const slot of FINGER_SLOTS) {
      const entry = world[slot.side][slot.finger];
      if (!entry) continue;
      const active = this.active === slot.id;
      const ball = new THREE.Mesh(this._ballGeo, new THREE.MeshBasicMaterial({ color: COLORS[slot.finger], depthTest: false }));
      ball.scale.setScalar(active ? 0.0045 : 0.0032);
      ball.position.copy(entry.p);
      ball.renderOrder = 1000;
      this.markers.add(ball);
      const label = this._label(slot.label, COLORS[slot.finger]);
      label.position.copy(entry.p).addScaledVector(entry.n, 0.012);
      this.markers.add(label);
    }
  }

  _label(text, color) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.font = 'bold 30px system-ui, sans-serif';
    const w = Math.ceil(ctx.measureText(text).width) + 20;
    canvas.width = w;
    canvas.height = 44;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(16,17,20,0.82)';
    ctx.fillRect(0, 0, w, 44);
    ctx.fillStyle = css(color);
    ctx.fillText(text, 10, 32);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
    const h = 0.009;
    sprite.scale.set((h * w) / 44, h, 1);
    sprite.renderOrder = 1001;
    return sprite;
  }
}
