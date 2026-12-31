// O que se mexe na bateria além das baquetas (sticks.ts): pratos que balançam, peles que afundam,
// os dois pés e o chimbal. Sem DOM nem 3D: tools/test_drum_motion.mjs confere.
const clamp = (k) => Math.min(1, Math.max(0, k));
const smooth = (k) => k * k * (3 - 2 * k);
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- balanço
// Um prato na estante é um pêndulo: a batida empurra a borda, ele balança, gira de leve a direção
// do balanço e perde força. Uma batida nova soma ao que ele já fazia, por isso não há gesto igual a outro.
export class Swing {
  size: any;
  w: any;
  vx: number;
  vz: number;
  x: number;
  z: number;
  limit: any;
  declare loss: number;
  declare twist: number;

  constructor({ rate, loss, size, twist = 0, limit = 0.45 }) {
    Object.assign(this, { w: rate * TAU, loss, size, twist, limit, x: 0, z: 0, vx: 0, vz: 0 });
  }
  // (dx, dz): para que lado do centro caiu a batida; a borda desse lado desce
  hit(dx, dz, power = 1) {
    const l = Math.hypot(dx, dz) || 1, v = this.size * power * this.w;
    this.vx += (dz / l) * v;
    this.vz -= (dx / l) * v;
  }
  // abafado: a mão segura ou o pé fecha
  damp(k) { this.vx *= k; this.vz *= k; this.x *= k; this.z *= k; }
  step(dt) {
    const steps = Math.max(1, Math.ceil(Math.min(dt, 0.1) * 240)), h = Math.min(dt, 0.1) / steps;
    for (let i = 0; i < steps; i++) {
      const { w, loss, twist } = this;
      const ax = -w * w * this.x - 2 * loss * w * this.vx - twist * this.vz;
      const az = -w * w * this.z - 2 * loss * w * this.vz + twist * this.vx;
      this.vx += ax * h; this.vz += az * h;
      this.x += this.vx * h; this.z += this.vz * h;
      const tilt = Math.hypot(this.x, this.z);
      if (tilt > this.limit) {                 // encostou no feltro: para ali e volta mais fraco
        const k = this.limit / tilt;
        this.x *= k; this.z *= k; this.vx *= 0.6; this.vz *= 0.6;
      }
    }
    if (Math.abs(this.x) + Math.abs(this.z) + (Math.abs(this.vx) + Math.abs(this.vz)) / this.w < 1e-5) this.x = this.z = this.vx = this.vz = 0;
  }
}
// voltas por segundo, perda e ângulo (rad) de cada prato numa batida forte
export const SWINGS = {
  ataque: { rate: 1.25, loss: 0.085, size: 0.3, twist: 1.1 },
  china: { rate: 1.45, loss: 0.1, size: 0.3, twist: 0.9 },
  splash: { rate: 2.6, loss: 0.1, size: 0.24, twist: 1.6 },
  conducao: { rate: 1.05, loss: 0.13, size: 0.075, twist: 0.7 },
  chimbal: { rate: 3.2, loss: 0.2, size: 0.1, twist: 1.2, limit: 0.12 },
  tom: { rate: 6.5, loss: 0.16, size: 0.014 },
  caixa: { rate: 9, loss: 0.24, size: 0.006 },
  surdo: { rate: 7.5, loss: 0.22, size: 0.006 },
  bumbo: { rate: 8, loss: 0.3, size: 0.0035 },
};
// a condução balança pouco na ponta, muito em cheio e quase nada na cúpula
export const SWING_OF = { x: 3.2, k: 0.35, a: 1, h: 0.18 };

// Pele: afunda na hora e volta tremendo. Devolve de -1 a 1 (1: no fundo).
export const skinAt = (since, power) => (since < 0 || since > 0.6 ? 0 : power * Math.exp(-since * 13) * Math.cos(since * TAU * 13));

// A pele do bumbo é grande e frouxa: o batedor a empurra (começa do zero, no som), ela volta, passa do plano e
// treme até parar. depth e front: quanto anda o meio da pele de bater e o da frente, que o ar de dentro empurra.
export const BASS = { depth: 0.022, front: 0.009, rate: 9, loss: 9, air: 0.006 };
const top = Math.atan((TAU * BASS.rate) / BASS.loss) / (TAU * BASS.rate);
const bass = (t) => Math.exp(-t * BASS.loss) * Math.sin(t * TAU * BASS.rate);
// left: onde a pele ainda estava, tremendo da batida anterior
export const bassAt = (since, power, left = 0) => (since > 0.6 ? 0 : left * Math.exp(-Math.max(0, since) * 60) + (since <= 0 ? 0 : (power * bass(since)) / bass(top)));
// encostado, o batedor anda com a pele; quanto mais longe, menos. push: rad que a pele afundou
export const withSkin = (back, push) => back - push * clamp(1 - back / 0.25);

