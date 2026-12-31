// node tools/test_selection.mjs
import { compose, undo, redo, canRedo } from '../src/score/sheet-parts.ts';
import { rangeOf, barRange, about, copy, paste, clear, duplicate, removeBars, move, backwards, mirror } from '../src/music/selection.ts';
import { ideas, KINDS } from '../src/music/ideas.ts';
import { pitchToMidi } from '../src/core/notes.ts';
import { beatsIn } from '../src/music/writing.ts';
let bad = 0;
const same = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log(what, '\n  veio ', JSON.stringify(got), '\n  era  ', JSON.stringify(want)); } };
const make = (measures, more = {}, shift = -9) => compose({ id: 'x', kind: 'made', title: 'x', items: [], sheets: [{ id: '1', instrument: 'alto', name: 'Sax alto', group: 'Saxofones', sound: 'sax', shift, edited: true, data: { meter: '4/4', bpm: 100, keys: { 1: 1 }, meters: {}, marks: {}, dynamics: {}, doubts: [], measures, ...more } }] });
const bars = (s) => s.sheets[0].data.measures;
const TUNE = ['G4q A4q B4h', 'C5q B4q A4h~', 'A4h G4h', 'rw', 'rw'];

let s = make([...TUNE], { dynamics: { 1: 'p@0 f@2' } });
same(rangeOf(s, 5, 4), { a: 4, b: 6 }, 'a marca não corta a ligadura');
same(about(s, barRange(s, 0, 1)), { from: 0, to: 1, whole: true, notes: 6 }, 'dois compassos');
let clip = copy(s, barRange(s, 0));
same(paste(s, s.items.findIndex((i) => i.bar === 3), clip).error, undefined, 'colar');
same(bars(s)[3], 'G4q A4q B4h', 'colado');
same(s.sheets[0].data.dynamics, { 1: 'p@0 f@2', 4: 'p@0 f@2' }, 'a dinâmica vem junto');
undo(s); same([bars(s)[3], canRedo(s)], ['rw', true], 'desfazer'); redo(s); same(bars(s)[3], 'G4q A4q B4h', 'refazer');
s = make([...TUNE]);
clip = copy(s, { a: 1, b: 2 });                 // Lá, Si: três tempos, no segundo tempo do 4
same(paste(s, s.items.findIndex((i) => i.bar === 3), { ...clip, list: [{ pitch: null, beats: 2 }, ...clip.list] }), { a: 8, b: 11 }, 'atravessa a barra');
same(bars(s).slice(3), ['rh A4q B4q~', 'B4q rh.'], 'atravessa a barra, ligado');
s = make([...TUNE], { dynamics: { 1: 'mf@0', 3: 'p@0' }, keys: { 1: 1, 3: 2 } });
same(duplicate(s, barRange(s, 0, 1)), { a: 6, b: 11 }, 'repetir compassos');
same([bars(s).length, bars(s)[2], bars(s)[3], bars(s)[4], s.sheets[0].data.dynamics, s.sheets[0].data.keys], [7, TUNE[0], 'C5q B4q A4h', TUNE[2], { 1: 'mf@0', 3: 'mf@0', 5: 'p@0' }, { 1: 1, 5: 2 }], 'repetidos no lugar');
removeBars(s, barRange(s, 2, 3)); same([bars(s)[2], bars(s).length, s.sheets[0].data.keys], [TUNE[2], 5, { 1: 1, 3: 2 }], 'tirar os dois');
s = make(['G4w']); same([removeBars(s, barRange(s, 0)).error, bars(s)], [undefined, ['rw']], 'tirar todos deixa um vazio');
s = make([...TUNE]); clear(s, { a: 1, b: 1 }); same(bars(s)[0], 'G4q rq B4h', 'apagar vira pausa');
s = make([...TUNE]); move(s, barRange(s, 0), { steps: 2 }); same(bars(s)[0], 'B4q C5q D5h', 'uma terça na escala');
move(s, barRange(s, 0), { steps: 7 }); same(bars(s)[0], 'B5q C6q D6h', 'uma oitava');
same(move(s, barRange(s, 0), { steps: 7 }).error, 'Alguma nota sairia da extensão do sax.', 'fora da extensão'); same(bars(s)[0], 'B5q C6q D6h', 'não mexeu');
s = make([...TUNE]); move(s, barRange(s, 0), { semitones: 1 }); same(bars(s)[0], 'G#4q A#4q C5h', 'meio tom');
s = make([...TUNE], { keys: { 1: -2 } }); move(s, barRange(s, 0), { semitones: -1 }); same(bars(s)[0], 'Gb4q Ab4q Bb4h', 'meio tom, com bemóis');
s = make(['C5q D5q E5h', 'rw'], { keys: { 1: 0 } }, 0); const seen = s.items[0].pitch; move(s, barRange(s, 0), { steps: 1 }); same([bars(s)[0], seen], ['D5q E5q F5h', 'A5'], 'parte em dó: guarda em dó');
s = make([...TUNE]); backwards(s, barRange(s, 0)); same(bars(s)[0], 'B4h A4q G4q', 'de trás para a frente');
s = make([...TUNE]); mirror(s, barRange(s, 0)); same(bars(s)[0], 'G4q F#4q E4h', 'espelho');
s = make(['A4e3 B4e3 C5e3 G4h.', 'rw']); paste(s, 4, copy(s, { a: 0, b: 2 })); same(bars(s)[1], 'A4e3 B4e3 C5e3 rh.', 'tercina inteira');

