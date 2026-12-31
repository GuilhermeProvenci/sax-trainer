// Como uma pessoa toca: nenhuma nota sai com a mesma força. Aqui a música escrita
// ganha acento no tempo forte, cresce para o agudo e relaxa no fim da frase.
import { forceCurve, forceAt, swellOf } from './dynamics.ts';

const EVEN = 0.6;

// notes: [{ start, beats, midi }]; bars: [{ start, beat }] -> força de cada uma (0 a 1)
export function shape(notes, bars = []) {
  const mean = notes.reduce((sum, n) => sum + n.midi, 0) / (notes.length || 1);
  let bar = 0;
  return notes.map((n, i) => {
    while (bars[bar + 1] && bars[bar + 1].start <= n.start + 1e-6) bar++;
    let force = EVEN + Math.max(-0.06, Math.min(0.06, (n.midi - mean) * 0.006));
    if (bars[bar]) {
      const at = (n.start - bars[bar].start) / (bars[bar].beat || 1);
      force += at < 1e-6 ? 0.06 : Math.abs(at - Math.round(at)) < 1e-6 ? 0.01 : -0.045;
    }
    const next = notes[i + 1];
    if (!next || next.start - (n.start + n.beats) > 0.2) force -= 0.05;      // antes de respirar
    else if (n.beats >= 2) force += 0.03;
    force += (((i * 7919) % 13) / 12 - 0.5) * 0.03;                          // e nunca certinho
    return Math.max(0.35, Math.min(0.8, force));
  });
}

// O mesmo, obedecendo à dinâmica escrita: { force, swell }. swell: o quanto a nota cresce
// ou some enquanto soa, [[tempos desde o começo, vezes a força inicial], …].
export function phrase(notes, bars?, dynamics?, depth = 1) {
  const forces = shape(notes, bars);
  if (!dynamics?.length || !depth) return forces.map((force) => ({ force }));
  const points = forceCurve(dynamics, depth);
  return notes.map((n, i) => {
    const level = forceAt(points, n.start);
    const force = Math.max(0.12, Math.min(1.1, level * (1 + (forces[i] / EVEN - 1) * 0.6)));
    return { force, swell: swellOf(points, n.start, n.beats)?.map(([at, v]) => [at, v / level]) };
  });
}
