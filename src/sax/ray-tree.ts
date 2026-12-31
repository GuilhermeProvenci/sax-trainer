// Acha rápido onde um raio bate numa malha: os triângulos ficam numa árvore de
// caixas, e só se testam os das caixas que o raio cruza.
const LEAF = 8;

export class RayTree {
  corners: Float32Array<ArrayBuffer>;
  order: Uint32Array<ArrayBuffer>;
  nodes: any[];

  constructor(geometry) {
    const position = geometry.getAttribute('position');
    const index = geometry.getIndex();
    const count = (index ? index.count : position.count) / 3;
    const corners = new Float32Array(count * 9);
    for (let i = 0; i < count * 3; i++) {
      const at = index ? index.getX(i) : i;
      corners[i * 3] = position.getX(at);
      corners[i * 3 + 1] = position.getY(at);
      corners[i * 3 + 2] = position.getZ(at);
    }
    this.corners = corners;
    this.order = Uint32Array.from({ length: count }, (_, i) => i);
    this.nodes = [];  // folha: { box, start, end }; galho: { box, a, b }
    if (count) this._split(0, count);
  }

  _split(start, end) {
    const { corners, order, nodes } = this;
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    for (let i = start; i < end; i++) {
      const t = order[i] * 9;
      for (let k = 0; k < 3; k++) {
        const a = corners[t + k]; const b = corners[t + 3 + k]; const c = corners[t + 6 + k];
        box[k] = Math.min(box[k], a, b, c);
        box[k + 3] = Math.max(box[k + 3], a, b, c);
        low[k] = Math.min(low[k], a + b + c);
        high[k] = Math.max(high[k], a + b + c);
      }
    }
    const id = nodes.push({ box, start, end, a: -1, b: -1 }) - 1;
    if (end - start <= LEAF) return id;
    const size = high.map((h, k) => h - low[k]);
    const axis = size.indexOf(Math.max(...size));
    const half = (low[axis] + high[axis]) / 2;
    let cut = start;
    for (let i = start; i < end; i++) {
      const t = order[i] * 9 + axis;
      if (corners[t] + corners[t + 3] + corners[t + 6] >= half) continue;
      [order[i], order[cut]] = [order[cut], order[i]];
      cut++;
    }
    if (cut === start || cut === end) cut = (start + end) >> 1;
    nodes[id].a = this._split(start, cut);
    nodes[id].b = this._split(cut, end);
    return id;
  }

  // Distância até o primeiro triângulo, em múltiplos de `d`, se for menor que `best`.
  hit(o, d, best = Infinity) {
    if (!this.nodes.length) return best;
    const stack = [0];
    const from = [o.x, o.y, o.z];
    const way = [1 / d.x, 1 / d.y, 1 / d.z];
    while (stack.length) {
      const { box, start, end, a, b } = this.nodes[stack.pop()];
      let near = 0;
      let far = best;
      for (let k = 0; k < 3; k++) {
        const t0 = (box[k] - from[k]) * way[k];
        const t1 = (box[k + 3] - from[k]) * way[k];
        near = Math.max(near, Math.min(t0, t1));
        far = Math.min(far, Math.max(t0, t1));
      }
      if (!(near <= far)) continue;
      if (a >= 0) { stack.push(a, b); continue; }
      for (let i = start; i < end; i++) best = this._triangle(this.order[i] * 9, o, d, best);
    }
    return best;
  }

  _triangle(t, o, d, best) {
    const c = this.corners;
    const ax = c[t]; const ay = c[t + 1]; const az = c[t + 2];
    const ex = c[t + 3] - ax; const ey = c[t + 4] - ay; const ez = c[t + 5] - az;
    const fx = c[t + 6] - ax; const fy = c[t + 7] - ay; const fz = c[t + 8] - az;
    const px = d.y * fz - d.z * fy; const py = d.z * fx - d.x * fz; const pz = d.x * fy - d.y * fx;
    const det = ex * px + ey * py + ez * pz;
    if (det === 0) return best;
    const sx = o.x - ax; const sy = o.y - ay; const sz = o.z - az;
    const u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) return best;
    const qx = sy * ez - sz * ey; const qy = sz * ex - sx * ez; const qz = sx * ey - sy * ex;
    const v = (d.x * qx + d.y * qy + d.z * qz) / det;
    if (v < 0 || u + v > 1) return best;
    const far = (fx * qx + fy * qy + fz * qz) / det;
    return far > 0 && far < best ? far : best;
  }
}
