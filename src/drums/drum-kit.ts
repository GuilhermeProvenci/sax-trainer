// O timbre da bateria: de onde sai cada peça e como ela é tratada. Sem DOM nem áudio.
// Um kit é { pieces: { peça: { sound, tune, level, decay, tone } }, fx: { drive, low, punch, room }, stage }.
// `tune` em semitons; `level` 1 = como gravado; `decay` e `tone` de 0 a 1 (1 = sem cortar nada).
// `stage` é a montagem em 3D: quantas peças, tamanho e acabamento (drum-layout.ts).
import type { Change } from '../core/types.ts';
import { STAGE } from './drum-layout.ts';

// Um som: letra escrita -> amostra, ou [amostra, semitons a mais], numa pasta de assets/som/banda.
// `soft`: amostras dos toques sem acento, se forem outras; `left`: a do bumbo do pé esquerdo.
const from = (label, bank, map, { shift = 0, soft, left }: { shift?: number; soft?: any; left?: any } = {}) => ({ label, bank, shift, soft, left, map: Object.fromEntries(Object.entries(map).map(([k, v]) => [k, [].concat(v)])) });
const NATURAL = 'bateria', ROCK = 'bateria-rock', METAL = 'bateria-metal', DUPLO = 'bateria-duplo', ESTUDIO = 'bateria-estudio', VASSOURA = 'bateria-vassoura', ELETRONICA = 'bateria-eletronica';

