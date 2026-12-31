// Movimento das teclas no tempo. Sem three.js: o app usa ao vivo e
// tools/build_animations.mjs usa para gravar os clipes do GLB, então os dois
// mostram exatamente o mesmo gesto.
//
// Só as teclas têm movimento próprio (0 = solta, 1 = no fundo). Os copos saem de
// solveLinkage() a cada quadro, por isso as peças acopladas nunca se descolam.

export const TIMING = {
  lead: 0.05,     // o dedo chega antes de a tecla ceder
  press: 0.09,    // descida: o dedo acelera e para seco quando a sapatilha veda
  release: 0.11,  // volta: a mola acelera até o batente...
  bounce: 0.08,   // ...e a tecla repica de leve no feltro
  bounceDepth: 0.05,
};
export const SETTLE = TIMING.lead + TIMING.release + TIMING.bounce;

// Profundidade de uma tecla `t` segundos depois de mudar de `from` para `to`.
export function keyDepth(from, to, t) {
  const s = t - TIMING.lead;
  if (s <= 0) return from;
  if (to > from) {
    const u = Math.min(s / TIMING.press, 1);
    return from + (to - from) * u * u * (2.2 - 1.2 * u);
  }
  if (s < TIMING.release) return from + (to - from) * (s / TIMING.release) ** 2;
  const w = Math.min((s - TIMING.release) / TIMING.bounce, 1);
  return to + (from - to) * TIMING.bounceDepth * 4 * w * (1 - w);
}

export class KeyMotion {
  keys: Map<any, any>;

  constructor() {
    this.keys = new Map(); // tecla -> { from, to, t }
  }

  setKeys(pressed) {
    const wanted = new Set(pressed);
    for (const key of new Set([...this.keys.keys(), ...wanted])) {
      const to = wanted.has(key) ? 1 : 0;
      const move = this.keys.get(key);
      if ((move?.to ?? 0) === to) continue;
      this.keys.set(key, { from: this.depth(key), to, t: 0 });
    }
  }

  depth(key) {
    const move = this.keys.get(key);
    return move ? keyDepth(move.from, move.to, move.t) : 0;
  }

  advance(dt) {
    for (const [key, move] of this.keys) {
      move.t += dt;
      if (move.to === 0 && move.t >= SETTLE) this.keys.delete(key);
    }
  }
}
