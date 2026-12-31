// Nomes dos dedos que estão apertando a nota, com um fio até a chave.
// Fica por cima do 3D, em SVG: o texto tem sempre o mesmo tamanho e não encavala.
import * as THREE from 'three';

const NAMES = {
  thumb: 'Polegar', index: 'Indicador', middle: 'Médio', ring: 'Anelar', pinky: 'Mindinho',
};
const SVG = 'http://www.w3.org/2000/svg';
const LINE = 24;    // altura de cada nome
const REACH = 70;   // distância entre as chaves e os nomes

export class FingerLabels {
  svg: SVGSVGElement;
  items: Map<any, any>;
  visible: boolean;

  constructor(viewport) {
    this.svg = document.createElementNS(SVG, 'svg');
    this.svg.setAttribute('class', 'finger-labels');
    this.svg.setAttribute('aria-hidden', 'true');
    viewport.appendChild(this.svg);
    this.items = new Map();
    this.visible = true;
  }

  setVisible(visible) {
    this.visible = visible;
    this.svg.style.display = visible ? '' : 'none';
  }

  // fingers: [{ side, finger, point, out }], `out`: lado do sax em que fica o punho;
  // ou nomes de peças: [{ id, text, point, way }], `way`: -1 à esquerda, 1 à direita
  // panel: largura ocupada à direita pela página
  draw(fingers, camera, width, height, panel = 272) {
    if (!this.visible) return;
    const p = new THREE.Vector3();
    const groups = { '-1': [], 1: [] };
    for (const f of fingers) {
      p.copy(f.point).project(camera);
      if (p.z > 1) continue;
      const x = ((p.x + 1) / 2) * width;
      const y = ((1 - p.y) / 2) * height;
      if (f.text) { groups[f.way].push({ ...f, x, y }); continue; }
      const wrist = Math.sign(p.copy(f.point).add(f.out).project(camera).x - ((x / width) * 2 - 1)) || 1;
      // os dedos dão a volta no tubo: o nome vai para o lado oposto ao do punho
      groups[f.finger === 'thumb' ? wrist : -wrist].push({ ...f, x, y });
    }

    const edge = width > 900 ? [300, width - panel] : [10, width - 10]; // fora dos painéis
    const seen = new Set();
    for (const [key, group] of Object.entries(groups)) {
      if (!group.length) continue;
      const way = Number(key);
      group.sort((a, b) => a.y - b.y);
      const far = way > 0 ? Math.max(...group.map((g) => g.x)) : Math.min(...group.map((g) => g.x));
      const textX = way > 0 ? Math.min(far + REACH, edge[1] - 120) : Math.max(far - REACH, edge[0] + 120);
      // empilha sem sobrepor e recentra em torno das chaves
      const rows = group.map((g) => g.y);
      for (let i = 1; i < rows.length; i++) rows[i] = Math.max(rows[i], rows[i - 1] + LINE);
      const shift = rows.reduce((s, y, i) => s + y - group[i].y, 0) / rows.length;
      group.forEach((g, i) => {
        seen.add(g.id);
        this._place(g, textX, rows[i] - shift, way);
      });
    }
    for (const [id, item] of this.items) if (!seen.has(id)) { item.remove(); this.items.delete(id); }
  }

  _place({ id, side, finger, base, text: label, x, y }, textX, textY, way) {
    let g = this.items.get(id);
    if (!g) {
      g = document.createElementNS(SVG, 'g');
      g.setAttribute('class', label ? 'part' : side === 'L' ? 'left' : 'right');
      for (const tag of ['path', 'circle', 'text']) g.append(document.createElementNS(SVG, tag));
      g.lastChild.textContent = label ?? (base ? `Base do ${NAMES[finger].toLowerCase()}` : NAMES[finger]);
      this.svg.append(g);
      this.items.set(id, g);
    }
    const [path, dot, text] = g.children;
    const f = (n) => n.toFixed(1);
    path.setAttribute('d', `M${f(x)} ${f(y)}L${f(textX - way * 22)} ${f(textY)}H${f(textX - way * 5)}`);
    dot.setAttribute('cx', f(x));
    dot.setAttribute('cy', f(y));
    dot.setAttribute('r', '3.5');
    text.setAttribute('x', f(textX));
    text.setAttribute('y', f(textY + 5));
    text.setAttribute('text-anchor', way > 0 ? 'start' : 'end');
  }
}
