// Formas básicas da bateria 3D: torneadas, hastes, tubos e caixas chanfradas. Só números, sem
// Three.js, para poder ser conferido fora do navegador. Medidas em metros, y para cima.
// Um sólido é { p: posições, n: normais, uv, t: triângulos }, tudo em listas corridas.
import type { Vec3 } from '../core/types.ts';

const { sin, cos, PI, hypot, min, max, abs } = Math;

// ---------------------------------------------------------------- rotações (3x3 por linhas) e vetores
export const rx = (a) => [1, 0, 0, 0, cos(a), -sin(a), 0, sin(a), cos(a)];
export const ry = (a) => [cos(a), 0, sin(a), 0, 1, 0, -sin(a), 0, cos(a)];
export const rz = (a) => [cos(a), -sin(a), 0, sin(a), cos(a), 0, 0, 0, 1];
export const mul = (a, b) => Array.from({ length: 9 }, (_, i) => { const r = i - (i % 3), c = i % 3; return a[r] * b[c] + a[r + 1] * b[c + 3] + a[r + 2] * b[c + 6]; });
export const spin = (m, [x, y, z]) => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
export const add = (a, b, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a, b) => add(a, b, -1);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// gira o eixo y até a direção d
export function toward(d) {
  const [x, y, z] = unit(d);
  if (y > 0.999999) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  if (y < -0.999999) return rx(PI);
  const k = 1 / (1 + y);
  return [1 - x * x * k, x, -x * z * k, -x, y, -z, -x * z * k, z, 1 - z * z * k];
}

// ---------------------------------------------------------------- sólidos
// Junta vértices e faces num sólido com normais: lisas onde a superfície é contínua, quinas vivas
// onde ela dobra mais que `crease` graus. As faces de uma forma fechada saem viradas para fora.
function solid(points, faces, uvs, { crease = 35, flip = null } = {}) {
  const normal = (f) => {
    let n = [0, 0, 0];
    for (let i = 1; i < f.length - 1; i++) n = add(n, cross(sub(points[f[i]], points[f[0]]), sub(points[f[i + 1]], points[f[0]])));
    return n;
  };
  let normals = faces.map(normal);
  const inside = flip ?? faces.reduce((sum, f, i) => sum + dot(points[f[0]], normals[i]), 0) < 0;
  if (inside) { faces = faces.map((f) => [...f].reverse()); normals = normals.map((n) => n.map((v) => -v)); }
  const ids = new Map();                       // a emenda da volta tem vértices repetidos no mesmo lugar
  const place = points.map((v) => { const key = v.map((c) => Math.round(c * 2e5)).join(); if (!ids.has(key)) ids.set(key, ids.size); return ids.get(key); });
  const around = Array.from({ length: ids.size }, () => []);
  faces.forEach((f, i) => f.forEach((v) => around[place[v]].push(i)));
  const flat = normals.map(unit);
  const sharp = cos((crease * PI) / 180);
  const out = { p: [], n: [], uv: [], t: [] };
  const made = new Map();
  faces.forEach((f, i) => {
    const corner = f.map((v) => {
      let n = [0, 0, 0];
      for (const j of around[place[v]]) if (dot(flat[i], flat[j]) > sharp) n = add(n, normals[j]);
      n = unit(n);
      const key = `${v}|${n.map((c) => Math.round(c * 200)).join()}`;
      if (!made.has(key)) {
        made.set(key, out.p.length / 3);
        out.p.push(...points[v]);
        out.n.push(...n);
        out.uv.push(...(uvs?.[v] ?? [0, 0]));
      }
      return made.get(key);
    });
    for (let k = 1; k < corner.length - 1; k++) out.t.push(corner[0], corner[k], corner[k + 1]);
  });
  return out;
}

export function moved(s, t = [0, 0, 0], r = null) {
  const p = new Array(s.p.length), n = r ? new Array(s.n.length) : s.n;
  for (let i = 0; i < p.length; i += 3) {
    const v = r ? spin(r, [s.p[i], s.p[i + 1], s.p[i + 2]]) : [s.p[i], s.p[i + 1], s.p[i + 2]];
    p[i] = v[0] + t[0]; p[i + 1] = v[1] + t[1]; p[i + 2] = v[2] + t[2];
    if (r) [n[i], n[i + 1], n[i + 2]] = spin(r, [s.n[i], s.n[i + 1], s.n[i + 2]]);
  }
  return { ...s, p, n };
}

// Gira o perfil [[raio, altura], …] em volta de y. uv: a volta e o caminho no perfil, ou metros / scale; planar: a pele
// da frente do bumbo, vista pela plateia.
export function lathe(profile, seg = 48, { scale = 0, flip = null, crease = 35, planar = 0 } = {}) {
  const run = [0];
  for (let i = 1; i < profile.length; i++) run.push(run[i - 1] + hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]));
  const wide = max(...profile.map((q) => q[0]));
  const points = [], uvs = [], faces = [];
  profile.forEach(([r, y], i) => {
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * 2 * PI;
      points.push([r * sin(a), y, r * cos(a)]);
      uvs.push(planar ? [0.5 - (r * sin(a)) / planar / 2, 0.5 - (r * cos(a)) / planar / 2] : scale ? [(a * wide) / scale, run[i] / scale] : [j / seg, run[i] / run.at(-1)]);
    }
  });
  for (let i = 0; i < profile.length - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j, b = a + seg + 1;
      if (profile[i][0] < 1e-9) faces.push([a, b + 1, b]);
      else if (profile[i + 1][0] < 1e-9) faces.push([a, a + 1, b]);
      else faces.push([a, a + 1, b + 1, b]);
    }
  }
  return solid(points, faces, uvs, { flip, crease });
}

