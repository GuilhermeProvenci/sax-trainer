// O tempo das mãos na guitarra: onde está a palheta e em que posição está a mão esquerda num instante
// qualquer. Só depende da hora, então voltar, pular ou mudar o andamento não estraga nada. Sem 3D.
import { pitchCurve } from '../audio/guitar-tones.ts';

const ease = (t) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
export const lastBefore = (list, t, key) => {      // índice do último com key(x) <= t, ou -1
  let a = 0, b = list.length;
  while (a < b) { const m = (a + b) >> 1; if (key(list[m]) <= t) a = m + 1; else b = m; }
  return a - 1;
};

// part: { events, grips } de fretboard.ts; at(tempo da música) -> segundos.
export function createTimeline(part, at) {
  const events = part.events.filter((e) => e.played.length).map((e) => {
    const strings = e.played.map((p) => p.string), low = Math.min(...strings), high = Math.max(...strings);
    const long = high > low ? Math.min(0.055, 0.011 * (high - low)) : 0.014;
    const t = at(e.start), muted = e.played.some((p) => p.note.fx?.includes('pm')), dead = e.played.some((p) => p.note.fx?.includes('dn'));
    return { t, long, from: e.down ? low : high, to: e.down ? high : low, down: e.down, muted, dead, grip: e.grip, loud: Math.max(...e.played.map((p) => p.note.loud ?? 0.75)),
      played: e.played.map((p) => ({ ...p, t, end: at(p.note.start + p.note.beats), ...moves(p.note, at) })) };
  });
  const grips = part.grips.map((g) => ({ ...g, t: at(g.start), until: at(g.end), last: at(g.events.at(-1).start) }));
  for (const [i, e] of events.entries()) {         // ligado fraco demais ou colado: a palheta não chega duas vezes
    const next = events[i + 1];
    if (next) e.long = Math.min(e.long, Math.max(0.006, (next.t - e.t) * 0.5));
  }
  return { events, grips };
}

// o que a mão faz com a altura da nota: empurrar a corda (bend) e andar pela casa (slide), em semitons
function moves(note, at) {
  if (!note.fx) return {};
  const seconds = at(note.start + note.beats) - at(note.start);
  const bend = pitchCurve(note.fx.filter((f) => /^(?:[brnpq]\d+|vb)$/.test(f)), seconds);
  const slide = pitchCurve(note.fx.filter((f) => /^g[iaol]$/.test(f)), seconds, note.glide);
  return { seconds, bend, slide };
}
export const sample = (curve, part) => {
  if (!curve) return 0;
  const x = Math.max(0, Math.min(curve.length - 1, part * (curve.length - 1))), i = Math.floor(x);
  return curve[i] + ((curve[i + 1] ?? curve[i]) - curve[i]) * (x - i);
};

// A mão esquerda: { from, to, t }: posição de saída, de chegada e quanto do caminho já andou.
export function gripAt({ grips }, now) {
  if (!grips.length) return null;
  const k = lastBefore(grips, now, (g) => g.t);
  if (k < 0) return { from: 0, to: 0, t: 1, wait: grips[0].t - now };
  const next = grips[k + 1];
  if (!next) return { from: k, to: k, t: 1, over: now - grips[k].until };
  // sai o mais tarde que dá para chegar com calma: as notas de trás soam quase inteiras
  const room = next.t - grips[k].last, travel = Math.min(0.24, Math.max(0.05, room * 0.55));
  const t = (now - (next.t - travel)) / travel;
  return { from: k, to: t > 0 ? k + 1 : k, t: t > 0 ? ease(t) : 1, travel };
}

// A palheta: { string (com fração: entre uma corda e outra), lift (0 na corda, 1 no alto), muted }.
export function pickAt({ events }, now) {
  if (!events.length) return { string: 2.5, lift: 1, muted: 0 };
  const OUT = 0.42;                                // passa um pouco da corda, para os dois lados
  const start = (e) => e.from + (e.down ? -OUT : OUT), end = (e) => e.to + (e.down ? OUT : -OUT);
  const k = lastBefore(events, now, (e) => e.t - e.long / 2);
  const now_ = events[k], next = events[k + 1];
  if (now_) {
    const t = (now - (now_.t - now_.long / 2)) / now_.long;
    if (t <= 1) return { string: start(now_) + (end(now_) - start(now_)) * t, lift: 0, muted: +now_.muted, stroke: k };
  }
  const muted = +(next ?? now_).muted;
  if (!next) { const t = ease((now - now_.t) / 0.5); return { string: end(now_) + (2.5 - end(now_)) * t, lift: t, muted: now_.muted * (1 - t) }; }
  const arrive = next.t - next.long / 2;
  if (!now_) { const t = ease(1 - (arrive - now) / 0.3); return { string: 2.5 + (start(next) - 2.5) * t, lift: 1 - t, muted }; }
  // volta por cima das cordas quando a próxima vai para o mesmo lado; senão fica rente a elas
  const leave = now_.t + now_.long / 2, wait = arrive - leave, trip = Math.min(wait, 0.3), t = ease((now - (arrive - trip)) / trip);
  const gap = Math.abs(start(next) - end(now_)), over = Math.min(1, gap / 1.5) * 0.55 + 0.1;
  const rest = wait > 0.9 ? Math.min(1, (now - leave) / 0.4) * (1 - t) : 0;
  return { string: end(now_) + (start(next) - end(now_)) * t, lift: Math.max(rest * 0.6, Math.sin(Math.PI * t) * over), muted: now_.muted + (muted - now_.muted) * t };
}
