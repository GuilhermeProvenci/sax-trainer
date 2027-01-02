// Pedais de efeito da guitarra e do violão. Ficam antes do amplificador, como numa pedalboard:
// a guitarra passa por cada pedal ligado, na ordem, e só então entra no amplificador (guitar-tones.ts).
// O que a pessoa escolhe fica em prefs.guitarPedals (localStorage); aqui não se guarda nada.
//
// Ganho em cima de ganho era o que fazia estourar: o sinal da guitarra já chega com picos perto
// de 0,5–0,9 e ia multiplicado por 4 a 250 antes de um WaveShaper que só aceita -1..1 (tudo o
// que passa vira um quadrado duro no teto da curva). Agora o ganho mexe na curva, a própria
// curva já sai mais baixa quando satura, os efeitos secos/molhados somam no máximo o sinal
// original e a pedalboard termina num limitador macio, para nunca bater no teto digital.

export interface PedalParam {
  min: number;
  max: number;
  step: number;
  value: number;            // de fábrica
  label: string;
  unit?: string;            // 'dB', 'Hz', 'ms', 's', '%'
  scale?: number;           // quanto multiplicar para mostrar (0.36 s com scale 1000 = "360 ms"; 0.3 com scale 100 = "30%")
}

export interface PedalNodes {
  input: AudioNode;
  output: AudioNode;
  update(params: Record<string, number>): void;
  dispose?(): void;
}

export interface PedalDef {
  id: string;
  name: string;
  about: string;
  params: Record<string, PedalParam>;
  build(ctx: AudioContext, params: Record<string, number>): PedalNodes;
}

// order: todos os pedais, na ordem em que podem ser ligados; on: os que estão ligados; params: por pedal.
export interface PedalState {
  order: string[];
  on: string[];
  params: Record<string, Record<string, number>>;
}

const CURVE = 2048;
function drawn(shape: (x: number) => number): Float32Array<ArrayBuffer> {
  const data = new Float32Array(new ArrayBuffer(4 * (CURVE + 1)));
  for (let i = 0; i <= CURVE; i++) data[i] = shape((i / CURVE) * 2 - 1);
  return data;
}
const db = (value: number) => 10 ** (value / 20);
const between = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

// Tamanho da saída de uma curva saturada: perto de 0,9 no limpo, perto de 0,42 no saturado. É o que
// mantém a curva inteira dentro de ±1 e o volume do pedal mais ou menos o mesmo em qualquer ganho.
const settled = (k: number) => 0.42 + 0.48 / (1 + 0.5 * k);

// Curvas de transferência (x de -1 a 1; a saída máxima fica em ±settled, com folga até o teto do
// WaveShaper). A do overdrive é uma válvula macia; a da distorção dobra mais cedo; a do fuzz ceifa
// em degrau, com uma leve assimetria para o timbre rasgado (o passa-altas tira a contínua que sobra).
const soft = (k: number, gain: number) => drawn((x) => gain * Math.tanh(k * x) / Math.tanh(k));
const hard = (k: number, gain: number) => drawn((x) => {
  const edge = 1 - Math.exp(-k);
  return gain * Math.sign(x) * (1 - Math.exp(-k * Math.abs(x))) / edge;
});
const rasp = (k: number, gain: number) => drawn((x) => gain * between(k * x + 0.1, -1, 1));

// Quanto a curva dobra o sinal: ~4 já é overdrive de verdade num pico de guitarra; 10 em diante é quadrado.
const bent = (drive: number, shape: number) => between(db(drive) * shape / 4, 0.2, 30);

const DRIVE: Record<string, PedalParam> = {
  drive: { min: 0, max: 48, step: 1, value: 12, label: 'Ganho', unit: 'dB' },
  tone: { min: -12, max: 12, step: 1, value: 0, label: 'Tom', unit: 'dB' },
  level: { min: 0, max: 1.5, step: 0.05, value: 1, label: 'Nível', unit: '%', scale: 100 },
};

