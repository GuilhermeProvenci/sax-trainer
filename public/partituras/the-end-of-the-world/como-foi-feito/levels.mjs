import fs from 'node:fs';
const { transpose, arrange } = await import('file:///E:/Sax/sax-trainer/src/arrangement.js');
// Em Lá maior de concerto, como a fonte. Fácil: uma nota por batida, sem síncope.
const eWhy = ['C#4q. B3q. A3q. F#4q.', 'E4q. B3h. rq.', 'A3q. G#3q. F#3q. D4q.', 'C#4h. rh.'];
const eKnow = ['B3q. F#4h. F#4q.', 'G#4q. C#4q. E4h.'];
const eEnd = 'F#4q. B3q. G#3q. B3q.';
const easy = ['rw.', 'rw.', ...eWhy, ...eKnow, 'F#4q. E4q. D4q. C#4q.', 'D4h. rh.', ...eWhy, ...eKnow, eEnd, 'A3h. rh.',
  'F#3q. A3q. D4q. F#4q.', 'E4q. C#4h. rq.', 'C#4q. D4q. E4h.', 'C#4h. rh.', 'G#4q. C#4q. E4h.', 'G#4q. C#4q. E4h.', 'F#4q. E4q. D4q. B3q.', 'D4h. rh.',
  ...eWhy, ...eKnow, eEnd, 'A3h. rh.', ...eKnow, eEnd, 'A3h. G#3h.', 'F#3h. E3h.', 'E3w.'];
// Difícil: a melodia nos tempos fortes, com arpejos, passagens cromáticas e o verso 3 uma oitava acima.
const hard = ['rw.', 'rh. rq E4e D4s C#4s B3s G#3s A3s B3s',
  'C#4q~ C#4s B3s C#4e. B3s A3e~ A3q E3s A3s C#4e. E4s F#4e', 'E4e. F#4s E4e B3q. rs E4s D4s C#4s B3s G#3s B3e G#3e E3e',
  'A3q~ A3s G#3s A3e. G#3s F#3e~ F#3q G#3s A3s C#4e. A3s D4e', 'C#4q. re G#3s B3s C#4s E4s G#4e. F#4s E4e E4s C#4s B3s G#3s A3s A#3s',
  'B3q. F#4e. G#4s E4e F#4q~ F#4s E4s D4s E4s F#4s A4s G#4s F#4s', 'G#4q~ G#4s F#4s E4e. D4s C#4e E4q. rs C#4s E4s F#4s A#4s C#5s',
  'F#4e. G#4s F#4e E4e. F#4s E4e D4q C#4s D4s C#4e. B3s C#4e', 'D4q. D4s F4s A4s D5s C5s A4s G#4e. B4s E4e D4s B3s G#3s E3s G#3s B3s',
  'C#4e A3s C#4s E4e C#4e. B3s A3e~ A3e A3s B3s C#4s D4s E4s A4s G#4s E4s F#4e~', 'F#4s E4s D4s E4s B3e~ B3q. re E4s G#4s B4s G#4s E4e. D4s B3e',
  'A3e F#3s A3s C#4e A3e. G#3s F#3e~ F#3s G#3s A3s C#4s F#4s E4s C#4e. A3s D4e', 'C#4q~ C#4s G#3s C#4s E4s G#4s B4s G#4s E4s C#4q. rq.',
  'B3s C#4s D4s F#4s A4s G#4s F#4e. G#4s E4e F#4q~ F#4s G#4s A4s B4s A4s G#4s F#4s A4s', 'G#4e. B4s G#4e E4s F#4s E4s D4s C#4e E4q~ E4s C#4s F#4s A#4s C#5s E5s C#5s A#4s',
  'F#4e D5s C#5s B4e B4s A4s F#4s D4s B3s A3s G#3e. B3s E4e D4s C#4s B3e. A3s~', 'A3q~ A3s E4s A4e. G#4s E4e C#4s E4s G4s A4s C#5s E5s G4s E4s C#4s A3s G3s A3s',
  'F#3e. A3s D4e F#4s E4s D4s A3s F#3s A3s D4e. E4s F#4e A4e. G#4s F#4e~', 'F#4q E4e E4s F#4s E4s C#4s B3s A3s C#4q. rs E4s A4s C#5s B4s A4s',
  'C#4s D4s F#4s A4s D5e B4e. A4s F#4e G#4q~ G#4s F#4s E4s G#4s B4s D5s C#5s B4s', 'C#5q. B4s A4s G#4s E4s C#4s B3s A3q. re C#4s D4s E4s F#4s',
  'G#4e. B4s G#4e E4s F#4s E4s D4s C#4e E4q. rs G#4s B4s C#5s E5s C#5s', 'E5e. C#5s A#4e F#4s G4s F#4s E4s C#4e E4q. rs C#4s F#4s A#4s C#5s E5s',
  'F#5e. E5s D5e E5e. D5s B4e D5e. C#5s B4e C#5s B4s A4s F#4s D4s C#4s', 'D4s F4s A4s D5s F5s D5s A4q. G#4s B4s D5s E5s D5s B4s G#4e. F#4s E4e',
  'C#5q~ C#5s B4s C#5e. B4s A4e~ A4q G#4s A4s C#5e. E5s F#5e~', 'F#5s E5s D5s E5s B4e~ B4q. rs E5s D5s B4s G#4s E4s B4e G#4e E4e',
  'A4q~ A4s G#4s A4e. G#4s F#4e~ F#4s G#4s A4s C#5s B4s A4s A4e. C#5s D5e~', 'D5e C#5s B4s C#5e C#5q. rs G#4s E4s C#4s G#3s C#4s E4s C#4s B3s G#3s A3s A#3s',
  'B3s D4s F#4s A4s B4s D5s F#5e. E5s D5e F#5q~ F#5s E5s D5s C#5s B4s A4s F#4s A4s', 'G#4e. B4s E5e C#5s B4s G#4s E4s C#4e E4q~ E4s F#4s A#4s C#5s E5s C#5s A#4s F#4s',
  'F#4e D5s C#5s B4e A4s F#4s D4s C#4s B3s A3s G#3s B3s D4s E4s G#4s B4s D5e. C#5s B4e', 'A4q. rs E4s C#4s A3s E3s A3s C#4q. rq.',
  'B3q. F#4e. G#4s E4e F#4q~ F#4s A4s B4s A4s F#4s E4s D4s F#4s', 'G#4q~ G#4s B4s G#4s F#4s E4s D4s C#4e E4q. re C#4s E4s F#4s A#4s',
  'F#4e. D4s B3e D4s C#4s B3s A3s F#3s A3s G#3q. B3e. C#4s B3e', 'A3q. A3s C#4s E4s A4s C#5s E5s G#4q. E4s C#4s B3s G#3s B3s C#4s',
  'F#4e. E4s D4e B3s D4s F#4s A4s B4s D5s E5q. D5s B4s G#4s E4s D4s B3s', 'A3s C#4s E4s A4s C#5s E5s A4h.~ A4q.'];