// ---- gerador
const HOME = new Set([7, 9, 11, 0, 2, 4, 6]);                      // sol maior
let made = 0; let strong = 0; let onStrong = 0; let slow = 0; let leaps = 0; let moves = 0;
const dens = {};
for (const [measures, extra] of [[TUNE, {}], [['rw', 'rw', 'rw'], {}], [['G4q. A4e B4q.', 'D5q. C5e B4q.', 'rh.', 'rh.'].map((b) => b.replace('rh.', 'rh. ').trim()), { meter: '6/8' }], [['G4q B4q D5q', 'E5h D5q', 'C5q B4e A4e G4q', 'rh.'], { meter: '3/4' }]]) {
  for (const [kind] of KINDS) for (let seed = 1; seed <= 12; seed++) for (const many of [1, 2]) {
    const t = make([...measures], extra);
    const full = beatsIn(extra.meter ?? '4/4');
    const at = t.items.findIndex((i) => i.bar === t.items.at(-1).bar - 1);
    const began = performance.now();
    const { list } = ideas(t, at, { bars: many, kind, seed });
    slow = Math.max(slow, performance.now() - began);
    if (list.length !== 3) { bad++; console.log('poucas ideias', kind, seed, list.length, measures); }
    if (new Set(list.map((l) => JSON.stringify(l))).size !== list.length) { bad++; console.log('ideias iguais', kind, seed); }
    for (const one of list) {
      made++;
      const beats = one.reduce((sum, x) => sum + x.beats, 0);
      if (Math.abs(beats - full * many) > 1e-3) { bad++; console.log('não fecha', kind, seed, beats, full * many); }
      for (const x of one) if (x.pitch) { const m = pitchToMidi(x.pitch); if (!HOME.has(m % 12) || m < 58 || m > 90) { bad++; console.log('nota estranha', x.pitch, kind); } }
      const first = one.find((x) => x.pitch); if (first) { strong++; if ([7, 11, 2].includes(pitchToMidi(first.pitch) % 12)) onStrong++; }
      const line = one.filter((x) => x.pitch).map((x) => pitchToMidi(x.pitch)); line.forEach((m, i) => { if (i) { moves++; if (Math.abs(m - line[i - 1]) > 7) leaps++; } });
      if (kind === 'end' && pitchToMidi(one.findLast((x) => x.pitch).pitch) % 12 !== 7) { bad++; console.log('não termina na tônica'); }
      if (measures === TUNE) (dens[kind] ??= []).push(one.filter((x) => x.pitch && !x.tie).length / many);
      const u = make([...measures], extra); const r = paste(u, at, { list: one }); if (r.error) { bad++; console.log('não coube', r.error); }
    }
  }
}
const mean = (l) => +(l.reduce((a, b) => a + b, 0) / l.length).toFixed(2);
if (mean(dens.busy) <= mean(dens.calm) * 1.4) { bad++; console.log('movimentado e calmo parecidos'); }
console.log(`ideias: ${made}; notas por compasso ${JSON.stringify(Object.fromEntries(Object.entries(dens).map(([k, l]) => [k, mean(l)])))}; saltos grandes ${(100 * leaps / moves).toFixed(1)}%; mais lenta ${slow.toFixed(0)} ms`);
console.log(`trechos: ${bad} falha(s)`);
process.exit(bad ? 1 : 0);
