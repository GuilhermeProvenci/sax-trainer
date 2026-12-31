// Som do sax: uma voz só, como no instrumento, que liga uma nota na outra
// enquanto o ar continua. Recebe sempre a nota escrita; setTransposition() decide
// a altura que soa.
// Timbres: 'recorded' e 'soft', um sax alto gravado nota a nota com toque cheio e com toque
// suave (assets/som, Weresax da Karoryfer, CC0), e 'synth', que também cobre enquanto as
// gravações não chegam. Cada toque tem duas tomadas, usadas em rodízio.
import { FLAVORS } from './flavors.ts';
import { midiToFrequency } from '../core/notes.ts';
import { assetUrl } from '../core/assets.ts';

let ctx = null;
let voice = null;
let transposition = 0;
let volume = 0.7;
let offTimer = 0;
let sleepTimer = 0;
let instrument = 'recorded';
let loading = null;
let playing = null;           // gravação soando: { source, level }
const RATE = 44100;           // a das gravações: assim nada é reamostrado
const bank = { f1: new Map(), f2: new Map(), p1: new Map(), p2: new Map() }; // midi que soa -> { buffer, loop, gain }
const turns = new Map();      // rodízio das tomadas, nota a nota
let room = 'palco';
// Jeito de tocar, escolhido nos Ajustes. bright: dB no agudo; air e keys: 0 a 1; echo: vezes o normal.
const style = { flavor: 'natural', vibrato: 'natural', bright: 0, air: 0, keys: 0, echo: 1 };
// Vibrato de queixo do sax alto: 5 a 6,7 Hz e uns 30 cents de ponta a ponta; mexe também no volume.
const VIBRATO = {
  nenhum: null,
  natural: { rate: 5, spread: 0.7, depth: 11, wait: 0.38, rise: 0.3 },
  expressivo: { rate: 5.2, spread: 1.1, depth: 19, wait: 0.22, rise: 0.22 },
};

// Com a banda tocando, uma pausa comprida do sax não pode desligar o áudio.
let awake = false;

// Peso dos harmônicos de um som de palheta em tubo cônico.
const HARMONICS = [0, 1, 0.85, 0.7, 0.52, 0.42, 0.3, 0.25, 0.19, 0.15, 0.11, 0.09, 0.07, 0.05, 0.04, 0.03];

function noiseBuffer(seconds, shape: (part: number) => number = () => 1) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * shape(i / length);
  return buffer;
}

