// O afinador: uma pérola de rubi que rola num trilho e, afinada, cai no copinho
// de latão do meio. Embaixo, o rastro dos últimos segundos e o mapa das notas já tocadas.
// Recebe a altura exata que soa; as notas são as escritas para o sax alto.
import { create } from 'zustand';
import { midiToPitch, noteName, ALTO_TRANSPOSITION } from '../core/notes.ts';
import { Needle, LIMIT, offsets } from './tuning.ts';

export const CENTRE = { x: 320, y: 336 };
export const RADIUS = 272;
const SWEEP = 74;             // graus para cada lado
export const FINE = 8;               // cents: daí para dentro está afinada
const TRACE = 8000;           // ms de rastro

export const point = (part, radius = RADIUS) => {
  const a = (part * SWEEP * Math.PI) / 180;
  return [CENTRE.x + radius * Math.sin(a), CENTRE.y - radius * Math.cos(a)];
};
export const at = (part, radius?) => point(part, radius).map((n) => n.toFixed(1)).join(' ');
export const arc = (from, to) => `M${at(from)}A${RADIUS} ${RADIUS} 0 0 ${to > from ? 1 : 0} ${at(to)}`;
export const clamp = (n, most = 1) => Math.max(-most, Math.min(most, n));

// O que está escrito no afinador. A pérola e o rastro andam a cada quadro: vão direto no desenho (brush).
export const useTuner = create(() => ({
  reference: 440,
  listening: false,
  fine: false,
  quiet: true,
  name: '', place: '', low: '', high: '',
  verdict: '',
  hint: { text: '', kind: '' },
  toneOff: true,
  facts: false, common: '', hertz: '',
  steady: '',
  pinned: null as number | null,
  range: 50,                          // cents da ponta do trilho
  wide: false,
  known: {} as Record<number, number>, // midi -> onde a nota costuma soar
  taken: false,
  advice: '',
}));
type Shown = ReturnType<typeof useTuner.getState>;

export class Tuner {
  brush: { pearl?: SVGGElement | null; gap?: SVGPathElement | null; trace?: SVGPathElement | null } = {};
  needle: Needle;
  last: any;
  taken: Map<any, any>;
  trace: any[];
  shown: number;
  part: number;
  onTone: any;
  onReference: any;
  active: boolean;
  offset: (midi: any) => any;
  frame: number;
  notes: any;
  short: any;
  full: any;
  advise: any;
  calm: any;

  // notes: [{ midi, pitch }]; short e full: nome da nota; advise(medidas) -> frases;
  // onTone(midi); onReference(hertz)
  constructor({ notes, short, full, advise, onTone, onReference, reference = 440, calm }) {
    Object.assign(this, { notes, short, full, advise, onTone, onReference, calm });
    this.needle = new Needle();
    this.learn({});
    this.last = null;         // última nota lida
    this.taken = new Map();   // midi -> últimos cents firmes
    this.trace = [];
    this.shown = 0;           // onde a pérola está desenhada, de -1 a 1
    this.part = null;         // para onde ela vai; null: ninguém tocando
    this._write({ reference });
  }

  get now() { return useTuner.getState(); }
  _write(change: Partial<Shown>) {
    const { now } = this;
    if (Object.entries(change).some(([key, value]) => now[key as keyof Shown] !== value)) useTuner.setState(change);
  }

  clear() { this.taken.clear(); this._map(); }
  tone() { this.onTone(this.now.pinned ?? this.last); }
  tuneTo(way: number) {
    const reference = Math.max(430, Math.min(450, this.now.reference + way));
    this.onReference(reference);
    this._write({ reference });
  }

  open() {
    this.active = true;
    this._map();
    this._range();
    this._silence();
    this._loop();
  }

  // O que se mediu deste sax: um que soa meio tom fora ainda é reconhecido pela nota certa.
  learn(measured) {
    this.offset = offsets(measured);
    this._write({ wide: Object.values<number>(measured).some((cents) => Math.abs(cents) > 40) });
  }

  close() { this.active = false; cancelAnimationFrame(this.frame); }

  micOn(on) {
    this._write({ listening: on });
    this._silence();
  }

  say(text, kind = '') {
    const { hint } = this.now;
    if (hint.text !== text || hint.kind !== kind) this._write({ hint: { text, kind } });
  }

  pin(midi) {
    this._write({ pinned: midi });
    this.needle.reset();
    this._map();
    this._range();
    this._silence();
  }

  // ------------------------------------------------------------- escuta
  hear({ type, exact }: { type: string; exact?: number }, now = performance.now()) {
    if (type === 'off') { this._silence(); return; }
    if (exact == null) return;
    const written = exact - 12 * Math.log2(this.now.reference / 440) - ALTO_TRANSPOSITION;
    const { midi, cents } = this.needle.feed(written, this.now.pinned, this.offset);
    this.last = midi;
    // afinada, ela cai no copinho; o rastro mostra o que sobrou
    this.part = clamp(cents / this.now.range) * (Math.abs(cents) <= FINE + 0.5 ? 0.25 : 1);
    this.trace.push({ now, cents });
    if (type === 'tune' && Math.abs(cents) <= LIMIT) this._keep(midi, cents);
    this._tell(midi, cents, exact);
  }

  _note(midi) { return this.notes.find((n) => n.midi === midi) ?? { midi, pitch: midiToPitch(midi) }; }

