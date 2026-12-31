// A página do afinador: uma pérola de rubi que rola num trilho e, afinada, cai no copinho
// de latão do meio. Embaixo, o rastro dos últimos segundos e o mapa das notas já tocadas.
// Recebe a altura exata que soa; as notas são as escritas para o sax alto.
import { midiToPitch, noteName, ALTO_TRANSPOSITION } from '../core/notes.ts';
import { Needle, LIMIT, offsets } from './tuning.ts';
import { $, byId } from '../core/dom.ts';

const CENTRE = { x: 320, y: 336 };
const RADIUS = 272;
const SWEEP = 74;             // graus para cada lado
const FINE = 8;               // cents: daí para dentro está afinada
const TRACE = 8000;           // ms de rastro

const point = (part, radius = RADIUS) => {
  const a = (part * SWEEP * Math.PI) / 180;
  return [CENTRE.x + radius * Math.sin(a), CENTRE.y - radius * Math.cos(a)];
};
const at = (part, radius) => point(part, radius).map((n) => n.toFixed(1)).join(' ');
const arc = (from, to) => `M${at(from)}A${RADIUS} ${RADIUS} 0 0 ${to > from ? 1 : 0} ${at(to)}`;
const clamp = (n, most = 1) => Math.max(-most, Math.min(most, n));

export class TunerPage {
  needle: Needle;
  pinned: any;
  last: any;
  taken: Map<any, any>;
  trace: any[];
  shown: number;
  part: number;
  listening: boolean;
  onTone: any;
  reference: any;
  onReference: any;
  active: boolean;
  offset: (midi: any) => any;
  wide: boolean;
  frame: number;
  range: number;
  notes: any;
  short: any;
  full: any;
  advise: any;
  calm: any;

  // notes: [{ midi, pitch }]; short e full: nome da nota; advise(medidas) -> frases;
  // onTone(midi); onReference(hertz)
  constructor({ notes, short, full, advise, onTone, onReference, reference = 440, calm }) {
    Object.assign(this, { notes, short, full, advise, onTone, onReference, reference, calm });
    this.needle = new Needle();
    this.pinned = null;       // midi
    this.learn({});
    this.last = null;         // última nota lida
    this.taken = new Map();   // midi -> últimos cents firmes
    this.trace = [];
    this.shown = 0;           // onde a pérola está desenhada, de -1 a 1
    this.part = null;         // para onde ela vai; null: ninguém tocando
    this.listening = false;
    this._drawDial();
    $('tuner-map').addEventListener('click', (event) => {
      const cell = (event.target as HTMLElement).closest('button');
      if (cell) this.pin(Number(cell.dataset.midi) === this.pinned ? null : Number(cell.dataset.midi));
    });
    $('tuner-free').addEventListener('click', () => this.pin(null));
    $('tuner-clear').addEventListener('click', () => { this.taken.clear(); this._map(); });
    $('tuner-tone').addEventListener('click', () => this.onTone(this.pinned ?? this.last));
    for (const [id, way] of [['tuner-a-less', -1], ['tuner-a-more', 1]]) {
      byId(id).addEventListener('click', () => {
        this.reference = Math.max(430, Math.min(450, this.reference + way));
        this.onReference(this.reference);
        this._reference();
      });
    }
    this._reference();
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
    this.wide = Object.values(measured).some((cents) => Math.abs(cents) > 40);
  }

  close() { this.active = false; cancelAnimationFrame(this.frame); }

  micOn(on) {
    this.listening = on;
    $('tuner-start').hidden = on;
    $('tuner-stop').hidden = !on;
    $('tuner-dial').classList.toggle('off', !on);
    this._silence();
  }

  say(text, kind = '') {
    $('tuner-hint').textContent = text;
    $('tuner-hint').className = kind;
  }

  pin(midi) {
    this.pinned = midi;
    this.needle.reset();
    this._map();
    this._range();
    this._silence();
  }

