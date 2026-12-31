// node tools/test_edit.mjs — correções na partitura lida: cada ação, a conta do
// compasso, repetições, ligaduras, desfazer, e mil correções sorteadas sem quebrar nada.
import { compose, newPart, undo, canUndo, correct } from '../src/score/sheet-parts.ts';
import { edit, barState, nextDoubt, canEdit } from '../src/score/sheet-edit.ts';

let bad = 0;
const same = (a, b, text) => { if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log('FALHA', text, JSON.stringify(a), 'esperado', JSON.stringify(b)); } };
const make = (measures, more = {}, instrument = 'alto') => {
  const s = { id: 'x', kind: 'sheet', title: 't', items: [], sheets: [] };
  s.sheets.push(newPart(s, instrument, 1));
  s.sheets[0].data = { meter: '4/4', bpm: 100, keys: { 1: 0 }, measures, doubts: [], marks: {}, ...more };
  return compose(s);
};
const bars = (s) => s.sheets[0].data.measures;

let s = make(['F5q G5q A5q B5q', 'C5h D5h'], { keys: { 1: 1 } });
same(canEdit(s), true, 'dá para corrigir');
same(edit(s, 1, 'step', -1).index, 1, 'continua na mesma nota');
same(bars(s)[0], 'F5q F#5q A5q B5q', 'desce na armadura de um sustenido');
edit(s, 3, 'step', 1);
same(bars(s)[0], 'F5q F#5q A5q C6q', 'sobe virando a oitava');
edit(s, 3, 'value', 'e');
same([bars(s)[0], s.sheets[0].data.doubts, s.marks[0]], ['F5q F#5q A5q C6e', [1], 'conferir'], 'compasso que deixa de fechar fica marcado');
same(barState(s, 3), { number: 1, beats: 3.5, full: 4, doubt: true }, 'conta do compasso');
same(nextDoubt(s, 5), 0, 'próximo a conferir dá a volta');
edit(s, 2, 'dot');
same([bars(s)[0], s.sheets[0].data.doubts, s.marks[0]], ['F5q F#5q A5q. C6e', [], undefined], 'fechou: a marca some');
same(edit(s, 3, 'insert').index, 4, 'inserir escolhe a nova');
same(bars(s)[0], 'F5q F#5q A5q. C6e C6e', 'inserir');
edit(s, 4, 'rest');
same(bars(s)[0].split(' ').at(-1), 're', 'vira pausa');
edit(s, 4, 'rest');
same(bars(s)[0].split(' ').at(-1), 'C6e', 'volta como a vizinha');
same(edit(s, 0, 'tie').error?.length > 0, true, 'não liga notas diferentes');
edit(s, 3, 'tie');
same(s.items[4].tied, true, 'liga as iguais');
edit(s, 3, 'step', -1);
same(bars(s)[0], 'F5q F#5q A5q. B5e~ B5e', 'ligadas andam juntas');
same(edit(s, 4, 'remove').index, 3, 'apagar a última volta uma');
same(bars(s)[0], 'F5q F#5q A5q. B5e', 'apagar solta a ligadura');
edit(s, 4, 'remove'); edit(s, 4, 'remove');
same([bars(s)[1], s.items.at(-1).pitch], ['rw', null], 'apagar a única deixa a pausa inteira');
while (canUndo(s)) undo(s);
same(bars(s), ['F5q G5q A5q B5q', 'C5h D5h'], 'desfazer tudo');
same(s.sheets[0].data.doubts, [], 'e as marcas');

s = make(['A4q B4q C5h~', 'C5h D5h', 'E5w'], { order: '1-2 1-3' });
edit(s, 2, 'step', 1);
same(bars(s).slice(0, 2), ['A4q B4q D5h~', 'D5h D5h'], 'ligada por cima da barra');
same(s.items.filter((i) => i.pitch === 'D5').length, 6, 'nas duas passagens');
edit(s, 5, 'step', 2);
same(bars(s)[0].split(' ')[0], 'C5q', 'pela repetição mexe no impresso');

s = make(['Bb2w'], {}, 'trombone');
const before = s.items[0].pitch;
edit(s, 0, 'step', 1);
same([bars(s)[0], before[0] === s.items[0].pitch[0]], ['C3w', false], 'na clave do instrumento');

// sorteio
let seed = 7;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
s = make(['A4q B4q C5h~', 'C5h D5h', 'rw', 'E5e F5e G5q3 A5q3 B5q3 rq', 'A5q. re B5h'], { order: '1-2 1-5', places: [[[0, 1, 1], [0, 2, 1], [0, 3, 1]], [[0, 4, 1], [0, 5, 1]], [null], [[0, 1, 2], [0, 2, 2], [0, 3, 2], [0, 4, 2], [0, 5, 2], null], [[0, 6, 2], null, [0, 7, 2]]] });
const start = JSON.stringify(s.sheets[0].data);
for (let round = 0; round < 1000; round++) {
  const i = rnd(s.items.length);
  const [action, value] = [['step', rnd(5) - 2], ['value', 'whqest'[rnd(6)]], ['dot'], ['triplet'], ['tie'], ['rest'], ['insert'], ['remove']][rnd(8)];
  const was = JSON.stringify(s.sheets[0].data.measures);
  const done = edit(s, i, action, value);
  const { data } = s.sheets[0];
  if (done.error) { same(JSON.stringify(data.measures), was, 'erro não muda nada'); continue; }
  if (!s.items[done.index]) same(done.index, 'existe', `${action} ${i}`);
  data.measures.forEach((bar, n) => { if (bar.split(' ').length !== data.places[n].length) same(data.places[n].length, bar.split(' ').length, `lugares depois de ${action}, compasso ${n + 1}`); });
  if (bad > 5) break;
  if (rnd(3) === 0) { undo(s); if (JSON.stringify(s.sheets[0].data.measures) !== was) same(1, 0, `desfazer ${action}`); }
}
same(start.length > 0 && s.items.every((i) => !i.pitch || i.beats > 0), true, 'inteira depois do sorteio');
correct(s, s.items.findIndex((i) => i.pitch), s.items.find((i) => i.pitch).pitch);
console.log(`correções: ${bad} falha(s)`);
process.exit(bad ? 1 : 0);
