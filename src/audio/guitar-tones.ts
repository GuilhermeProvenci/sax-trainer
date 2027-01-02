// Guitarra da banda: o amplificador e o que a mão esquerda faz com a altura. Sem DOM.
// As gravações (guitarra-pura) são limpas. A distorção age sobre a guitarra inteira, não nota por
// nota: é isso que faz um acorde soar como um acorde distorcido.

const POINTS = 200;           // pontos da curva de altura por segundo
const ease = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

// Quantos semitons a nota sai da altura escrita ao longo dela, ou null quando não sai.
// fx: bN sobe N quartos de tom (b4 = um tom), rN sobe e volta, nN sobe e volta três vezes,
//     vb vibrato, vf vibrato forte (sax e cordas), gi/ga chega de baixo/de cima, go cai no fim, gl escorrega até `glide` semitons.
//     pN já começa em cima, qN começa em cima e desce
// Quanto a corda leva para chegar ao alto, em segundos: muda de música para música (src/app/bends.ts).
export const BEND = 0.08;
let rise = BEND;
export const setBendTime = (seconds: number) => { rise = seconds; };

export function pitchCurve(fx, seconds, glide = 0) {
  const moves = (fx ?? []).filter((f) => /^(?:[brnpq]\d+|vb|vf|gi|ga|go|gl)$/.test(f) && (f !== 'gl' || glide));
  if (!moves.length || seconds <= 0) return null;
  const up = Math.min(rise, seconds * 0.6), down = Math.min(rise * 1.25, seconds * 0.4);
  const count = Math.max(8, Math.ceil(seconds * POINTS));
  return Float32Array.from({ length: count }, (_, i) => {
    const t = (i / (count - 1)) * seconds;
    const part = t / seconds;
    let shift = 0;
    for (const move of moves) {
      const size = Number(move.slice(1)) / 2;
      if (move[0] === 'b') shift += size * ease(t / up);
      else if (move[0] === 'p') shift += size;
      else if (move[0] === 'q') shift += size * (1 - ease((t - seconds * 0.5) / down));
      else if (move[0] === 'r') shift += size * (ease(t / Math.min(up, seconds * 0.4)) - ease((t - seconds * 0.5) / down));
      else if (move[0] === 'n') shift += size * (1 - Math.cos(part * 6 * Math.PI)) / 2;
      else if (move === 'vb') shift += 0.28 * ease((t - 0.1) / 0.25) * Math.sin(2 * Math.PI * 5.6 * t);
      else if (move === 'vf') shift += 0.42 * ease((t - 0.06) / 0.22) * Math.sin(2 * Math.PI * 5.3 * t);
      else if (move === 'gi') shift -= 2 * (1 - ease(t / Math.min(0.09, seconds * 0.4)));
      else if (move === 'ga') shift += 2 * (1 - ease(t / Math.min(0.09, seconds * 0.4)));
      else if (move === 'go') shift -= 6 * ease((part - 0.6) / 0.4);
      else if (move === 'gl') { const last = Math.min(0.12, seconds * 0.4); shift += glide * ease((t - (seconds - last)) / last); }
    }
    return shift;
  });
}

const SHAPE = 4096;
// Uma válvula: achata os picos, um pouco mais de um lado. Nunca passa de 1.
const valve = (bias) => Float32Array.from({ length: SHAPE + 1 }, (_, i) => {
  const x = (i / SHAPE) * 2 - 1;
  return (Math.tanh(x * 6 + bias) - Math.tanh(bias)) / (1 + Math.tanh(Math.abs(bias)));
});

