// Tocar no tempo: compara a hora em que cada nota soou com a hora em que devia soar.
// Sem DOM. Tudo em milissegundos do começo da música, e midi da nota escrita.
//   on: no tempo; early: adiantada; behind: atrasada; joined: a nota repetida não foi
//   atacada de novo; wrong: saiu outra; missed: não saiu
import type { Listener } from '../core/types.ts';

export const KINDS = ['on', 'early', 'behind', 'joined', 'wrong', 'missed'];
const WINDOW = 90;            // até aqui, para antes ou para depois, está no tempo
const SURE = 130;             // um som só conta como nota errada se durar isto

export class Judge {
  onMark: Listener;
  notes: any[];
  next: number;
  sound: { midi: any; since: any; used: boolean; };

  constructor({ onMark = () => {} }: { onMark?: Listener } = {}) {
    this.onMark = onMark;
    this.notes = [];
    this.next = 0;            // daqui para trás já está tudo julgado
    this.sound = null;        // soando: { midi, since, used }
  }

  // notes: [{ i, bar, start, end, midi, lap }], em ordem e depois das que já estão
  add(notes) {
    for (const n of notes) {
      const before = this.notes.at(-1);
      const gap = before ? n.start - before.start : 900;
      this.notes.push({ ...n, kind: null, offset: null, heard: null, held: false, again: before?.midi === n.midi, early: Math.min(420, gap * 0.55), window: Math.min(WINDOW, gap * 0.45), limit: n.end + 60 });
    }
  }

  // Notas que ainda podem ser esta: já dá para adiantar, e não acabaram.
  _open(time) {
    const out = [];
    for (let k = this.next; k < this.notes.length; k++) {
      const n = this.notes[k];
      if (n.start - n.early > time) break;
      if (!n.kind && n.limit >= time) out.push(n);
    }
    return out;
  }

  // A nota que a música espera agora, para o ouvido saber o que procurar.
  expected(time) {
    const open = this._open(time);
    return open.sort((a, b) => Math.abs(a.start - time) - Math.abs(b.start - time))[0]?.midi ?? null;
  }

  // Uma nota começou a soar.
  play(midi, time) {
    this.advance(time);
    const near = this._open(time).filter((n) => n.midi === midi)
      .sort((a, b) => Math.abs(a.start - time) - Math.abs(b.start - time))[0];
    this.sound = { midi, since: time, used: !!near };
    if (!near) return;
    near.offset = time - near.start;
    this._set(near, Math.abs(near.offset) <= near.window ? 'on' : near.offset < 0 ? 'early' : 'behind');
  }

  stop(time) { this.advance(time); this.sound = null; }

  advance(time) {
    const { sound } = this;
    if (sound && !sound.used && time - sound.since > SURE) {
      sound.used = true;
      const over = this._open(sound.since).findLast((n) => n.start - n.window <= sound.since) ?? this._open(sound.since)[0];
      if (over) over.heard = sound.midi;
    }
    // o som que já vinha de antes e entrou pela nota adentro
    if (sound) for (const n of this._open(time)) if (n.midi === sound.midi && sound.since < n.start && time > n.start + SURE) n.held = true;
    for (; this.next < this.notes.length; this.next++) {
      const n = this.notes[this.next];
      if (n.kind) continue;
      if (n.limit >= time) break;
      this._set(n, n.held ? (n.again ? 'joined' : 'early') : n.heard != null ? 'wrong' : 'missed');
    }
  }

  _set(note, kind) { note.kind = kind; this.onMark(note); }

  // lap: só uma volta do trecho
  results(lap = null) {
    return summary(this.notes.filter((n) => n.kind && (lap == null || n.lap === lap)));
  }
}

const middle = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

// -> { total, on, early, …, share, offsets, delay, octave, worst: { from, to, errors } | null }
type Counts = Partial<Record<'on' | 'early' | 'behind' | 'joined' | 'wrong' | 'missed', number>>;
export function summary(notes) {
  const count: Counts = Object.fromEntries(KINDS.map((kind) => [kind, notes.filter((n) => n.kind === kind).length]));
  const offsets = notes.filter((n) => n.offset != null).map((n) => n.offset);
  const typical = middle(offsets);
  const spread = middle(offsets.map((o) => Math.abs(o - typical)));
  return {
    ...count,
    total: notes.length,
    share: notes.length ? count.on / notes.length : 0,
    offsets,
    // sempre a mesma demora, nota após nota, tem cara de atraso do aparelho
    delay: offsets.length >= 8 && Math.abs(typical) > 55 && spread < 40 ? Math.round(typical) : 0,
    octave: notes.filter((n) => n.kind === 'wrong' && Math.abs(n.heard - n.midi) === 12).length,
    worst: hardest(notes),
  };
}

// Os dois compassos seguidos com mais erros, para treinar em separado.
function hardest(notes) {
  const bars = new Map();
  for (const n of notes) {
    const b = bars.get(n.bar) ?? { bar: n.bar, errors: 0, total: 0 };
    b.total++;
    if (n.kind !== 'on') b.errors++;
    bars.set(n.bar, b);
  }
  const list = [...bars.values()].sort((a, b) => a.bar - b.bar);
  let best = null;
  list.forEach((a, k) => {
    const b = list[k + 1]?.bar === a.bar + 1 ? list[k + 1] : null;
    for (const pair of [[a], b && [a, b]]) {
      if (!pair) continue;
      const errors = pair.reduce((sum, x) => sum + x.errors, 0);
      const share = errors / pair.reduce((sum, x) => sum + x.total, 0);
      const weight = errors * share;
      if (errors >= 2 && pair[0].errors && pair.at(-1).errors && weight > (best?.weight ?? 0)) best = { from: pair[0].bar, to: pair.at(-1).bar, errors, weight };
    }
  });
  return best;
}
