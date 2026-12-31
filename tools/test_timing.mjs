// O juiz do Tocar no tempo, com músicas pequenas e horas escolhidas.
import { Judge, summary, KINDS } from '../src/music/timing.ts';

let bad = 0;
const check = (fine, text) => { if (!fine) { bad++; console.log('FALHA', text); } };
// uma nota a cada 500 ms, duas por compasso
const tune = (midis, step = 500) => midis.map((midi, i) => ({ i, bar: i >> 1, start: i * step, end: (i + 1) * step, midi, lap: 0 }));
// plays: [midi, começo, fim]
function judge(notes, plays, { end = Infinity } = {}) {
  const j = new Judge();
  j.add(notes);
  const events = plays.flatMap(([midi, from, to], k) => [[from, midi], ...(to != null && plays[k + 1]?.[1] !== to ? [[to, null]] : [])]);
  for (const [at, midi] of events) if (midi == null) j.stop(at); else j.play(midi, at);
  j.advance(end);
  return j;
}
const kinds = (j) => j.notes.map((n) => n.kind).join(' ');
const SCALE = [60, 62, 64, 65];
const played = (shift, midis = SCALE) => midis.map((m, i) => [m, i * 500 + shift, i * 500 + shift + 450]);

check(kinds(judge(tune(SCALE), played(0))) === 'on on on on', 'tudo certo');
check(kinds(judge(tune(SCALE), played(80))) === 'on on on on', '80 ms ainda é no tempo');
check(kinds(judge(tune(SCALE), played(150))) === 'behind behind behind behind', 'atrasado');
check(kinds(judge(tune(SCALE), played(-150))) === 'early early early early', 'adiantado');
check(kinds(judge(tune(SCALE), [])) === 'missed missed missed missed', 'calado');
check(kinds(judge(tune(SCALE), [...played(0).slice(0, 1), [61, 500, 950], ...played(0).slice(2)])) === 'on wrong on on', 'nota trocada');
check(kinds(judge(tune(SCALE), [...played(0).slice(0, 1), [61, 480, 540], [62, 540, 950], ...played(0).slice(2)])) === 'on on on on', 'um esbarrão de 60 ms não conta');
check(kinds(judge(tune(SCALE), [...played(0).slice(0, 1), [61, 500, 700], [62, 700, 950], ...played(0).slice(2)])) === 'on behind on on', 'errou e consertou: atrasada');
check(kinds(judge(tune([60, 60, 62]), [[60, 0, 1000], [62, 1000, 1400]])) === 'on joined on', 'repetida sem língua');
check(kinds(judge(tune([60, 60, 62]), [[60, 0, 480], [60, 500, 960], [62, 1000, 1400]])) === 'on on on', 'repetida com língua');
check(kinds(judge(tune([60, 62, 60, 62], 170), [[60, 0, 170], [62, 170, 340], [60, 340, 510], [62, 510, 680]])) === 'on on on on', 'semicolcheias rápidas');
check(kinds(judge(tune(SCALE), played(0).slice(0, 2), { end: 1100 })) === 'on on  ', 'o que não chegou não é julgado');

const octave = judge(tune(SCALE), played(0).map(([m, ...at]) => [m + 12, ...at])).results();
check(octave.wrong === 4 && octave.octave === 4, 'oitava errada');
const waiting = new Judge();
waiting.add(tune(SCALE));
check(waiting.expected(-2000) === null && waiting.expected(-100) === 60 && waiting.expected(200) === 60, 'o que espera agora');
waiting.play(60, 0);
check(waiting.expected(230) === 62 && waiting.expected(100) === null, 'tocada, espera a próxima');

const long = Array.from({ length: 12 }, (_, i) => SCALE[i % 4]);
check(judge(tune(long), played(140, long)).results().delay === 140, 'atraso sempre igual é do aparelho');
check(judge(tune(long), played(20, long)).results().delay === 0, 'pouco atraso não se desconta');
check(judge(tune(long), long.map((m, i) => [m, i * 500 + (i % 2 ? 160 : -20), i * 500 + 440])).results().delay === 0, 'atraso irregular é da pessoa');
const { worst } = judge(tune(long), played(0, long).filter((_, i) => ![5, 6, 7].includes(i))).results();
check(worst?.from === 2 && worst.to === 3 && worst.errors === 3, `pior trecho ${JSON.stringify(worst)}`);
check(judge(tune(long), played(0, long)).results().worst === null, 'sem erro não há pior trecho');

// num trecho repetido cada volta tem a sua conta
const laps = new Judge();
laps.add(tune([60, 62]));
laps.add(tune([60, 62]).map((n) => ({ ...n, start: n.start + 1000, end: n.end + 1000, lap: 1 })));
laps.play(60, 0); laps.play(62, 500); laps.play(60, 1000);
laps.advance(Infinity);
check(laps.results(0).on === 2 && laps.results(1).on === 1 && laps.results(1).missed === 1, 'conta por volta');

const nothing = summary([]);
check(nothing.total === 0 && nothing.share === 0 && KINDS.every((k) => nothing[k] === 0), 'vazio');
console.log(bad ? `${bad} falha(s)` : 'tempo: tudo certo');
process.exit(bad ? 1 : 0);