// Cada peça do painel: as letras da notação que ela cobre e os sons que pode ter
export const SLOTS = [
  { id: 'bass', label: 'Bumbo', letters: 'b', sounds: {
    natural: from('Natural', NATURAL, { b: 'b' }), forte: from('Natural, golpe forte', NATURAL, { b: 'o' }),
    rock: from('Rock, 24 polegadas', ROCK, { b: 'b' }), metal: from('Metal, 22 polegadas', METAL, { b: 'b' }),
    duplo: from('Dois bumbos, um para cada pé', DUPLO, { b: 'b' }, { left: '2' }), estudio: from('Estúdio', ESTUDIO, { b: 'b' }), vassoura: from('Macio', VASSOURA, { b: 'b' }),
    grave: from('Eletrônico grave', ELETRONICA, { b: 'e' }), seco: from('Eletrônico seco', ELETRONICA, { b: 'w' }) } },
  { id: 'snare', label: 'Caixa', letters: 'c', sounds: {
    natural: from('Natural', NATURAL, { c: 'c' }), forte: from('Natural, golpe forte', NATURAL, { c: 'n' }), aro: from('Aro junto', NATURAL, { c: 'q' }),
    deitado: from('Aro deitado', NATURAL, { c: 'i' }), abafada: from('Abafada', NATURAL, { c: 'u' }),
    rock: from('Rock', ROCK, { c: 'c' }), rockaro: from('Rock, aro nos acentos', ROCK, { c: 'q' }, { soft: { c: 'c' } }),
    metal: from('Metal', METAL, { c: 'q' }), metalseca: from('Metal, seca', METAL, { c: 'c' }),
    duplo: from('Estalada, de metal rápido', DUPLO, { c: 'c' }), estudio: from('Estúdio', ESTUDIO, { c: 'c' }), vassoura: from('Escovinhas', VASSOURA, { c: 'c' }),
    eletronica: from('Eletrônica', ELETRONICA, { c: 'f' }), palmas: from('Palmas', ELETRONICA, { c: 'v' }) } },
  { id: 'hihat', label: 'Chimbal', letters: 'haf', sounds: {
    natural: from('Natural', NATURAL, { h: 'h', a: 'a', f: 'f' }), rock: from('Rock', ROCK, { h: 'h', a: 'a', f: 'f' }), metal: from('Metal', METAL, { h: 'h', a: 'a', f: 'f' }),
    duplo: from('Metal rápido', DUPLO, { h: 'h', a: 'a', f: ['h', -2] }), estudio: from('Estúdio', ESTUDIO, { h: 'h', a: 'a', f: 'f' }), vassoura: from('Escovinhas', VASSOURA, { h: 'h', a: 'a', f: 'f' }),
    eletronico: from('Eletrônico', ELETRONICA, { h: 'j', a: 'l', f: 'j' }) } },
  { id: 'tom1', label: 'Tons agudos', letters: 'tj', sounds: {
    natural: from('Natural', NATURAL, { t: 't', j: ['t', 3] }), rock: from('Rock', ROCK, { t: 't', j: ['t', 3] }), metal: from('Metal, 10 polegadas', METAL, { t: 't', j: ['t', 3] }),
    duplo: from('Metal rápido', DUPLO, { t: 't', j: ['t', 3] }), estudio: from('Estúdio', ESTUDIO, { t: 't', j: ['t', 3] }), vassoura: from('Escovinhas', VASSOURA, { t: 't', j: ['t', 3] }),
    eletronico: from('Eletrônico', ELETRONICA, { t: 'd', j: ['d', 3] }, { shift: 5 }) } },
  { id: 'tom2', label: 'Tons graves', letters: 'me', sounds: {
    natural: from('Natural', NATURAL, { m: 'm', e: ['m', -2] }), rock: from('Rock', ROCK, { m: 'm', e: ['m', -2] }), metal: from('Metal, 12 polegadas', METAL, { m: 'm', e: ['m', -2] }),
    duplo: from('Metal rápido', DUPLO, { m: 'm', e: ['m', -2] }), estudio: from('Estúdio', ESTUDIO, { m: 'm', e: ['m', -2] }), vassoura: from('Escovinhas', VASSOURA, { m: 'm', e: 'e' }),
    eletronico: from('Eletrônico', ELETRONICA, { m: 'd', e: ['d', -2] }, { shift: 1 }) } },
  { id: 'floor', label: 'Surdos', letters: 'gv', sounds: {
    natural: from('Natural', NATURAL, { g: 'g', v: ['g', -3] }), rock: from('Rock', ROCK, { g: 'g', v: ['g', -3] }), metal: from('Metal, 16 polegadas', METAL, { g: 'g', v: ['g', -3] }),
    duplo: from('Metal rápido', DUPLO, { g: 'g', v: 'v' }), estudio: from('Estúdio', ESTUDIO, { g: 'g', v: ['g', -3] }), vassoura: from('Escovinhas', VASSOURA, { g: 'g', v: ['g', -3] }),
    eletronico: from('Eletrônico', ELETRONICA, { g: 'd', v: ['d', -3] }, { shift: -4 }) } },
  { id: 'crash', label: 'Ataque', letters: 'pl', sounds: {
    natural: from('Natural', NATURAL, { p: 'p', l: ['p', 1] }), rock: from('Rock, o segundo com rebites', ROCK, { p: 'p', l: 'l' }), metal: from('Metal', METAL, { p: 'p', l: 'x' }),
    duplo: from('Metal rápido', DUPLO, { p: 'p', l: 'l' }), estudio: from('Estúdio', ESTUDIO, { p: 'p', l: 'l' }), vassoura: from('Escovinhas', VASSOURA, { p: 'p', l: ['p', 1] }),
    china: from('China', METAL, { p: 'y', l: ['y', 2] }), rebite: from('Com rebites', NATURAL, { p: 'y', l: ['y', 1] }) } },
  { id: 'china', label: 'China', letters: 'y', sounds: {
    natural: from('Com rebites', NATURAL, { y: 'y' }), metal: from('Metal', METAL, { y: 'y' }), rock: from('Rock', ROCK, { y: 'y' }), duplo: from('Metal rápido', DUPLO, { y: 'y' }), vassoura: from('Escovinhas', VASSOURA, { y: 'y' }) } },
  { id: 'splash', label: 'Splash', letters: 's', sounds: { natural: from('Natural', NATURAL, { s: 's' }), metal: from('Metal', METAL, { s: 's' }), vassoura: from('Escovinhas', VASSOURA, { s: 's' }) } },
  { id: 'ride', label: 'Condução', letters: 'rkx', sounds: {
    natural: from('Natural', NATURAL, { r: 'r', k: 'k', x: 'x' }), lisa: from('Lisa e seca', NATURAL, { r: 'z', k: 'k', x: 'x' }),
    rock: from('Rock', ROCK, { r: 'r', k: 'k', x: 'x' }), metal: from('Metal', METAL, { r: 'r', k: 'k', x: 'x' }),
    duplo: from('Metal rápido', DUPLO, { r: 'r', k: 'k', x: 'l' }), estudio: from('Estúdio', ESTUDIO, { r: 'r', k: 'k', x: 'x' }), vassoura: from('Escovinhas', VASSOURA, { r: 'r', k: ['r', 2], x: 'p' }) } },
];
export const KNOBS = [
  { id: 'tune', label: 'Afinação', min: -12, max: 12, step: 0.5, base: 0 },
  { id: 'level', label: 'Volume', min: 0, max: 1.6, step: 0.05, base: 1 },
  { id: 'decay', label: 'Duração', min: 0.05, max: 1, step: 0.05, base: 1 },
  { id: 'tone', label: 'Brilho', min: 0, max: 1, step: 0.05, base: 1 },
];
export const FX = [
  { id: 'drive', label: 'Saturação', min: 0, max: 1, step: 0.05, base: 0 },
  { id: 'low', label: 'Grave', min: -6, max: 10, step: 0.5, base: 0 },
  { id: 'punch', label: 'Ataque', min: -6, max: 8, step: 0.5, base: 0 },
  { id: 'room', label: 'Sala', min: 0, max: 4, step: 0.1, base: 1 },
];
const baseOf = (list) => Object.fromEntries(list.map((k) => [k.id, k.base]));