// Overdrive: válvula suave, responde ao toque.
const overdrive: PedalDef = {
  id: 'overdrive', name: 'Overdrive', about: 'Distorção suave, de válvula: acende quando a palhetada aperta.',
  params: {
    drive: DRIVE.drive!,
    shape: { min: 1, max: 12, step: 0.5, value: 4, label: 'Distorção' },
    tone: DRIVE.tone!, level: DRIVE.level!,
  },
  build(ctx, p) {
    const input = ctx.createGain(), shaper = ctx.createWaveShaper(), cut = ctx.createBiquadFilter(), tone = ctx.createBiquadFilter(), output = ctx.createGain();
    shaper.oversample = '4x';
    cut.type = 'lowpass'; cut.frequency.value = 5500; cut.Q.value = 0.7;       // tira o chiado que a saturação cria
    tone.type = 'highshelf'; tone.frequency.value = 1400;
    input.connect(shaper).connect(cut).connect(tone).connect(output);
    const update = (q: Record<string, number>) => {
      const k = bent(q.drive, q.shape);
      shaper.curve = soft(k, settled(k));
      tone.gain.value = q.tone;
      output.gain.value = q.level;
    };
    update(p);
    return { input, output, update };
  },
};

// Distorção: mais ganho e compressão, para riffs pesados.
const distortion: PedalDef = {
  id: 'distortion', name: 'Distorção', about: 'Ganho alto e sustentação, para riffs e acordes pesados.',
  params: {
    drive: { ...DRIVE.drive!, value: 24 },
    shape: { min: 1, max: 12, step: 1, value: 12, label: 'Distorção' },
    tone: { ...DRIVE.tone!, value: -2 }, level: DRIVE.level!,
  },
  build(ctx, p) {
    const input = ctx.createGain(), shaper = ctx.createWaveShaper(), cut = ctx.createBiquadFilter(), tone = ctx.createBiquadFilter(), output = ctx.createGain();
    shaper.oversample = '4x';
    cut.type = 'lowpass'; cut.frequency.value = 4800; cut.Q.value = 0.7;       // sem o fizz do corte duro
    tone.type = 'highshelf'; tone.frequency.value = 1800;
    input.connect(shaper).connect(cut).connect(tone).connect(output);
    const update = (q: Record<string, number>) => {
      const k = bent(q.drive, q.shape);
      shaper.curve = hard(k, settled(k));
      tone.gain.value = q.tone;
      output.gain.value = q.level;
    };
    update(p);
    return { input, output, update };
  },
};

// Fuzz: achatamento duro, quase quadrado.
const fuzz: PedalDef = {
  id: 'fuzz', name: 'Fuzz', about: 'Achatamento duro do sinal, com som quadrado e rasgado.',
  params: {
    drive: { ...DRIVE.drive!, value: 18 },
    threshold: { min: 0.05, max: 0.9, step: 0.05, value: 0.4, label: 'Limiar' },
    tone: DRIVE.tone!, level: DRIVE.level!,
  },
  build(ctx, p) {
    const input = ctx.createGain(), shaper = ctx.createWaveShaper(), blocker = ctx.createBiquadFilter(), cut = ctx.createBiquadFilter(), tone = ctx.createBiquadFilter(), output = ctx.createGain();
    shaper.oversample = '4x';
    blocker.type = 'highpass'; blocker.frequency.value = 30; blocker.Q.value = 0.7;
    cut.type = 'lowpass'; cut.frequency.value = 4200; cut.Q.value = 0.7;
    tone.type = 'highshelf'; tone.frequency.value = 1500;
    input.connect(shaper).connect(blocker).connect(cut).connect(tone).connect(output);
    const update = (q: Record<string, number>) => {
      const k = between(db(q.drive) / q.threshold * 0.2, 1, 40);
      shaper.curve = rasp(k, settled(k));
      tone.gain.value = q.tone;
      output.gain.value = q.level;
    };
    update(p);
    return { input, output, update };
  },
};