function build() {
  ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: RATE });
  const node = (type, params = {}) => {
    const n = ctx[`create${type}`]();
    for (const [key, value] of Object.entries(params)) {
      if (n[key] && typeof n[key] === 'object' && 'value' in n[key]) n[key].value = value;
      else n[key] = value;
    }
    return n;
  };
  const master = node('Gain', { gain: volume });
  const limiter = node('DynamicsCompressor', { threshold: -12, ratio: 6 });
  master.connect(limiter).connect(ctx.destination);

  const reverb = node('Convolver');
  const wet = node('Gain');
  reverb.connect(wet).connect(master);

  const amp = node('Gain', { gain: 0 });
  amp.connect(master);
  amp.connect(reverb);

  // tubo: passa-baixa que abre com o ataque + duas ressonâncias
  // as gravações entram direto, sem passar pelo filtro do sintetizador
  const direct = node('Gain', { gain: 1.6 });
  direct.connect(master);
  direct.connect(reverb);

  const tone = node('BiquadFilter', { type: 'lowpass', frequency: 900, Q: 0.8 });
  const body = node('BiquadFilter', { type: 'peaking', frequency: 1150, Q: 0.9, gain: 5 });
  const edge = node('BiquadFilter', { type: 'peaking', frequency: 2700, Q: 1.2, gain: 4 });
  tone.connect(body).connect(edge).connect(amp);

  const reed = ctx.createOscillator();
  reed.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(HARMONICS.length), new Float32Array(HARMONICS)));
  const reedLevel = node('Gain', { gain: 0.5 });
  reed.connect(reedLevel).connect(tone);

  const air = ctx.createBufferSource();
  air.buffer = noiseBuffer(1);
  air.loop = true;
  const airColor = node('BiquadFilter', { type: 'bandpass', frequency: 1800, Q: 0.6 });
  const airLevel = node('Gain', { gain: 0.03 });
  air.connect(airColor).connect(airLevel).connect(amp);

  const vibrato = node('Oscillator', { frequency: 5.1 });
  const vibratoDepth = node('Gain', { gain: 0 }); // em cents
  vibrato.connect(vibratoDepth).connect(reed.detune);

  // o ar nunca é perfeitamente firme: a altura passeia uns 2 cents, sem se repetir
  const drift = node('Gain', { gain: 1.1 });
  const drifts = [0.73, 1.91, 3.07].map((frequency) => node('Oscillator', { frequency }));
  for (const slow of drifts) slow.connect(drift);

  for (const source of [reed, air, vibrato, ...drifts]) source.start();
  // batida das chaves nas chaminés: um estalo curto e abafado
  const clack = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.045), ctx.sampleRate);
  const knock = clack.getChannelData(0);
  for (let i = 0; i < knock.length; i++) {
    const t = i / ctx.sampleRate;
    knock[i] = (Math.random() * 2 - 1) * 0.6 * Math.exp(-t / 0.0035) + Math.sin(2 * Math.PI * 410 * t) * 0.5 * Math.exp(-t / 0.009);
  }
  // tudo o que é o sax da pessoa passa por aqui: direto, ou pelo estilo escolhido
  const front = node('Gain');
  const plain = node('Gain');
  const styled = node('Gain', { gain: 0 });
  const frontOut = node('Gain');
  front.connect(plain).connect(frontOut);
  styled.connect(frontOut);
  frontOut.connect(direct);
  voice = { limiter, front, plain, styled, frontOut, effects: [], clack, airColor, master, reverb, wet, amp, tone, reed, vibrato, vibratoDepth, drift, direct, midi: null };
  furnish();
  dress();
}

// ---------------------------------------------------------------- ambiente
// wet: quanto do eco se ouve; seconds: quanto dura; dark: quanto o agudo some no caminho.
const ROOMS = {
  seco: { wet: 0, seconds: 0.2, first: 5, dark: 0.5 },
  quarto: { wet: 0.3, seconds: 0.45, first: 4, dark: 0.62 },
  sala: { wet: 0.4, seconds: 0.9, first: 9, dark: 0.55 },
  palco: { wet: 0.32, seconds: 2.2, first: 19, dark: 0.7 },
  igreja: { wet: 0.34, seconds: 3.8, first: 31, dark: 0.78 },
};

// Resposta de uma sala: as primeiras paredes, uma de cada vez e diferentes em cada ouvido,
// e depois a cauda, que vai ficando mais fraca e mais escura.
function echoes({ seconds, first, dark }) {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const buffer = ctx.createBuffer(2, length, rate);
  for (let side = 0; side < 2; side++) {
    const data = buffer.getChannelData(side);
    const start = Math.floor(rate * first * 0.0025);
    let low = 0;
    for (let i = start; i < length; i++) {
      const t = i / length;
      const shade = Math.min(0.96, dark + 0.38 * t);
      low = low * shade + (Math.random() * 2 - 1) * Math.sqrt(1 - shade * shade);
      data[i] = low * 10 ** (-3 * t) * Math.min(1, (i - start) / (rate * 0.012)) * (1 - t);
    }
    // as primeiras paredes somam perto da metade da energia da cauda
    const strong = Math.sqrt(data.reduce((sum, x) => sum + x * x, 0) * 0.24);
    for (let k = 0; k < 7; k++) {
      const at = Math.floor(rate * first * 0.001 * (1 + k * 0.83 + ((k * 5 + side * 3) % 7) * 0.09));
      if (at < length) data[at] += (k % 2 ? -1 : 1) * strong * 0.72 ** k;
    }
  }
  return buffer;
}

function furnish() {
  const size = ROOMS[room];
  voice.reverb.buffer = echoes(size);
  voice.wet.gain.setTargetAtTime(size.wet * style.echo, ctx.currentTime, 0.02);
}

export const flavor = () => FLAVORS[style.flavor] ?? FLAVORS.natural;