// um kit completo a partir só do que muda em relação ao natural
export const makeKit = ({ pieces = {}, fx = {}, stage = {} } = {}) => ({
  pieces: Object.fromEntries(SLOTS.map((s) => [s.id, { sound: 'natural', ...baseOf(KNOBS), ...pieces[s.id] }])),
  fx: { ...baseOf(FX), ...fx },
  stage: { ...STAGE, ...stage },
});

// ---------------------------------------------------------------- presets
const each = (ids, change) => Object.fromEntries(ids.split(' ').map((id) => [id, change]));
const TOMS = 'tom1 tom2 floor', CYMBALS = 'crash china splash ride';
// todas as peças que têm o som `sound`; o que ele não tiver fica natural
const all = (sound, more = {}) => Object.fromEntries(SLOTS.filter((s) => s.sounds[sound]).map((s) => [s.id, { sound, ...more }]));
// muda peças de um conjunto sem perder o som delas
const tweak = (pieces, changes) => ({ ...pieces, ...Object.fromEntries(Object.entries<Change>(changes).map(([id, c]) => [id, { ...pieces[id], ...c }])) });
const rock = all('rock'), metal = all('metal'), duplo = { ...all('duplo'), splash: { sound: 'metal' } }, estudio = { ...all('estudio'), china: { sound: 'rock' } }, vassoura = all('vassoura');