// Compressor: aperta a dinâmica e deixa a guitarra firme na mistura.
const compressor: PedalDef = {
  id: 'compressor', name: 'Compressor', about: 'Controla a dinâmica: notas fracas sobem, as fortes ficam no lugar.',
  params: {
    threshold: { min: -60, max: 0, step: 1, value: -22, label: 'Limiar', unit: 'dB' },
    ratio: { min: 1, max: 20, step: 0.5, value: 4, label: 'Razão' },
    attack: { min: 0.001, max: 0.1, step: 0.001, value: 0.01, label: 'Ataque', unit: 'ms', scale: 1000 },
    release: { min: 0.02, max: 1, step: 0.01, value: 0.25, label: 'Liberação', unit: 'ms', scale: 1000 },
    makeup: { min: 0, max: 1.5, step: 0.05, value: 1, label: 'Ganho', unit: '%', scale: 100 },
  },
  build(ctx, p) {
    const input = ctx.createGain(), comp = ctx.createDynamicsCompressor(), output = ctx.createGain();
    input.connect(comp).connect(output);
    const update = (q: Record<string, number>) => {
      comp.threshold.value = q.threshold;
      comp.ratio.value = q.ratio;
      comp.attack.value = q.attack;
      comp.release.value = q.release;
      output.gain.value = q.makeup;
    };
    update(p);
    return { input, output, update };
  },
};

// EQ de três bandas: graves, médios e agudos.
const eq3: PedalDef = {
  id: 'eq3', name: 'Equalizador', about: 'Três bandas: graves (120 Hz), médios (800 Hz) e agudos (3,2 kHz).',
  params: {
    low: { min: -12, max: 12, step: 1, value: 0, label: 'Graves', unit: 'dB' },
    mid: { min: -12, max: 12, step: 1, value: 0, label: 'Médios', unit: 'dB' },
    high: { min: -12, max: 12, step: 1, value: 0, label: 'Agudos', unit: 'dB' },
  },
  build(ctx, p) {
    const input = ctx.createGain(), low = ctx.createBiquadFilter(), mid = ctx.createBiquadFilter(), high = ctx.createBiquadFilter(), output = ctx.createGain();
    low.type = 'lowshelf'; low.frequency.value = 120;
    mid.type = 'peaking'; mid.frequency.value = 800; mid.Q.value = 1;
    high.type = 'highshelf'; high.frequency.value = 3200;
    input.connect(low).connect(mid).connect(high).connect(output);
    const update = (q: Record<string, number>) => {
      low.gain.value = q.low;
      mid.gain.value = q.mid;
      high.gain.value = q.high;
    };
    update(p);
    return { input, output, update };
  },
};

// Wah: filtro passa-banda estreito, com frequência ajustável.
const wah: PedalDef = {
  id: 'wah', name: 'Wah', about: 'Filtro passa-banda: realça uma faixa de frequência, como um pedal de expressão parado.',
  params: {
    freq: { min: 200, max: 2000, step: 10, value: 700, label: 'Frequência', unit: 'Hz' },
    q: { min: 1, max: 20, step: 0.5, value: 6, label: 'Ressonância' },
  },
  build(ctx, p) {
    const input = ctx.createGain(), filter = ctx.createBiquadFilter(), output = ctx.createGain();
    filter.type = 'bandpass';
    input.connect(filter).connect(output);
    const update = (q: Record<string, number>) => {
      filter.frequency.value = q.freq;
      filter.Q.value = q.q;
    };
    update(p);
    return { input, output, update };
  },
};

// Chorus: cópia levemente atrasada e desafinada, modulada por um LFO. Seco e molhado se dividem
// (sec. + molh. = 1): a soma nunca passa do sinal que entrou.
const chorus: PedalDef = {
  id: 'chorus', name: 'Chorus', about: 'Duas vozes levemente desafinadas: som largo, de guitarra limpa.',
  params: {
    rate: { min: 0.1, max: 8, step: 0.1, value: 1.2, label: 'Velocidade', unit: 'Hz' },
    depth: { min: 0, max: 1, step: 0.01, value: 0.4, label: 'Profundidade', unit: '%', scale: 100 },
    mix: { min: 0, max: 1, step: 0.01, value: 0.35, label: 'Mix', unit: '%', scale: 100 },
  },
  build(ctx, p) {
    const input = ctx.createGain(), delay = ctx.createDelay(0.1), lfo = ctx.createOscillator(), swing = ctx.createGain(), dry = ctx.createGain(), wet = ctx.createGain(), output = ctx.createGain();
    delay.delayTime.value = 0.016;
    lfo.type = 'sine';
    lfo.connect(swing).connect(delay.delayTime);
    input.connect(dry).connect(output);
    input.connect(delay).connect(wet).connect(output);
    lfo.start();
    const update = (q: Record<string, number>) => {
      lfo.frequency.value = q.rate;
      swing.gain.value = q.depth * 0.006;
      dry.gain.value = 1 - q.mix;
      wet.gain.value = q.mix;
    };
    update(p);
    return { input, output, update, dispose: () => { try { lfo.stop(); } catch { /* já parou */ } } };
  },
};

