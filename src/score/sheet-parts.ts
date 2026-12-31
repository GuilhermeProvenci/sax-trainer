// Partitura aberta de um PDF, com uma ou mais partes (cada uma: instrumento, páginas e
// as notas lidas delas). Monta a que está na tela, escrita para o sax alto, e as vozes
// do "Ouvir junto". Sem DOM.
import { arrange, forAlto, timeline } from '../music/arrangement.ts';
import { parsePitch, pitchToMidi, midiToPitch, ALTO_TRANSPOSITION } from '../core/notes.ts';

// shift: semitons do escrito para o que soa
const list = (group, sound, rows) => rows.map(([id, name, shift, test]) => ({ id, name, shift, test, group, sound }));
export const INSTRUMENTS = [
  ...list('Saxofones', 'sax', [
    ['alto', 'Sax alto', ALTO_TRANSPOSITION, /\balto?\b.*\bsax|\bsax\w*\s+(contr)?alto\b|\ba\.? ?sx\b/i],
    ['tenor', 'Sax tenor', -14, /\btenor\b.*\bsax|\bsax\w*\s+tenor\b|\bt\.? ?sx\b/i],
    ['baritono', 'Sax barítono', -21, /\bbari\w*\b.*\bsax|\bsax\w*\s+bar[ií]\w*|\bb\.? ?sx\b/i],
    ['soprano', 'Sax soprano', -2, /\bsoprano\b.*\bsax|\bsax\w*\s+soprano\b/i],
  ]),
  ...list('Madeiras', 'outro', [
    ['flauta', 'Flauta', 0, /\bflaut\w*|\bflutes?\b/i],
    ['oboe', 'Oboé', 0, /\bobo[eé]\b/i],
    ['clarinete', 'Clarinete em Si♭', -2, /\bclarinet\w*|\bclarineta\b/i],
  ]),
  ...list('Trompetes', 'trompete', [
    ['trompete', 'Trompete em Si♭', -2, /\btrump\w*|\btrompet\w*|\bfl[uü]gel\w*|\bcornet\w*/i],
    ['trompa', 'Trompa em Fá', -7, /\b(french )?horns?\b|\btrompas?\b/i],
  ]),
  ...list('Trombones', 'trombone', [
    ['trombone', 'Trombone', 0, /\btrombon\w*|\beuphoni\w*|\bbombardin\w*/i],
    ['tuba', 'Tuba', 0, /\btubas?\b/i],
  ]),
  ...list('Base', 'baixo', [['baixo', 'Baixo', -12, /\b(contra)?bass\b|\b(contra)?baixo\b/i]]),
  ...list('Base', 'guitarra', [['guitarra', 'Guitarra ou violão', -12, /\bguitar\w*|\bviol[ãa]o\b/i]]),
  ...list('Outros', 'outro', [['do', 'Outro, em Dó (violino, voz)', 0, /\bviolin\w*|\bviola\b|\bvo(z|ice|cal)\b/i]]),
];
// "Bass Trombone" é trombone, "Bass Clarinet" é clarinete: o baixo só ganha sozinho
export const guessInstrument = (text) => INSTRUMENTS.filter((i) => i.test.test(text)).sort((a, b) => Number(a.id === 'baixo') - Number(b.id === 'baixo'))[0]?.id ?? null;

// Páginas da parte do sax alto num PDF com texto. labels: o que está escrito no alto,
// à esquerda, de cada página. -> { pages, instrument } ou null
export function findPart(labels) {
  const kinds = labels.map((t) => (t ? guessInstrument(t) : null));
  const from = kinds.indexOf('alto');
  if (from < 0) return null;
  const clean = (t) => t.toLowerCase().replace(/\s+/g, ' ').trim();
  const pages = [from];
  // segue enquanto a página não anuncia outra parte (outro instrumento, ou "Alto 2")
  const voice = (t) => clean(t).match(/\b([2-4])(?:nd|rd|th|º|ª)\b/)?.[1] ?? clean(t).match(/(?:sax\w*|alto)\s*([1-4])\b/)?.[1] ?? null;
  for (let i = from + 1; i < labels.length; i++) {
    if (kinds[i] && kinds[i] !== 'alto') break;
    if (kinds[i] && voice(labels[i]) !== voice(labels[from])) break;
    pages.push(i);
  }
  return { pages, instrument: 'alto' };
}

export const pagesKey = (s, part) => (part.id === '1' ? s.id : `${s.id}:${part.id}`);
export const partOf = (s) => s.sheets.find((p) => p.id === s.part) ?? s.sheets[0];

export function newPart(s, instrument, pages?) {
  const { name, group, sound, shift } = INSTRUMENTS.find((i) => i.id === instrument) ?? INSTRUMENTS[0];
  const { sheets } = s;
  const same = sheets.filter((p) => p.instrument === instrument).length;
  const id = String(Math.max(0, ...sheets.map((p) => Number(p.id))) + 1);
  return { id, instrument, name: same ? `${name} (${same + 1})` : name, group, sound, shift, pages };
}

