// Pitch utilities - engine-agnostic (no three.js here) so this module ports cleanly.

const SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// "B♭3" / "F#6" / "C4" -> midi number (written pitch, as a player reads it)
export function pitchToMidi(pitch) {
  const m = pitch.match(/^([A-G])([#♯♭b]?)(-?\d+)$/);
  if (!m) return null;
  const [, letter, accidental, octave] = m;
  let semi = SEMITONE[letter];
  if (accidental === '#' || accidental === '♯') semi += 1;
  if (accidental === 'b' || accidental === '♭') semi -= 1;
  return (Number(octave) + 1) * 12 + semi;
}

export function midiToPitch(midi) {
  const name = NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

export function midiToFrequency(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Display label from the chart ("Low B♭ (B♭3)" or "D5") -> canonical pitch ("Bb3", "D5")
export function displayToPitch(label) {
  const paren = label.match(/\(([^)]+)\)/);
  const raw = paren ? paren[1] : label.trim();
  return raw.replace('♭', 'b').replace('♯', '#');
}

const SOLFEGE = { C: 'Dó', D: 'Ré', E: 'Mi', F: 'Fá', G: 'Sol', A: 'Lá', B: 'Si' };
const LETTERS = 'CDEFGAB';

// "Bb3" -> { letter: 'B', accidental: '♭' | '♯' | '', octave: 3 }
export function parsePitch(pitch) {
  const m = pitch.match(/^([A-G])([#♯♭b]?)(-?\d+)$/);
  if (!m) return null;
  const accidental = m[2] === '#' ? '♯' : m[2] === 'b' ? '♭' : m[2];
  return { letter: m[1], accidental, octave: Number(m[3]) };
}

// style: 'solfege' (Si♭) ou 'letters' (B♭)
export function noteName(pitch, style = 'solfege') {
  const p = parsePitch(pitch);
  return (style === 'letters' ? p.letter : SOLFEGE[p.letter]) + p.accidental;
}

// Posição na pauta em clave de sol: 0 = primeira linha (Mi4), 1 = primeiro espaço...
export function staffStep(pitch) {
  const p = parsePitch(pitch);
  return (p.octave - 4) * 7 + LETTERS.indexOf(p.letter) - 2;
}

// O sax alto é afinado em Mi♭: soa uma sexta maior abaixo do que está escrito.
export const ALTO_TRANSPOSITION = -9;
export function soundingPitch(pitch) {
  return midiToPitch(pitchToMidi(pitch) + ALTO_TRANSPOSITION).replace('D#', 'Eb').replace('A#', 'Bb');
}
