// Lê uma partitura MusicXML (.musicxml, .xml ou .mxl) para o formato das músicas.
// De cada parte fica uma voz só: a primeira, e a nota mais aguda dos acordes.
import { pitchToMidi, midiToPitch, ALTO_TRANSPOSITION } from '../core/notes.ts';
import { forAlto, timeline, pulse } from './arrangement.ts';

const VALUE = { whole: 'w', half: 'h', quarter: 'q', eighth: 'e', '16th': 's', '32nd': 't' };
const BEATS = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25, t: 0.125 };

const kids = (node, tag) => [...(node?.children ?? [])].filter((n) => n.tagName === tag);
const kid = (node, tag) => kids(node, tag)[0];
const text = (node, tag) => kid(node, tag)?.textContent.trim();

// .mxl é um zip com o MusicXML dentro.
async function unzip(buffer) {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('O arquivo .mxl está incompleto.');
  const files = new Map();
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const start = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
    files.set(name, {
      packed: view.getUint16(at + 10, true) === 8,
      bytes: () => new Uint8Array(buffer, start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true), size),
    });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  const read = async (name) => {
    const file = files.get(name);
    if (!file) return null;
    if (!file.packed) return decode(file.bytes());
    const stream = new Blob([file.bytes()]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return decode(new Uint8Array(await new Response(stream).arrayBuffer()));
  };
  const root = (await read('META-INF/container.xml'))?.match(/full-path="([^"]+)"/)?.[1]
    ?? [...files.keys()].find((n) => /\.(musicxml|xml)$/i.test(n) && !n.startsWith('META-INF'));
  const xml = root && await read(root);
  if (!xml) throw new Error('Não há partitura dentro deste .mxl.');
  return xml;
}

function decode(bytes) {
  const utf16 = (bytes[0] === 0xff && bytes[1] === 0xfe) ? 'utf-16le' : (bytes[0] === 0xfe && bytes[1] === 0xff) ? 'utf-16be' : 'utf-8';
  return new TextDecoder(utf16).decode(bytes);
}

export async function readFile(file) {
  const buffer = await file.arrayBuffer();
  const head = new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength));
  return head[0] === 0x50 && head[1] === 0x4b ? unzip(buffer) : decode(new Uint8Array(buffer));
}

// Ordem em que os compassos são tocados, com ritornelos e casas 1 e 2.
function playOrder(measures) {
  const info = measures.map((m) => {
    const lines = kids(m, 'barline');
    const repeat = (way) => lines.map((b) => kid(b, 'repeat')).find((r) => r?.getAttribute('direction') === way);
    const back = repeat('backward');
    const ending = lines.map((b) => kid(b, 'ending')).find((e) => e?.getAttribute('type') === 'start');
    const stops = lines.some((b) => ['stop', 'discontinue'].includes(kid(b, 'ending')?.getAttribute('type')));
    return { forward: !!repeat('forward'), times: back ? Number(back.getAttribute('times') ?? 2) : 0, ending: ending?.getAttribute('number').split(/[^\d]+/).map(Number), stops };
  });
  let open = null;
  for (const m of info) {
    if (m.ending) open = m.ending;
    m.only = open;
    if (m.stops) open = null;
  }
  const order = [];
  let start = 0;
  let pass = 1;
  for (let i = 0; i < info.length && order.length < 4000; i++) {
    const m = info[i];
    if (m.forward && i !== start) { start = i; pass = 1; }
    if (m.only && !m.only.includes(pass)) continue;
    order.push(i);
    const again = m.only ? Math.max(m.times, ...(info.flatMap((x, k) => (k >= start && x.only && x.times ? x.only.map((n) => n + 1) : [])))) : m.times;
    if (m.times && pass < again) { pass++; i = start - 1; } else if (m.times) { start = i + 1; pass = 1; }
  }
  return order;
}

