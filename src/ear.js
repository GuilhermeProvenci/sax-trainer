// O ouvido do site: reconhece pelo microfone a nota tocada num sax de verdade.
// Tudo acontece aqui no navegador; nada é gravado nem enviado.
const LOWEST = 120;            // Hz: um pouco abaixo do Si♭ grave do alto (139)
const HIGHEST = 1000;          // e acima do Fá♯ agudo (880)
const WINDOW = 2048;
const EVERY = 23;              // ms entre duas escutas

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
  const lag = peaks.find((p) => alike[p] >= best * 0.93);
  if (!lag) return silent;
  const [a, b, c] = [alike[lag - 1], alike[lag], alike[lag + 1]];
  const curve = a - 2 * b + c;
  return { frequency: rate / (lag + (curve ? (a - c) / (2 * curve) : 0)), clarity: b, level };
}

// Das escutas soltas para notas: só vale o que se mantém firme por uns instantes.
// Eventos: { type: 'note', midi, cents, steady } (uma vez ao firmar e de novo ao
// completar `steady` ms), { type: 'tune', cents }, { type: 'attack', midi } quando a
// mesma nota é atacada outra vez, e { type: 'off' }.
export class NoteTracker {
  constructor({ firm = 45, steady = 170 } = {}) {
    Object.assign(this, { firm, steady });
    this.noise = 0.002;
    this.reset();
  }

  reset() {
    this.midi = null;           // nota firme
    this.maybe = null;          // candidata: { midi, since }
    this.told = false;
    this.lost = 0;
    this.peak = 0;
    this.dip = Infinity;
    this.cents = 0;
  }

  feed({ frequency, clarity, level }, time) {
    const out = [];
    const sounding = level > Math.max(0.004, this.noise * 3) && clarity > 0.82;
    if (!sounding) {
      if (this.midi == null) this.noise += (Math.min(level, 0.02) - this.noise) * 0.03;
      this.dip = Math.min(this.dip, level);
      this.lost ||= time;
      if (this.midi != null && time - this.lost > 90) { this.reset(); out.push({ type: 'off' }); }
      return out;
    }
    const exact = 69 + 12 * Math.log2(frequency / 440);
    // perto da divisa entre duas notas, fica na que já estava
    const midi = this.midi != null && Math.abs(exact - this.midi) < 0.6 ? this.midi : Math.round(exact);
    const cents = (exact - midi) * 100;
    if (midi !== this.maybe?.midi) this.maybe = { midi, since: time };
    if (midi !== this.midi) {
      if (time - this.maybe.since < this.firm) return out;
      this.midi = midi;
      this.told = false;
      this.cents = cents;
      this.peak = level;
      this.dip = Infinity;
      this.lost = 0;
      out.push({ type: 'note', midi, cents, steady: false });
      return out;
    }
    // a língua abre um vale no som: caiu bem e voltou
    this.dip = Math.min(this.dip, level);
    if (this.dip < this.peak * 0.5 && level > this.dip * 1.7 && level > this.peak * 0.45) {
      out.push({ type: 'attack', midi });
      this.peak = level;
      this.dip = Infinity;
    }
    this.lost = 0;
    this.peak = Math.max(level, this.peak * 0.985);
    this.cents += (cents - this.cents) * 0.2;
    if (!this.told && time - this.maybe.since >= this.steady) {
      this.told = true;
      out.push({ type: 'note', midi, cents: this.cents, steady: true });
    } else if (this.told) out.push({ type: 'tune', midi, cents: this.cents });
    return out;
  }
}

const TROUBLE = {
  NotAllowedError: 'O navegador não liberou o microfone. Clique no ícone ao lado do endereço da página e permita.',
  NotFoundError: 'Não achei nenhum microfone ligado ao computador.',
  NotReadableError: 'Outro programa está usando o microfone.',
};

// Liga o microfone. onEvent recebe os eventos acima. Devolve a função que desliga.
export async function openEar(onEvent, onLost = () => {}) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Este navegador não dá acesso ao microfone.');
  let stream;
  try {
    // os filtros de voz do navegador apagam notas longas de sax
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (error) {
    throw new Error(TROUBLE[error?.name] ?? 'Não consegui ligar o microfone.', { cause: error });
  }
  const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  await ctx.resume();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = WINDOW;
  ctx.createMediaStreamSource(stream).connect(analyser);
  const wave = new Float32Array(WINDOW);
  const tracker = new NoteTracker();
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(wave);
    for (const event of tracker.feed(hear(wave, ctx.sampleRate), performance.now())) onEvent(event);
  }, EVERY);
  const close = () => {
    clearInterval(timer);
    for (const track of stream.getTracks()) track.stop();
    ctx.close();
  };
  for (const track of stream.getTracks()) track.addEventListener('ended', () => { close(); onLost(); });
  return close;
}
