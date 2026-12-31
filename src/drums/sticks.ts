// O movimento das baquetas. Como o sax, segue o gesto de verdade: a mão sai da peça, desvia do que
// está no caminho, o punho levanta a baqueta antes do toque, ela desce acelerando, encosta na hora
// do som e ricocheteia. Sem DOM nem 3D: só números (tools/test_sticks.mjs confere).
// Uma empunhadura é { pos (a mão), yaw, pitch (rad da baqueta ao encostar; negativo: ponta para baixo) }.

export const CONTACT = -0.24;                 // rad, se a peça não disser outro
const REST = 0.3;                             // rad acima do toque, parado entre as notas
const DOWN = 0.085;                           // s da descida
const REBOUND = 0.11;                         // s do ricochete
const IDLE = 1.1;                             // s sem tocar antes de a mão voltar ao descanso
const WRIST = 0.065;                          // m que a mão sobe a cada rad que a baqueta levanta

const clamp = (k) => Math.min(1, Math.max(0, k));
const smooth = (k) => k * k * (3 - 2 * k);
const reachOut = (k) => k ** 3 * (10 - 15 * k + 6 * k * k);      // como um braço se move: sai e chega devagar
const easeOut = (k) => 1 - (1 - k) ** 2;
const mix = (a, b, k) => a + (b - a) * k;
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const apart = (a, b) => Math.hypot(a.pos[0] - b.pos[0], a.pos[1] - b.pos[1], a.pos[2] - b.pos[2]);

// Quanto a baqueta levanta para um toque: fantasma quase nada, acento alto. Nota
// depressa não dá tempo de subir tudo.
export const liftFor = (power, gap = 1) => (0.14 + 1.05 * power ** 1.5) * (0.45 + 0.55 * clamp((gap - 0.08) / 0.3));
// segundos para levar a mão até outra peça: quanto mais longe, mais demora
export const travelFor = (distance) => Math.min(0.46, 0.15 + 0.36 * distance);

// Onde fica a mão para a baqueta encostar em `target` vindo de `from`. `reach`: da mão à ponta;
// `along`: quanto antes da ponta ela encosta (o ombro da baqueta, na borda de um prato).
export function gripFor(target, from, reach, { pitch = CONTACT, along = 0 } = {}) {
  const yaw = Math.atan2(target[0] - from[0], target[2] - from[2]);
  const flat = Math.cos(pitch) * (reach - along);
  return { pos: [target[0] - Math.sin(yaw) * flat, target[1] - Math.sin(pitch) * (reach - along), target[2] - Math.cos(yaw) * flat], yaw, pitch };
}
// um ponto da baqueta, a `reach` da mão
export const tipOf = ({ pos, yaw, pitch = CONTACT, raise = 0 }, reach) => {
  const up = pitch + raise;
  return [pos[0] + Math.sin(yaw) * Math.cos(up) * reach, pos[1] + Math.sin(up) * reach, pos[2] + Math.cos(yaw) * Math.cos(up) * reach];
};

// No caminho a mão passa por cima, ou por fora, do que houver: `arc` é o desvio no meio dele
// (drum-path.ts acha um que não esbarra em nada).
export const between = (a, b, k, arc = [0, 0.18 * apart(a, b), 0]) => {
  const s = Math.sin(Math.PI * k);
  return { pos: a.pos.map((v, i) => mix(v, b.pos[i], k) + s * arc[i]), yaw: turn(a.yaw, b.yaw, k), pitch: mix(a.pitch ?? CONTACT, b.pitch ?? CONTACT, k) };
};

// last: o último toque desta mão; next: o que vem. { when, grip, power, arc (de onde ela vinha até
// aqui), home (daqui ao descanso), low (rad: o que dá para levantar sob a outra mão) }. home: a mão em descanso.
// -> { pos, yaw, pitch, raise (rad acima do contato) }
export function poseAt(now, last, next, home) {
  // onde a mão está se não houver mais nada: fica na peça e depois volta
  const idle = (t) => {
    if (!last) return { ...home, pitch: home.pitch ?? CONTACT, raise: REST };
    const since = t - last.when;
    const up = mix(0, Math.min(last.low ?? 9, REST + 0.25 * last.power), easeOut(clamp(since / REBOUND)));
    const raise = mix(up, REST, smooth(clamp((since - REBOUND) / 0.25)));
    return { ...between(last.grip, home, reachOut(clamp((since - IDLE) / 0.7)), last.home), raise };
  };
  const wrist = (pose) => {
    // o punho acompanha: a mão sobe e recua um pouco enquanto a baqueta está no alto
    const { pos: [x, y, z], yaw, raise } = pose;
    return { ...pose, pos: [x - Math.sin(yaw) * 0.02 * raise, y + WRIST * raise, z - Math.cos(yaw) * 0.02 * raise] };
  };
  if (!next) return wrist(idle(now));
  const gap = next.when - (last?.when ?? -Infinity);
  const down = Math.min(DOWN, gap * 0.45);
  const top = next.when - down;                 // a baqueta no alto, pronta para descer
  const lift = Math.min(next.low ?? 9, liftFor(next.power, gap));
  // sai assim que a baqueta soltou da peça, ou quando for hora; chega já descendo
  const arrive = next.when - down * 0.35;
  const far = apart(idle(arrive - 0.3), next.grip);
  const leave = Math.max((last?.when ?? -Infinity) + Math.min(0.035, gap * 0.15), arrive - travelFor(far));
  const move = reachOut(clamp((now - leave) / Math.max(1e-3, arrive - leave)));
  const place = move > 0 ? between(idle(Math.min(now, leave)), next.grip, move, next.arc) : idle(now);
  if (now >= top) { const k = clamp((now - top) / down); return wrist({ ...place, raise: lift * (1 - k * k) }); }
  const winding = Math.max((last?.when ?? -Infinity) + Math.min(0.05, gap * 0.2), top - 0.28);
  return wrist({ ...place, raise: mix(idle(now).raise, lift, smooth(clamp((now - winding) / Math.max(1e-3, top - winding)))) });
}