export const GROUPS = { rock: 'Rock', metal: 'Metal', jazz: 'Jazz', pop: 'Pop e baladas', antigo: 'Com cara de antigo', eletronica: 'Eletrônica' };
const preset = (group, label, about, kit) => ({ group, label, about, kit: makeKit(kit) });
export const PRESETS = {
  rock: preset('rock', 'Rock', 'Bumbo de 24 polegadas, som aberto', { pieces: rock, stage: { toms: 1, size: 'grande', finish: 'madeira' } }),
  pesado: preset('rock', 'Rock pesado', 'Afinado para baixo e saturado', {
    pieces: tweak(rock, { bass: { tune: -1 }, snare: { sound: 'rockaro', tune: -1 }, ...each(TOMS, { tune: -1 }) }),
    fx: { drive: 0.6, low: 2, punch: 2, room: 1.2 }, stage: { toms: 2, size: 'grande', finish: 'preto' } }),
  arena: preset('rock', 'Arena', 'Muita sala, para refrão grande', {
    pieces: tweak(rock, { snare: { sound: 'rockaro' } }), fx: { drive: 0.3, low: 2, punch: 2, room: 3 }, stage: { toms: 3, floors: 2, chinas: 1, size: 'grande', finish: 'prata' } }),
  alternativo: preset('rock', 'Rock alternativo', 'Seco e na cara, bumbo de estúdio', {
    pieces: tweak(estudio, { snare: { sound: 'rock', tune: 1 }, crash: { sound: 'rock' }, bass: { tune: -1 } }), fx: { drive: 0.35, punch: 2, room: 0.7 }, stage: { toms: 1, finish: 'verde' } }),
  // tons pequenos e agudos, bumbo de pedal duplo com estalo e pratos brilhantes, com pouca sala
  metal: preset('metal', 'No estilo do The Rev', 'Tons agudos, dois bumbos, chinas', {
    pieces: metal, fx: { drive: 0.35, low: 1, punch: 2, room: 0.6 }, stage: { kicks: 2, toms: 4, floors: 2, splashes: 2, chinas: 2, finish: 'preto' } }),
  duplo: preset('metal', 'Pedal duplo', 'Dois bumbos gravados, um para cada pé', {
    pieces: duplo, fx: { drive: 0.25, low: 1, punch: 1.5, room: 0.6 }, stage: { kicks: 2, toms: 2, floors: 2, chinas: 1, finish: 'vinho' } }),
  extremo: preset('metal', 'Metal extremo', 'Bumbos curtos e estalados', {
    pieces: tweak(duplo, { bass: { decay: 0.6, tune: 1 }, snare: { tune: 1, decay: 0.8 }, ...each(TOMS, { decay: 0.7 }) }),
    fx: { drive: 0.5, low: -1, punch: 4, room: 0.4 }, stage: { kicks: 2, toms: 3, floors: 2, splashes: 1, chinas: 2, finish: 'preto' } }),
  arrastado: preset('metal', 'Metal arrastado', 'Grave, lento, com sala', {
    pieces: tweak(rock, { bass: { tune: -3 }, snare: { sound: 'metal', tune: -3 }, ...each(TOMS, { tune: -4 }), china: { sound: 'metal' } }),
    fx: { drive: 0.7, low: 4, punch: 1, room: 1.8 }, stage: { toms: 1, floors: 2, chinas: 1, size: 'grande', finish: 'vinho' } }),
  natural: preset('jazz', 'Natural', 'A bateria como foi gravada', { stage: { finish: 'rubi' } }),
  jazz: preset('jazz', 'Jazz pequeno', 'Afinado alto, condução seca', {
    pieces: { bass: { tune: 4, level: 0.85, decay: 0.8 }, snare: { tune: 2 }, ...each(TOMS, { tune: 4 }), ride: { sound: 'lisa' } },
    fx: { low: -2, punch: -2, room: 1.4 }, stage: { toms: 1, crashes: 1, size: 'pequeno', finish: 'madeira' } }),
  escovinhas: preset('jazz', 'Escovinhas', 'Tocada com escovas, para tocar baixinho', {
    pieces: vassoura, fx: { punch: -1, room: 1.6 }, stage: { toms: 1, crashes: 1, chinas: 0, size: 'pequeno', finish: 'perola' } }),
  bigband: preset('jazz', 'Big band', 'Pratos com rebites e bastante sala', {
    pieces: { bass: { sound: 'forte', tune: 1 }, snare: { sound: 'aro' }, crash: { sound: 'rebite' } }, fx: { low: 1, room: 2 }, stage: { toms: 2, floors: 2, splashes: 1, chinas: 1, finish: 'perola' } }),
  estudio: preset('pop', 'Estúdio', 'Limpa e equilibrada', { pieces: estudio, fx: { punch: 1, room: 0.9 }, stage: { toms: 2, splashes: 1, finish: 'azul' } }),
  funk: preset('pop', 'Funk', 'Caixa aguda e tudo bem curto', {
    pieces: tweak(estudio, { snare: { tune: 3, decay: 0.7 }, bass: { decay: 0.6, tune: 1 }, ...each(TOMS, { tune: 2, decay: 0.7 }) }), fx: { punch: 3, room: 0.4 }, stage: { toms: 2, splashes: 2, finish: 'azul' } }),
  balada: preset('pop', 'Balada', 'Aro deitado e pratos de leve', {
    pieces: { snare: { sound: 'deitado' }, ...each(CYMBALS, { level: 0.8 }) }, fx: { punch: -2, room: 2.6 }, stage: { finish: 'perola' } }),
  setenta: preset('antigo', 'Anos 70, abafada', 'Fita nas peles, quase sem sala', {
    pieces: { bass: { decay: 0.35, tone: 0.55 }, snare: { sound: 'abafada', tune: -3, tone: 0.7 }, ...each(TOMS, { tune: -3, decay: 0.45, tone: 0.65 }), ...each(CYMBALS, { tone: 0.75, decay: 0.7 }) },
    fx: { drive: 0.25, low: 2, room: 0.3 }, stage: { toms: 3, finish: 'madeira' } }),
  oitenta: preset('antigo', 'Anos 80, de estádio', 'Caixa enorme e tons em fila', {
    pieces: tweak(estudio, { snare: { sound: 'metal', tune: -2 }, ...each(TOMS, { sound: 'metal', tune: -1 }) }), fx: { drive: 0.2, low: 1, punch: 2, room: 4 }, stage: { kicks: 2, toms: 4, floors: 2, chinas: 1, finish: 'perola' } }),
  lofi: preset('antigo', 'Lo-fi', 'Gravador velho, sem brilho', {
    pieces: { bass: { sound: 'seco', tone: 0.5 }, snare: { sound: 'eletronica', tune: -4, tone: 0.55, decay: 0.6 }, hihat: { sound: 'eletronico', tone: 0.6 }, ...each(TOMS, { tone: 0.5 }), ...each(CYMBALS, { tone: 0.5, decay: 0.55 }) },
    fx: { drive: 0.55, low: 3, punch: -4, room: 0.8 }, stage: { toms: 1, crashes: 1, size: 'pequeno', finish: 'vinho' } }),
  eletronico: preset('eletronica', 'Eletrônico', 'Bumbo grave de máquina', {
    pieces: { bass: { sound: 'grave' }, snare: { sound: 'eletronica' }, hihat: { sound: 'eletronico' }, ...each(TOMS, { sound: 'eletronico' }) }, fx: { low: 2, room: 0.6 }, stage: { finish: 'prata' } }),
  palmas: preset('eletronica', 'Pista, com palmas', 'Palmas no lugar da caixa', {
    pieces: { bass: { sound: 'seco' }, snare: { sound: 'palmas' }, hihat: { sound: 'eletronico' }, ...each(TOMS, { sound: 'eletronico', tune: -2 }) }, fx: { drive: 0.2, low: 4, room: 0.9 }, stage: { toms: 1, finish: 'prata' } }),
};

