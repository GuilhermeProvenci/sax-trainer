// node tools/test_parts.mjs — partituras de PDF com várias partes: instrumentos,
// páginas achadas pelo texto, transposição, vozes, correções e as guardadas antigas.
import { INSTRUMENTS, guessInstrument, findPart, adopt, newPart, compose, correct, voicesOf, pagesKey } from '../src/score/sheet-parts.ts';

let bad = 0;
const same = (a, b, text) => { if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log('FALHA', text, JSON.stringify(a), 'esperado', JSON.stringify(b)); } };

for (const [text, want] of [['1st Eb Alto Saxophone', 'alto'], ['Alto Sax 2', 'alto'], ['Saxofone Alto', 'alto'], ['Tenor Saxophone I', 'tenor'], ['Baritone Sax', 'baritono'], ['Bb Trumpet 1', 'trompete'],
  ['Bass Trombone', 'trombone'], ['Bass Clarinet', 'clarinete'], ['Electric Bass', 'baixo'], ['Contrabaixo', 'baixo'], ['French Horn in F', 'trompa'], ['Guitar', 'guitarra'], ['Flauta', 'flauta'], ['Score', null], ['Tuba', 'tuba'], ['Alto', null], ['Violin I', 'do']]) same(guessInstrument(text), want, text);
same(findPart(['Score', '', 'Alto Sax 1', 'Alto Sax 1 2', 'Alto Sax 2', 'Tenor Sax']), { pages: [2, 3], instrument: 'alto' }, 'alto 1');
same(findPart(['1st Alto Sax', '', '2nd Alto Sax']), { pages: [0, 1], instrument: 'alto' }, 'página sem nome segue a parte');
same(findPart(['', '']), null, 'digitalizado');
same(new Set(INSTRUMENTS.map((i) => i.id)).size, INSTRUMENTS.length, 'ids repetidos');

const data = (measures, more) => ({ meter: '4/4', bpm: 100, keys: { 1: 0 }, measures, doubts: [], ...more });
const s = { id: 'x', kind: 'sheet', title: 't', items: [], sheets: [] };
s.sheets.push(newPart(s, 'alto', 2));
compose(s);
same([s.items.length, s.auto, s.sheet, s.voices.length], [0, false, 'x', 0], 'antes de ler');
s.sheets[0].data = data(['F5q F5q G5q F5q~', 'F5h F5h', 'C5w'], { order: '1-2 1-3' });
compose(s);
same(s.items.map((i) => i.pitch).join(' '), 'F5 F5 G5 F5 F5 F5 F5 F5 G5 F5 F5 F5 C5', 'com repetição');
correct(s, 1, 'F#5');
same(s.sheets[0].data.measures, ['F5q F#5q G5q F#5q~', 'F#5h F5h', 'C5w'], 'conserta o resto do compasso e a ligadura');
same(s.items.map((i) => i.pitch).join(' '), 'F5 F#5 G5 F#5 F#5 F5 F5 F#5 G5 F#5 F#5 F5 C5', 'e a repetição');
correct(s, 7, 'F5');
same(s.sheets[0].data.measures[0], 'F5q F5q G5q F5q~', 'desfaz pela repetição');

s.sheets.push(newPart(s, 'trompete', 1), newPart({ sheets: [...s.sheets, { id: '2', instrument: 'trompete' }] }, 'trompete', 1));
same(s.sheets.map((p) => [p.id, p.name, pagesKey(s, p)]), [['1', 'Sax alto', 'x'], ['2', 'Trompete em Si♭', 'x:2'], ['3', 'Trompete em Si♭ (2)', 'x:3']], 'nomes e chaves');
s.sheets[1].data = data(['Bb4w', 'C5w', 'D5w'], { order: '1-2 1-3' });
s.part = '2';
compose(s);
same([s.items[0].pitch, s.items[1].pitch, s.voices.length, s.parts.length], ['F5', 'G5', 2, 3], 'trompete escrito para o alto');
same(s.voices[1].notes[0], { start: 0, beats: 4, midi: 68 }, 'e soa na altura dele');
correct(s, 0, 'F#5');
same(s.sheets[1].data.measures[0], 'B4w', 'corrigir na parte transposta mexe no que está impresso');

const old = adopt({ id: 'y', kind: 'sheet', pages: 2, edited: true, reader: 3, bpm: 90, meter: '3/4', items: [{ pitch: 'A4', beats: 3, bar: 0 }], doubts: [], numbers: [1] }, 3);
compose(old);
same([old.items.length, old.meter, old.bpm, old.auto, old.sheets[0].reader, 'edited' in old], [1, '3/4', 90, true, 3, false], 'guardada e corrigida antes: fica como estava');
same(voicesOf(old), [], 'uma parte só, sem banda');
same(adopt({ id: 'z', kind: 'sheet', pages: 1, items: [] }, 3).sheets[0].reader, undefined, 'a não corrigida é lida de novo');
console.log(`partes: ${bad} falha(s)`);
process.exit(bad ? 1 : 0);