// Haste reta de a até b, com as pontas chanfradas.
export function rod(a, b, r, seg = 12, { end = r, round = 0 } = {}) {
  const d = sub(b, a), l = hypot(...d), c = round || min(r, end, l / 2) * 0.25;
  return moved(lathe([[0, 0], [r - c, 0], [r, c], [end, l - c], [end - c, l], [0, l]], seg), a, toward(d));
}

// Tubo por um caminho curvo.
export function tube(path, r, seg = 10) {
  const n = path.length, points = [], faces = [];
  const way = path.map((_, i) => unit(sub(path[min(n - 1, i + 1)], path[max(0, i - 1)])));
  let side = unit(cross(way[0], abs(way[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  path.forEach((c, i) => {
    side = unit(add(side, way[i], -dot(side, way[i])));
    const other = cross(way[i], side);
    for (let j = 0; j < seg; j++) { const a = (j / seg) * 2 * PI; points.push(add(add(c, side, r * cos(a)), other, r * sin(a))); }
  });
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) faces.push([i * seg + j, i * seg + ((j + 1) % seg), (i + 1) * seg + ((j + 1) % seg), (i + 1) * seg + j]);
  faces.push(Array.from({ length: seg }, (_, j) => seg - 1 - j), Array.from({ length: seg }, (_, j) => (n - 1) * seg + j));
  return solid(points, faces, null);
}

// Curva lisa que passa pelos pontos dados.
export function curve(points, steps = 8) {
  const p = [add(points[0], sub(points[0], points[1])), ...points, add(points.at(-1), sub(points.at(-1), points.at(-2)))];
  const out = [];
  for (let i = 1; i < p.length - 2; i++) {
    for (let s = 0; s < steps; s++) {
      const t = s / steps, [a, b, c, d] = p.slice(i - 1, i + 3);
      out.push(b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)));
    }
  }
  return [...out, points.at(-1)];
}

// Caixa chanfrada; taper: largura da ponta de -z em relação à outra.
export function box([x, y, z], chamfer = 0.0015, taper = 1) {
  const half = [x / 2, y / 2, z / 2], c = min(chamfer, ...half.map((h) => h * 0.9));
  const points = [], index = {}, signs = [-1, 1];
  for (const sx of signs) for (const sy of signs) for (const sz of signs) {
    const s = [sx, sy, sz];
    for (let k = 0; k < 3; k++) {
      index[`${s}|${k}`] = points.length;
      const v = s.map((q, i) => q * (half[i] - (i === k ? 0 : c)));
      if (sz < 0) v[0] *= taper;
      points.push(v);
    }
  }
  const at = (s, k) => index[`${s}|${k}`];
  const with_ = (k, a, others) => { const s = [0, 0, 0]; s[k] = a; const rest = [0, 1, 2].filter((i) => i !== k); s[rest[0]] = others[0]; s[rest[1]] = others[1]; return s; };
  const faces = [];
  for (let k = 0; k < 3; k++) {
    for (const a of signs) faces.push([[-1, -1], [1, -1], [1, 1], [-1, 1]].map((o) => at(with_(k, a, o), k)));
    const [i, j] = [0, 1, 2].filter((q) => q !== k);          // arestas paralelas ao eixo k
    for (const a of signs) for (const b of signs) {
      const end = (q) => { const s = [0, 0, 0]; s[k] = q; s[i] = a; s[j] = b; return s; };
      faces.push([at(end(-1), i), at(end(1), i), at(end(1), j), at(end(-1), j)]);
    }
  }
  for (const sx of signs) for (const sy of signs) for (const sz of signs) faces.push([0, 1, 2].map((k) => at([sx, sy, sz], k)));
  // forma convexa: cada face olha para longe do centro
  const out = faces.map((f) => {
    const middle = f.reduce((m, v) => add(m, points[v], 1 / f.length), [0, 0, 0]);
    return dot(cross(sub(points[f[1]], points[f[0]]), sub(points[f[2]], points[f[0]])), middle) < 0 ? [...f].reverse() : f;
  });
  return solid(points, out, null, { flip: false });
}

// ---------------------------------------------------------------- listas de [sólido, material]
export const shift = (items, t, r?) => items.map(([s, m]) => [moved(s, t, r), m]);
// n cópias em volta de y
export const ring = (n, items, start = 0) => Array.from({ length: n }, (_, k) => shift(items, [0, 0, 0], ry(start + (k * 2 * PI) / n))).flat();

// Tudo o que é do mesmo material numa malha só: { material: { position, normal, uv, index } }
export function merge(items) {
  const groups = new Map();
  for (const [s, m] of items) { if (!groups.has(m)) groups.set(m, []); groups.get(m).push(s); }
  return Object.fromEntries([...groups].map(([m, list]) => {
    const size = (key) => list.reduce((sum, s) => sum + s[key].length, 0);
    const out = { position: new Float32Array(size('p')), normal: new Float32Array(size('p')), uv: new Float32Array(size('uv')), index: new Uint32Array(size('t')) };
    let v = 0, i = 0;
    for (const s of list) {
      out.position.set(s.p, v * 3);
      out.normal.set(s.n, v * 3);
      out.uv.set(s.uv, v * 2);
      for (const q of s.t) out.index[i++] = q + v;
      v += s.p.length / 3;
    }
    return [m, out];
  }));
}