// type, frequência, ganho (dB) ou Q
const AMPS = {
  // agudo cortado como num falante de 12", médio recuado, grave firme para a palhetada rápida
  pesado: {
    before: [['highpass', 110, 0.7], ['peaking', 900, 0.6, 6], ['highshelf', 1800, 0.7, 9]],
    drive: [5, 1.8],
    after: [['highpass', 80, 0.8], ['peaking', 130, 0.9, 2.5], ['peaking', 430, 0.8, -6], ['peaking', 3000, 0.7, 9], ['lowpass', 7000, 0.9], ['lowpass', 9000, 0.6]],
    level: 0.16,
  },
  limpo: { before: [], drive: [], after: [['highpass', 85, 0.7], ['peaking', 350, 0.8, -3], ['highshelf', 2000, 0.7, 7], ['lowpass', 7500, 0.7]], level: 0.9 },
  jazz: { before: [], drive: [], after: [['highpass', 80, 0.7], ['peaking', 220, 0.8, 2], ['highshelf', 1500, 0.7, -5], ['lowpass', 3200, 0.7]], level: 0.9 },
  cristal: { before: [], drive: [], after: [['highpass', 130, 0.7], ['peaking', 420, 0.8, -6], ['highshelf', 2400, 0.7, 11], ['lowpass', 10000, 0.6]], level: 0.9 },
  crunch: {
    before: [['highpass', 120, 0.7], ['peaking', 700, 0.7, 4]], drive: [1.1],
    after: [['highpass', 85, 0.7], ['peaking', 600, 0.8, 2], ['highshelf', 2200, 0.7, 6], ['lowpass', 5600, 0.8]], level: 0.3,
  },
  rock: {
    before: [['highpass', 120, 0.7], ['peaking', 800, 0.7, 5], ['highshelf', 1800, 0.7, 5]], drive: [2.6, 1.1],
    after: [['highpass', 85, 0.8], ['peaking', 700, 0.8, 3], ['peaking', 2600, 0.8, 5], ['lowpass', 6000, 0.9]], level: 0.2,
  },
  solo: {
    before: [['highpass', 130, 0.7], ['peaking', 1000, 0.6, 7], ['highshelf', 2000, 0.7, 4]], drive: [5, 1.6],
    after: [['highpass', 110, 0.8], ['peaking', 1100, 0.8, 4], ['peaking', 2800, 0.8, 3], ['lowpass', 4800, 0.8]], level: 0.16,
  },
};
for (const amp of Object.values<any>(AMPS)) amp.give = amp.drive.length > 1 ? 0.03 : 0.5;

// Os timbres da tela Guitarra. 'musica': o que a partitura pede.
// times: iguala o volume de um para outro (medido em LUFS)
export const TONES = {
  musica: { name: 'O da música' },
  limpo: { name: 'Limpa', amp: 'limpo', times: 1.5 },
  jazz: { name: 'Jazz, escura', amp: 'jazz', times: 1.45 },
  cristal: { name: 'Cristalina', amp: 'cristal', times: 1.6 },
  crunch: { name: 'Blues, no limite', amp: 'crunch', times: 1.1 },
  rock: { name: 'Rock clássico', amp: 'rock', times: 0.62 },
  pesado: { name: 'Metal', amp: 'pesado', times: 0.64 },
  solo: { name: 'Solo cantado, com eco', amp: 'solo', times: 0.69, echo: 35 },
};
// tone: { amp, drive, bright, echo }: distorção -100 a 100 (0: a do amplificador), brilho -10 a 10, eco 0 a 100.
// O volume se compensa sozinho: mais distorção achata o som, e ele não pode pular na caixa.
export function shapeAmp({ amp, drive = 0, bright = 0, echo = 0, times: even = 1 }) {
  const base = AMPS[amp], times = 2 ** (drive / 40);
  return {
    ...base,
    drive: base.drive.map((d, i) => (i ? d : d * times)),
    after: bright ? [...base.after, ['highshelf', 2200, 0.7, bright]] : base.after,
    level: base.level * even * times ** (base.drive.length ? -base.give : 0) * 10 ** (-Math.max(0, bright) * (base.drive.length ? 0.3 : 0.1) / 20),
    echo: echo / 100,
  };
}

export function createAmp(ctx, name) {
  const amp = typeof name === 'string' ? AMPS[name] : name;
  const nodes = [ctx.createGain()];
  const filter = ([type, frequency, q, gain = 0]) => {
    const node = ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    node.gain.value = gain;
    nodes.push(node);
  };
  amp.before.forEach(filter);
  amp.drive.forEach((amount, i) => {
    const push = ctx.createGain();
    push.gain.value = amount;
    const shaper = ctx.createWaveShaper();
    shaper.curve = valve(i ? 0 : 0.25);
    shaper.oversample = '4x';           // sem isto a distorção cria notas que não existem
    nodes.push(push, shaper);
    filter(['highpass', 40, 0.7]);      // a válvula desloca o som para um lado: volta ao centro
  });
  amp.after.forEach(filter);
  const output = ctx.createGain();
  output.gain.value = amp.level;
  nodes.push(output);
  nodes.reduce((a, b) => { a.connect(b); return b; });
  if (amp.echo) {                       // repetição de fita: cada volta mais fraca e mais escura
    const out = ctx.createGain(), delay = ctx.createDelay(1), again = ctx.createGain(), wet = ctx.createGain(), dark = ctx.createBiquadFilter();
    delay.delayTime.value = 0.36;
    again.gain.value = 0.36;
    wet.gain.value = amp.echo * 0.7;
    dark.type = 'lowpass';
    dark.frequency.value = 2600;
    output.connect(out);
    output.connect(delay);
    delay.connect(dark);
    dark.connect(wet).connect(out);
    dark.connect(again).connect(delay);
    return { input: nodes[0], output: out };
  }
  return { input: nodes[0], output };
}