function readNote(note, divisions) {
  const beats = Number(text(note, 'duration')) / divisions;
  const pitchNode = kid(note, 'pitch');
  let pitch = null;
  if (pitchNode && !kid(note, 'cue')) {
    const alter = Math.round(Number(text(pitchNode, 'alter') ?? 0));
    const base = `${text(pitchNode, 'step')}${text(pitchNode, 'octave')}`;
    pitch = Math.abs(alter) > 1 ? midiToPitch(pitchToMidi(base) + alter)
      : base[0] + (alter > 0 ? '#' : alter < 0 ? 'b' : '') + base.slice(1);
  }
  let value = VALUE[text(note, 'type')];
  // sem figura escrita (pausa de compasso inteiro): a maior que cabe
  if (!value) value = !pitch && kid(note, 'rest')?.getAttribute('measure') === 'yes' ? 'w' : Object.keys(BEATS).find((v) => BEATS[v] <= beats + 1e-6) ?? 't';
  const modification = kid(note, 'time-modification');
  return {
    pitch, beats, value, dotted: !!kid(note, 'dot'), dots: kids(note, 'dot').length,
    triplet: modification ? text(modification, 'actual-notes') === '3' : false,
    tied: !!pitch && kids(note, 'tie').some((t) => t.getAttribute('type') === 'stop'),
  };
}

// Dois pontos de aumento viram duas figuras ligadas: q.. = q.~ s, que é como as músicas são guardadas.
function undouble({ dots, ...note }) {
  const small = 'whqest'['whqest'.indexOf(note.value) + 2];
  if (dots !== 2 || !small) return [note];
  return [{ ...note, beats: (note.beats * 6) / 7 }, { ...note, beats: note.beats / 7, value: small, dotted: false, tied: !!note.pitch }];
}

// Timbre e naipe do "Ouvir junto", pelo nome da parte.
const SOUNDS: [RegExp, string, string][] = [
  [/clarinet|clarone|flaut|flute|oboe|fagote|bassoon/i, 'outro', 'Madeiras'],
  [/sax/i, 'sax', 'Saxofones'],
  [/trombon|posaune|euph|bombardin|tuba/i, 'trombone', 'Trombones'],
  [/trump|trompet|flugel|flügel|cornet|horn|trompa/i, 'trompete', 'Trompetes'],
  [/drum|bateria|percuss|schlagzeug|batterie/i, 'bateria', 'Base'],
  [/bass|baixo/i, 'baixo', 'Base'],
  [/guitar|guitarra|viol[ãa]o/i, 'guitarra', 'Base'],
  [/piano|teclado|keyboard|klavier|[óo]rg[ãa]o|\borgan\b/i, 'piano', 'Base'],
];
const FULL = ['guitarra', 'piano', 'bateria'];     // tocam acordes e várias vozes
const soundOf = (name): string[] => SOUNDS.find(([test]) => test.test(name))?.slice(1) as string[] ?? ['outro', 'Outros'];

function readPart(measures) {
  let divisions = 1;
  let meter = null;
  let key = 0;
  let bpm = null;
  let voice = null;
  let shift = null;           // semitons do escrito para o que soa
  const read = measures.map((m) => {
    const notes = [];
    let last = null;
    for (const node of m.children) {
      if (node.tagName === 'attributes') {
        divisions = Number(text(node, 'divisions') ?? divisions);
        const time = kid(node, 'time');
        if (time && text(time, 'beats')) meter = `${text(time, 'beats').split('+').reduce((a, b) => a + Number(b), 0)}/${text(time, 'beat-type')}`;
        if (kid(node, 'key') && text(kid(node, 'key'), 'fifths')) key = Number(text(kid(node, 'key'), 'fifths'));
        const move = kid(node, 'transpose');
        if (move) shift ??= Number(text(move, 'chromatic') ?? 0) + 12 * Number(text(move, 'octave-change') ?? 0);
      } else if (node.tagName === 'direction' || node.tagName === 'sound') {
        const sound = node.tagName === 'sound' ? node : kid(node, 'sound');
        bpm ??= Number(sound?.getAttribute('tempo')) || null;
      } else if (node.tagName === 'note' && !kid(node, 'grace')) {
        voice ??= text(node, 'voice') ?? '';
        if ((text(node, 'voice') ?? '') !== voice || Number(text(node, 'staff') ?? 1) > 1) continue;
        const next = readNote(node, divisions);
        if (kid(node, 'chord')) {
          if (last?.pitch && next.pitch && pitchToMidi(next.pitch) > pitchToMidi(last.pitch)) last.pitch = next.pitch;
        } else notes.push(last = next);
      }
    }
    const full = meter ? meter.split('/').reduce((a, b) => (a * 4) / b) : 4;
    if (!notes.length) notes.push({ pitch: null, beats: full, value: 'w', dotted: false, triplet: false, tied: false });
    return { notes: notes.flatMap(undouble), meter: meter ?? '4/4', key };
  });
  return { read, bpm, shift };
}