  _tell(midi, cents, exact) {
    const off = Math.round(cents);
    const size = Math.abs(off);
    const fine = size <= FINE;
    const note = this._note(midi);
    this._name(midi);
    this._write({ fine, quiet: false, toneOff: false });
    const way = off > 0 ? 1 : -1;
    const beside = this.short(this._note(midi + way));
    const semitone = Math.abs(size - 100) <= 15;
    this._write({ verdict: fine ? 'Afinada' : semitone ? `Meio tom ${off > 0 ? 'acima' : 'abaixo'}` : `${size} cents ${off > 0 ? 'alta' : 'baixa'}` });
    this.say(fine ? 'Segure assim.'
      : size > 115 ? `Soa ${this.short(this._note(midi + Math.round(cents / 100)))}. O afinador está fixo em ${this.full(note)}.`
        : size >= 80 ? `Soa como ${beside}. Confira os dedos e se as chaves fecham até o fim.`
          : size >= 35 ? `Quase ${beside}. ${off > 0 ? 'Solte a mordida. Se todas saem altas, puxe a boquilha para fora.' : 'Sopre com mais ar. Se todas saem baixas, empurre a boquilha para dentro.'}`
            : off > 0 ? 'Solte um pouco a mordida.' : 'Firme a boca e sopre com mais ar.');
    // para comparar com um afinador comum: a nota que soa de verdade
    const pitch = midiToPitch(Math.round(exact)).replace('D#', 'Eb').replace('G#', 'Ab').replace('A#', 'Bb');
    this._write({
      facts: true,
      common: `${this.short({ pitch })} (${noteName(pitch, 'letters')})`,
      hertz: `${(440 * 2 ** ((exact - 69) / 12)).toFixed(1).replace('.', ',')} Hz`,
    });
  }

  _name(midi) {
    const note = this._note(midi), name = this.short(note);
    this._write({ name, place: this.full(note).slice(name.length).trim(), low: this.short(this._note(midi - 1)), high: this.short(this._note(midi + 1)) });
  }

  _silence() {
    this.needle.reset();
    this.part = null;
    this.trace.push({ now: performance.now(), cents: null });
    const { listening, pinned } = this.now;
    this._write({ quiet: true, fine: false });
    if (!listening) this._write({ facts: false });
    if (pinned != null) this._name(pinned);
    else if (this.last == null || !listening) this._write({ name: '', place: '', low: '', high: '' });
    this._write({ verdict: !listening ? '' : pinned != null ? `Toque ${this.full(this._note(pinned))}` : 'Toque uma nota', toneOff: (pinned ?? this.last) == null });
    this.say(listening ? 'Segure firme, sem tentar corrigir.' : 'O som fica só neste computador.');
  }

  // ------------------------------------------------------------- mapa das notas
  _keep(midi, cents) {
    const list = this.taken.get(midi) ?? [];
    list.push(cents);
    if (list.length > 90) list.shift();
    this.taken.set(midi, list);
    if (list.length >= 12 && list.length % 6 === 0) this._map();
  }

  // -> { midi: cents } das notas que já soaram firmes
  averages(): Record<number, number> {
    return Object.fromEntries([...this.taken].filter(([, list]) => list.length >= 12).map(([midi, list]) => {
      const sorted = [...list].sort((a, b) => a - b);
      return [midi, Math.round(sorted[sorted.length >> 1])];
    }));
  }

  _map() {
    const known = this.averages(), { pinned } = this.now;
    this._write({
      known,
      taken: !!this.taken.size,
      advice: pinned != null ? `Fixo em ${this.full(this._note(pinned))}: mostra a distância até ela, mesmo que soe outra.`
        : Object.keys(known).length >= 4 ? this.advise(known).join(' ')
          : 'Cada nota que você segura marca aqui onde ela costuma soar. Clique numa nota para fixar o afinador nela.',
    });
  }

  // ------------------------------------------------------------- desenho
  // Livre, o trilho vai até a divisa com a nota vizinha; fixo, ou com um sax que se sabe
  // longe do certo, até a própria vizinha.
  _range() { this._write({ range: this.now.pinned == null && !this.now.wide ? 50 : 100 }); }

  _loop() {
    let before = performance.now();
    const step = (now) => {
      if (!this.active) return;
      const dt = Math.min(0.1, (now - before) / 1000);
      before = now;
      const goal = this.part ?? 0;
      this.shown = this.calm() ? goal : this.shown + (goal - this.shown) * (1 - Math.exp(-dt * (this.part == null ? 5 : 16)));
      this.brush.pearl?.setAttribute('transform', `translate(${at(this.shown)})`);
      this.brush.gap?.setAttribute('d', Math.abs(this.shown) > 0.005 ? arc(0, this.shown) : '');
      this._drawTrace(performance.now());
      this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  _drawTrace(now) {
    while (this.trace.length && now - this.trace[0].now > TRACE) this.trace.shift();
    let path = '';
    let pen = false;
    for (const { now: t, cents } of this.trace) {
      if (cents == null) { pen = false; continue; }
      path += `${pen ? 'L' : 'M'}${(1000 - ((now - t) / TRACE) * 1000).toFixed(1)} ${(40 - clamp(cents / this.now.range) * 36).toFixed(1)}`;
      pen = true;
    }
    this.brush.trace?.setAttribute('d', path);
    // firmeza da nota que está soando, no último segundo e meio
    const gap = this.trace.findLastIndex((p) => p.cents == null);
    const held = this.trace.slice(gap + 1).filter((p) => now - p.now < 1500).map((p) => p.cents).sort((a, b) => a - b);
    if (held.length < 25) { if (this.part == null) this._write({ steady: '' }); return; }
    const sway = Math.round(held[Math.floor(held.length * 0.95)] - held[Math.floor(held.length * 0.05)]);
    this._write({ steady: sway <= 10 ? 'Nota firme' : `Oscila ${sway} cents` });
  }
}