// Delay: repetições que vão ficando mais fracas e mais escuras (o filtro no laço tira o agudo
// que, repetido, virava estridência). Seco e molhado dividem o nível; a repetição tem teto em 80%
// para não entrar em realimentação infinita.
const delay: PedalDef = {
  id: 'delay', name: 'Delay', about: 'Eco com repetições: cada volta sai mais baixa.',
  params: {
    time: { min: 0.05, max: 2, step: 0.01, value: 0.36, label: 'Tempo', unit: 'ms', scale: 1000 },
    feedback: { min: 0, max: 0.8, step: 0.01, value: 0.35, label: 'Repetição', unit: '%', scale: 100 },
    mix: { min: 0, max: 1, step: 0.01, value: 0.25, label: 'Mix', unit: '%', scale: 100 },
  },
  build(ctx, p) {
    const input = ctx.createGain(), line = ctx.createDelay(2), dark = ctx.createBiquadFilter(), again = ctx.createGain(), dry = ctx.createGain(), wet = ctx.createGain(), output = ctx.createGain();
    dark.type = 'lowpass'; dark.frequency.value = 4500; dark.Q.value = 0.7;
    input.connect(dry).connect(output);
    input.connect(line).connect(wet).connect(output);
    line.connect(dark).connect(again).connect(line);
    const update = (q: Record<string, number>) => {
      line.delayTime.value = q.time;
      again.gain.value = between(q.feedback, 0, 0.8);
      dry.gain.value = 1 - q.mix;
      wet.gain.value = q.mix;
    };
    update(p);
    return { input, output, update };
  },
};

// Reverb: resposta ao impulso de uma sala, gerada uma vez por decaimento e reaproveitada.
const impulses = new Map<string, AudioBuffer>();
function impulse(ctx: AudioContext, decay: number): AudioBuffer {
  const key = `${ctx.sampleRate}:${decay.toFixed(1)}`;
  const found = impulses.get(key);
  if (found) { impulses.delete(key); impulses.set(key, found); return found; }
  const rate = ctx.sampleRate, length = Math.max(1, Math.ceil(rate * decay));
  const buffer = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let energy = 0;
    for (let i = 0; i < length; i++) {
      const value = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
      data[i] = value;
      energy += value * value;
    }
    const norm = 1 / Math.sqrt(energy || 1);       // mesma energia em qualquer decaimento: o mix não estoura
    for (let i = 0; i < length; i++) data[i] *= norm;
  }
  impulses.set(key, buffer);
  if (impulses.size > 4) impulses.delete(impulses.keys().next().value!);
  return buffer;
}
const reverb: PedalDef = {
  id: 'reverb', name: 'Reverb', about: 'Ambiente de sala em volta da guitarra.',
  params: {
    decay: { min: 0.2, max: 4, step: 0.1, value: 1.6, label: 'Decaimento', unit: 's' },
    mix: { min: 0, max: 1, step: 0.01, value: 0.2, label: 'Mix', unit: '%', scale: 100 },
  },
  build(ctx, p) {
    const input = ctx.createGain(), room = ctx.createConvolver(), dry = ctx.createGain(), wet = ctx.createGain(), output = ctx.createGain();
    input.connect(dry).connect(output);
    input.connect(room).connect(wet).connect(output);
    let made = -1;
    const update = (q: Record<string, number>) => {
      const decay = Math.round(q.decay * 10) / 10;
      if (decay !== made) { room.buffer = impulse(ctx, decay); made = decay; }
      dry.gain.value = 1 - q.mix;
      wet.gain.value = q.mix;
    };
    update(p);
    return { input, output, update };
  },
};