// Peça da bateria pelo número General MIDI ou, sem ele, pela linha em que está escrita.
const KIT = { b: [35, 36], c: [37, 38, 39, 40], h: [42, 44, 51, 53, 59], a: [46], p: [49, 52, 55, 57], t: [47, 48, 50], g: [41, 43, 45] };
const LINES = { E4: 'b', F4: 'b', G4: 'g', A4: 'g', C5: 'c', D5: 't', E5: 't', F5: 'h', G5: 'h', A5: 'p', B5: 'p' };
const hitOf = (note, numbers) => {
  const midi = numbers.get(kid(note, 'instrument')?.getAttribute('id'));
  const spot = kid(note, 'unpitched');
  return Object.keys(KIT).find((k) => KIT[k].includes(midi)) ?? LINES[`${text(spot, 'display-step')}${text(spot, 'display-octave')}`];
};

// Tudo o que a parte toca: acordes, as duas pautas do piano, as vozes da bateria.
// bars: [{ start, length }] da música, na ordem tocada.
function playAll(measures, order, bars, shift, numbers) {
  let divisions = 1;
  const read = measures.map((m) => {
    const notes = [];
    let at = 0;
    let last = 0;
    for (const node of m.children) {
      const beats = Number(text(node, 'duration') ?? 0) / divisions;
      if (node.tagName === 'attributes') divisions = Number(text(node, 'divisions') ?? divisions);
      else if (node.tagName === 'backup') at -= beats;
      else if (node.tagName === 'forward') at += beats;
      else if (node.tagName === 'note' && !kid(node, 'grace')) {
        const start = kid(node, 'chord') ? last : at;
        if (!kid(node, 'chord')) { last = at; at += beats; }
        if (kid(node, 'cue') || kid(node, 'rest')) continue;
        const accent = [...node.querySelectorAll('articulations > *')].some((a) => /accent/.test(a.tagName));
        const base = { start, beats, loud: accent ? 1 : 0.75 };
        if (kid(node, 'unpitched')) {
          const hit = hitOf(node, numbers);
          if (hit) notes.push({ ...base, hit });
        } else if (kid(node, 'pitch')) {
          const p = kid(node, 'pitch');
          const midi = pitchToMidi(`${text(p, 'step')}${text(p, 'octave')}`) + Math.round(Number(text(p, 'alter') ?? 0)) + shift;
          notes.push({ ...base, midi, tied: kids(node, 'tie').some((t) => t.getAttribute('type') === 'stop') });
        }
      }
    }
    return notes;
  });
  const out = [];
  const ringing = new Map();    // altura -> última nota, para somar a ligadura
  order.forEach((m, i) => {
    for (const { tied, ...n } of [...read[m] ?? []].sort((a, b) => a.start - b.start)) {
      if (!bars[i] || n.start >= bars[i].length - 1e-6) continue;
      n.start += bars[i].start;
      const before = ringing.get(n.midi);
      if (tied && before && Math.abs(before.start + before.beats - n.start) < 1e-3) { before.beats += n.beats; continue; }
      if (n.midi) ringing.set(n.midi, n);
      out.push(n);
    }
  });
  return out.sort((a, b) => a.start - b.start);
}

function play({ read }, order) {
  const items = [];
  const changes = {};
  let before = null;
  order.forEach((m, bar) => {
    if (!read[m]) return;
    const { notes, ...marks } = read[m];
    if (before && (before.meter !== marks.meter || before.key !== marks.key)) {
      changes[bar] = { ...(before.meter !== marks.meter && { meter: marks.meter }), ...(before.key !== marks.key && { key: marks.key }) };
    }
    before = marks;
    for (const n of notes) {
      const item = { ...n, bar };
      if (item.tied && items.at(-1)?.pitch !== item.pitch) item.tied = false;
      items.push(item);
    }
  });
  return { items, changes, meter: read[0].meter, key: read[0].key };
}

