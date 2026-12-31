// Que bateria montar e onde fica cada peça. Só números, sem 3D: drum-parts.ts modela e
// drum-rig.ts monta e anima. Medidas em metros: x para a direita do baterista, y para cima,
// z na direção dele. tools/test_drum_layout.mjs confere que nenhuma montagem se atravessa.
import { rx, rz, mul, spin, add, unit, sub } from './drum-geometry.ts';

// a montagem: quantas peças de cada, o tamanho delas e o acabamento
export const STAGE = { kicks: 1, toms: 2, floors: 1, crashes: 2, splashes: 0, chinas: 0, size: 'medio', finish: 'rubi' };
export const COUNTS = [
  { id: 'kicks', label: 'Bumbos', min: 1, max: 2 },
  { id: 'toms', label: 'Tons', min: 0, max: 4 },
  { id: 'floors', label: 'Surdos', min: 1, max: 2 },
  { id: 'crashes', label: 'Pratos de ataque', min: 1, max: 2 },
  { id: 'splashes', label: 'Splashes', min: 0, max: 2 },
  { id: 'chinas', label: 'Chinas', min: 0, max: 2 },
];
export const SIZES = { pequeno: 'Pequeno, de jazz', medio: 'Médio', grande: 'Grande, de arena' };
export const FINISHES = {
  rubi: ['Rubi', 0x8c0a24], preto: ['Preto', 0x0c0d11], perola: ['Branco perolado', 0xe9e4d8], azul: ['Azul', 0x12357f],
  madeira: ['Madeira clara', 0xb9803f], vinho: ['Madeira escura', 0x4a1a12], verde: ['Verde', 0x0e5a3c], prata: ['Prata', 0xaab0ba],
};

// polegadas de cada tamanho: bumbo (e profundidade), tons por quantidade, surdos, pratos
const INCH = 0.0254;
const TABLE = {
  pequeno: { kick: [18, 14], rack: { 1: [12], 2: [10, 12], 3: [8, 10, 12], 4: [8, 10, 12, 13] }, floor: [14, 16], crash: [16, 17], ride: 20, hat: 14, splash: [8, 10], china: [16, 18] },
  medio: { kick: [22, 17], rack: { 1: [12], 2: [10, 12], 3: [10, 12, 13], 4: [8, 10, 12, 13] }, floor: [16, 18], crash: [18, 19], ride: 20, hat: 14, splash: [10, 8], china: [18, 16] },
  grande: { kick: [24, 18], rack: { 1: [13], 2: [12, 14], 3: [10, 12, 14], 4: [10, 12, 13, 14] }, floor: [16, 18], crash: [19, 20], ride: 22, hat: 15, splash: [10, 10], china: [20, 18] },
};
const DEPTH = { 8: 0.175, 10: 0.2, 12: 0.225, 13: 0.235, 14: 0.245 };
const radius = (inches) => (inches * INCH) / 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// inclinação: [para o baterista, de lado (positivo: a borda de dentro desce em quem está à direita)]
export const lean = ([front, side]) => mul(rx(front), rz(side));
export const axisOf = (piece) => spin(lean(piece.tilt), [0, 1, 0]);

