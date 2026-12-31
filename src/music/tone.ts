// Mudar o tom de uma música inteira: notas, armadura e as vozes que tocam junto.
// A música guardada não muda; isto devolve uma cópia. Sem DOM.
import { rekey } from './arrangement.ts';
import { pitchToMidi } from '../core/notes.ts';

export const TONES = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6];      // em semitons

const MAJOR = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'];
const MINOR = ['Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'A#'];
const degree = (tonic) => pitchToMidi(`${tonic}4`) % 12;

// A armadura serve a dois tons, o maior e o menor: quem decide é a última nota.
// -> 'maior' | 'menor' | null quando ela não é a tônica de nenhum dos dois
export function modeOf({ key = 0, items, mode }) {
  if (mode) return mode;
  const last = items.findLast((i) => i.pitch);
  const end = last && pitchToMidi(last.pitch) % 12;
  return end === degree(MAJOR[key + 7]) ? 'maior' : end === degree(MINOR[key + 7]) ? 'menor' : null;
}

// { tonic: 'Ab', mode: 'maior', key: -4 }; tonic null se não dá para saber o tom
export function toneOf(song, semitones = 0) {
  const mode = modeOf(song);
  const { key } = rekey({ key: song.key ?? 0, items: [] }, semitones);
  return { tonic: mode && (mode === 'maior' ? MAJOR : MINOR)[key + 7], mode, key };
}

export function inTone(song, semitones) {
  if (!semitones || !song.items.length) return song;
  return {
    ...song,
    ...rekey(song, semitones),
    octave: song.octave,        // a da reescrita de outro instrumento, não a desta mudança
    voices: song.voices?.map((v) => ({ ...v, notes: v.notes.map((n) => (n.midi == null ? n : { ...n, midi: n.midi + semitones })) })),
  };
}
