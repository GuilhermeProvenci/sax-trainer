// O ouvido do site: reconhece pelo microfone a nota tocada num sax de verdade.
// Tudo acontece aqui no navegador; nada é gravado nem enviado.
const LOWEST = 120;            // Hz: um pouco abaixo do Si♭ grave do alto (139)
const HIGHEST = 1000;          // e acima do Fá♯ agudo (880)
const WINDOW = 2048;
const EVERY = 23;              // ms entre duas escutas
const HEARING = 36;            // ms entre a nota começar e a escuta notar: medido com sax gravado

// Altura de um pedaço de som, pelo método de McLeod: compara a onda com ela mesma
// atrasada e fica com o primeiro atraso que quase a repete. Não se engana de oitava
// quando a fundamental é fraca, o que é comum nos graves do sax.
// -> { frequency, clarity (0 a 1), level: volume no fim da janela, o mais recente }
export function hear(input, inputRate) {
  // metade das amostras basta para essa faixa, e custa um quarto
  const n = input.length >> 1;
  const rate = inputRate / 2;
  const wave = new Float32Array(n);
  for (let i = 0; i < n; i++) wave[i] = (input[2 * i] + input[2 * i + 1]) / 2;
  let recent = 0;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += wave[i];
  mean /= n;
  const tail = n >> 2;
  for (let i = n - tail; i < n; i++) recent += (wave[i] - mean) ** 2;
  const level = Math.sqrt(recent / tail);
  const silent = { frequency: 0, clarity: 0, level };
  if (level < 1e-4) return silent;
  const from = Math.floor(rate / HIGHEST);
  const to = Math.min(Math.ceil(rate / LOWEST), n >> 1);
  const alike = new Float32Array(to + 2);
  for (let lag = from - 1; lag <= to + 1; lag++) {
    let product = 0;
    let both = 0;
    for (let i = 0; i + lag < n; i++) {
      const a = wave[i] - mean;
      const b = wave[i + lag] - mean;
      product += a * b;
      both += a * a + b * b;
    }
    alike[lag] = both ? (2 * product) / both : 0;
  }
  let best = 0;
  const peaks = [];
  for (let lag = from; lag <= to; lag++) {
    if (alike[lag] > 0 && alike[lag] >= alike[lag - 1] && alike[lag] > alike[lag + 1]) {
      peaks.push(lag);
      best = Math.max(best, alike[lag]);
    }
  }
  const lag = peaks.find((p) => alike[p] >= best * 0.84);
  if (!lag) return silent;
  const [a, b, c] = [alike[lag - 1], alike[lag], alike[lag + 1]];
  const curve = a - 2 * b + c;
  return { frequency: rate / (lag + (curve ? (a - c) / (2 * curve) : 0)), clarity: b, level };
}

// Das escutas soltas para notas: só vale o que se mantém firme por uns instantes.
// Eventos: { type: 'note', midi, cents, exact, steady } (uma vez ao firmar e de novo ao
// completar `steady` ms), { type: 'tune', midi, cents, exact }, { type: 'attack', midi }
// quando a mesma nota é atacada outra vez, e { type: 'off' }.
// 'note' e 'attack' trazem `at`, a hora em que o som começou de verdade.
// `cents` é sempre a distância até a nota afinada; `exact`, a altura que soou.
export class NoteTracker {
  noise: number;
  offset: (midi: number) => number;
  expected: any;
  midi: any;
  at: number;
  leaning: boolean;
  maybe: { midi: any; since: any; } | { midi: any; since: any; };
  told: boolean;
  lost: number;
  peak: any;
  dip: any;
  cents: number;
  firm: any;
  steady: any;

  constructor({ firm = 45, steady = 170 } = {}) {
    Object.assign(this, { firm, steady });
    this.noise = 0.0008;
    this.offset = () => 0;      // midi -> cents que este sax costuma errar nesta nota
    this.expected = null;       // a nota que a música pede agora
    this.reset();
  }

  reset() {
    this.midi = null;           // nota firme
    this.at = 0;                // a altura dela, alisada
    this.leaning = false;       // foi escolhida por ser a pedida
    this.maybe = null;          // candidata: { midi, since }
    this.told = false;
    this.lost = 0;
    this.peak = 0;
    this.dip = Infinity;
    this.cents = 0;
  }

  // Que nota é esta altura. Um sax fora de afinação cai entre duas: vale o que se sabe
  // dele, depois a nota pedida e, por fim, a mais próxima.
  _choose(exact, fresh = this.midi == null) {
    const far = (midi) => Math.abs(exact - midi - this.offset(midi) / 100);
    let best = Math.round(exact);
    for (const step of [-2, -1, 1, 2]) if (far(Math.round(exact) + step) < far(best)) best = Math.round(exact) + step;
    const same = !fresh && Math.abs(exact - this.at) < 0.3;
    if (!fresh) {
      if (this.leaning && same && far(this.midi) < 0.8) return this.midi;
      // perto da divisa entre duas notas, fica na que já estava
      if (!this.leaning && far(this.midi) - far(best) < 0.2) return this.midi;
    }
    // a música andou com a nota velha ainda soando: ela não vira a nova
    if (!same && this.expected != null && far(this.expected) < 0.65) return this.expected;
    return best;
  }