export function layoutOf(wanted) {
  const stage = { ...STAGE, ...wanted };
  const size = TABLE[stage.size] ?? TABLE.medio;
  const two = stage.kicks > 1;
  const kickR = radius(size.kick[0]);
  const kicks = (two ? [1, -1] : [0]).map((side) => ({
    id: side < 0 ? 'bumboE' : 'bumboD', side: side || 1, R: kickR, H: size.kick[1] * INCH,
    // dois bumbos quase se encostam atrás e abrem um pouco para a frente
    x: two ? side * (kickR + 0.067) : 0.09, yaw: two ? -side * 0.1 : 0, y: kickR + 0.025,
  })) as { id: string; side: number; R: number; H: number; x: number; yaw: number; y: number; z?: number }[];
  for (const k of kicks) k.z = 0.005 - k.H / 2;
  const kickTop = 2 * kickR + 0.025;

  // tons em arco, encostados uns nos outros, virados para o baterista
  const inches = size.rack[stage.toms] ?? [];
  const wide = inches.reduce((sum, d) => sum + d * INCH + 0.032, -0.032);
  const middle = two ? 0 : 0.04;
  const deep = Math.max(0.2, ...inches.map((d) => DEPTH[d]));
  const tomY = Math.max(0.79, kickTop + deep + 0.1);
  let edge = middle - wide / 2;
  const toms = inches.map((d, i) => {
    const R = radius(d), x = edge + R, off = x - middle;
    edge += 2 * R + 0.032;
    return { id: `tom${i}`, kind: 'tom', R, H: DEPTH[d], lugs: d < 10 ? 5 : 6, at: [x, tomY, -0.045 + 0.3 * off * off], tilt: [0.24, clamp(off * 0.45, -0.2, 0.2)] };
  });
  const half = Math.max(0.33, wide / 2);          // até onde os tons vão de cada lado

  const snare = { id: 'caixa', kind: 'caixa', R: 0.178, H: 0.145, lugs: 10, at: [two ? -0.015 : -0.18, 0.6, 0.425], tilt: [0.1, 0] };
  const floors = [];
  for (let i = 0; i < stage.floors; i++) {
    const R = radius(size.floor[i]), last = floors[0];
    floors.push({ id: `surdo${i}`, kind: 'surdo', R, H: i ? 0.39 : 0.37, lugs: 8, tilt: [0.05, i ? 0.09 : 0.05],
      at: last ? [last.at[0] + (last.R + R + 0.035) * 0.94, 0.6, last.at[2] - (last.R + R + 0.035) * 0.34] : [(two ? kickR + 0.13 : 0.34) + R, 0.61, 0.455] });
  }

  // pratos: `at` é onde apoiam (o furo), `base` o pé da estante e `top` a altura do cotovelo
  const cymbals = [];
  const put = (id, type, inch, at, tilt, base, top?, turn = 0) => cymbals.push({ id, type, R: radius(inch), at, tilt, base, top, turn });
  const rack = toms.length > 2 ? { x: Math.max(0.78, half + 0.17), z: -0.3, y: tomY - 0.13 } : null;    // três tons ou mais: uma barra na frente
  const left = Math.max(two ? 0.52 : 0.47, half + 0.09), right = Math.max(two ? 0.5 : 0.46, half + 0.06);
  if (stage.crashes > 1 || stage.size !== 'pequeno') put('ataqueD', 'ataque', size.crash[1], [right, tomY + 0.295, -0.13], [0.26, 0.17], rack ? [rack.x, rack.z] : [right + 0.28, -0.42], tomY + 0.07, 0.2);
  if (stage.crashes > 1 || stage.size === 'pequeno') put('ataqueE', 'ataque', size.crash[0], [-left, tomY + 0.245, -0.05], [0.24, -0.2], rack ? [-rack.x, rack.z] : [-left - 0.28, -0.25], tomY + 0.03, 0.5);
  const rideX = Math.max(two ? 0.64 : 0.56, half + radius(size.ride) + 0.06);
  put('conducao', 'conducao', size.ride, [rideX, tomY + 0.13, 0.085], [0.2, 0.13], [rideX + 0.27, -0.19], 0.7, 0.9);
  if (stage.chinas) put('chinaD', 'china', size.china[0], [rideX + 0.38, tomY + 0.235, 0.05], [0.34, 0.3], [rideX + 0.68, -0.13], tomY, 0.6);
  if (stage.chinas > 1) put('chinaE', 'china', size.china[1], [-left - 0.44, tomY + 0.19, 0.1], [0.32, -0.32], [-left - 0.7, -0.09], tomY - 0.02, 0.1);
  for (let i = 0; i < stage.splashes; i++) {
    const x = middle + (stage.splashes > 1 ? (i ? 1 : -1) * 0.17 : 0);
    put(`splash${i}`, 'splash', size.splash[i], [x, tomY + 0.185, -0.16], [0.24, clamp(x * 0.4, -0.1, 0.1)], null);
  }
  const hatX = two ? -kickR - 0.345 : -0.56;
  const hat = { id: 'chimbal', type: 'chimbal', R: radius(size.hat), at: [hatX, 0.79, 0.4], tilt: [0, 0], yaw: 0.28 };

  // onde os tons e os splashes se prendem: na barra ou em colunas em cima do bumbo
  const behind = Math.min(-0.2, ...toms.map((t) => t.at[2] - t.R - t.H * 0.24 - 0.03));     // rente às costas do tom
  const posts: { x: number; z: number; from?: number; y?: number }[] = rack || !(toms.length || stage.splashes) ? [] : two
    ? [-1, 1].filter((s) => stage.splashes || toms.some((t) => (toms.length > 1 ? Math.sign(t.at[0]) === s : s < 0))).map((s) => ({ x: s * 0.23, z: behind }))
    : [{ x: 0.09, z: behind }];
  for (const post of posts) {
    const k = kicks.find((q) => (post.x < 0) === (q.side < 0)) ?? kicks[0];
    const across = post.x - k.x - Math.sin(k.yaw) * (post.z - k.z);
    post.from = k.y + Math.sqrt(k.R ** 2 - across ** 2);
    post.y = tomY - 0.115;
  }
  // onde nasce o braço que segura uma peça que está em `p`
  const anchor = (p) => {
    if (!rack) return [...posts].sort((a, b) => Math.abs(a.x - p[0]) - Math.abs(b.x - p[0]))[0];
    const x = clamp(p[0], -rack.x + 0.05, rack.x - 0.05);
    return { x, y: rack.y, z: barZ(rack, x) };
  };

  const pieces = [...toms, snare, ...floors, ...cymbals, hat];
  const reach = Math.max(...pieces.map((p) => Math.abs(p.at[0]) + p.R), ...cymbals.map((c) => (c.base ? Math.abs(c.base[0]) + 0.12 : 0)));
  return { stage, two, kicks, toms, snare, floors, cymbals, hat, rack, posts, anchor, pieces, reach, seat: [two ? 0 : -0.05, 0.98] };
}
export const barZ = (rack, x) => rack.z - 0.05 + 0.05 * (x / rack.x) ** 2;       // a barra dos tons é um arco