const singleLine = (s) => s?.replace(/\s+/g, ' ').trim();

// xml -> { title, by, meter, key, bpm, items, changes, parts, part, shift, moved, skipped, voices }
// A parte escolhida vem escrita para o sax alto; voices é o que cada parte toca.
// alone: o transporte de uma melodia sozinha, quando o arquivo não o diz
export function parseMusicXML(xml, wanted = null, alone = ALTO_TRANSPOSITION) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const root = doc.documentElement;
  if (doc.querySelector('parsererror') || root?.tagName !== 'score-partwise') {
    throw new Error(root?.tagName === 'score-timewise' ? 'Este MusicXML é do tipo “timewise”. Exporte de novo pelo MuseScore.' : 'Este arquivo não é uma partitura MusicXML.');
  }
  const names = new Map([...doc.querySelectorAll('part-list > score-part')].map((p) => [p.getAttribute('id'), singleLine(text(p, 'part-name')) || 'Parte sem nome']));
  const partNodes = kids(root, 'part').filter((p) => p.querySelector('note > pitch'));
  if (!partNodes.length) throw new Error('A partitura não tem nenhuma nota com altura.');
  const parts = partNodes.map((p) => ({ id: p.getAttribute('id'), name: names.get(p.getAttribute('id')) ?? 'Parte' }));
  const isAlto = (p) => /alto? sax|sax\w* (contr)?alto|a\. ?sx/i.test(p.name);
  const chosen = parts.find((p) => p.id === wanted) ?? parts.find(isAlto) ?? parts.find((p) => /sax/i.test(p.name)) ?? parts[0];
  const order = playOrder(kids(partNodes[parts.indexOf(chosen)], 'measure'));
  const all = partNodes.map((node, i) => {
    const part = readPart(kids(node, 'measure'));
    // sem transposição no arquivo: o alto, ou uma melodia sozinha, já está escrito para o sax
    const shift = part.shift ?? (isAlto(parts[i]) ? ALTO_TRANSPOSITION : parts.length === 1 ? alone : 0);
    return { ...play(part, order), bpm: part.bpm, shift };
  });
  const own = all[parts.indexOf(chosen)];
  const song = forAlto({ meter: own.meter, key: own.key, items: own.items, changes: own.changes }, own.shift);
  const { bars } = pulse(own);
  const numbers = new Map([...doc.querySelectorAll('midi-instrument')].map((m) => [m.getAttribute('id'), Number(text(m, 'midi-unpitched')) - 1]));
  const full = (node, shift) => playAll(kids(node, 'measure'), order, bars, shift, numbers);
  const voices = parts.map(({ id, name }, i) => {
    const [sound, group] = soundOf(name);
    const notes = FULL.includes(sound) && sound !== 'bateria' ? full(partNodes[i], all[i].shift) : timeline(all[i].items, all[i].shift);
    return { id, name, sound: sound === 'bateria' ? 'outro' : sound, group, notes };
  });
  // a bateria não tem nota com altura: não serve de parte para o sax, mas acompanha
  for (const node of kids(root, 'part')) {
    if (partNodes.includes(node) || !node.querySelector('note > unpitched')) continue;
    const notes = full(node, 0);
    if (notes.length) voices.push({ id: node.getAttribute('id'), name: names.get(node.getAttribute('id')) ?? 'Bateria', sound: 'bateria', group: 'Base', notes });
  }
  if (voices.length < 2) voices.length = 0;
  const creator = [...doc.querySelectorAll('identification > creator')].find((c) => c.getAttribute('type') === 'composer');
  const title = singleLine(doc.querySelector('work > work-title')?.textContent) || singleLine(text(root, 'movement-title')) || null;
  const skipped = [...doc.querySelectorAll('sound')].some((s) => ['dalsegno', 'dacapo', 'tocoda'].some((a) => s.hasAttribute(a)));
  const bpm = own.bpm ?? all.find((p) => p.bpm)?.bpm ?? 100;
  return { ...song, title, by: singleLine(creator?.textContent) || 'partitura sua', bpm: Math.round(bpm), parts, part: chosen.id, shift: own.shift, skipped, voices };
}