// Equilíbrio entre as peças. As gravações do kit natural e as eletrônicas foram igualadas pelo pico, e aí
// prato fica bem mais alto que caixa; isto as acerta pela intensidade que se ouve. Os outros já saem equilibrados.
const BALANCE = {
  [NATURAL]: { c: 1.3, n: 1.3, g: 0.8, a: 0.75, p: 0.6, s: 0.7, r: 0.65, x: 0.75, u: 1.6, i: 1.3, z: 1.6, y: 0.65 },
  [ELETRONICA]: { e: 0.5, w: 0.5, f: 0.8, v: 0.8, j: 2.4, d: 0.55 },
};

// Saturação do kit inteiro: arredonda os picos e nunca aumenta nada (|saída| <= |entrada|).
// O som entra multiplicado por DRIVE_ROOM, porque a curva do navegador só vai de -1 a 1.
export const DRIVE_ROOM = 0.5;
const steep = (amount) => 1 + 2.5 * amount;
export function driveCurve(amount) {
  const k = steep(amount);
  return Float32Array.from({ length: 2049 }, (_, i) => Math.tanh((k * (i / 1024 - 1)) / DRIVE_ROOM) / k);
}

// A saída da curva não passa de 1/k: dá para devolver parte do volume sem risco de estourar.
export const driveMakeup = (amount) => steep(amount) ** 0.85;

// as pastas de gravações de que o kit precisa; a natural vem sempre, para o que faltar
const soundOf = (kit, slot) => slot.sounds[kit.pieces[slot.id].sound] ?? slot.sounds.natural;
export const banksOf = (kit) => [...new Set([NATURAL, ...SLOTS.map((s) => soundOf(kit, s).bank)])];

// Um toque escrito (`letter`) neste kit: { bank, sample, soft, semitones, level, decay, cutoff }.
export function voiceOf(kit, letter, foot = null) {
  const slot = SLOTS.find((s) => s.letters.includes(letter));
  if (!slot) return null;
  const set = kit.pieces[slot.id];
  const { bank, map, shift, soft, left } = soundOf(kit, slot);
  const [own, more = 0] = map[letter];
  const sample = foot === 'L' && left ? left : own;
  return {
    bank,
    sample,
    soft: soft?.[letter] ?? sample,
    semitones: set.tune + shift + more,
    level: set.level * (BALANCE[bank]?.[sample] ?? 1),
    decay: set.decay,
    cutoff: set.tone >= 1 ? null : 500 * 36 ** set.tone,       // 500 Hz a 18 kHz
  };
}
