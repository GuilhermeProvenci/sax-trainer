// Diagrama de digitação, com as teclas na mesma disposição do sax na tela.
// Dá para clicar nas teclas; cada uma mostra a letra do teclado.
import { KEYS } from './fingering.ts';

const FINGER = { index: 'indicador', middle: 'médio', ring: 'anelar', pinky: 'mindinho', thumb: 'polegar', palm: 'palma' };

// c: círculo (x, y, raio) · r: barra (x, y do centro, largura, altura)
const SHAPES = {
  OCT: { r: [40, 62, 40, 22] },
  FRONT_F: { c: [112, 24, 12] },
  L1: { c: [112, 60, 18] }, BIS: { c: [140, 86, 11] }, L2: { c: [112, 112, 18] }, L3: { c: [112, 156, 18] },
  PALM_Eb: { r: [184, 34, 40, 20] }, PALM_D: { r: [192, 62, 40, 20] }, PALM_F: { r: [184, 90, 40, 20] },
  'G#': { r: [186, 150, 58, 21] }, LPC: { r: [170, 175, 26, 23] }, LPB: { r: [201, 175, 30, 23] }, LPBb: { r: [186, 200, 58, 21] },
  SIDE_E: { r: [40, 204, 24, 25] }, SIDE_C: { r: [40, 233, 24, 25] }, SIDE_Bb: { r: [40, 262, 24, 25] },
  R1: { c: [112, 258, 18] }, 'HIGH_F#': { r: [62, 298, 36, 19] }, R2: { c: [112, 302, 18] },
  'ALT_F#': { c: [72, 326, 12] }, R3: { c: [112, 346, 18] },
  RPEb: { r: [62, 382, 58, 21] }, RPC: { r: [62, 407, 58, 21] },
};

export class FingeringChart {
  el: any;
  caption: any;
  letters: any;
  keys: Map<any, any>;

  constructor(el, { letters, onToggle }) {
    this.el = el;
    const parts = Object.entries<{ c?: number[]; r?: number[] }>(SHAPES).map(([key, { c, r }]) => {
      const [x, y] = c ?? r;
      const shape = c
        ? `<circle cx="${x}" cy="${y}" r="${c[2]}"/>`
        : `<rect x="${x - r[2] / 2}" y="${y - r[3] / 2}" width="${r[2]}" height="${r[3]}" rx="${Math.min(r[2], r[3]) / 2.4}"/>`;
      return `<g class="key ${KEYS[key].hand === 'L' ? 'left' : 'right'}" data-key="${key}" role="button" tabindex="0" aria-pressed="false" aria-label="${this.describe(key)}">
        ${shape}<text x="${x}" y="${y + 4.3}">${letters[key] ?? ''}</text></g>`;
    }).join('');
    el.innerHTML = `<svg viewBox="8 4 216 420" role="group" aria-label="Teclas do sax">
      <path class="tube" d="M98 8 L126 8 L136 418 L88 418 Z"/>${parts}</svg>
      <p class="caption"></p>`;
    this.caption = el.querySelector('.caption');
    this.letters = letters;
    this.keys = new Map([...el.querySelectorAll('.key')].map((g) => [g.dataset.key, g]));
    const keyOf = (event) => event.target.closest?.('.key')?.dataset.key;
    el.addEventListener('click', (event) => { const key = keyOf(event); if (key) onToggle(key); });
    el.addEventListener('keydown', (event) => {
      const key = keyOf(event);
      if (key && event.key === 'Enter') onToggle(key);
    });
    el.addEventListener('pointerover', (event) => { const key = keyOf(event); if (key) this.explain(key); });
    el.addEventListener('focusin', (event) => { const key = keyOf(event); if (key) this.explain(key); });
    el.addEventListener('pointerleave', () => this.explain(null));
    this.explain(null);
  }

  describe(key) {
    const { label, hand, finger } = KEYS[key];
    const who = FINGER[finger.split(' ')[0]];
    return `${label}: ${who} ${hand === 'L' ? 'esquerd' : 'direit'}${who === 'palma' ? 'a' : 'o'}`;
  }

  explain(key) {
    this.caption.textContent = key
      ? `${this.describe(key)}, tecla ${this.letters[key]}`
      : 'As letras são as teclas do computador. Também dá para clicar.';
  }

  // down: apertadas · target: as pedidas, contornadas
  update(down, target = []) {
    const wanted = new Set(target);
    for (const [key, g] of this.keys) {
      g.classList.toggle('down', down.has(key));
      g.classList.toggle('target', wanted.has(key));
      g.setAttribute('aria-pressed', down.has(key));
    }
  }

  slip(key) {
    const g = this.keys.get(key);
    g.classList.remove('slip');
    void g.getBoundingClientRect(); // reinicia a animação
    g.classList.add('slip');
    setTimeout(() => g.classList.remove('slip'), 500);
  }
}
