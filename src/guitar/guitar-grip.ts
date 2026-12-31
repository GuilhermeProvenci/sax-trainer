// A mão esquerda no braço da guitarra e a direita com a palheta: para cada posição (fretboard.ts), a pose que
// aperta as cordas certas. Espaço da guitarra: origem no capotraste, z = 0 no alto dos trastes, +x o lado
// agudo, +y a paleta, +z a frente. Sem 3D: devolve o estado que guitar-hands.ts aplica nos ossos.
import { FINGER, THUMB, SIZE, add, sub, dot, len, unit, cross, mix, mul, turn, fromVector, fromAxes, finger, thumb, solve, comfort, clearances } from '../hands/hand-solve.ts';
import { SCALE, pressAt, fretAt } from './fretboard.ts';

const PRESSED = 0.0006;        // altura da corda encostada no traste (m), acima do alto dele
const FLESH = 0.88;            // a polpa cede: o centro dela fica a menos de um raio
const TOUCH = 0.0008;          // folga mínima entre a pele de dois dedos (m)
const SLIP = 0.0018;           // a corda pode pegar a polpa um pouco fora do centro
const over = (v, limit) => (v > limit ? v - limit : 0);
// afinação fina à vontade até `room`; dali em diante, é erro
const slack = (d, low, high, k) => (d > high ? (d - high) * k + high * 25 : d < low ? (d - low) * k + low * 25 : d * 25);

// Medidas do braço da guitarra (assets/guitarras/braco.json)
export function createNeck(data) {
  const cuts = data.neck.filter((c) => c.back[3] > -0.03);
  const at = (y) => {
    let i = 0;
    while (i < cuts.length - 2 && cuts[i + 1].y > y) i++;
    const a = cuts[i], b = cuts[i + 1], t = Math.max(0, Math.min(1.4, (a.y - y) / (a.y - b.y)));
    return { half: a.half + (b.half - a.half) * t, back: a.back[3] + (b.back[3] - a.back[3]) * Math.min(1, t) };
  };
  const stringX = (s, y) => { const { nut, bridge } = data.strings[s]; return nut[0] + (bridge[0] - nut[0]) * (-y / SCALE); };
  // distância até a superfície do braço (negativa: dentro), como uma barra de cantos redondos
  const ROUND = 0.0085;
  const gap = (p) => {
    const { half, back } = at(p[1]);
    const middle = back / 2, tall = -back / 2;
    const dx = Math.abs(p[0]) - (half - ROUND), dz = Math.abs(p[2] - middle) - (tall - ROUND);
    return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) - ROUND;
  };
  const normal = (p) => { const h = 1e-4; return unit([gap(add(p, [h, 0, 0])) - gap(add(p, [-h, 0, 0])), 0, gap(add(p, [0, 0, h])) - gap(add(p, [0, 0, -h]))]); };
  // altura das costas do braço (z) numa certa largura: o contorno medido, de -0,9 a +0,9 da meia largura
  const behind = (x, y) => {
    let i = 0;
    while (i < cuts.length - 2 && cuts[i + 1].y > y) i++;
    const u = Math.max(0, Math.min(5.999, (x / at(y).half + 0.9) / 0.3)), k = Math.floor(u), row = (c) => c.back[k] + (c.back[k + 1] - c.back[k]) * (u - k);
    const a = cuts[i], b = cuts[i + 1], t = Math.max(0, Math.min(1, (a.y - y) / (a.y - b.y)));
    return row(a) + (row(b) - row(a)) * t;
  };
  return { at, stringX, gap, normal, behind, data };
}

// Cotovelo pendurado do ombro até o punho: o braço de dois ossos.
export function elbowOf(shoulder, wrist, upper, fore, pole) {
  const line = sub(wrist, shoulder), c = Math.min(len(line), (upper + fore) * 0.985), dir = unit(line);
  const cosA = Math.max(-1, Math.min(1, (upper * upper + c * c - fore * fore) / (2 * upper * c)));
  const side = unit(add(pole, dir, -dot(pole, dir)));
  return add(add(shoulder, dir, upper * cosA), side, upper * Math.sqrt(1 - cosA * cosA));
}