// Catálogo e ordem em que aparecem nos Ajustes e na cadeia.
export const PEDALS: Record<string, PedalDef> = { compressor, overdrive, distortion, fuzz, eq3, wah, chorus, delay, reverb };
export const PEDAL_ORDER = ['compressor', 'overdrive', 'distortion', 'fuzz', 'eq3', 'wah', 'chorus', 'delay', 'reverb'];

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const clamp = (param: PedalParam, value: number) => Math.min(param.max, Math.max(param.min, value));

// Tudo como veio de fábrica: todos os pedais disponíveis, nenhum ligado, cada um com os seus valores.
export function factoryPedals(): PedalState {
  const set: Record<string, Record<string, number>> = {};
  for (const id of PEDAL_ORDER) set[id] = Object.fromEntries(Object.entries(PEDALS[id]!.params).map(([key, p]) => [key, p.value]));
  return { order: [...PEDAL_ORDER], on: [], params: set };
}

// Lê o que foi guardado no navegador sem confiar nele: ids conhecidos, ordem completa e valores dentro dos limites.
export function loadPedalboard(saved?: Partial<PedalState> | null): PedalState {
  const base = factoryPedals();
  if (!saved || typeof saved !== 'object') return base;
  const wanted = Array.isArray(saved.order) ? saved.order.filter((id, i, list) => typeof id === 'string' && id in PEDALS && list.indexOf(id) === i) : [];
  const order = [...wanted, ...PEDAL_ORDER.filter((id) => !wanted.includes(id))];
  const on = Array.isArray(saved.on) ? [...new Set(saved.on.filter((id): id is string => typeof id === 'string' && order.includes(id)))] : [];
  for (const id of PEDAL_ORDER) {
    const got = saved.params?.[id];
    if (!got || typeof got !== 'object') continue;
    for (const [key, def] of Object.entries(PEDALS[id]!.params)) {
      const value = got[key];
      if (isNumber(value)) base.params[id]![key] = clamp(def, value);
    }
  }
  return { order, on, params: base.params };
}

// O valor como a pessoa lê: "12 dB", "360 ms", "25%".
export function pedalWords(param: PedalParam, value: number): string {
  const scale = param.scale ?? 1, step = param.step * scale, shown = value * scale;
  const digits = step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step) - 1e-9));
  const number = shown.toFixed(digits);
  if (!param.unit) return number;
  return param.unit === '%' ? `${number}%` : `${number} ${param.unit}`;
}

// Cadeias prontas para começar: a de fábrica (sem pedais) e algumas combinações conhecidas.
export function pedalPreset(name: string): PedalState | null {
  const state = factoryPedals();
  const set = (id: string, changes: Record<string, number>) => { Object.assign(state.params[id]!, changes); if (!state.on.includes(id)) state.on.push(id); };
  if (name === 'metal') {
    // riff distorcido e apertado, com um resto de ambiente (Bat Country / Synyster Gates)
    set('compressor', { threshold: -20, ratio: 3, attack: 0.005, release: 0.15, makeup: 1.05 });
    set('overdrive', { drive: 18, shape: 8, tone: 2, level: 1 });
    set('eq3', { low: 2, mid: 1, high: 2 });
    set('delay', { time: 0.32, feedback: 0.25, mix: 0.12 });
    set('reverb', { decay: 1.8, mix: 0.15 });
    state.order = ['compressor', 'overdrive', 'eq3', 'delay', 'reverb', ...PEDAL_ORDER.filter((id) => !state.on.includes(id))];
    return state;
  }
  if (name === 'clean') {
    set('compressor', { threshold: -22, ratio: 2.5, attack: 0.02, release: 0.2, makeup: 1.05 });
    set('eq3', { low: 0, mid: 0, high: 2 });
    set('chorus', { rate: 1, depth: 0.3, mix: 0.25 });
    set('reverb', { decay: 2, mix: 0.2 });
    state.order = ['compressor', 'eq3', 'chorus', 'reverb', ...PEDAL_ORDER.filter((id) => !state.on.includes(id))];
    return state;
  }
  if (name === 'blues') {
    set('compressor', { threshold: -24, ratio: 3, attack: 0.01, release: 0.2, makeup: 1.05 });
    set('overdrive', { drive: 14, shape: 4, tone: 1, level: 1 });
    set('delay', { time: 0.42, feedback: 0.3, mix: 0.18 });
    set('reverb', { decay: 1.4, mix: 0.15 });
    state.order = ['compressor', 'overdrive', 'delay', 'reverb', ...PEDAL_ORDER.filter((id) => !state.on.includes(id))];
    return state;
  }
  if (name === 'factory') return state;
  return null;
}
export const PEDAL_PRESETS: { id: string; name: string }[] = [
  { id: 'factory', name: 'De fábrica (sem pedais)' },
  { id: 'metal', name: 'Metal — Bat Country' },
  { id: 'blues', name: 'Blues' },
  { id: 'clean', name: 'Limpo e cristalino' },
];

