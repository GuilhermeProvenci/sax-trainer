// Move as peças do sax. O modelo (assets/sax-mechanism.glb, gerado por
// tools/build_mechanism.py) traz um nó "asm:<id>" por conjunto, com a origem no
// eixo real da dobradiça e, em userData, o eixo e os ângulos de repouso/acionado.
// Quem depende de quem está em sax-linkage.ts.
import * as THREE from 'three';
import { KEYS } from './fingering.ts';
import { solveLinkage, openHoles } from './sax-linkage.ts';
import { KeyMotion } from './sax-motion.ts';

const DEMO_KEYS = [
  'L1', 'BIS', 'L2', 'L3', 'G#', 'R1', 'R2', 'R3', 'RPEb', 'RPC', 'LPC', 'LPB', 'LPBb',
  'SIDE_Bb', 'SIDE_C', 'SIDE_E', 'PALM_D', 'PALM_Eb', 'PALM_F', 'FRONT_F', 'ALT_F#', 'HIGH_F#',
];
const label = (key) => KEYS[key]?.label ?? key;

export class SaxMechanism {
  activeKeys: Set<any>;
  motion: KeyMotion;
  demoRun: number;
  assemblies: any[];
  stateElement: HTMLElement;

  constructor(root) {
    this.activeKeys = new Set();
    this.motion = new KeyMotion();
    this.demoRun = 0;
    this.assemblies = [];
    this.stateElement = document.getElementById('mechanism-state');

    root.traverse((node) => {
      // Só o nó da dobradiça tem eixo; as malhas filhas levam apenas o id.
      const { assembly, axis, rest, act } = node.userData;
      if (!axis) return;
      this.assemblies.push({ id: assembly, node, axis: new THREE.Vector3(...axis), rest, act });
    });
    const known = solveLinkage(new Set());
    for (const { id } of this.assemblies) {
      if (!(id in known)) console.warn(`Mecanismo: conjunto sem regra em sax-linkage.ts: ${id}`);
    }
    this._pose();

    const demoButton = document.getElementById('sax-mechanism-demo') as HTMLButtonElement | null;
    if (demoButton) {
      demoButton.disabled = this.assemblies.length === 0;
      demoButton.textContent = this.assemblies.length ? 'Testar sequência das chaves' : 'Mecanismos indisponíveis';
      demoButton.addEventListener('click', () => this.playDemo(demoButton));
    }
    this._updateStateLabel();
    console.info(`Mecanismo do sax pronto: ${this.assemblies.length} conjuntos móveis`);
  }

  setKeys(keys) {
    this.demoRun += 1;
    this.activeKeys = new Set(keys);
    this._updateStateLabel();
  }

  _updateStateLabel(text = null) {
    if (!this.stateElement) return;
    const holes = `${openHoles(this.activeKeys).length} furos abertos`;
    const active = [...this.activeKeys].map(label);
    this.stateElement.textContent = `${text ?? (active.length ? `Chaves: ${active.join(', ')}` : 'Em repouso')}. ${holes}.`;
  }

  async playDemo(button) {
    if (!this.assemblies.length || button.disabled) return;
    const run = ++this.demoRun;
    const previous = [...this.activeKeys];
    button.disabled = true;
    button.textContent = 'Animando chaves…';
    const pause = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));
    try {
      const steps = [...DEMO_KEYS.map((key) => [key]), ['OCT', 'L3'], ['OCT']];
      for (const keys of steps) {
        if (run !== this.demoRun) return;
        this.activeKeys = new Set(keys);
        this._updateStateLabel(`Tecla: ${keys.map(label).join(' + ')}`);
        await pause(420);
        if (run !== this.demoRun) return;
        this.activeKeys = new Set();
        this._updateStateLabel('Retorno da mola');
        await pause(200);
      }
    } finally {
      if (run === this.demoRun) {
        this.activeKeys = new Set(previous);
        this._updateStateLabel();
      }
      button.disabled = false;
      button.textContent = 'Testar sequência das chaves';
    }
  }

  // dt em segundos.
  update(dt) {
    this.motion.setKeys(this.activeKeys);
    this.motion.advance(dt);
    this._pose();
  }

  _pose() {
    const state = solveLinkage((key) => this.motion.depth(key));
    for (const { id, node, axis, rest, act } of this.assemblies) {
      node.quaternion.setFromAxisAngle(axis, rest + (act - rest) * (state[id] ?? 0));
    }
  }
}
