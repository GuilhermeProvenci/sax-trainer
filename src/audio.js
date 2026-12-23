// Som do sax: uma voz só, como no instrumento, que liga uma nota na outra
// enquanto o ar continua. Recebe sempre a nota escrita; setTransposition() decide
// a altura que soa.
// Dois timbres: 'recorded', um sax alto gravado nota a nota (assets/som, Weresax da
// Karoryfer, CC0), e 'synth', que também cobre enquanto as gravações não chegam.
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
const bank = new Map();       // midi que soa -> { buffer, loop, gain }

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
  reverb.buffer = noiseBuffer(1.5, (t) => (1 - t) ** 3.2);
  const wet = node('Gain', { gain: 0.16 });
  reverb.connect(wet).connect(master);

  const amp = node('Gain', { gain: 0 });
  amp.connect(master);
  amp.connect(reverb);

  // tubo: passa-baixa que abre com o ataque + duas ressonâncias
  // as gravações entram direto, sem passar pelo filtro do sintetizador
  const room = node('Gain', { gain: 1.6 });
  room.connect(master);
  room.connect(reverb);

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

  for (const source of [reed, air, vibrato]) source.start();
  voice = { master, reverb, amp, tone, reed, vibratoDepth, room, midi: null };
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
    const { notas } = await (await get('notas.json')).json();
    const decoder = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, RATE);
    const queue = Object.entries(notas);
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const [midi, { loop, gain }] = next;
        const buffer = await decoder.decodeAudioData(await (await get(`${midi}.flac`)).arrayBuffer());
        bank.set(Number(midi), { buffer, loop, gain });
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    complete = true;
  })().catch((error) => { console.warn('Som gravado indisponível, fica o sintetizado.', error); });
  return loading;
}

export function setInstrument(name) {
  if (voice && name !== instrument) noteOff();
  instrument = name;
  if (name === 'recorded') loadSamples();
}

// A gravação mais próxima, esticada até a altura pedida. Enquanto faltam arquivos
// só vale até um tom; com todos, cobre também o agudo de "como está escrito".
let complete = false;
// bias: começa a procurar pelas vizinhas, para duas vozes iguais não usarem a mesma.
export function recording(midi, reach = complete ? 12 : 2, bias = 0) {
  for (let step = bias; step <= reach; step++) {
    for (const from of [midi - step, midi + step]) {
      if (bank.has(from)) return { ...bank.get(from), rate: 2 ** ((midi - from) / 12) };
    }
  }
  return null;
}

function stopRecording(t, fade) {
  if (!playing) return;
  const { source, level } = playing;
  playing = null;
  level.gain.cancelScheduledValues(t);
  level.gain.setTargetAtTime(0, t, fade);
  source.stop(t + fade * 8);
}

function startRecording({ buffer, loop, gain, rate }, t, velocity, slurred) {
  const source = ctx.createBufferSource();
  const level = ctx.createGain();
  source.buffer = buffer;
  source.loop = true;
  [source.loopStart, source.loopEnd] = loop;
  source.playbackRate.value = rate;
  level.gain.value = 0;
  source.connect(level).connect(voice.room);
  if (source.detune) voice.vibratoDepth.connect(source.detune);
  source.onended = () => {
    if (source.detune) voice.vibratoDepth.disconnect(source.detune);
    level.disconnect();
  };
  // ligada: entra já com o som formado; atacada: com a língua da gravação
  level.gain.setTargetAtTime(gain * velocity, t, slurred ? 0.012 : 0.003);
  source.start(t, slurred ? 0.16 : 0);
  playing = { source, level };
}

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
  if (instrument === 'recorded') loadSamples();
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
  const take = instrument === 'recorded' ? recording(midi + transposition) : null;
  stopRecording(t, slurred ? 0.014 : 0.008);
  if (take) {
    amp.gain.cancelScheduledValues(t);
    amp.gain.setTargetAtTime(0, t, 0.01);
    startRecording(take, t, velocity, slurred);
    return;
  }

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

let lastOff = 0;
// O site está (ou acabou de estar) soando: o microfone não deve se ouvir.
export const isSounding = () => voice?.midi != null || performance.now() - lastOff < 280;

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