// Limitador macio no fim da pedalboard: abaixo de 0,7 passa igual; acima, arredonda até 0,88 (o
// teto do WaveShaper é 1, então nunca encosta no corte digital, por mais pedais que estejam ligados).
const LIMIT_KNEE = 0.7;
const LIMIT_CEIL = 0.9;
const headroom = (x: number) => {
  const amount = Math.abs(x);
  if (amount <= LIMIT_KNEE) return x;
  return Math.sign(x) * (LIMIT_KNEE + (LIMIT_CEIL - LIMIT_KNEE) * Math.tanh((amount - LIMIT_KNEE) / (LIMIT_CEIL - LIMIT_KNEE)));
};

export interface Pedalboard {
  input: AudioNode;
  output: AudioNode;
  update(state: PedalState): void;
  dispose(): void;
}

// Monta a cadeia e a mantém viva: ligar, desligar ou mexer num botão atualiza o som sem reiniciar a música.
export function buildPedalboard(ctx: AudioContext, initial: PedalState): Pedalboard {
  const input = ctx.createGain(), output = ctx.createGain();
  const built = new Map<string, PedalNodes>();
  const links: [AudioNode, AudioNode][] = [];
  let wired = '\u0000';
  let limiter: WaveShaperNode | null = null;

  const unwire = () => {
    for (const [from, to] of links) { try { from.disconnect(to); } catch { /* já solto */ } }
    links.length = 0;
  };
  const wire = (ids: string[]) => {
    unwire();
    if (!ids.length) { input.connect(output); links.push([input, output]); return; }
    if (!limiter) {
      limiter = ctx.createWaveShaper();
      limiter.curve = drawn(headroom);
      limiter.oversample = '4x';
    }
    let prev: AudioNode = input;
    for (const id of ids) {
      const pedal = built.get(id)!;
      prev.connect(pedal.input);
      links.push([prev, pedal.input]);
      prev = pedal.output;
    }
    prev.connect(limiter);
    links.push([prev, limiter]);
    limiter.connect(output);
    links.push([limiter, output]);
  };
  const apply = (next: PedalState) => {
    const state = loadPedalboard(next);
    for (const [id, pedal] of [...built]) {
      if (state.on.includes(id)) continue;
      pedal.dispose?.();
      built.delete(id);
    }
    for (const id of state.order) {
      if (!state.on.includes(id)) continue;
      const pedal = built.get(id);
      if (pedal) pedal.update(state.params[id]!);
      else built.set(id, PEDALS[id]!.build(ctx, state.params[id]!));
    }
    const active = state.order.filter((id) => built.has(id));
    const key = active.join('>');
    if (key !== wired) { wire(active); wired = key; }
  };

  apply(initial);
  return {
    input, output,
    update: apply,
    dispose() { unwire(); for (const pedal of built.values()) pedal.dispose?.(); built.clear(); wired = '\u0000'; },
  };
}
