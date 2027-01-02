// As outras vozes do "Ouvir junto". Agenda no relógio do áudio, um pouco à frente,
// para não depender do ritmo da tela. Metais e base: gravações CC0 em assets/som/banda;
// saxofones: as mesmas do sax principal.
import { perform } from '../music/technique.ts';
import { createAmp, pitchCurve, shapeAmp } from './guitar-tones.ts';
import { buildPedalboard, factoryPedals, loadPedalboard, type PedalState } from './guitar-pedals.ts';
import { studio, recording, ownRecording, humanize, loadSamples, softStart, flavor, SLUR, INSIDE } from './audio.ts';
import { assetUrl } from '../core/assets.ts';

const AHEAD = 1.6;            // segundos agendados à frente: aguenta a aba em segundo plano
const EVERY = 200;
const SECTION = {             // peso e lugar de cada naipe no palco
  sax: { gain: 0.42, pan: -0.35 },     // as gravações do sax já são mais fortes
  trompete: { gain: 0.75, pan: 0.4 },
  trombone: { gain: 0.8, pan: 0.15 },
  baixo: { gain: 1.15, pan: 0, solo: true },
  guitarra: { gain: 0.6, pan: -0.45, solo: true, tail: 0.03, vary: true },
  // as duas usam as mesmas gravações limpas; o que muda é o amplificador (guitar-tones.ts)
  'guitarra-metal': { gain: 0.5, pan: 0, solo: true, tail: 0.03, bank: 'guitarra-pura', amp: 'pesado' },
  'guitarra-limpa': { gain: 0.6, pan: 0, solo: true, tail: 0.12, bank: 'guitarra-pura', amp: 'limpo' },
  // a da tela Guitarra, quando a pessoa escolhe outro timbre: o amplificador é o de setOwnGuitar
  'guitarra-propria': { gain: 0.7, pan: 0, solo: true, tail: 0.1, bank: 'guitarra-pura', amp: shapeAmp({ amp: 'limpo' }) },
  piano: { gain: 0.45, pan: 0.5, solo: true, tail: 0.07 },
  bateria: { gain: 0.6, pan: 0, solo: true },
  'bateria-rock': { gain: 0.6, pan: 0, solo: true },
  'bateria-metal': { gain: 0.6, pan: 0, solo: true },
  'bateria-duplo': { gain: 0.6, pan: 0, solo: true },
  'bateria-estudio': { gain: 0.6, pan: 0, solo: true },
  'bateria-vassoura': { gain: 0.6, pan: 0, solo: true },
  'bateria-eletronica': { gain: 0.6, pan: 0, solo: true },      // só para os timbres da tela Bateria
  outro: { gain: 0.45, pan: 0 },
  // orquestra (assets/som/banda)
  flauta: { gain: 0.65, pan: -0.2, solo: true, tail: 0.06 },
  clarinete: { gain: 0.65, pan: 0.2, solo: true, tail: 0.05 },
  oboe: { gain: 0.42, pan: 0.3, solo: true, tail: 0.05 },
  fagote: { gain: 0.6, pan: 0.2, solo: true, tail: 0.04 },
  trompa: { gain: 0.32, pan: -0.4, solo: true, tail: 0.15 },
  tuba: { gain: 0.5, pan: 0.05, solo: true, tail: 0.05 },
  violino: { gain: 0.3, pan: -0.35, solo: true, tail: 0.12 },
  violinos: { gain: 0.55, pan: -0.4, solo: true, tail: 0.15 },
  violas: { gain: 0.32, pan: 0.3, solo: true, tail: 0.2 },
  cellos: { gain: 0.4, pan: 0.4, solo: true, tail: 0.2 },
  pizz: { gain: 0.45, pan: -0.3, solo: true, tail: 0.15 },
  contrabaixo: { gain: 0.9, pan: 0, solo: true, tail: 0.08 },
  viola: { gain: 0.5, pan: 0.45, solo: true, tail: 0.12 },
  harpa: { gain: 0.5, pan: -0.45, solo: true, tail: 0.3 },
  marimba: { gain: 0.65, pan: -0.15, solo: true, tail: 0.2 },
  xilofone: { gain: 0.28, pan: 0.3, solo: true, tail: 0.15 },
  glock: { gain: 0.14, pan: 0.25, solo: true, tail: 0.4 },
  percussao: { gain: 0.6, pan: 0.15, solo: true },
};
const LEAD = 0.95;            // o sax da pessoa, na frente e fora do volume da banda
const FRONT = 1.6;           // o que o caminho do sax da pessoa já aumenta (audio.ts)
const CLICK = 0.5;
const takes = new Map();      // naipe -> Map(midi -> { buffer, gain })
const loading = new Map();