// ---------------------------------------------------------------- mão esquerda
// grip.fingers: [{ finger, fret, strings }]. bars[finger]: deitado sobre várias cordas.
export function pressPoint(neck, g, radius) {
  const y = -pressAt(g.fret);
  const low = neck.stringX(g.strings[0], y), high = neck.stringX(g.strings.at(-1), y);
  const z = PRESSED + radius * FLESH;
  // na casa, a ponta aperta do meio até encostar no traste: é nesse espaço que os dedos se acomodam
  const wide = fretAt(g.fret) - fretAt(g.fret - 1), short = fretAt(g.fret) + y;
  const room = { back: Math.max(0, wide * 0.78 - short), front: Math.max(0, short - 0.004) };
  return { y, z, low, high, room, bar: g.strings.length > 1, tip: [g.strings.length > 1 ? low - 0.002 : low, y, z] };
}

export const SPEED = { done: 1e-4 };     // quando a conta para de melhorar
const SCALES = Float64Array.from({ length: SIZE }, (_, i) => (i < 3 ? 0.05 : 1));
const START = { pos: [0.075, 0, -0.045], fingers: [0, 0.35, 0.65, 0.3] };

export function solveGrip(hand, neck, body, grip, from = null) {
  const targets = new Map<number, ReturnType<typeof pressPoint>>(grip.fingers.map((g) => [g.finger, pressPoint(neck, g, hand.fingers[g.finger].radius)]));
  // onde cada dedo ficaria se todos apertassem: a mão à vontade nesta posição
  const homes = [...targets].map(([n, t]) => t.y + 0.026 * (n - 1));
  const home = homes.length ? homes.reduce((a, b) => a + b, 0) / homes.length : -(grip.home ?? pressAt(3));
  const reach = targets.size ? [...targets.values()].reduce((s, t) => s + t.tip[0], 0) / targets.size : 0;
  const cost = (x) => {
    const out = [], poses = {}, pos = [x[0], x[1], x[2]], q = mul(fromVector(x[3], x[4], x[5]), BASE);
    const world = (p) => add(pos, turn(q, p));
    for (let n = 1; n <= 4; n++) {
      const i = FINGER(n), f = hand.fingers[n], pose = finger(f, x[i], x[i + 1], x[i + 2], x[i + 3]);
      const [p1, p2, p3, tip] = pose.p.map(world), aim = targets.get(n);
      const along = unit(sub(tip, p3));
      if (aim) {
        const k = 1 / 0.0016;
        if (aim.bar) out.push((tip[0] - aim.tip[0]) * k * 0.4, slack(tip[1] - aim.y, -0.003, 0.002, k), (tip[2] - aim.z) * k);
        else out.push(slack(tip[0] - aim.tip[0], -SLIP, SLIP, k), slack(tip[1] - aim.y, -aim.room.front, aim.room.back, k), (tip[2] - aim.z) * k);
        if (aim.bar) {
          // deitado: a última junta encosta também, e o osso do meio segue a mesma casa
          const wide = aim.high - aim.low, near = Math.min(1, wide / 0.02), flat = Math.min(1, wide / 0.034);
          out.push((p3[2] - aim.z - 0.001) * k * 0.6 * near, (p3[1] - aim.y) * k * 0.3 * near, over(aim.z - 0.002, p2[2]) * k * 0.5, (p2[2] - aim.z - 0.004) * k * 0.3 * flat, 0);
        } else {
          // em pé, para não abafar a corda vizinha
          out.push(over(0.62, -along[2]) * 2.2, 0, 0, 0, over(0.0125, p3[2]) * 300);
        }
      } else {
        // solto: paira sobre as cordas, perto de onde vai apertar
        const y = home - 0.026 * (n - 1);
        out.push((tip[0] - reach - 0.004) * 14, (tip[1] - y) * 26, (tip[2] - 0.02) * 30, over(0.013, tip[2]) * 260, over(0.013, p3[2]) * 200, 0, 0, 0);
      }
      const middle = mix(p1, p2, 0.5);
      out.push(over(0.0115, neck.gap(p1)) * 320, over(0.0105, neck.gap(middle)) * 320, over(0.0095, neck.gap(p2)) * 320);
      poses[n] = pose.p;
    }
    const t = thumb(hand.thumb, x, THUMB), [t0, t1, t2, core] = t.p.map(world);
    clearances(hand, poses, t.p, (gap) => out.push(over(TOUCH, gap) * 900));
    const facing = [0, 0, -1], pad = turn(q, turn(t.q[2], [0, 0, 1]));
    const spot = Math.max(-0.352, home - 0.018);
    out.push((core[2] + hand.thumb.radius * 0.92 - neck.behind(core[0], core[1])) * 420, (core[1] - spot) * 28, (core[0] - 0.001) * 90, over(0.75, -dot(facing, pad)) * 4);
    out.push(over(0.0105, neck.gap(t1)) * 320, over(0.0095, neck.gap(t2)) * 320, over(0.014, neck.gap(t0)) * 200);
    for (const p of hand.palm) out.push(over(0.011, neck.gap(world(p))) * 260);
    // o punho quase reto na linha do antebraço
    const elbow = elbowOf(body.shoulder, pos, hand.upper, hand.fore, body.pole);
    const arm = turn([-q[0], -q[1], -q[2], q[3]], unit(sub(pos, elbow)));
    const flex = Math.atan2(arm[2], arm[1]), side = Math.atan2(arm[0], arm[1]);
    out.push((flex - 0.1) * 0.7, side * 0.9, over(Math.abs(flex), 0.8) * 12, over(Math.abs(side), 0.42) * 12);
    // a mão vem de baixo e de trás do braço, com os dedos atravessados nas cordas: nunca pela frente, nem deitada ao comprido
    const ahead = turn(q, [0, 1, 0]), back = turn(q, [0, 0, 1]);
    out.push(over(pos[2], -0.03) * 250, over(Math.abs(ahead[1]), 0.38) * 14, ahead[1] * 0.8, over(back[2], 0.6) * 14, over(Math.abs(back[1]), 0.45) * 10, over(0.045, pos[0]) * 200);
    comfort(hand, x, out, { firm: 0.3 });
    return out;
  };
  const tries = from ? [from] : STARTS.map(({ tilt, low }) => {
    const x = new Float64Array(SIZE);
    x.set([START.pos[0] + low, home + 0.015, START.pos[2]]);
    x.set(tilt, 3);
    for (let n = 1; n <= 4; n++) x.set(START.fingers, FINGER(n));
    return x;
  });
  let best = null;
  for (const x of tries) {
    const found = solve(cost, x, { steps: from ? 40 : 60, scale: SCALES, done: SPEED.done });
    if (!best || found.cost < best.cost) best = found;
  }
  return { x: best.x, cost: best.cost, miss: missOf(hand, best.x, targets), thumb: thumbSpot(hand, neck, best.x) };
}
// a mão esquerda de partida: dedos (+y da mão) para a frente e por cima da escala, palma para o braço da guitarra
const BASE = fromAxes([0, 1, 0], unit([-0.35, 0, 1]), cross([0, 1, 0], unit([-0.35, 0, 1])));
const STARTS = [{ tilt: [0, 0, 0], low: 0 }, { tilt: [0, 0, 0.35], low: 0.01 }, { tilt: [0.3, 0, -0.2], low: -0.01 }];

