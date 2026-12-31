// O som da bateria: gravação -> ajuste de cada peça -> efeitos do kit inteiro -> caixa.
// Sem DOM nem 3D, para poder ser medido fora do navegador.
//
// Os efeitos ficam num caminho só, por onde passa o kit todo, e nenhum deles pode aumentar o
// volume: saturar cada batida em separado, sem compensar, já deixou o rock 20 dB mais alto.
import type { Listener } from '../core/types.ts';
import { makeKit, voiceOf, driveCurve, driveMakeup, DRIVE_ROOM } from './drum-kit.ts';

const LEVEL = 0.7;              // mesmo canal de saída da banda
const dB = (x) => 10 ** (x / 20);

// take(sample, { bank, loud }) -> { buffer, gain, rate, take } ou null
export function createDrumSound({ ctx, out, reverb, take }) {
  const node = (type, params) => new globalThis[type](ctx, params);
  const input = node('GainNode', { gain: 1 });
  const part = node('GainNode', { gain: 1 });       // a bateria que toca sozinha, com volume próprio
  part.connect(input);
  const low = node('BiquadFilterNode', { type: 'lowshelf', frequency: 110, gain: 0 });
  const punch = node('BiquadFilterNode', { type: 'peaking', frequency: 3200, Q: 0.7, gain: 0 });
  const into = node('GainNode', { gain: DRIVE_ROOM });
  let drive = null;
  let driven = 0;
  const glue = node('DynamicsCompressorNode', { threshold: -20, knee: 6, ratio: 1, attack: 0.012, release: 0.14 });
  const level = node('GainNode', { gain: LEVEL });
  const room = node('GainNode', { gain: 1 });
  input.connect(low).connect(punch);
  glue.connect(level);
  level.connect(out);
  level.connect(room).connect(reverb);

  let kit = null;
  let clean = null;
  const set = (param, value) => param.setTargetAtTime(value, ctx.currentTime, 0.02);

  function setKit(next) {
    kit = next;
    const { drive: amount, low: bass, punch: attack, room: size } = kit.fx;
    // reforçar uma faixa não pode deixar o kit mais alto: o resto desce na mesma medida
    set(input.gain, dB(-0.35 * Math.max(0, bass) - 0.4 * Math.max(0, attack)));
    set(low.gain, bass);
    set(punch.gain, attack);
    set(room.gain, size);
    if (clean !== !amount) {
      clean = !amount;
      punch.disconnect();
      punch.connect(clean ? level : into);              // sem saturação o som não passa por ela
    }
    if (amount) {
      if (driven !== amount) {
        // a curva de um WaveShaper só pode ser definida uma vez: outra saturação é outro nó
        const next = node('WaveShaperNode', { oversample: '4x', curve: driveCurve(amount) });
        into.connect(next).connect(glue);
        if (drive) { into.disconnect(drive); drive.disconnect(); }
        drive = next;
        driven = amount;
      }
      const ratio = 1 + 2 * amount;
      glue.ratio.value = ratio;
      // o compressor do navegador aumenta o volume sozinho; aqui se desfaz isso
      set(level.gain, LEVEL * driveMakeup(amount) * dB(-0.6 * 20 * (1 - 1 / ratio)));
    } else set(level.gain, LEVEL);
  }
  setKit(makeKit());

  // Um toque. gain: volume; loud: força escrita (escolhe a gravação); until: quando é abafado.
  function fire(piece, when, gain, { loud = 0.75, until = Infinity, foot = null, part: played = false, onEnd }: { loud?: number; until?: number; foot?: string | null; part?: boolean; onEnd?: Listener } = {}) {
    const voice = voiceOf(kit, piece, foot);
    if (!voice) return null;
    // enquanto o kit escolhido não chega, toca a gravação natural da peça
    const found = take(loud < 0.95 ? voice.soft : voice.sample, { bank: voice.bank, loud }) ?? take(piece, { bank: 'bateria', loud });
    if (!found) return null;
    const start = Math.max(ctx.currentTime, when);
    const rate = found.rate * 2 ** (voice.semitones / 12);
    const length = found.buffer.duration / rate;
    const src = node('AudioBufferSourceNode', { buffer: found.buffer, playbackRate: rate });
    const env = node('GainNode', { gain: 0 });            // nada passa antes da hora
    env.gain.setValueAtTime(gain * found.gain * voice.level, start);
    const end = Math.min(start + length * voice.decay, until);
    // encurtar é abafar com a mão: o som some aos poucos, não é cortado
    if (voice.decay < 1) env.gain.setTargetAtTime(0, start + 0.03, (length * voice.decay) / 3);
    if (voice.decay === 1 || until < Infinity) env.gain.setTargetAtTime(0, Math.max(start + 0.03, end), 0.02);
    const tone = voice.cutoff ? node('BiquadFilterNode', { type: 'lowpass', frequency: voice.cutoff, Q: 0.5 }) : null;
    if (tone) src.connect(tone).connect(env); else src.connect(env);
    env.connect(played ? part : input);
    const shot = { src, when: start, end: start + length, take: found.take };
    src.addEventListener('ended', () => { env.disconnect(); tone?.disconnect(); onEnd?.(shot); }, { once: true });
    src.start(start);
    src.stop(start + length + 0.05);
    return shot;
  }

  return { fire, setKit, setPart: (level) => set(part.gain, level), disconnect: () => { level.disconnect(); room.disconnect(); } };
}