  // ------------------------------------------------------------- escuta
  hear({ type, exact }, now = performance.now()) {
    if (type === 'off') { this._silence(); return; }
    if (exact == null) return;
    const written = exact - 12 * Math.log2(this.reference / 440) - ALTO_TRANSPOSITION;
    const { midi, cents } = this.needle.feed(written, this.pinned, this.offset);
    this.last = midi;
    // afinada, ela cai no copinho; o rastro mostra o que sobrou
    this.part = clamp(cents / this.range) * (Math.abs(cents) <= FINE + 0.5 ? 0.25 : 1);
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
    this._write('tuner-name', this.short(note));
    this._write('tuner-place', this.full(note).slice(this.short(note).length).trim());
    this._neighbours(midi);
    $('tuner-dial').classList.toggle('fine', fine);
    $('tuner-dial').classList.remove('quiet');
    $('tuner-tone').disabled = false;
    const way = off > 0 ? 1 : -1;
    const beside = this.short(this._note(midi + way));
    const semitone = Math.abs(size - 100) <= 15;
    this._write('tuner-verdict', fine ? 'Afinada' : semitone ? `Meio tom ${off > 0 ? 'acima' : 'abaixo'}` : `${size} cents ${off > 0 ? 'alta' : 'baixa'}`);
    this.say(fine ? 'Segure assim.'
      : size > 115 ? `Soa ${this.short(this._note(midi + Math.round(cents / 100)))}. O afinador está fixo em ${this.full(note)}.`
        : size >= 80 ? `Soa como ${beside}. Confira os dedos e se as chaves fecham até o fim.`
          : size >= 35 ? `Quase ${beside}. ${off > 0 ? 'Solte a mordida. Se todas saem altas, puxe a boquilha para fora.' : 'Sopre com mais ar. Se todas saem baixas, empurre a boquilha para dentro.'}`
            : off > 0 ? 'Solte um pouco a mordida.' : 'Firme a boca e sopre com mais ar.');
    // para comparar com um afinador comum: a nota que soa de verdade
    const pitch = midiToPitch(Math.round(exact)).replace('D#', 'Eb').replace('G#', 'Ab').replace('A#', 'Bb');
    $('tuner-facts').hidden = false;
    this._write('tuner-common', `${this.short({ pitch })} (${noteName(pitch, 'letters')})`);
    this._write('tuner-hertz', `${(440 * 2 ** ((exact - 69) / 12)).toFixed(1).replace('.', ',')} Hz`);
  }

  _silence() {
    this.needle.reset();
    this.part = null;
    this.trace.push({ now: performance.now(), cents: null });
    const dial = $('tuner-dial');
    dial.classList.add('quiet');
    dial.classList.remove('fine');
    if (!this.listening) $('tuner-facts').hidden = true;
    if (this.pinned != null) {
      const note = this._note(this.pinned);
      this._write('tuner-name', this.short(note));
      this._write('tuner-place', this.full(note).slice(this.short(note).length).trim());
      this._neighbours(this.pinned);
    } else if (this.last == null || !this.listening) {
      for (const id of ['tuner-name', 'tuner-place', 'tuner-low', 'tuner-high']) this._write(id, '');
    }
    this._write('tuner-verdict', !this.listening ? '' : this.pinned != null ? `Toque ${this.full(this._note(this.pinned))}` : 'Toque uma nota');
    this.say(this.listening ? 'Segure firme, sem tentar corrigir.' : 'O som fica só neste computador.');
    $('tuner-tone').disabled = (this.pinned ?? this.last) == null;
  }

  _write(id, text) { if ($(id).textContent !== text) $(id).textContent = text; }

  _neighbours(midi) {
    this._write('tuner-low', this.short(this._note(midi - 1)));
    this._write('tuner-high', this.short(this._note(midi + 1)));
  }

  // ------------------------------------------------------------- mapa das notas
  _keep(midi, cents) {
    const list = this.taken.get(midi) ?? [];
    list.push(cents);
    if (list.length > 90) list.shift();
    this.taken.set(midi, list);
    if (list.length >= 12 && list.length % 6 === 0) this._place(midi);
  }

  // -> { midi: cents } das notas que já soaram firmes
  averages() {
    return Object.fromEntries([...this.taken].filter(([, list]) => list.length >= 12).map(([midi, list]) => {
      const sorted = [...list].sort((a, b) => a - b);
      return [midi, Math.round(sorted[sorted.length >> 1])];
    }));
  }

  _place(midi) {
    const cents = this.averages()[midi];
    const cell = $('tuner-map').querySelector(`[data-midi="${midi}"]`);
    if (cell) {
      cell.classList.toggle('known', cents != null);
      cell.classList.toggle('fine', cents != null && Math.abs(cents) <= 12);
      cell.style.setProperty('--off', clamp((cents ?? 0) / (this.wide ? 100 : 60)));
      const name = this.full(this._note(midi));
      cell.setAttribute('aria-label', cents == null ? name : `${name}, ${Math.abs(cents)} cents ${cents < 0 ? 'baixa' : 'alta'}`);
      cell.title = cents == null ? `Fixar em ${name}` : `${name}: ${cents > 0 ? '+' : cents < 0 ? '−' : ''}${Math.abs(cents)} cents`;
    }
    this._advice();
  }

  _advice() {
    const known = this.averages();
    const enough = Object.keys(known).length >= 4;
    $('tuner-clear').hidden = !this.taken.size;
    $('tuner-free').hidden = this.pinned == null;
    this._write('tuner-advice', this.pinned != null ? `Fixo em ${this.full(this._note(this.pinned))}: mostra a distância até ela, mesmo que soe outra.`
      : enough ? this.advise(known).join(' ')
        : 'Cada nota que você segura marca aqui onde ela costuma soar. Clique numa nota para fixar o afinador nela.');
  }