const READ = ['items', 'meter', 'key', 'changes', 'numbers', 'marks', 'range', 'dynamics', 'tempos', 'mode', 'moved', 'octave', 'doubts', 'repeats'];
// Guardada antes de haver partes: vira a primeira. As notas que já tinha continuam
// valendo (frozen) até a página ser lida de novo; se a pessoa corrigiu, para sempre.
export function adopt(s, reader) {
  if (s.kind !== 'sheet' || s.sheets) return s;
  s.sheets = [];
  const part: any = newPart(s, 'alto', s.pages);
  if (s.items?.length) part.frozen = Object.fromEntries(READ.map((k) => [k, s[k]]));
  if (s.edited) Object.assign(part, { edited: true, reader });
  delete s.edited;
  delete s.reader;
  s.sheets.push(part);
  return s;
}

const written = (part, bpm?) => arrange({ ...part.data, bpm: bpm ?? part.data.bpm });
export function voicesOf(s) {
  const voices = s.sheets.filter((p) => p.data || p.frozen).map((p) => ({
    id: p.id, name: p.name, group: p.group, sound: p.sound,
    notes: p.data ? timeline(written(p).items, p.shift) : timeline(p.frozen.items),
  }));
  // extra: quem tocava junto na música de onde esta foi copiada
  voices.push(...s.extra ?? []);
  return voices.length > 1 ? voices : [];
}

// Põe na partitura as notas da parte escolhida.
export function compose(s) {
  const part = partOf(s);
  for (const k of READ) delete s[k];
  Object.assign(s, { items: [], part: part.id, pages: part.pages, shift: part.shift, sheet: pagesKey(s, part), auto: false, parts: s.sheets.map(({ id, name }) => ({ id, name })) });
  if (part.data) Object.assign(s, forAlto(written(part, s.bpm), part.shift), { shift: part.shift, auto: true, doubts: part.data.doubts ?? [], repeats: !!part.data.order });
  else if (part.frozen) Object.assign(s, part.frozen, { shift: ALTO_TRANSPOSITION, auto: true });
  s.voices = voicesOf(s);
  return s;
}

// Onde a nota i está impressa: compasso n e posição k nele (a partir de zero).
export function locate(s, i) {
  const { bar } = s.items[i];
  return { n: s.numbers[bar] - 1, k: i - s.items.findIndex((item) => item.bar === bar) };
}

// Desfazer: guarda como a parte estava antes de cada correção.
const past = new WeakMap();
const future = new WeakMap();
export function remember(part) {
  future.delete(part);
  if (!past.has(part)) past.set(part, []);
  past.get(part).push(JSON.stringify(part.data));
  if (past.get(part).length > 60) past.get(part).shift();
}
export const canUndo = (s) => !!past.get(partOf(s))?.length;
export const canRedo = (s) => !!future.get(partOf(s))?.length;
export function undo(s) {
  const part = partOf(s);
  const before = past.get(part)?.pop();
  if (before) {
    if (!future.has(part)) future.set(part, []);
    future.get(part).push(JSON.stringify(part.data));
    part.data = JSON.parse(before);
  }
  return compose(s);
}
export function redo(s) {
  const part = partOf(s);
  const after = future.get(part)?.pop();
  if (after) { past.get(part).push(JSON.stringify(part.data)); part.data = JSON.parse(after); }
  return compose(s);
}

// Mesma letra, tantos semitons ao lado: Fá +1 = Fá♯.
function nudge(pitch, semitones) {
  const { letter, octave } = parsePitch(pitch);
  const midi = pitchToMidi(pitch) + semitones;
  const accidental = midi - pitchToMidi(`${letter}${octave}`);
  return Math.abs(accidental) > 1 ? midiToPitch(midi) : `${letter}${['b', '', '#'][accidental + 1]}${octave}`;
}

// Corrige a nota i para `pitch` onde ela está impressa: muda também as iguais que vêm
// depois no compasso, o que segue ligado a ela e as repetições do trecho.
export function correct(s, i, pitch) {
  const part = partOf(s);
  const { bar, pitch: old } = s.items[i];
  const { measures } = part.data;
  let { n, k } = locate(s, i);
  remember(part);
  const split = (token) => token.match(/^([A-G][#b]?\d)(.*)$/) ?? [token, null, token];
  const was = split(measures[n].trim().split(/\s+/)[k])[1];
  const next = nudge(was, pitchToMidi(pitch) - pitchToMidi(old));
  for (let tied = true; tied && measures[n]; n++, k = 0) {
    const tokens = measures[n].trim().split(/\s+/);
    // num compasso seguinte, só o que chega ligado
    const whole = n === s.numbers[bar] - 1;
    for (; k < tokens.length; k++) {
      const [, head, tail] = split(tokens[k]);
      if (head === was) tokens[k] = next + tail;
      else if (!whole) break;
      tied = head === was && tail.endsWith('~');
      if (!whole && !tied) break;
    }
    measures[n] = tokens.join(' ');
  }
  part.edited = true;
  return compose(s);
}