  feed({ frequency, clarity, level }, time) {
    const out = [];
    const sounding = level > Math.max(0.0015, this.noise * 3) && clarity > 0.82;
    if (!sounding) {
      if (this.midi == null) this.noise += (Math.min(level, 0.02) - this.noise) * 0.03;
      this.dip = Math.min(this.dip, level);
      this.lost ||= time;
      if (this.midi != null && time - this.lost > 90) { this.reset(); out.push({ type: 'off' }); }
      return out;
    }
    const exact = 69 + 12 * Math.log2(frequency / 440);
    const midi = this._choose(exact);
    const cents = (exact - midi) * 100;
    if (midi !== this.maybe?.midi) this.maybe = { midi, since: time };
    if (midi !== this.midi) {
      if (time - this.maybe.since < this.firm) return out;
      this.leaning = midi === this.expected;
      this.midi = midi;
      this.at = exact;
      this.told = false;
      this.cents = cents;
      this.peak = level;
      this.dip = Infinity;
      this.lost = 0;
      out.push({ type: 'note', midi, cents, exact, steady: false, at: this.maybe.since - HEARING });
      return out;
    }
    // a língua abre um vale no som: caiu bem e voltou
    this.dip = Math.min(this.dip, level);
    if (this.dip < this.peak * 0.5 && level > this.dip * 1.7 && level > this.peak * 0.45) {
      const again = this._choose(exact, true);
      if (again !== this.midi) {
        this.midi = again;
        this.maybe = { midi: again, since: time };
        this.cents = (exact - again) * 100;
        this.told = false;
      }
      this.leaning = again === this.expected;
      out.push({ type: 'attack', midi: again, at: time - HEARING });
      this.peak = level;
      this.dip = Infinity;
    }
    this.lost = 0;
    this.peak = Math.max(level, this.peak * 0.985);
    this.at += (exact - this.at) * 0.2;
    this.cents += ((exact - this.midi) * 100 - this.cents) * 0.2;
    if (!this.told && time - this.maybe.since >= this.steady) {
      this.told = true;
      out.push({ type: 'note', midi: this.midi, cents: this.cents, exact, steady: true });
    } else if (this.told) out.push({ type: 'tune', midi: this.midi, cents: this.cents, exact });
    return out;
  }
}

// Tira ventilador, zumbido da tomada e batidas na mesa, que ficam abaixo do Si♭ grave.
export const RUMBLE = { frequency: 105, steps: [0.541, 1.307] };

const TROUBLE = {
  NotAllowedError: 'O navegador não liberou o microfone. Clique no ícone ao lado do endereço da página e permita.',
  NotFoundError: 'Não achei nenhum microfone ligado ao computador.',
  NotReadableError: 'Outro programa está usando o microfone.',
};

export async function microphones() {
  const all = await navigator.mediaDevices?.enumerateDevices?.() ?? [];
  // 'default' e 'communications' são apelidos de outro da lista
  return all.filter((d) => d.kind === 'audioinput' && d.deviceId && !['default', 'communications'].includes(d.deviceId))
    .map((d, i) => ({ id: d.deviceId, name: d.label || `Microfone ${i + 1}` }));
}

// Liga o microfone. onEvent recebe os eventos acima e, a cada escuta, { type: 'level',
// level, clipped }. Devolve { tracker, latency: ms que o aparelho leva, close }.
export async function openEar(onEvent, { onLost = () => {}, device = '' } = {}) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Este navegador não dá acesso ao microfone.');
  let stream;
  try {
    // os filtros de voz do navegador apagam notas longas de sax
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, ...(device && { deviceId: { exact: device } }) } });
  } catch (error) {
    // o microfone escolhido não está mais ligado: serve o do computador
    if (device && error?.name === 'OverconstrainedError') return openEar(onEvent, { onLost });
    throw new Error(TROUBLE[error?.name] ?? 'Não consegui ligar o microfone.', { cause: error });
  }
  const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  await ctx.resume();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = WINDOW;
  const raw = ctx.createAnalyser();
  raw.fftSize = WINDOW;
  const source = ctx.createMediaStreamSource(stream);
  source.connect(raw);
  let last: AudioNode = source;
  for (const q of RUMBLE.steps) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = RUMBLE.frequency;
    filter.Q.value = 20 * Math.log10(q);     // no passa-altas o Q é em decibéis
    last = last.connect(filter);
  }
  last.connect(analyser);
  const wave = new Float32Array(WINDOW);
  const tracker = new NoteTracker();
  let clippedAt = -Infinity;
  const timer = setInterval(() => {
    const now = performance.now();
    raw.getFloatTimeDomainData(wave);
    if (wave.some((x) => Math.abs(x) > 0.985)) clippedAt = now;
    analyser.getFloatTimeDomainData(wave);
    const heard = hear(wave, ctx.sampleRate);
    onEvent({ type: 'level', level: heard.level, clipped: now - clippedAt < 700 });
    for (const event of tracker.feed(heard, now)) onEvent(event);
  }, EVERY);
  const close = () => {
    clearInterval(timer);
    for (const track of stream.getTracks()) track.stop();
    ctx.close();
  };
  for (const track of stream.getTracks()) track.addEventListener('ended', () => { close(); onLost(); });
  const inside = stream.getAudioTracks?.()[0]?.getSettings?.().latency ?? 0.01;
  return { tracker, latency: (inside + (ctx.baseLatency || 0)) * 1000, close };
}
