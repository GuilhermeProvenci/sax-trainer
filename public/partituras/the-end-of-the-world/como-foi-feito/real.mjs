import fs from 'node:fs';
const { transpose, arrange, forAlto } = await import('file:///E:/Sax/sax-trainer/src/arrangement.js');
const dir = 'E:/Sax/minhas-partituras/the-end-of-the-world/', root = 'E:/Sax/minhas-partituras/';
const know = 'B3q. F#4e. G#4t F#4t E4e F#4q.~ F#4e E4e F#4e';
const src = ['rw.', 'rw.',
  'C#4q.~ C#4e C#4e B3e A3q.~ A3e C#4e F#4e', 'E4q B3e~ B3q.~ B3q. rq.', 'A3q.~ A3e A3e G#3e F#3q. A3q D4e', 'C#4h. rq. re G#3e A3e',
  know, 'G#4q.~ G#4e E4e C#4e E4q.~ E4q C#4e', 'F#4q. E4q. D4q C#4e~ C#4e B3e C#4e', 'D4h. rq. re G#3e B3e',
  'C#4q.~ C#4e D4s C#4s B3e A3q.~ A3e C#4e F#4e~', 'F#4e E4s C#4s B3e~ B3q.~ B3q. rq.', 'A3q.~ A3e A3e G#3e F#3q. A3s B3s C#4e D4e', 'C#4h. rq. re G#3e A3e',
  know, 'G#4q.~ G#4e E4e D4s C#4s E4q.~ E4q C#4e', 'F#4q D4e B3q A3e G#3q. B3q.~', 'B3e A3q~ A3q. rq. rq A3e',
  'F#3q F#3e A3q A3e D4q D4e F#4q F#4e~', 'F#4q E4e~ E4e C#4q~ C#4q. rq C#4e~', 'C#4e D4s C#4s D4e~ D4q D4e E4q.~ E4e C#4e E4e', 'C#4h. rq. re C#4e E4e',
  'G#4q. E4q C#4e E4q. re C#4e E4e~', 'E4q G#4e~ G#4e F#4s E4s C#4e E4q. rq C#4e', 'F#4e A4s G#4s F#4e E4q. D4q C#4e B3q C#4e', 'D4h. re E4e D4e B3e G#3e B3e',
  'C#4q.~ C#4e D4s C#4s B3e A3q.~ A3e C#4e F#4e~', 'F#4e E4s C#4s B3e~ B3q.~ B3q. rq.', 'A3q.~ A3e A3e G#3e F#3q.~ F#3e A3e D4e~', 'D4q. C#4q. rq. re G#3e A3e',
  know, 'G#4q.~ G#4e E4e C#4e E4q.~ E4q C#4e', 'F#4q D4e B3q A3e~ A3e G#3q~ G#3e B3q', 'A3h. rq. re G#3e A3e',
  'B3q. F#4q E4e F#4q.~ F#4s G#4s A4e F#4e', 'G#4q.~ G#4s B4s G#4s E4s C#4e E4q.~ E4q C#4e', 'F#4q D4e B3q A3e G#3q. B3q.', 'A3h. G#3h.', 'F#3h. E3h.', 'E3w.'];
const dynamics = {
  3: 'p@0 <@4.5', 4: 'mp@0 >@1.5', 5: 'p@0', 7: '<@1.5', 8: 'mf@0 >@3', 9: 'mp@0 >@3', 10: 'p@0 <@4.5',
  11: 'mp@0 <@4.5', 12: 'mf@0 >@1.5', 13: 'mp@0', 15: '<@1.5', 16: 'f@0 >@3', 17: 'mf@0 >@1.5', 18: 'p@0',
  19: 'mp@0 <@3', 20: 'mf@0', 21: 'mf@0 <@3', 22: 'f@0 >@0.5', 23: 'mf@0', 24: '<@1', 25: 'f@0', 26: 'f@0 >@1',
  27: 'p@0', 28: '>@1.5', 29: 'pp@0', 30: 'pp@0 <@4.5', 31: 'p@0 <@1.5', 32: 'mf@0 >@3', 33: 'mp@0 >@3', 34: 'p@0 <@4.5',
  35: 'mf@0 <@1.5', 36: 'ff@0 >@3', 37: 'mf@0 >@1.5', 38: 'p@0 >@3', 39: 'pp@0' };
const alto = (b) => b.replace(/[A-G]#?\d/g, (p) => transpose(p, 7, 11));
const media = JSON.parse(fs.readFileSync(dir + 'media.json'));
if (!fs.existsSync(dir + 'custom.json')) fs.renameSync(dir + 'dificil.json', dir + 'custom.json');
fs.writeFileSync(dir + 'dificil.json', JSON.stringify({ ...media, dynamics, measures: src.map(alto) }, null, 1) + '\n');
const list = JSON.parse(fs.readFileSync(root + 'lista.json'));
const s = list.find((x) => x.id === 'the-end-of-the-world');
const hard = s.parts.find((p) => p.id === 'dificil');
if (!s.parts.some((p) => p.id === 'custom')) s.parts.splice(s.parts.indexOf(hard) + 1, 0, { ...hard, id: 'custom', name: 'Custom', notes: 'the-end-of-the-world/custom.json' });
fs.writeFileSync(root + 'lista.json', JSON.stringify(list, null, 1) + '\n');
// quanto dela é a melodia da Média: mesma nota atacada no mesmo instante
const hits = (f) => { let t = 0; const o = []; for (const i of arrange(JSON.parse(fs.readFileSync(dir + f))).items) { if (i.pitch && !i.tied) o.push(`${t}:${i.pitch}`); t += i.beats; } return o; };
const base = hits('media.json');
for (const f of ['dificil.json', 'custom.json']) { const h = new Set(hits(f)); console.log(f, h.size, 'notas;', Math.round(base.filter((x) => h.has(x)).length / base.length * 100) + '% das notas da Média no mesmo lugar'); }