// Monta os filtros do estilo. A troca é um cruzamento curto, sem estalo.
function dress() {
  const { eq, squeeze, drive, level } = flavor();
  const t = ctx.currentTime;
  const old = voice.effects;
  voice.plain.gain.setTargetAtTime(eq ? 0 : 1, t, 0.015);
  if (old.length) setTimeout(() => { voice.front.disconnect(old[0]); for (const node of old) node.disconnect(); }, 0);
  voice.effects = [];
  voice.styled.gain.value = eq ? 1 : 0;
  if (!eq) return;
  const chain = eq.map(([type, frequency, gain, Q = 0.7]) => new BiquadFilterNode(ctx, { type, frequency, gain, Q }));
  const curve = new Float32Array(1025);
  // satura de leve: arredonda os picos e soma harmônicos pares, como válvula
  for (let i = 0; i < curve.length; i++) {
    const x = i / 512 - 1;
    const k = 1 + drive * 4;
    curve[i] = (1 - drive) * x + drive * ((Math.tanh(k * x + drive * 0.6) - Math.tanh(drive * 0.6)) / k);
  }
  chain.push(new WaveShaperNode(ctx, { curve, oversample: '2x' }));
  chain.push(new DynamicsCompressorNode(ctx, { threshold: squeeze[0], ratio: squeeze[1], knee: 12, attack: 0.012, release: 0.16 }));
  chain.push(new GainNode(ctx, { gain: level }));
  chain.reduce((a, b) => a.connect(b));
  voice.front.connect(chain[0]);
  chain.at(-1).connect(voice.styled);
  voice.effects = chain;
}

export function setStyle(next) {
  const before = style.flavor;
  Object.assign(style, next);
  if (voice && style.flavor !== before) dress();
  if (voice && 'echo' in next) voice.wet.gain.setTargetAtTime(ROOMS[room].wet * style.echo, ctx.currentTime, 0.02);
}

function clack(t, out, force) {
  if (!style.keys) return;
  const source = ctx.createBufferSource();
  const level = ctx.createGain();
  source.buffer = voice.clack;
  source.playbackRate.value = 0.85 + Math.random() * 0.35;
  level.gain.value = style.keys * 0.09 * (0.7 + Math.random() * 0.5) * (0.6 + force * 0.6);
  source.connect(level).connect(out);
  source.start(t);
  source.onended = () => level.disconnect();
}

export function setRoom(name) {
  room = ROOMS[name] ? name : 'palco';
  if (voice) furnish();
}

// ---------------------------------------------------------------- gravações
export function loadSamples() {
  loading ??= (async () => {
    const base = assetUrl('som/');
    const get = async (name) => {
      const response = await fetch(new URL(name, base).href);
      if (!response.ok) throw new Error(`${name}: ${response.status}`);
      return response;
    };
    const { notas, camadas } = await (await get('notas.json')).json();
    const decoder = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, RATE);
    const bring = async (layer, list) => {
      const queue = Object.entries<any>(list);
      const worker = async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          const [midi, { loop, gain }] = next;
          const file = layer === 'f1' ? `${midi}.flac` : `${layer}/${midi}.flac`;
          const buffer = await decoder.decodeAudioData(await (await get(file)).arrayBuffer());
          bank[layer].set(Number(midi), { buffer, loop, gain });
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      complete.add(layer);
    };
    // com a primeira tomada já se toca; as outras chegam depois, sem ninguém esperar
    await bring('f1', notas);
    (async () => {
      for (const layer of instrument === 'soft' ? ['p1', 'p2', 'f2'] : ['f2', 'p1', 'p2']) if (camadas?.[layer]) await bring(layer, camadas[layer]);
    })().catch((error) => console.warn('Faltou parte do som gravado.', error));
  })().catch((error) => { console.warn('Som gravado indisponível, fica o sintetizado.', error); });
  return loading;
}

export function setInstrument(name) {
  if (voice && name !== instrument) noteOff();
  instrument = name;
  if (name !== 'synth') loadSamples();
}

