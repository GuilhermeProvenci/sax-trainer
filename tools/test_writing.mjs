// node tools/test_writing.mjs — criar e editar partitura: escrever notas, compassos,
// dinâmica, copiar qualquer música do site e ler ABC.
import { rebar, figures, writeNote, addBar, removeBar, setDynamic, dynamicAt, toData, emptyBar } from '../src/music/writing.ts';
import { parseABC, keyOf, unroll } from '../src/music/abc.ts';
import { newPart, compose, partOf, undo, canUndo } from '../src/score/sheet-parts.ts';
import { SONGS } from '../src/music/songs.ts';
import { inTone } from '../src/music/tone.ts';

let bad = 0;
const same = (a, b, text) => { if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log('FALHA', text, JSON.stringify(a), 'esperado', JSON.stringify(b)); } };
const make = (data, instrument = 'alto') => {
  const s = { id: 'x', kind: 'made', title: 't', items: [], sheets: [] };
  s.sheets.push({ ...newPart(s, instrument), data: { meter: '4/4', bpm: 100, keys: { 1: 0 }, doubts: [], ...data } });
  return compose(s);
};
const bars = (s) => partOf(s).data.measures;

same([figures(2.5), figures(1.5), figures(6), figures(1 / 3)], [['h', 'e'], ['q.'], ['w.'], []], 'figuras');
let s = make({ measures: [emptyBar('4/4')] });
let r = writeNote(s, 0, 'C5', 1);
r = writeNote(s, r.index, 'D5', 0.5);
same([bars(s), r.index], [['C5q D5e rh re'], 2], 'escreve por cima das pausas');
r = writeNote(s, r.index, 'E5', 3);
same(bars(s), ['C5q D5e E5h~ E5e~', 'E5e rh. re'], 'passa ligada para um compasso novo');
same(s.items.reduce((sum, i) => sum + i.beats, 0), 8, 'conta fechada');
writeNote(s, 0, null, 1);
same(bars(s)[0], 'rq D5e E5h~ E5e~', 'pausa por cima da nota');
undo(s);
same(bars(s)[0], 'C5q D5e E5h~ E5e~', 'desfaz');
r = addBar(s, 0);
same([bars(s)[1], s.items[r.index].bar], ['rw', 1], 'compasso novo depois deste');
removeBar(s, r.index);
same(bars(s).length, 2, 'tira o compasso');
setDynamic(s, 0, 'p'); setDynamic(s, 0, '<'); setDynamic(s, 2, 'f');
same([partOf(s).data.dynamics, dynamicAt(s, 0)], [{ 1: 'p@0 <@0 f@1.5' }, ['p', '<']], 'dinâmica');
addBar(s, 0); removeBar(s, 0);
same(partOf(s).data.dynamics, {}, 'a dinâmica vai embora com o compasso');
if (!canUndo(s)) { bad++; console.log('FALHA sem desfazer'); }
// parte de violino: a pessoa escreve a nota do sax, fica guardada a do violino
s = make({ measures: ['A4w'] }, 'do');
same(s.items[0].pitch, 'F#5', 'violino para alto');
writeNote(s, 0, 'F#5', 4);
same(bars(s)[0], 'A4w', 'e de volta');
// 6/8 no meio
s = make({ measures: ['C5w', 'rh.'], meters: { 2: '6/8' } });
writeNote(s, 1, 'D5', 4);
same([bars(s), s.changes], [['C5w', 'D5h.~', 'D5q rh'], { 1: { meter: '6/8' } }], 'o compasso muda no meio');

for (const song of SONGS) for (const n of [0, 2]) {
  const from = inTone(song, n);
  const copy = make(toData(from));
  const look = (x) => x.items.map((i) => [i.pitch, i.beats, i.bar, i.tied]);
  same(look(copy), look(from), `cópia de ${song.title}, ${n}`);
  same([copy.meter, copy.key, copy.changes ?? {}], [from.meter ?? '4/4', from.key, from.changes ?? {}], `tom e compasso de ${song.title}`);
}

const four = { meter: '4/4', keys: { 1: 1 }, measures: ['G4q A4q B4h', 'C5w', 'rw'] };
same(rebar(four, '3/4').measures, ['G4q A4q B4q~', 'B4q C5h~', 'C5h rq', 'rh.'], 'de 4/4 para 3/4');
same(rebar(rebar(four, '3/4'), '4/4').measures, ['G4q A4q B4h', 'C5w', 'rw', 'rw'], 'e de volta');

same(['Gmajor', 'Edorian', 'Bminor', 'Amixolydian', 'Bb', 'F#m'].map(keyOf), [1, 2, 2, 2, -2, 3], 'tons do ABC');
same(parseABC('X:1\nT:Teste\nM:6/8\nK:Edor\nE|:"Em"G2A B>cd|{g}F3- F2(3ABc|1 [EG]6:|2 z6|]').measures, ['E4e', 'G4q A4e B4e. C#5s D5e', 'F#4q.~ F#4q A4s3 B4s3 C#5s3'.replace(/s3/g, 'e3'), 'G4h.', 'G4q A4e B4e. C#5s D5e', 'F#4q.~ F#4q A4e3 B4e3 C#5e3', 'rh.'], 'ABC');
same(parseABC("^c c =c C, c'|c2", { key: 0 }).measures, ['C#5e C#5e C5e C4e C6e'.replace('C4e', 'C3e'), 'C5q'], 'acidentes e oitavas');
same(unroll([{ start: true }, { end: true }, { start: true }, { ending: 1, end: true }, { ending: 2 }]), [0, 1, 0, 1, 2, 3, 2, 4], 'ritornelos');
console.log(`escrita: ${bad} falha(s)`);
process.exit(bad ? 1 : 0);
