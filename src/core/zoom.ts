// Zoom da roda do mouse: desliza até onde a roda pediu, na direção do que está sob
// o ponteiro. Aproximar do centro do sax emperraria, porque cada passo encurta.
import * as THREE from 'three';

const NOTCH = 0.0014;   // quanto cada unidade da roda aproxima (um dente = 100)
const PENDING = 1.4;    // o máximo que fica na fila, para não disparar
const SPEED = 13;
const CLOSEST = 0.022;  // metros até a superfície

export class Zoom {
  left: number;
  home: { at: THREE.Vector3; distance: number; };
  anchor: THREE.Vector3;
  aim: any[];
  pick: any;
  controls: any;
  declare camera: any;

  // pick(x, y): ponto do sax sob o ponteiro, ou null
  constructor({ camera, controls, pick }) {
    Object.assign(this, { camera, controls, pick });
    this.left = 0;
    this.home = { at: new THREE.Vector3(), distance: 1 };
    this.anchor = new THREE.Vector3();
    this.aim = null;    // onde o ponteiro estava quando a âncora foi medida
  }

  stop() {
    this.left = 0;
    this.aim = null;
  }

  // Para onde se volta ao afastar.
  setHome(at, distance) {
    this.home.at.copy(at);
    this.home.distance = distance;
    this.stop();
  }

  wheel({ deltaY, deltaMode, ctrlKey, clientX, clientY }) {
    const amount = deltaY * [1, 16, 100][deltaMode] * NOTCH * (ctrlKey ? 6 : 1); // pinça no touchpad vem com Ctrl
    if (amount * this.left < 0) this.left = 0;    // mudou de ideia: não espera a fila
    this.left = THREE.MathUtils.clamp(this.left + amount, -PENDING, PENDING);
    if (amount < 0 && (!this.aim || Math.hypot(clientX - this.aim[0], clientY - this.aim[1]) > 5)) {
      this.aim = [clientX, clientY];
      this.anchor.copy(this.pick(clientX, clientY) ?? this.controls.target);
    }
  }

  // Um passo; diz se ainda falta.
  step(dt, instant = false) {
    if (!this.left) return false;
    let part = instant ? this.left : this.left * (1 - Math.exp(-dt * SPEED));
    if (Math.abs(this.left) < 0.002) part = this.left;
    this.left -= part;
    if (part < 0) this._closer(Math.exp(part));
    else this._away(Math.exp(part));
    if (!this.left) this.aim = null;
    return true;
  }

  // Câmera e alvo encolhem juntos em volta da âncora: ela não sai de sob o ponteiro.
  _closer(scale) {
    const { camera: { position }, controls: { target }, anchor } = this;
    const distance = position.distanceTo(anchor);
    if (distance * scale < CLOSEST) {
      this.left = 0;
      if (distance <= CLOSEST) return;
      scale = CLOSEST / distance;
    }
    position.sub(anchor).multiplyScalar(scale).add(anchor);
    target.sub(anchor).multiplyScalar(scale).add(anchor);
  }

  _away(scale) {
    const { camera: { position }, controls: { target, maxDistance }, home } = this;
    const offset = position.clone().sub(target);
    const before = offset.length();
    const after = Math.min(before * scale, maxDistance);
    if (after >= maxDistance) this.left = 0;
    if (before < home.distance) target.lerp(home.at, Math.min(1, (after - before) / (home.distance - before)));
    position.copy(target).add(offset.multiplyScalar(after / before));
  }
}