// A gravação mais próxima, esticada até a altura pedida. Enquanto faltam arquivos
// só vale até um tom; com todos, cobre também o agudo de "como está escrito".
const complete = new Set();
// voices: qual das vozes iguais está pedindo, para duas não usarem a mesma gravação: usam
// as duas tomadas e, depois delas, as notas vizinhas. soft: com o toque suave.
export function recording(midi, reach = complete.has('f1') ? 12 : 2, voices = 0, soft = false) {
  const takes = (soft ? ['p1', 'p2'] : ['f1', 'f2']).filter((layer) => complete.has(layer));
  const layer = bank[takes[voices % (takes.length || 1)] ?? 'f1'];
  for (let step = Math.floor(voices / (takes.length || 1)); step <= reach; step++) {
    for (const from of [midi - step, midi + step]) {
      if (layer.has(from)) return { ...layer.get(from), rate: 2 ** ((midi - from) / 12) };
    }
  }
  return null;
}

// A gravação para o sax da pessoa: alterna as tomadas e segue o timbre escolhido.
// force: tocando p, usa as gravações de toque suave, que não são só mais baixas.
const HUSHED = 0.38;
export function ownRecording(midi, reach, force = 0.6) {
  const turn = 1 - (turns.get(midi) ?? 1);
  turns.set(midi, turn);
  const hushed = instrument !== 'soft' && force < HUSHED && complete.has('p1');
  const take = recording(midi, reach, turn, instrument === 'soft' || hushed);
  return take && { ...take, hushed };
}

// Dá vida a uma gravação: a altura passeia, a nota longa ganha vibrato (nunca igual) e a
// nota ligada chega deslizando da anterior. force: 0 a 1; mais fraco também é mais escuro.
// swell: [[segundos desde t, vezes a força], …], crescendo ou diminuindo dentro da nota.
// hushed: a gravação já é a suave, não precisa escurecer tanto.
// gain: o da gravação, para o sopro sair na proporção; moved: a nota mudou, as chaves batem em `out`.
// -> o nó por onde ela sai
export function humanize(source, t, { force = 0.6, seconds = Infinity, from = 0, swell = null, hushed = false, gain = 1, moved = false, out = null } = {}) {
  const shade = (x) => Math.max(-9, Math.min(4, (x - (hushed ? 0.32 : 0.6)) * 32)) + style.bright;
  const color = ctx.createBiquadFilter();
  color.type = 'highshelf';
  color.frequency.value = 2200;
  color.gain.value = shade(force);
  source.connect(color);
  const end = ctx.createGain();
  color.connect(end);
  if (moved && out) clack(t, out, force);
  // sopro: um pouco de ar no som, mais ao tocar baixo e no instante do ataque.
  // Fechado até t: a nota é agendada antes da hora, e o ruído de fundo nunca para.
  let air = null;
  if (style.air) {
    air = ctx.createGain();
    air.gain.value = 0;
    const hiss = (style.air * 0.05 * (1 + Math.max(0, 0.6 - force) * 2.5)) / gain;
    air.gain.setValueAtTime(from ? hiss : hiss * 2.6, t);
    air.gain.setTargetAtTime(hiss, t, 0.05);
    voice.airColor.connect(air).connect(end);
  }
  if (swell) {
    end.gain.setValueAtTime(1, t);
    color.gain.setValueAtTime(shade(force), t);
    for (const [at, times] of swell) {
      end.gain.linearRampToValueAtTime(times, t + at);
      color.gain.linearRampToValueAtTime(shade(force * times), t + at);
    }
  }
  source.addEventListener('ended', () => {
    color.disconnect();
    end.disconnect();
    if (air) { voice.airColor.disconnect(air); air.disconnect(); }
  });
  if (!source.detune) return end;
  const { vibrato: usual = VIBRATO.natural, scoop } = flavor();
  voice.drift.connect(source.detune);
  if (from) {
    source.detune.setValueAtTime(Math.sign(from) * -Math.min(45, Math.abs(from) * 18), t);
    source.detune.setTargetAtTime(0, t, 0.011);
  } else if (scoop && seconds > 0.3) {
    // a nota atacada chega de baixo; mais forte, chega de mais longe
    source.detune.setValueAtTime(-scoop[0] * (0.6 + force * 0.7) * (0.8 + Math.random() * 0.4), t);
    source.detune.setTargetAtTime(0, t + 0.012, scoop[1]);
  }
  let depth = null;
  let throb = null;
  const sway = style.vibrato === 'natural' ? usual : VIBRATO[style.vibrato];
  if (sway && seconds > sway.wait + 0.32) {
    const cents = sway.depth * (0.8 + Math.random() * 0.4);
    const begin = t + sway.wait * (0.9 + Math.random() * 0.4);
    depth = ctx.createGain();
    throb = ctx.createGain();
    depth.gain.value = throb.gain.value = 0;
    depth.gain.setTargetAtTime(cents, begin, sway.rise);
    throb.gain.setTargetAtTime(cents * 0.0045, begin, sway.rise);
    // e abre mais um pouco no fim da nota comprida
    if (seconds > 1.6 && Number.isFinite(seconds)) depth.gain.setTargetAtTime(cents * 1.35, t + seconds * 0.6, 0.3);
    voice.vibrato.frequency.setTargetAtTime(sway.rate + Math.random() * sway.spread, t, 0.3);
    voice.vibrato.connect(depth).connect(source.detune);
    voice.vibrato.connect(throb).connect(end.gain);
  }
  source.addEventListener('ended', () => {
    voice.drift.disconnect(source.detune);
    if (depth) { voice.vibrato.disconnect(depth); voice.vibrato.disconnect(throb); depth.disconnect(); throb.disconnect(); }
  });
  return end;
}