// ---------------------------------------------------------------- bumbo
// O batedor descansa recuado, o pé puxa um pouco mais, bate na pele na hora do som e volta com ela.
// Devolve o ângulo dele (rad) para trás da pele; a sapata vem junto, presa pela corrente.
export const KICK = { rest: 0.72, wind: 0.98, strike: 0, lead: 0.17, back: 0.13 };
export function kickAt(now, last, next) {
  const after = last == null ? Infinity : now - last;
  const home = (t) => KICK.strike + (KICK.rest - KICK.strike) * smooth(clamp(t / KICK.back));
  if (next == null || next - now >= KICK.lead) return home(after);
  const start = Math.max(last ?? -Infinity, next - KICK.lead), room = next - start;
  const u = clamp((now - start) / Math.max(1e-3, room));
  // com pouco tempo entre duas batidas o batedor recua menos
  const top = KICK.strike + (KICK.wind - KICK.strike) * clamp(0.3 + 0.7 * (room / KICK.lead));
  const turn = 0.52;
  if (u < turn) { const from = last != null && start === last ? KICK.strike : home(start - (last ?? -Infinity)); return from + (top - from) * smooth(u / turn); }
  return top + (KICK.strike - top) * ((u - turn) / (1 - turn)) ** 2;
}

// Reparte os bumbos entre os pés: o direito faz tudo que um pé só consegue; daí para cima, alterna.
// notes: [{ t, piece }] em tempos; beat: segundos por tempo. O esquerdo larga o chimbal para isso.
const ONE_FOOT = 0.17;
export function splitFeet(notes, beat, two = true) {
  let last = null;
  const chicks = notes.filter((n) => n.piece === 'f').map((n) => n.t);
  return notes.map((n) => {
    if (n.piece !== 'b') return n;
    let foot = 'R';
    if (two && last && (n.t - last.t) * beat < ONE_FOOT && last.foot === 'R' && !chicks.some((t) => Math.abs(t - n.t) * beat < 0.09)) foot = 'L';
    last = { t: n.t, foot };
    return { ...n, foot };
  });
}

// ---------------------------------------------------------------- chimbal
// Quanto o prato de cima está levantado: 0 fechado, 1 aberto. O pé solta antes do toque aberto,
// fecha antes do fechado e, tocando sozinho ('f'), sobe um pouco e desce na hora do som.
// last e next: { when, piece: 'h' | 'a' | 'f', until (só no aberto: quando fecha) }
export function hatAt(now, last, next) {
  const resting = (t) => (last?.piece !== 'a' ? 0 : 1 - smooth(clamp((t - (last.until ?? last.when + 0.6)) / 0.07)));
  const open = resting(now);
  if (!next) return open;
  const since = last?.when ?? -Infinity;
  if (next.piece === 'a') {
    const top = next.when - 0.015, start = Math.max(since, top - 0.09);
    return now >= start ? open + (1 - open) * smooth(clamp((now - start) / Math.max(1e-3, top - start))) : open;
  }
  if (next.piece === 'h') {
    const end = next.when - 0.015, start = Math.max(since, end - 0.08);
    return now >= start ? open * (1 - smooth(clamp((now - start) / Math.max(1e-3, end - start)))) : open;
  }
  const start = Math.max(since, next.when - 0.24), u = clamp((now - start) / Math.max(1e-3, next.when - start));
  if (now < start) return open;
  const lift = Math.max(resting(start), 0.75 * clamp((next.when - start) / 0.16));
  if (u < 0.6) { const from = resting(start); return from + (lift - from) * smooth(u / 0.6); }
  return lift * (1 - ((u - 0.6) / 0.4) ** 2);
}
export const HAT_GAP = 0.024;                  // m entre os pratos com o chimbal aberto

// Marcar o tempo com o pé esquerdo, quando a pessoa pede: acrescenta 'f' onde o chimbal está livre.
export const FOOT_MODES = { nao: 'Só quando está escrito', contra: 'Marcar os tempos 2 e 4', tempos: 'Marcar todos os tempos' };
export function withFootHat(notes, mode, total, beats = 4, unit = 1) {
  if (mode !== 'contra' && mode !== 'tempos') return notes;
  const added = [];
  for (let at = 0, k = 0; at < total - 1e-6; at += unit, k++) {
    if (mode === 'contra' && Math.round((at % beats) / unit) % 2 === 0) continue;
    const busy = notes.some((n) => 'haf'.includes(n.hit) && n.start > at - 0.45 * unit && n.start < at + 0.45 * unit);
    if (!busy) added.push({ start: at, beats: 0.25, hit: 'f', loud: 0.75 });
  }
  return added.length ? [...notes, ...added].sort((a, b) => a.start - b.start) : notes;
}

// Fila de gestos de um pé ou de uma mão: o último que passou e o próximo.
export class Queue {
  list: any[];
  last: any;

  constructor() { this.list = []; this.last = null; }
  add(item) {
    const i = this.list.findIndex((n) => n.when > item.when);
    this.list.splice(i < 0 ? this.list.length : i, 0, item);
  }
  at(now) {
    while (this.list.length && this.list[0].when <= now) this.last = this.list.shift();
    return [this.last, this.list[0] ?? null];
  }
  cancel(after) { this.list = this.list.filter((n) => n.when <= after); }
}