async function loadKind(kind) {
  if (!loading.has(kind)) loading.set(kind, (async () => {
    const base = assetUrl('som/banda/');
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
const bankOf = (kind) => SECTION[kind].bank ?? kind;

export const setOwnGuitar = (tone) => { SECTION['guitarra-propria'].amp = shapeAmp(tone); hand = null; };

// Pedais da guitarra e do violão: valem para toda guitarra que soa (limpa, pesada ou a da tela).
let pedals: PedalState = factoryPedals();
export function setGuitarPedals(next: PedalState) {
  pedals = loadPedalboard(next);
  for (const v of stage?.voices ?? []) v.board?.update(pedals);
  hand?.board?.update(pedals);
}

// A guitarra entra na pedalboard e o que sai dela entra no amplificador (quando há um).
function guitarRig(ctx, amp, withPedals) {
  const board = withPedals ? buildPedalboard(ctx, pedals) : null;
  const ampNodes = amp ? createAmp(ctx, amp) : null;
  if (board && ampNodes) { board.output.connect(ampNodes.input); return { input: board.input, output: ampNodes.output, board }; }
  if (board) return { input: board.input, output: board.output, board };
  if (ampNodes) return { input: ampNodes.input, output: ampNodes.output, board: null };
  return null;
}
const isGuitarKind = (kind) => kind.startsWith('guitarra');

export async function loadBand(sounds) {
  const kinds = new Set(sounds.map(kindOf));
  await Promise.all([...kinds].map((kind) => (isSax(kind) ? loadSamples() : loadKind(bankOf(kind)))));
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

// Guitarra limpa: 'l52a' é a nota longa 52, tomada a; 's52a', a mesma nota abafada. Reveza as
// tomadas, para a palhetada repetida não soar como a mesma gravação.
function stringFor(bank, midi, turn, muted) {
  const names = [...takes.get(bank)?.keys() ?? []].filter((name) => name[0] === (muted ? 's' : 'l'));
  const pitch = (name) => parseInt(name.slice(1), 10);
  const best = Math.min(...names.map((name) => Math.abs(pitch(name) - midi)));
  const near = names.filter((name) => Math.abs(pitch(name) - midi) === best).sort();
  const name = near[turn % near.length];
  return name ? { ...takes.get(bank).get(name), rate: 2 ** ((midi - pitch(name)) / 12) } : null;
}

// Bateria: cada peça tem algumas batidas gravadas, usadas em rodízio. Quando há camadas (cp1, cn1,
// cf1), a força escrita escolhe: p toque fantasma, n normal, f acento.
const layersFor = (loud) => (loud < 0.45 ? 'pnf' : loud < 0.95 ? 'nfp' : 'fnp');
function hitFor(kind, piece, turn, loud = 0.75) {
  const bank = takes.get(kind);
  let names = [...bank?.keys() ?? []].filter((name) => name[0] === piece).sort();
  const layer = [...layersFor(loud)].find((l) => names.some((name) => name[1] === l));
  if (layer) names = names.filter((name) => name[1] === layer);
  const name = names.length ? names[turn % names.length] : null;
  if (name) return { ...bank.get(name), rate: 1, take: name };
  // peça que este kit não tem: a mais parecida, um pouco mais aguda ou grave
  const [other, semitones, much] = STAND_IN[piece] ?? [];
  const found = other && bank?.size ? hitFor(kind, other, turn, loud) : null;
  return found && { ...found, rate: found.rate * 2 ** (semitones / 12), gain: found.gain * much };
}
export const STAND_IN = {
  f: ['h', -2, 0.7], l: ['p', 1, 1], y: ['p', -3, 0.9], s: ['p', 6, 0.8], x: ['p', -1, 0.9], k: ['r', 0, 1.1], 2: ['b', 0, 1],
  j: ['t', 3, 1], e: ['m', -2, 1], v: ['g', -3, 1], m: ['t', -3, 1], a: ['h', 0, 1.1],
};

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
// resume: começa no meio da música, com as notas que já vinham soando; a banda que tocava antes
// segue até `when` e sai, sem buraco entre as duas.
export function startBand(voices, { from = 0, beat, when, transposition = 0, key = 0, resume = false }) {
  stopBand(resume ? when : 0);
  const { ctx, out: master, reverb, front: sax } = studio();
  const manner = flavor;        // o estilo pode mudar com a música andando
  const all = ctx.createGain();
  all.connect(master);
  all.connect(reverb);
  const out = ctx.createGain();
  out.gain.value = level;
  out.connect(all);
  const count = {};
  const rows = voices.map((written) => {
    const v = { ...written, notes: perform(resume ? midway(written.notes, from) : written.notes, key) };      // ornamentos e articulação
    const kind = kindOf(v.sound);
    const front = v.lead || v.sound === 'click';
    const seat = front ? 0 : count[kind] = (count[kind] ?? 0) + 1;
    const section = SECTION[kind];
    const gain = ctx.createGain();
    const pan = ctx.createStereoPanner?.();
    // o volume fica depois do amplificador: baixar a guitarra não tira a distorção
    const rig = !front && (section.amp || isGuitarKind(kind)) ? guitarRig(ctx, section.amp, isGuitarKind(kind)) : null;
    rig?.output.connect(gain);
    const strength = v.lead ? LEAD / FRONT : v.sound === 'click' ? CLICK : section.gain;
    gain.gain.value = strengthOf({ ...v, level: strength });
    const place = v.lead ? sax : front ? all : out;
    if (pan && !front) {
      pan.pan.value = v.pan ?? section.pan + (section.solo ? 0 : (seat - 2.5) * 0.1);
      gain.connect(pan).connect(place);
    } else gain.connect(place);
    let next = v.notes.findIndex((n) => n.start >= from - 1e-6);
    if (next < 0) next = v.notes.length;
    return { ...v, kind, seat, gain, into: rig?.input ?? gain, board: rig?.board ?? null, level: strength, next, live: new Set() };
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
          const take = v.lead ? ownRecording(note.midi + transposition, 24, (note.loud ?? 1) * 0.6) : note.hit ? hitFor(v.kind, note.hit, v.next, note.loud) : SECTION[v.kind].amp ? stringFor(bankOf(v.kind), note.midi + transposition, v.next, note.fx?.some((f) => f === 'pm' || f === 'dn')) : takeFor(v.kind, note.midi + transposition, vary ? v.next : solo ? 0 : v.seat);
          if (!take) continue;
          // ninguém ataca junto ao milésimo; a bateria é a referência
          const start = Math.max(now, t + (note.hit ? 0 : v.seat * 0.004));
          const long = note.beats * beat;
          // o sax da pessoa liga as notas vizinhas, como ao tocar sozinho
          // com articulação escrita, só liga o que está sob a ligadura
          const joins = (a, b) => v.lead && a && b && a.midi !== b.midi && (a.slur ?? Math.abs(a.midi - b.midi) <= (manner().slur ?? 99)) && Math.abs(a.start + a.beats - b.start) < 1e-4;
          const [before, after] = [v.notes[v.next - 1], v.notes[v.next + 1]];
          const slurred = joins(before, note);
          // peça de bateria soa até acabar, não importa a figura escrita
          const end = note.hit ? start + take.buffer.duration : note.fx?.includes('dn') ? start + Math.min(0.07, long) : t + long * (joins(note, after) || note.full ? 1 : v.lead && manner().hold && long < 0.6 ? manner().hold : long > 0.5 ? 0.96 : 0.9);
          const loud = take.gain * (note.loud ?? 1) * (note.hit === 'h' && note.start % 1 ? 0.65 : 1);
          source = ctx.createBufferSource();
          const env = ctx.createGain();
          env.gain.value = 0;        // nada passa antes da hora da nota
          source.buffer = take.buffer;
          source.playbackRate.value = take.rate;
          const bend = pitchCurve(note.fx, long, note.glide);
          if (bend) source.playbackRate.setValueCurveAtTime(bend.map((s) => take.rate * 2 ** (s / 12)), start, Math.max(0.02, long));
          if (source.detune) source.detune.value = v.seat && !solo ? (v.seat - 2.5) * 2.5 : 0;
          if (take.loop) { source.loop = true; [source.loopStart, source.loopEnd] = take.loop; }
          if (slurred || v.lead) {
            env.gain.setValueAtTime(0, start);
            env.gain.setTargetAtTime(loud, start, slurred ? SLUR : softStart((note.loud ?? 1) * 0.6));
          } else env.gain.setValueAtTime(loud, start);
          env.gain.setTargetAtTime(0, Math.max(start + 0.03, end), joins(note, after) ? SLUR : tail);
          // com vibrato escrito, o de costume fica quieto: dois juntos batem um no outro
          const voiced = v.lead ? humanize(source, start, { force: (note.loud ?? 1) * 0.6, seconds: note.fx?.includes('vf') ? 0.3 : long, from: slurred ? note.midi - before.midi : 0, swell: note.swell?.map(([at, times]) => [at * beat, times]), hushed: take.hushed, gain: take.gain, moved: before?.midi !== note.midi, out: v.gain }) : source;
          voiced.connect(env).connect(v.into);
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

// As notas a partir de `from`: a que estava no meio entra já soando, só com o que resta dela.
export const midway = (notes, from) => notes.map((n) => (!n.hit && n.start < from - 1e-6 && n.start + (n.beats ?? 0) > from + 0.1
  ? { ...n, start: from, beats: n.start + n.beats - from, swell: undefined, marks: undefined } : n));

// at: hora do áudio em que ela sai (0: já)
export function stopBand(at = 0) {
  if (!stage) return;
  const { voices, all, timer } = stage;
  stage = null;
  clearTimeout(timer);
  const { ctx } = studio();
  const t = Math.max(ctx.currentTime, at);
  const over = (t - ctx.currentTime) * 1000 + 400;
  all.gain.setTargetAtTime(0, t, 0.02);
  for (const v of voices) if (v.lead) { v.gain.gain.setTargetAtTime(0, t, 0.02); setTimeout(() => v.gain.disconnect(), over); }
  for (const v of voices) for (const source of v.live) { try { source.stop(t + 0.15); } catch { /* já parou */ } }
  setTimeout(() => { all.disconnect(); for (const v of voices) v.board?.dispose(); }, over);
}

// Bateria da cena 3D: as mesmas gravações e o mesmo rodízio de takes do "Ouvir junto".
const drumTurns = new Map();
export function drumTake(piece, { bank = 'bateria', loud }: { bank?: string; loud?: number } = {}) {
  const turn = drumTurns.get(bank + piece) ?? 0;
  drumTurns.set(bank + piece, turn + 1);
  return hitFor(bank, piece, turn, loud);
}

// Toque avulso na guitarra da tela: notes: [{ midi, beats (segundos), fx, loud, delay }]. O anterior se cala,
// como quando a mão muda de lugar.
let hand = null;              // { sound, input, env }
export function pluck(sound, notes, when) {
  const { ctx, out: master, reverb } = studio();
  const kind = kindOf(sound), section = SECTION[kind];
  if (hand?.sound !== sound) {
    hand?.board?.dispose();
    const out = ctx.createGain();
    out.gain.value = section.gain * 0.8;
    out.connect(master);
    out.connect(reverb);
    const rig = (section.amp || isGuitarKind(kind)) ? guitarRig(ctx, section.amp, isGuitarKind(kind)) : null;
    rig?.output.connect(out);
    hand = { sound, input: rig?.input ?? out, board: rig?.board ?? null, env: null };
  }
  hush(when);
  const env = hand.env = ctx.createGain();
  env.connect(hand.input);
  notes.forEach((note, i) => {
    const take = section.amp ? stringFor(bankOf(kind), note.midi, i + Math.floor(when * 7), note.fx?.some((f) => f === 'pm' || f === 'dn')) : takeFor(kind, note.midi, i);
    if (!take) return;
    const start = when + (note.delay ?? 0), source = ctx.createBufferSource(), gain = ctx.createGain(), bend = pitchCurve(note.fx, note.beats, note.glide);
    source.buffer = take.buffer;
    source.playbackRate.value = take.rate;
    if (bend) source.playbackRate.setValueCurveAtTime(bend.map((s) => take.rate * 2 ** (s / 12)), start, note.beats);
    gain.gain.value = take.gain * (note.loud ?? 0.75);
    gain.gain.setTargetAtTime(0, start + (note.fx?.includes('dn') ? 0.07 : note.beats), section.tail ?? 0.1);
    source.connect(gain).connect(env);
    source.start(start);
    source.stop(start + note.beats + 1);
    source.onended = () => gain.disconnect();
  });
}
export function hush(when = studio().ctx.currentTime) {
  const old = hand?.env;
  if (!old) return;
  hand.env = null;
  old.gain.setTargetAtTime(0, when, 0.02);
  setTimeout(() => old.disconnect(), (when - studio().ctx.currentTime) * 1000 + 400);
}
