// A afinação do sax da pessoa: quanto cada nota sai alta ou baixa, em cents (cem por
// semitom), o que isso diz sobre a boquilha e como reconhecer as notas mesmo assim.
// Sem DOM. As notas são sempre as escritas, em número midi.
import { pitchToMidi, midiToFrequency, ALTO_TRANSPOSITION } from '../core/notes.ts';

// Da mais fácil para a mais difícil, com tubo curto, médio e comprido.
export const TO_MEASURE = ['G4', 'A4', 'B4', 'C5', 'F4', 'D4', 'C4', 'D5', 'G5'];
export const FARTHEST = 80;     // além disso soa como outra nota: pode ser o dedo errado
export const LIMIT = 150;       // e além disso é outra nota
const REGISTER = pitchToMidi('D5');   // daqui para cima, com a chave de oitava

const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0; };

// measured: { midi: cents } -> função midi -> cents. Entre duas notas medidas vai de uma
// à outra; o tubo muda com a chave de oitava, então cada registro tem a sua linha.
export function offsets(measured): (midi: number) => number {
  const all = Object.entries<number>(measured ?? {}).map(([midi, cents]): [number, number] => [Number(midi), cents]).sort((a, b) => a[0] - b[0]);
  if (!all.length) return () => 0;
  const parts = [all.filter(([m]) => m < REGISTER), all.filter(([m]) => m >= REGISTER)];
  return (midi) => {
    const points = parts[midi < REGISTER ? 0 : 1];
    if (!points.length) return median(all.map(([, c]) => c));
    const above = points.findIndex(([m]) => m >= midi);
    if (above < 0) return points.at(-1)[1];
    const [b, high] = points[above];
    if (above === 0 || b === midi) return high;
    const [a, low] = points[above - 1];
    return low + ((high - low) * (midi - a)) / (b - a);
  };
}

// Cents que um milímetro de boquilha muda: pouco no tubo comprido, muito no curto.
function perMillimetre(midi) {
  const sounding = (midi < REGISTER ? midi : midi - 12) + ALTO_TRANSPOSITION;
  const tube = 343000 / (2 * midiToFrequency(sounding));
  return 1200 / Math.LN2 / tube;
}

// -> { millimetres: quanto puxar a boquilha (negativo: empurrar), odd: [{ midi, cents }],
//      as notas que a boquilha não explica, spread }
export function diagnose(measured) {
  const all = Object.entries<number>(measured).map(([midi, cents]) => ({ midi: Number(midi), cents, per: perMillimetre(Number(midi)) }));
  // a mediana não se deixa levar por uma nota que saiu errada
  const millimetres = median(all.map(({ cents, per }) => cents / per));
  const rest = all.map(({ midi, cents, per }) => ({ midi, cents: cents - millimetres * per }));
  return { millimetres, odd: rest.filter(({ cents }) => Math.abs(cents) > 20).sort((a, b) => Math.abs(b.cents) - Math.abs(a.cents)) };
}

// Junta escutas até a nota ficar firme. feed() recebe a altura exata que soa.
export class Holder {
  list: any;
  taken: number;
  wobble: any;
  sure: any;
  hold: any;

  constructor({ hold = 900, sure = 2600, wobble = 0.3 } = {}) { Object.assign(this, { hold, sure, wobble, taken: null }); this.clear(); }

  clear() { this.list = []; }

  // o som parou: a próxima nota já pode ser a mesma
  rest() { this.clear(); this.taken = null; }

  // -> { part: 0 a 1 } enquanto junta, { cents } quando firmou, null se não serve.
  // far: longe assim, pede mais tempo, para a pessoa conferir os dedos
  feed(exact, wanted, time) {
    if (this.taken != null && Math.abs(exact - this.taken) < 0.45) return null;   // ainda é a nota anterior
    if (Math.abs(exact - wanted) * 100 > LIMIT) { this.clear(); return null; }
    this.taken = null;
    this.list.push([time, exact]);
    const recent = this.list.map(([, e]) => e).slice(-14).sort((a, b) => a - b);
    if (recent.at(-1) - recent[0] > this.wobble) this.list = this.list.slice(-3);
    const far = Math.abs(recent[recent.length >> 1] - wanted) * 100 > FARTHEST;
    const part = (time - this.list[0][0]) / (far ? this.sure : this.hold);
    if (part < 1 || this.list.length < 12) return { part: Math.min(1, part), far };
    const exactly = median(this.list.map(([, e]) => e));
    this.clear();
    this.taken = exactly;
    return { part: 1, far, cents: Math.round((exactly - wanted) * 100) };
  }
}

// O ponteiro do afinador: alisa a altura e escolhe a nota, sem ficar pulando na divisa.
export class Needle {
  recent: any;
  at: any;
  midi: number;

  constructor() { this.reset(); }

  reset() { this.recent = []; this.at = null; this.midi = null; }

  // pinned: a nota em que o afinador está fixo, ou null; offset: o que este sax costuma errar
  feed(exact, pinned = null, offset: (midi: number) => number = () => 0) {
    this.recent = [...this.recent.slice(-4), exact];
    const now = median(this.recent);
    if (this.at == null || Math.abs(now - this.at) > 0.5) this.at = exact;     // outra nota: vai direto
    else this.at += (now - this.at) * 0.3;
    const far = (midi) => Math.abs(this.at - midi - offset(midi) / 100);
    let best = Math.round(this.at);
    for (const step of [-2, -1, 1, 2]) if (far(Math.round(this.at) + step) < far(best)) best = Math.round(this.at) + step;
    if (this.midi == null || far(this.midi) - far(best) > 0.16) this.midi = best;
    const midi = pinned ?? this.midi;
    return { midi, cents: (this.at - midi) * 100 };
  }
}