export const wristOf = (x) => ({ pos: [x[0], x[1], x[2]], q: mul(fromVector(x[3], x[4], x[5]), BASE) });

// onde o polegar apoia: { at, gap (m até o braço da guitarra) }
function thumbSpot(hand, neck, x) {
  const { pos, q } = wristOf(x), at = add(pos, turn(q, thumb(hand.thumb, x, THUMB).p[3]));
  return { at, gap: neck.behind(at[0], at[1]) - at[2] - hand.thumb.radius };
}

// quanto cada polpa ficou longe do ponto (m)
function missOf(hand, x, targets) {
  const { pos, q } = wristOf(x), out = {};
  for (const [n, t] of targets) {
    const i = FINGER(n), tip = add(pos, turn(q, finger(hand.fingers[n], x[i], x[i + 1], x[i + 2], x[i + 3]).p[3]));
    const far = (d, low, high) => over(d, high) + over(low, d);
    out[n] = t.bar ? Math.hypot(far(tip[1] - t.y, -0.003, 0.002), tip[2] - t.z) : Math.hypot(far(tip[0] - t.tip[0], -SLIP, SLIP), far(tip[1] - t.y, -t.room.front, t.room.back), tip[2] - t.z);
  }
  return out;
}

// ---------------------------------------------------------------- mão direita
// A palheta: a ponta, o meio (onde os dedos a seguram) e o lado de cada um. A mão vem de cima do corpo,
// a palma virada para as cordas; o polegar fica do lado grave e o indicador, dobrado, do lado agudo.
export const PICK = { tip: [0, -0.505, 0.0015], up: unit([-0.12, -0.1, 1]), held: 0.0175 };
const PICKING = fromAxes(...(() => { const y = unit([0.74, 0.62, -0.18]), x = unit(add(cross(y, [0, 0, -1]), y, 0)); const z = unit(cross(x, y)); return [unit(cross(y, z)), y, z] as const; })());
const EDGE = 0.168;            // meia largura do corpo onde o antebraço passa
export const pickWrist = (x) => ({ pos: [x[0], x[1], x[2]], q: mul(fromVector(x[3], x[4], x[5]), PICKING) });