// ---------------------------------------------------------------- letra da partitura -> peça
// Tom que o kit não tem cai no vizinho; prato que falta, no mais parecido.
const RACK = { 0: '', 1: 't', 2: 'tm', 3: 'jtm', 4: 'jtme' };
const TOMS = 'jtmegv';
export function pieceFor(layout, letter, side = null) {
  const { toms, floors, cymbals, kicks } = layout;
  const cymbal = (...ids) => ids.map((id) => cymbals.find((c) => c.id === id)).find(Boolean);
  switch (letter) {
    case 'b': return kicks.find((k) => k.id === (side === 'L' ? 'bumboE' : 'bumboD')) ?? kicks[0];
    case 'c': return layout.snare;
    case 'h': case 'a': case 'f': return layout.hat;
    case 'r': case 'k': case 'x': return cymbal('conducao');
    case 'p': return side === 'R' ? cymbal('ataqueD', 'ataqueE') : cymbal('ataqueE', 'ataqueD');
    case 'l': return cymbal('ataqueD', 'ataqueE');
    case 'y': return cymbal(side === 'L' ? 'chinaE' : 'chinaD', 'chinaD', 'ataqueD', 'ataqueE');
    case 's': return cymbal(side === 'R' ? 'splash1' : 'splash0', 'splash0', 'ataqueE', 'ataqueD');
    default: {
      const at = TOMS.indexOf(letter);
      if (at < 0) return null;
      if (letter === 'v') return floors.at(-1);
      if (letter === 'g') return floors[0];
      const own = RACK[toms.length];
      if (!own) return floors[0];
      const near = [...own].sort((a, b) => Math.abs(TOMS.indexOf(a) - at) - Math.abs(TOMS.indexOf(b) - at))[0];
      return toms[own.indexOf(near)];
    }
  }
}
// as letras que esta montagem toca com uma peça só dela
export function lettersOf(layout) {
  const has = (id) => layout.cymbals.some((c) => c.id === id);
  return new Set([...'bchafrkxpg', ...RACK[layout.toms.length], ...(layout.floors.length > 1 ? 'v' : ''), ...(has('ataqueD') && has('ataqueE') ? 'l' : ''), ...(has('chinaD') ? 'y' : ''), ...(has('splash0') ? 's' : '')]);
}

// A montagem que dá conta de uma música: a do kit e mais as peças que a partitura pede.
export function stageFor(stage, letters, twoFeet = false) {
  const uses = (...list) => list.some((l) => letters.has(l));
  const least = (id, n) => Math.max(stage[id] ?? STAGE[id], n);
  return {
    ...STAGE, ...stage,
    kicks: least('kicks', twoFeet ? 2 : 1), toms: least('toms', uses('e') ? 4 : uses('j') ? 3 : uses('m') ? 2 : uses('t') ? 1 : 0),
    floors: least('floors', uses('v') ? 2 : 1), crashes: least('crashes', uses('l') ? 2 : 1),
    splashes: least('splashes', uses('s') ? 1 : 0), chinas: least('chinas', uses('y') ? 1 : 0),
  };
}

// ---------------------------------------------------------------- onde a baqueta encosta
// Com a ponta: distância do centro, em raios (o corpo da condução, a cúpula, o alto do chimbal).
const TIP = { r: 0.6, k: 0.13, h: 0.7 };
const SHOULDER = 0.07;                          // m antes da ponta: a parte grossa, que bate na borda dos pratos
// -> { target, pitch, along, piece }: ver gripFor em sticks.ts
export function aimFor(layout, piece, letter, side, heightAt) {
  const t = lean(piece.tilt), up = spin(t, [0, 1, 0]);
  const hand = [layout.seat[0] + (side === 'L' ? -0.2 : 0.2), 0, layout.seat[1] - 0.05];
  const to = unit(sub(hand, [piece.at[0], 0, piece.at[2]]));
  // quanto o plano da peça sobe na direção em que a baqueta aponta
  const slope = Math.atan((to[0] * up[0] + to[2] * up[2]) / up[1]);
  if (piece.kind) return { piece, along: 0, pitch: slope - 0.2, target: add(piece.at, spin(t, [(side === 'L' ? -1 : 1) * 0.12 * piece.R, 0.002, 0.14 * piece.R])) };
  const at = (r) => add(piece.at, spin(t, [to[0] * r, heightAt(piece, r) + 0.003, to[2] * r]));
  if (TIP[letter]) return { piece, along: 0, pitch: slope - (letter === 'k' ? 0.3 : 0.2), target: at(piece.R * TIP[letter]) };
  const R = piece.R * 0.985, bow = Math.atan((heightAt(piece, R - SHOULDER) - heightAt(piece, R)) / SHOULDER);
  return { piece, along: SHOULDER, pitch: Math.min(0.6, slope + Math.max(0, bow) + 0.06), target: at(R) };
}
