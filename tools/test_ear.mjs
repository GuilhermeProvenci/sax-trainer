// O ouvido e a medição do sax, com um som de palheta calculado aqui mesmo.
import { hear, NoteTracker } from '../src/audio/ear.ts';
import { offsets, diagnose, Holder, TO_MEASURE } from '../src/audio/tuning.ts';
import { shape } from '../src/music/expression.ts';
import { pitchToMidi, ALTO_TRANSPOSITION } from '../src/core/notes.ts';

let bad = 0;
const check = (fine, text) => { if (!fine) { bad++; console.log('FALHA', text); } };
const RATE = 48000;
const tone = (midi, seconds, loud = 0.2) => Float32Array.from({ length: seconds * RATE }, (_, i) => {
  const w = 2 * Math.PI * 440 * 2 ** ((midi - 69) / 12) * i / RATE;
  return loud * (0.5 * Math.sin(w) + 0.45 * Math.sin(2 * w + 1) + 0.3 * Math.sin(3 * w + 2) + 0.15 * Math.sin(4 * w));
});
function play(tracker, wave, from = 0) {
  const events = [];
  for (let i = 0; i + 2048 <= wave.length; i += 1104) events.push(...tracker.feed(hear(wave.subarray(i, i + 2048), RATE), from + i / 48));
  return events;
}
const heard = (exact, { expected = null, notes = {} } = {}) => {
  const tracker = new NoteTracker();
  const off = offsets(notes);
  Object.assign(tracker, { expected, offset: (midi) => off(midi - ALTO_TRANSPOSITION) });
  play(tracker, tone(exact, 0.4));
  return tracker.midi;
};

for (let midi = 49; midi <= 81; midi++) check(heard(midi) === midi, `nota ${midi}`);
const C = pitchToMidi('C5') + ALTO_TRANSPOSITION;
check(heard(C + 0.62) === C + 1, 'Dó 62 cents alto, sem saber de nada, fica mais perto do Dó♯');
check(heard(C + 0.62, { expected: C }) === C, 'com a música pedindo Dó, é Dó');
check(heard(C + 1, { expected: C }) === C + 1, 'um Dó♯ de verdade continua errado');
const notes = { 60: 3, 67: 10, 69: 18, 71: 30, 72: 62, 74: 15 };
check(heard(C + 0.62, { notes }) === C && heard(C + 1.62, { notes }) === C + 1, 'com o sax medido, cada nota no seu lugar');

const holder = new Holder();
const got = {};
let at = 0;
for (const pitch of TO_MEASURE) {
  const midi = pitchToMidi(pitch);
  const tracker = new NoteTracker();
  const wanted = midi + ALTO_TRANSPOSITION;
  for (const { exact } of play(tracker, tone(wanted + 0.2, 1.4), at)) {
    const r = exact != null && !(midi in got) && holder.feed(exact, wanted, at += 23);
    if (r?.cents != null) got[midi] = r.cents;
  }
}
check(TO_MEASURE.every((p) => Math.abs(got[pitchToMidi(p)] - 20) <= 3), `medição ${JSON.stringify(got)}`);
check(diagnose(notes).odd[0].midi === 72, 'o Dó é a nota estranha');
check(diagnose(got).millimetres > 4, 'tudo alto: boquilha para fora');
check(!diagnose({ 60: 0, 67: 2, 72: -1 }).odd.length, 'afinado: nada estranho');

const force = shape([0, 1, 1.5, 2, 3].map((start, i) => ({ start, beats: i === 1 || i === 2 ? 0.5 : 1, midi: 60 })), [{ start: 0, beat: 1 }]);
check(force[0] > force[1] && force[1] > force[2] && force.every((f) => f >= 0.35 && f <= 0.8), `acentos ${force}`);
console.log(`ouvido: ${bad} falha(s)`);
process.exit(bad ? 1 : 0);