export function solvePick(hand, body) {
  const spot = add(PICK.tip, PICK.up, PICK.held);
  const cost = (x) => {
    const out = [], poses = {}, { pos, q } = pickWrist(x), world = (p) => add(pos, turn(q, p));
    const t = thumb(hand.thumb, x, THUMB), [, t1, t2, core] = t.p.map(world), k = 1 / 0.0015;
    const near = add(spot, [-1, 0, 0], hand.thumb.radius * 0.93 + 0.0004);
    for (let i = 0; i < 3; i++) out.push((core[i] - near[i]) * k * (i === 1 ? 0.35 : 1));
    out.push(over(0.85, turn(q, turn(t.q[2], [0, 0, 1]))[0]) * 6, over(0.4, turn(q, turn(t.q[2], [0, 1, 0]))[1]) * 3, over(0.013, t2[2]) * 200, over(0.016, t1[2]) * 200);
    for (let n = 1; n <= 4; n++) {
      const i = FINGER(n), f = hand.fingers[n], pose = finger(f, x[i], x[i + 1], x[i + 2], x[i + 3]), [, p2, p3, tip] = pose.p.map(world);
      if (n === 1) {
        const pad = mix(p3, tip, 0.7), want = add(spot, [1, 0, 0], f.radius * 0.95 + 0.0004), side = turn(q, turn(pose.q[2], [1, 0, 0]));
        for (let j = 0; j < 3; j++) out.push((pad[j] - want[j]) * k * (j === 1 ? 0.5 : 1));
        out.push(over(0.45, -side[0]) * 4, over(0.0095, tip[2]) * 300, over(0.0095, p3[2]) * 300);
      } else {
        // os outros descansam dobrados, acima das cordas
        out.push(0, 0, 0, over(0.012, tip[2]) * 200, over(0.012, p3[2]) * 200, 0);
      }
      out.push(over(0.013, p2[2]) * 200);
      poses[n] = pose.p;
    }
    // só o polegar e o indicador se encostam, na palheta
    clearances(hand, poses, t.p, (gap, a, b, i, j) => out.push(a === 0 && b === 1 && i === 1 && j === 2 ? 0 : over(TOUCH, gap) * 900));
    const elbow = elbowOf(body.shoulder, pos, hand.upper, hand.fore, body.pole), arm = turn([-q[0], -q[1], -q[2], q[3]], unit(sub(pos, elbow)));
    const flex = Math.atan2(arm[2], arm[1]), side = Math.atan2(arm[0], arm[1]);
    out.push(flex * 0.8, side * 0.9, over(Math.abs(flex), 0.7) * 8, over(Math.abs(side), 0.4) * 8);
    // o antebraço apoia na quina do corpo, sem entrar nele; o punho fica perto da ponte
    for (const at of [0.12, 0.3, 0.45, 0.6]) { const p = mix(pos, elbow, at); out.push(p[0] > -EDGE ? over(0.012 + at * 0.035, p[2]) * 90 : 0); }
    out.push(over(0.03, pos[2]) * 200, over(pos[2], 0.05) * 60);
    comfort(hand, x, out, { firm: 0.3, base: 0.75, middle: 1.15 });
    return out;
  };
  let best = null;
  for (const [bend, lift] of [[0.7, 0], [0.9, 0.01], [0.5, 0.02]]) {
    const x = new Float64Array(SIZE);
    x.set([-0.075, -0.565, 0.045 + lift]);
    for (let n = 1; n <= 4; n++) x.set([0, bend, bend, 0.4], FINGER(n));
    const found = solve(cost, x, { steps: 80, scale: SCALES, done: 1e-6 });
    if (!best || found.cost < best.cost) best = found;
  }
  return best;
}
