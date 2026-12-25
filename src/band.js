// As outras vozes do "Ouvir junto". Agenda no relógio do áudio, um pouco à frente,
// para não depender do ritmo da tela. Metais e base: gravações CC0 em assets/som/banda;
// saxofones: as mesmas do sax principal.
import { studio, recording, ownRecording, humanize, loadSamples, softStart, flavor, SLUR, INSIDE } from './audio.js';

const AHEAD = 1.6;            // segundos agendados à frente: aguenta a aba em segundo plano
const EVERY = 200;
const SECTION = {             // peso e lugar de cada naipe no palco
  sax: { gain: 0.42, pan: -0.35 },     // as gravações do sax já são mais fortes
  trompete: { gain: 0.75, pan: 0.4 },
  trombone: { gain: 0.8, pan: 0.15 },
  baixo: { gain: 1.15, pan: 0, solo: true },
  guitarra: { gain: 0.6, pan: -0.45, solo: true, tail: 0.03, vary: true },
  piano: { gain: 0.45, pan: 0.5, solo: true, tail: 0.07 },
  bateria: { gain: 0.6, pan: 0, solo: true },
  outro: { gain: 0.45, pan: 0 },
};
const LEAD = 0.95;            // o sax da pessoa, na frente e fora do volume da banda
const FRONT = 1.6;           // o que o caminho do sax da pessoa já aumenta (audio.js)
const CLICK = 0.5;
const takes = new Map();      // naipe -> Map(midi -> { buffer, gain })
const loading = new Map();

async function loadKind(kind) {
  if (!loading.has(kind)) loading.set(kind, (async () => {
    const base = new URL('../assets/som/banda/', import.meta.url);
    const get = async (name) => {
      const response = await fetch(new URL(name, base).href);
      if (!response.ok) throw new Error(`${name}: ${response.status}`);
      return response;
    };
    const { notas } = await (await get('notas.json')).json();
    const { ctx } = studio();
    const bank = new Map();
    await Promise.all(Object.entries(notas[kind]).map(async ([midi, gain]) => {
      bank.set(Number(midi) || midi, { buffer: await ctx.decodeAudioData(await (await get(`${kind}/${midi}.flac`)).arrayBuffer()), gain });
    }));
    takes.set(kind, bank);
  })().catch((error) => { loading.delete(kind); throw error; }));
  return loading.get(kind);
}

const kindOf = (sound) => (sound in SECTION ? sound : 'outro');
// "outro" usa o sax: é o timbre que sempre existe
const isSax = (kind) => kind === 'sax' || kind === 'outro';

export async function loadBand(sounds) {
  const kinds = new Set(sounds.map(kindOf));
  await Promise.all([...kinds].map((kind) => (isSax(kind) ? loadSamples() : loadKind(kind))));
}

// A gravação mais próxima. `bias` faz vozes em uníssono usarem gravações vizinhas:
// iguais, elas soariam como um instrumento só, mais alto.
function takeFor(kind, midi, bias) {
  if (isSax(kind)) return recording(midi, 24, bias);
  const bank = takes.get(kind);
  if (!bank?.size) return null;
  const near = [...bank.keys()].sort((a, b) => Math.abs(a - midi) - Math.abs(b - midi));
  const from = Math.abs(near[bias % 2] - midi) < 5 ? near[bias % 2] : near[0];
  return { ...bank.get(from), rate: 2 ** ((midi - from) / 12) };
}

// Bateria: cada peça tem algumas batidas gravadas, usadas em rodízio.
function hitFor(kind, piece, turn) {
  const bank = takes.get(kind);
  const names = [...bank?.keys() ?? []].filter((name) => name[0] === piece).sort();
  return names.length ? { ...bank.get(names[turn % names.length]), rate: 1 } : null;
}

let stage = null;             // { voices, timer, out }
let level = 0.7;
let active = new Set();
let mix = {};                 // volume de cada voz, por id: 1 é o normal

export function setBandVolume(value) {
  level = value;
  if (stage) stage.out.gain.setTargetAtTime(value, studio().ctx.currentTime, 0.03);
}

// Quem soa agora. Vale também no meio da música.
export const isPlaying = () => !!stage;
export function setMix(next) {
  mix = next;
  if (stage) setActive([...active]);
}
const strengthOf = (v) => (active.has(v.id) ? v.level * (v.lead ? 1 : mix[v.id] ?? 1) : 0);
export function setActive(ids) {
  active = new Set(ids);
  if (!stage) return;
  const t = studio().ctx.currentTime;
  for (const v of stage.voices) v.gain.gain.setTargetAtTime(strengthOf(v), t, 0.03);
}

function click(ctx, out, t, strong) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.frequency.value = strong ? 1760 : 1175;
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(strong ? 0.5 : 0.32, t + 0.002);
  env.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
  osc.connect(env).connect(out);
  osc.start(t);
  osc.stop(t + 0.06);
  return osc;
}