  _map() {
    $('tuner-map').replaceChildren(...this.notes.map((note) => {
      const cell = document.createElement('button');
      cell.dataset.midi = note.midi;
      cell.setAttribute('aria-pressed', String(note.midi === this.pinned));
      const track = document.createElement('span');
      track.className = 'track';
      track.append(document.createElement('i'));
      const label = document.createElement('span');
      label.textContent = this.short(note);
      cell.append(track, label);
      return cell;
    }));
    for (const note of this.notes) this._place(note.midi);
    this._advice();
  }

  _reference() { $('tuner-a').textContent = `${this.reference} Hz`; }

  // ------------------------------------------------------------- desenho
  // Livre, o trilho vai até a divisa com a nota vizinha; fixo, ou com um sax que se sabe
  // longe do certo, até a própria vizinha.
  _range() {
    this.range = this.pinned == null && !this.wide ? 50 : 100;
    const step = this.range / 10;
    let ticks = '';
    for (let i = -10; i <= 10; i++) {
      const long = i % 5 === 0;
      ticks += `<path d="M${at(i / 10, RADIUS + 21)}L${at(i / 10, RADIUS + (long ? 35 : 28))}"${long ? ' class="long"' : ''}/>`;
      if (long && i) {
        const [x, y] = point(i / 10, RADIUS + 49);
        ticks += `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}">${i > 0 ? '+' : '−'}${Math.abs(i * step)}</text>`;
      }
    }
    byId('tuner-ticks').innerHTML = ticks;
    byId('tuner-zone').setAttribute('d', arc(-FINE / this.range, FINE / this.range));
  }

  _drawDial() {
    $('tuner-dial').innerHTML = `
      <defs><radialGradient id="tuner-ruby" cx=".36" cy=".3" r=".75"><stop offset="0" stop-color="#ff9db1"/><stop offset=".38" stop-color="#e0244f"/><stop offset="1" stop-color="#7d0724"/></radialGradient></defs>
      <g id="tuner-ticks"></g>
      <path class="rail" d="${arc(-1, 1)}"/><path class="groove" d="${arc(-1, 1)}"/>
      <path id="tuner-zone" class="zone"/><path id="tuner-gap" class="gap"/>
      <circle class="cup" cx="${CENTRE.x}" cy="${CENTRE.y - RADIUS}" r="22"/>
      <g id="tuner-pearl"><circle class="rim" r="15.5"/><circle r="12.5" fill="url(#tuner-ruby)"/></g>
      <text id="tuner-low" class="side" x="${point(-1)[0].toFixed(0)}" y="308"></text>
      <text id="tuner-high" class="side" x="${point(1)[0].toFixed(0)}" y="308"></text>
      <text id="tuner-name" x="${CENTRE.x}" y="246"></text>
      <text id="tuner-place" x="${CENTRE.x}" y="288"></text>`;
  }

  _loop() {
    let before = performance.now();
    const step = (now) => {
      if (!this.active) return;
      const dt = Math.min(0.1, (now - before) / 1000);
      before = now;
      const goal = this.part ?? 0;
      this.shown = this.calm() ? goal : this.shown + (goal - this.shown) * (1 - Math.exp(-dt * (this.part == null ? 5 : 16)));
      byId('tuner-pearl').setAttribute('transform', `translate(${at(this.shown)})`);
      byId('tuner-gap').setAttribute('d', Math.abs(this.shown) > 0.005 ? arc(0, this.shown) : '');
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
      path += `${pen ? 'L' : 'M'}${(1000 - ((now - t) / TRACE) * 1000).toFixed(1)} ${(40 - clamp(cents / this.range) * 36).toFixed(1)}`;
      pen = true;
    }
    $('tuner-trace').setAttribute('d', path);
    const zone = (FINE / this.range) * 36;
    $('tuner-trace-zone').setAttribute('y', 40 - zone);
    $('tuner-trace-zone').setAttribute('height', zone * 2);
    // firmeza da nota que está soando, no último segundo e meio
    const gap = this.trace.findLastIndex((p) => p.cents == null);
    const held = this.trace.slice(gap + 1).filter((p) => now - p.now < 1500).map((p) => p.cents).sort((a, b) => a - b);
    if (held.length < 25) { if (this.part == null) this._write('tuner-steady', ''); return; }
    const sway = Math.round(held[Math.floor(held.length * 0.95)] - held[Math.floor(held.length * 0.05)]);
    this._write('tuner-steady', sway <= 10 ? 'Nota firme' : `Oscila ${sway} cents`);
  }
}
