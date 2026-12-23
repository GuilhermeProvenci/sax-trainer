// Som do sax: uma voz só, como no instrumento, que liga uma nota na outra
// enquanto o ar continua. Recebe sempre a nota escrita; setTransposition() decide
// a altura que soa.
// Timbres: 'recorded' e 'soft', um sax alto gravado nota a nota com toque cheio e com toque
// suave (assets/som, Weresax da Karoryfer, CC0), e 'synth', que também cobre enquanto as
// gravações não chegam. Cada toque tem duas tomadas, usadas em rodízio.
import { midiToFrequency } from './notes.js';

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
let room = 'sala';

// Com a banda tocando, uma pausa comprida do sax não pode desligar o áudio.
let awake = false;

// Peso dos harmônicos de um som de palheta em tubo cônico.
const HARMONICS = [0, 1, 0.85, 0.7, 0.52, 0.42, 0.3, 0.25, 0.19, 0.15, 0.11, 0.09, 0.07, 0.05, 0.04, 0.03];

function noiseBuffer(seconds, shape = () => 1) {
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
  voice = { master, reverb, wet, amp, tone, reed, vibrato, vibratoDepth, drift, direct, midi: null };
  furnish();
}

// ---------------------------------------------------------------- ambiente
// wet: quanto do eco se ouve; seconds: quanto dura; dark: quanto o agudo some no caminho.
const ROOMS = {
  seco: { wet: 0, seconds: 0.2, first: 5, dark: 0.5 },
  sala: { wet: 0.4, seconds: 0.9, first: 9, dark: 0.55 },
  palco: { wet: 0.32, seconds: 2.2, first: 19, dark: 0.7 },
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
  voice.wet.gain.setTargetAtTime(size.wet, ctx.currentTime, 0.02);
}

export function setRoom(name) {
  room = ROOMS[name] ? name : 'sala';
  if (voice) furnish();
}

// ---------------------------------------------------------------- gravações
export function loadSamples() {
  loading ??= (async () => {
    const base = new URL('../assets/som/', import.meta.url);
    const get = async (name) => {
      const response = await fetch(new URL(name, base).href);
      if (!response.ok) throw new Error(`${name}: ${response.status}`);
      return response;
    };
    const { notas, camadas } = await (await get('notas.json')).json();
    const decoder = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, RATE);
    const bring = async (layer, list) => {
      const queue = Object.entries(list);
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
export function ownRecording(midi, reach) {
  const turn = 1 - (turns.get(midi) ?? 1);
  turns.set(midi, turn);
  return recording(midi, reach, turn, instrument === 'soft');
}

// Dá vida a uma gravação: a altura passeia, a nota longa ganha vibrato (nunca igual) e a
// nota ligada chega deslizando da anterior. force: 0 a 1; mais fraco também é mais escuro.
// -> o nó por onde ela sai
export function humanize(source, t, { force = 0.6, seconds = Infinity, from = 0 } = {}) {
  const color = ctx.createBiquadFilter();
  color.type = 'highshelf';
  color.frequency.value = 2200;
  color.gain.value = Math.max(-9, Math.min(4, (force - 0.6) * 32));
  source.connect(color);
  if (!source.detune) return color;
  voice.drift.connect(source.detune);
  if (from) {
    source.detune.setValueAtTime(Math.sign(from) * -Math.min(45, Math.abs(from) * 18), t);
    source.detune.setTargetAtTime(0, t, 0.011);
  }
  let depth = null;
  if (seconds > 0.7) {
    depth = ctx.createGain();
    depth.gain.value = 0;
    depth.gain.setTargetAtTime(7 + Math.random() * 6, t + 0.35 + Math.random() * 0.2, 0.28);
    voice.vibrato.frequency.setTargetAtTime(4.8 + Math.random() * 0.7, t, 0.3);
    voice.vibrato.connect(depth).connect(source.detune);
  }
  source.addEventListener('ended', () => {
    voice.drift.disconnect(source.detune);
    if (depth) { voice.vibrato.disconnect(depth); depth.disconnect(); }
    color.disconnect();
  });
  return color;
}

function stopRecording(t, fade) {
  if (!playing) return;
  const { source, level } = playing;
  playing = null;
  level.gain.cancelScheduledValues(t);
  level.gain.setTargetAtTime(0, t, fade);
  source.stop(t + fade * 8);
}

function startRecording({ buffer, loop, gain, rate }, t, velocity, slurred, midi) {
  const source = ctx.createBufferSource();
  const level = ctx.createGain();
  source.buffer = buffer;
  source.loop = true;
  [source.loopStart, source.loopEnd] = loop;
  source.playbackRate.value = rate;
  level.gain.value = 0;
  humanize(source, t, { force: velocity, from: slurred ? midi - voice.sounding : 0 }).connect(level).connect(voice.direct);
  source.onended = () => level.disconnect();
  // ligada: entra já com o som formado; atacada: com a língua da gravação
  level.gain.setTargetAtTime(gain * velocity, t, slurred ? SLUR : 0.003);
  source.start(t, slurred ? INSIDE : 0);
  playing = { source, level };
}
export const SLUR = 0.014;
export const INSIDE = 0.16;     // segundos: depois do ataque da gravação

// Onde as outras vozes (band.js) se ligam.
export function studio() {
  if (!ctx) build();
  return { ctx, out: voice.master, reverb: voice.reverb };
}

export async function unlockAudio() {
  clearTimeout(sleepTimer);
  if (!ctx) build();
  if (ctx.state === 'suspended') await ctx.resume();
}

// Começa (ou liga) uma nota. tongue: repete o ataque mesmo se já estiver soando.
export async function noteOn(midi, { velocity = 0.6, tongue = false } = {}) {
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
  const take = instrument === 'synth' ? null : ownRecording(midi + transposition);
  stopRecording(t, slurred ? 0.014 : 0.008);
  if (take) {
    amp.gain.cancelScheduledValues(t);
    amp.gain.setTargetAtTime(0, t, 0.01);
    startRecording(take, t, velocity, slurred && voice.sounding != null, midi);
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

export function playNote(midi, { duration = 1.2, velocity, tongue = true } = {}) {
  noteOn(midi, { velocity, tongue });
  offTimer = setTimeout(noteOff, duration * 1000);
}

export function setTransposition(semitones) { transposition = semitones; }

export function setVolume(value) {
  volume = value;
  if (voice) voice.master.gain.setTargetAtTime(value, ctx.currentTime, 0.02);
}