function stopRecording(t, fade) {
  if (!playing) return;
  const { source, level } = playing;
  playing = null;
  level.gain.cancelScheduledValues(t);
  level.gain.setTargetAtTime(0, t, fade);
  source.stop(t + fade * 8);
}

function startRecording({ buffer, loop, gain, rate, hushed }, t, velocity, slurred, midi, swell) {
  const source = ctx.createBufferSource();
  const level = ctx.createGain();
  source.buffer = buffer;
  source.loop = true;
  [source.loopStart, source.loopEnd] = loop;
  source.playbackRate.value = rate;
  level.gain.value = 0;
  humanize(source, t, { force: velocity, from: slurred ? midi - voice.sounding : 0, swell, hushed, gain, moved: midi !== voice.fingers, out: voice.front }).connect(level).connect(voice.front);
  voice.fingers = midi;
  source.onended = () => level.disconnect();
  // ligada: entra já com o som formado; atacada: com a língua da gravação
  level.gain.setTargetAtTime(gain * velocity, t, slurred ? SLUR : softStart(velocity));
  source.start(t, slurred ? INSIDE : 0);
  playing = { source, level };
}
// tocando baixo a língua mal encosta: o som aparece em vez de estalar
export const softStart = (force) => (0.003 + Math.max(0, 0.5 - force) * 0.06) * (flavor().attack ?? 1);
export const SLUR = 0.014;
export const INSIDE = 0.16;     // segundos: depois do ataque da gravação

// Onde as outras vozes (band.ts) se ligam.
export function studio() {
  if (!ctx) build();
  return { ctx, out: voice.master, reverb: voice.reverb, front: voice.front };
}

// O som pronto, como sai na caixa, para gravar.
export function recordable() {
  if (!ctx) build();
  if (!voice.tape) { voice.tape = ctx.createMediaStreamDestination(); voice.limiter.connect(voice.tape); }
  return voice.tape.stream;
}

export async function unlockAudio() {
  clearTimeout(sleepTimer);
  if (!ctx) build();
  if (ctx.state === 'suspended') await ctx.resume();
}

