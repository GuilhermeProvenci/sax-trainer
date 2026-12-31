import fs from 'node:fs';
const { transpose } = await import('file:///E:/Sax/sax-trainer/src/arrangement.js');
const { midiToPitch, pitchToMidi } = await import('file:///E:/Sax/sax-trainer/src/notes.js');
// melodia como está na fonte (Lá maior, 12/8)
const v3 = 'A3q.~ A3e A3e G#3e F#3q. A3q D4e', v4 = 'C#4h. rq. rq.';
const know = 'B3q. F#4q E4e F#4q.~ F#4e E4e F#4e', end = 'G#4q.~ G#4e E4e C#4e E4q.~ E4q C#4e';
const why = 'C#4q.~ C#4e C#4e B3e A3q.~ A3e C#4e F#4e';
const bars = [
  ['rw.', 'A E/G#'], ['rw.', 'F#m E'],
  [why, 'A A'], ['E4q B3e~ B3q.~ B3q. rq.', 'E/G# E'], [v3, 'F#m F#m'], [v4, 'C#m C#m'],
  [know, 'D6 Bm7'], [end, 'C#m7 F#7'], ['F#4q. E4q. D4q C#4e~ C#4e B3e C#4e', 'Bm7 Bm7'], ['D4h. rq. rq.', 'Dm E7'],
  [why + '~', 'A A'], ['F#4e E4e B3e~ B3q.~ B3q. rq.', 'E/G# E'], [v3, 'F#m F#m'], [v4, 'C#m C#m'],
  [know, 'D6 Bm7'], [end, 'C#m7 F#7'], ['F#4q D4e B3q A3e G#3q. B3q.~', 'Bm7 E7'], ['B3e A3q~ A3q. rq. rq A3e', 'A A7'],
  ['F#3q F#3e A3q A3e D4q D4e F#4q F#4e~', 'D D'], ['F#4q E4e~ E4e C#4q~ C#4q. rq C#4e~', 'A A'],
  ['C#4e D4s C#4s D4e~ D4q D4e E4q.~ E4e C#4e E4e', 'Bm7 E7'], ['C#4h. rq. rq C#4e', 'A A'],
  ['G#4q. E4q C#4e E4q. re C#4e E4e~', 'C#m7 C#m7'], ['E4q G#4e~ G#4e E4e C#4e E4q. rq C#4e', 'F#7 F#7'],
  ['F#4q. E4q. D4q C#4e B3q C#4e', 'Bm7 Bm7'], ['D4h. rq. rq.', 'Dm E7'],
  [why + '~', 'A A'], ['F#4e E4e B3e~ B3q.~ B3q. rq.', 'E/G# E'], ['A3q.~ A3e A3e G#3e F#3q.~ F#3e A3e D4e~', 'F#m F#m'], ['D4q. C#4q. rq. rq.', 'C#m C#m'],
  [know, 'D6 Bm7'], [end, 'C#m7 F#7'], ['F#4q D4e B3q A3e~ A3e G#3q~ G#3e B3q', 'Bm7 E7'], ['A3h. rq. rq.', 'A A'],
  [know, 'D6 Bm7'], [end, 'C#m7 F#7'], ['F#4q D4e B3q A3e G#3q. B3q.', 'Bm7 E7'],
  ['A3h. G#3h.', 'A C#m7'], ['F#3h. E3h.', 'Bm7 E7'], ['E3w.', 'A'],
];
// Lá maior de concerto -> Si maior de concerto (+2) -> escrito para o alto (+9) = Lá♭ maior
const sax = bars.map(([b]) => b.replace(/[A-G]#?\d/g, (p) => transpose(p, 7, 11)));
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, KIND = { '': [0, 4, 7], m: [0, 3, 7], 6: [0, 4, 7, 9], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10] };
const pc = (n) => PC[n[0]] + (n[1] === '#' ? 1 : 0);
const chord = (name) => {
  const [, root, kind, low] = /^([A-G]#?)(m7|m|6|7)?(?:\/([A-G]#?))?$/.exec(name);
  const tones = KIND[kind ?? ''].map((i) => (pc(root) + 2 + i) % 12);
  let bass = 40; while (bass % 12 !== (pc(low ?? root) + 2) % 12) bass++;
  const up = []; for (let m = 54; up.length < 4; m++) if (tones.includes(m % 12)) up.push(midiToPitch(m));
  return { bass: midiToPitch(bass), up };
};
const piano = bars.map(([, names]) => {
  const list = names.split(' ').map(chord);
  if (list.length === 1) return `${list[0].bass}w. & ${list[0].up.join('+')}w.`;
  return `${list.map((c) => `${c.bass}h.`).join(' ')} & ${list.map(({ up: [a, b, c, d] }) => [a, b, c, d, c, b].map((n) => `${n}e`).join(' ')).join(' ')}`;
});
const dir = 'E:/Sax/minhas-partituras/the-end-of-the-world';
fs.mkdirSync(dir, { recursive: true });
const save = (f, d) => fs.writeFileSync(`${dir}/${f}`, JSON.stringify(d, null, 1) + '\n');
save('sax-alto.json', { meter: '12/8', bpm: 102, keys: { 1: -4 }, order: '1-40', marks: { 1: 'Introdução', 3: 'Verso 1', 11: 'Verso 2', 19: 'Ponte', 27: 'Verso 3', 35: 'Final' }, measures: sax });
save('piano.json', { made: true, meter: '12/8', bpm: 102, order: '1-40', measures: piano });
const file = 'E:/Sax/minhas-partituras/lista.json';
const list = JSON.parse(fs.readFileSync(file, 'utf8')).filter((s) => s.id !== 'the-end-of-the-world');
list.push({ id: 'the-end-of-the-world', title: 'The End of the World', by: 'Arthur Kent e Sylvia Dee, no tom da Sienna Spiro', parts: [
  { id: 'sax-alto', name: 'Sax alto', group: 'Solo', sound: 'sax', shift: -9, notes: 'the-end-of-the-world/sax-alto.json' },
  { id: 'piano', name: 'Piano', group: 'Acompanhamento', sound: 'piano', shift: 0, band: true, notes: 'the-end-of-the-world/piano.json' } ] });
fs.writeFileSync(file, JSON.stringify(list, null, 1) + '\n');
console.log(sax.join('\n')); console.log(piano.slice(0, 4).join('\n'));
