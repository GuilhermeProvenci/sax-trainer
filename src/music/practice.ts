// Regras do treino: que notas existem, o que conta como acerto, o que sortear.
// Sem three.js e sem DOM.
import { FINGERINGS, ALTERNATES } from '../sax/fingering.ts';
import { displayToPitch, pitchToMidi } from '../core/notes.ts';

export const NOTES = Object.entries(FINGERINGS).map(([label, keys]) => {
  const pitch = displayToPitch(label);
  return { label, pitch, midi: pitchToMidi(pitch), keys, alternates: ALTERNATES[label] ?? [] };
});
export const NOTE_BY_PITCH = new Map(NOTES.map((n) => [n.pitch, n]));
const NOTE_BY_MIDI = new Map(NOTES.map((n) => [n.midi, n]));
// Aceita qualquer grafia: Ré♯ e Mi♭ são a mesma digitação.
export const noteFor = (pitch) => NOTE_BY_MIDI.get(pitchToMidi(pitch));

const signature = (keys) => [...keys].sort().join('|');
const BY_KEYS = new Map();
for (const note of NOTES) {
  for (const { keys, name } of [{ keys: note.keys, name: null }, ...note.alternates]) {
    BY_KEYS.set(signature(keys), { note, name });
  }
}

// Teclas apertadas -> { note, name } (name: nome da digitação alternativa, se for uma)
export const identify = (keys) => BY_KEYS.get(signature(keys)) ?? null;

export const isMatch = (note, keys) => identify(keys)?.note === note;

// Tecla que não aparece em nenhuma digitação da nota: é escorregão.
export const isSlip = (note, key) => ![note.keys, ...note.alternates.map((a) => a.keys)].some((k) => k.includes(key));

const between = (low, high) => NOTES.filter((n) => n.midi >= pitchToMidi(low) && n.midi <= pitchToMidi(high) && n.keys.length);
export const LEVELS = [
  { id: 'first', name: 'Primeiras notas', about: 'Sol a Dó, só a mão esquerda, e a descida até Ré', notes: between('D4', 'C5').filter((n) => !/[#b]/.test(n.pitch)) },
  { id: 'octave', name: 'Com a oitava', about: 'Ré a Dó com o polegar na chave de oitava', notes: between('D5', 'C6').filter((n) => !/[#b]/.test(n.pitch)) },
  { id: 'accidentals', name: 'Sustenidos e bemóis', about: 'Mindinhos e chaves laterais', notes: between('Eb4', 'Bb5').filter((n) => /[#b]/.test(n.pitch)) },
  { id: 'low', name: 'Graves', about: 'Si♭ a Ré, com o mindinho na mesa', notes: between('Bb3', 'D4') },
  { id: 'high', name: 'Agudos', about: 'Dó♯ a Fá♯, com as chaves de palma', notes: between('C#6', 'F#6') },
  { id: 'all', name: 'Todas as notas', about: 'O sax inteiro', notes: between('Bb3', 'F#6') },
];

// ---------------------------------------------------------------- progresso
export const MASTERY = 3; // acertos limpos seguidos
export const isMastered = (stats, pitch) => (stats[pitch]?.streak ?? 0) >= MASTERY;

export function record(stats, pitch, { clean, ms }) {
  const old = stats[pitch] ?? { tries: 0, streak: 0, ms: null };
  stats[pitch] = {
    tries: old.tries + 1,
    streak: clean ? old.streak + 1 : 0,
    ms: old.ms == null ? Math.round(ms) : Math.round(old.ms * 0.7 + ms * 0.3),
  };
}

// Nota nova ou que ainda falha aparece mais; a dominada aparece menos.
export function weight(stats, pitch) {
  const s = stats[pitch];
  if (!s) return 3;
  if (s.streak === 0) return 5;
  return isMastered(stats, pitch) ? (s.ms > 3000 ? 2 : 1) : 3;
}

export function drawRound(notes, stats, size = 10, random = Math.random) {
  const round = [];
  while (round.length < size) {
    const pool = notes.filter((n) => n !== round.at(-1));
    let ticket = random() * pool.reduce((sum, n) => sum + weight(stats, n.pitch), 0);
    round.push(pool.find((n) => (ticket -= weight(stats, n.pitch)) < 0) ?? pool.at(-1));
  }
  return round;
}