// Começa (ou liga) uma nota. tongue: repete o ataque mesmo se já estiver soando.
// swell: ver humanize.
export async function noteOn(midi, { velocity = 0.6, tongue = false, swell = null } = {}) {
  clearTimeout(offTimer);
  clearTimeout(sleepTimer);
  if (!ctx) build();
  const slurred = voice.midi != null && !tongue;
  if (instrument !== 'synth') loadSamples();
  voice.midi = midi;
  if (ctx.state === 'suspended') {
    await ctx.resume();
    if (voice.midi !== midi) return; // já soltou ou trocou enquanto o áudio acordava
  }
  const t = ctx.currentTime;
  const f = midiToFrequency(midi + transposition);
  const { amp, tone, reed, vibratoDepth } = voice;

  if (!slurred) {
    vibratoDepth.gain.cancelScheduledValues(t);
    vibratoDepth.gain.setTargetAtTime(0, t, 0.01);
    vibratoDepth.gain.setTargetAtTime(11, t + 0.45, 0.25);
  }
  const take = instrument === 'synth' ? null : ownRecording(midi + transposition, undefined, velocity);
  stopRecording(t, slurred ? 0.014 : 0.008);
  if (take) {
    amp.gain.cancelScheduledValues(t);
    amp.gain.setTargetAtTime(0, t, 0.01);
    startRecording(take, t, velocity, slurred && voice.sounding != null, midi, swell);
    voice.sounding = midi;
    return;
  }
  voice.sounding = null;

  reed.frequency.cancelScheduledValues(t);
  reed.frequency.setTargetAtTime(f, t, slurred ? 0.008 : 0.001);
  tone.frequency.cancelScheduledValues(t);
  amp.gain.cancelScheduledValues(t);
  if (!slurred) {
    amp.gain.setTargetAtTime(0, t, 0.006);
    tone.frequency.setTargetAtTime(f * 2, t, 0.005);
  }
  const start = slurred ? t : t + 0.025;
  amp.gain.setTargetAtTime(velocity, start, 0.018);
  tone.frequency.setTargetAtTime(Math.min(7500, f * 8), start, 0.02);
  tone.frequency.setTargetAtTime(Math.min(5200, f * 5.5), start + 0.12, 0.2);
  let from = start + 0.1;
  for (const [at, times] of swell ?? []) {
    amp.gain.setTargetAtTime(velocity * times, from, Math.max(0.02, (t + at - from) / 3));
    from = Math.max(from, t + at);
  }
}

// Um som parado, sem vibrato nem eco, para afinar de ouvido.
let toneUntil = 0;
export async function playTone(frequency, seconds = 2.4) {
  noteOff();
  await unlockAudio();
  const t = ctx.currentTime + 0.02;
  const tone = ctx.createOscillator();
  const level = ctx.createGain();
  const wave = [0, 1, 0.5, 0.28, 0.14, 0.07];
  tone.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(wave.length), new Float32Array(wave)));
  tone.frequency.value = frequency;
  level.gain.value = 0;
  level.gain.setTargetAtTime(0.32, t, 0.02);
  level.gain.setTargetAtTime(0, t + seconds - 0.25, 0.06);
  tone.connect(level).connect(voice.master);
  tone.start(t);
  tone.stop(t + seconds);
  tone.onended = () => level.disconnect();
  toneUntil = performance.now() + seconds * 1000;
  clearTimeout(sleepTimer);
  if (!awake) sleepTimer = setTimeout(() => ctx.suspend(), 6000);
}

let lastOff = 0;
// O site está (ou acabou de estar) soando: o microfone não deve se ouvir.
export const isSounding = () => voice?.midi != null || performance.now() < toneUntil + 200 || performance.now() - lastOff < 280;

export function noteOff() {
  clearTimeout(offTimer);
  if (!voice || voice.midi == null) return;
  lastOff = performance.now();
  voice.midi = null;
  const t = ctx.currentTime;
  voice.amp.gain.cancelScheduledValues(t);
  voice.amp.gain.setTargetAtTime(0, t, 0.05);
  stopRecording(t, 0.05);
  clearTimeout(sleepTimer);
  if (!awake) sleepTimer = setTimeout(() => ctx.suspend(), 6000); // parado, não gasta processador
}

export function keepAwake(on) {
  awake = on;
  clearTimeout(sleepTimer);
  if (!on && ctx && voice.midi == null) sleepTimer = setTimeout(() => ctx.suspend(), 6000);
}

export function playNote(midi, { duration = 1.2, velocity, tongue = true }: { duration?: number; velocity?: number; tongue?: boolean } = {}) {
  noteOn(midi, { velocity, tongue });
  offTimer = setTimeout(noteOff, duration * 1000);
}

export function setTransposition(semitones) { transposition = semitones; }

export function setVolume(value) {
  volume = value;
  if (voice) voice.master.gain.setTargetAtTime(value, ctx.currentTime, 0.02);
}