const alto = (b) => b.replace(/[A-G]#?\d/g, (p) => transpose(p, 7, 11).replace('Fb', 'E').replace(/Cb(\d)/, (_, o) => `B${o - 1}`));
const root = 'E:/Sax/minhas-partituras/', dir = `${root}the-end-of-the-world/`;
const media = JSON.parse(fs.readFileSync(`${dir}${fs.existsSync(`${dir}media.json`) ? 'media' : 'sax-alto'}.json`));
media.mode = 'maior';
const save = (f, d) => fs.writeFileSync(dir + f, JSON.stringify(d, null, 1) + '\n');
save('media.json', media);
save('facil.json', { ...media, measures: easy.map(alto) });
save('dificil.json', { ...media, measures: hard.map(alto) });
fs.rmSync(`${dir}sax-alto.json`, { force: true });          // virou media.json
const list = JSON.parse(fs.readFileSync(`${root}lista.json`));
const s = list.find((x) => x.id === 'the-end-of-the-world');
const piano = s.parts.find((p) => p.id === 'piano');
const level = (id, name) => ({ id, name, group: 'Solo', sound: 'sax', shift: -9, level: true, notes: `the-end-of-the-world/${id}.json` });
s.parts = [level('facil', 'Fácil'), { ...level('media', 'Média'), first: true }, level('dificil', 'Difícil'), piano];
fs.writeFileSync(`${root}lista.json`, JSON.stringify(list, null, 1) + '\n');
for (const id of ['facil', 'media', 'dificil']) { const a = arrange(JSON.parse(fs.readFileSync(`${dir}${id}.json`))); console.log(id, a.items.at(-1).bar + 1, 'compassos', a.items.filter((i) => i.pitch && !i.tied).length, 'notas'); }