// voices: [{ id, sound, notes: [{ start, beats, midi }] }]. A voz `lead` é a da pessoa;
// a de som 'click' é o metrônomo.
// from: tempo da música em que começa; beat: segundos por tempo; when: hora no relógio do áudio.
export function startBand(voices, { from = 0, beat, when, transposition = 0 }) {
  stopBand();
  const { ctx, out: master, reverb, front: sax } = studio();
  const manner = flavor;        // o estilo pode mudar com a música andando
  const all = ctx.createGain();
  all.connect(master);
  all.connect(reverb);
  const out = ctx.createGain();
  out.gain.value = level;
  out.connect(all);
  const count = {};
  const rows = voices.map((v) => {
    const kind = kindOf(v.sound);
    const front = v.lead || v.sound === 'click';
    const seat = front ? 0 : count[kind] = (count[kind] ?? 0) + 1;
    const section = SECTION[kind];
    const gain = ctx.createGain();
    const pan = ctx.createStereoPanner?.();
    const strength = v.lead ? LEAD / FRONT : v.sound === 'click' ? CLICK : section.gain;
    gain.gain.value = strengthOf({ ...v, level: strength });
    const place = v.lead ? sax : front ? all : out;
    if (pan && !front) {
      pan.pan.value = section.pan + (section.solo ? 0 : (seat - 2.5) * 0.1);
      gain.connect(pan).connect(place);
    } else gain.connect(place);
    let next = v.notes.findIndex((n) => n.start >= from - 1e-6);
    if (next < 0) next = v.notes.length;
    return { ...v, kind, seat, gain, level: strength, next, live: new Set() };
  });
  const mine = stage = { voices: rows, all, out, timer: 0 };
  const fill = () => {
    const now = ctx.currentTime;
    for (const v of rows) {
      for (; v.next < v.notes.length; v.next++) {
        const note = v.notes[v.next];
        const t = when + (note.start - from) * beat;
        if (t > now + AHEAD) break;
        if (t < now - 0.05 || !active.has(v.id)) continue;
        let source;
        if (v.sound === 'click') source = click(ctx, v.gain, Math.max(now, t), note.strong);
        else {
          const { solo, vary, tail = 0.025 } = SECTION[v.kind];
          // corda repetida não soa igual duas vezes: alterna gravações vizinhas
          const take = v.lead ? ownRecording(note.midi + transposition, 24, (note.loud ?? 1) * 0.6) : note.hit ? hitFor(v.kind, note.hit, v.next) : takeFor(v.kind, note.midi + transposition, vary ? v.next : solo ? 0 : v.seat);
          if (!take) continue;
          // ninguém ataca junto ao milésimo; a bateria é a referência
          const start = Math.max(now, t + (note.hit ? 0 : v.seat * 0.004));
          const long = note.beats * beat;
          // o sax da pessoa liga as notas vizinhas, como ao tocar sozinho
          const joins = (a, b) => v.lead && a && b && a.midi !== b.midi && Math.abs(a.midi - b.midi) <= (manner().slur ?? 99) && Math.abs(a.start + a.beats - b.start) < 1e-4;
          const [before, after] = [v.notes[v.next - 1], v.notes[v.next + 1]];
          const slurred = joins(before, note);
          // peça de bateria soa até acabar, não importa a figura escrita
          const end = note.hit ? start + take.buffer.duration : t + long * (joins(note, after) ? 1 : v.lead && manner().hold && long < 0.6 ? manner().hold : long > 0.5 ? 0.96 : 0.9);
          const loud = take.gain * (note.loud ?? 1) * (note.hit === 'h' && note.start % 1 ? 0.65 : 1);
          source = ctx.createBufferSource();
          const env = ctx.createGain();
          env.gain.value = 0;        // nada passa antes da hora da nota
          source.buffer = take.buffer;
          source.playbackRate.value = take.rate;
          if (source.detune) source.detune.value = v.seat && !solo ? (v.seat - 2.5) * 2.5 : 0;
          if (take.loop) { source.loop = true; [source.loopStart, source.loopEnd] = take.loop; }
          if (slurred || v.lead) {
            env.gain.setValueAtTime(0, start);
            env.gain.setTargetAtTime(loud, start, slurred ? SLUR : softStart((note.loud ?? 1) * 0.6));
          } else env.gain.setValueAtTime(loud, start);
          env.gain.setTargetAtTime(0, Math.max(start + 0.03, end), joins(note, after) ? SLUR : tail);
          const voiced = v.lead ? humanize(source, start, { force: (note.loud ?? 1) * 0.6, seconds: long, from: slurred ? note.midi - before.midi : 0, swell: note.swell?.map(([at, times]) => [at * beat, times]), hushed: take.hushed, gain: take.gain, moved: before?.midi !== note.midi, out: v.gain }) : source;
          voiced.connect(env).connect(v.gain);
          source.start(start, slurred ? INSIDE : 0);
          source.stop(Math.max(start + 0.03, end) + tail * 8);
          source.onended = () => { v.live.delete(source); env.disconnect(); };
        }
        v.live.add(source);
      }
    }
    if (stage === mine) mine.timer = setTimeout(fill, EVERY);
  };
  fill();
}

export function stopBand() {
  if (!stage) return;
  const { voices, all, timer } = stage;
  stage = null;
  clearTimeout(timer);
  const { ctx } = studio();
  const t = ctx.currentTime;
  all.gain.setTargetAtTime(0, t, 0.02);
  for (const v of voices) if (v.lead) { v.gain.gain.setTargetAtTime(0, t, 0.02); setTimeout(() => v.gain.disconnect(), 400); }
  for (const v of voices) for (const source of v.live) { try { source.stop(t + 0.15); } catch { /* já parou */ } }
  setTimeout(() => all.disconnect(), 400);
}
