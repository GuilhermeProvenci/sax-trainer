// node tools/test_arrangement.mjs — caminho dos ritornelos, transposição para o sax
// alto, linha do tempo das vozes, batidas do metrônomo e, se existir, a pasta
// minhas-partituras inteira (todas as partes com o mesmo tamanho e com digitação).
import fs from 'node:fs';
import { roadmap, arrange, ensemble, transpose, forAlto, timeline, pulse, tempoMap } from '../src/arrangement.js';
import { noteFor } from '../src/practice.js';
import { pitchToMidi } from '../src/notes.js';
import { SONGS } from '../src/songs.js';

let bad = 0;
const check = (ok, text) => { if (!ok) { bad++; console.log('FALHA', text); } };
const same = (a, b, text) => check(JSON.stringify(a) === JSON.stringify(b), `${text}: ${JSON.stringify(a)}`);

same(roadmap('1-3 2 5'), [1, 2, 3, 2, 5], 'caminho');
same(transpose('C4', 5, 9), 'A4', 'Dó sobe uma sexta');
same(transpose('F#5', -3, -5), 'C#5', 'tenor para alto');
same(transpose('Bb2', 5, 9), 'G3', 'trombone para alto');

const small = arrange({ meter: '4/4', bpm: 100, keys: { 1: 0 }, measures: ['C5w', 'D5h E5h~', 'E5h rh'], order: '1-3 2 1', first: { 2: 'rw' } });
same(small.items.map((i) => i.pitch), ['C5', null, 'E5', null, 'D5', 'E5', 'C5'], 'primeira passagem diferente');
check(!small.items.at(-1).tied, 'ligadura desfeita pela repetição');
same(timeline(small.items, 0).map((n) => n.start), [0, 8, 12, 14, 16], 'começo de cada nota');
same(timeline(arrange({ meter: '4/4', bpm: 1, keys: {}, measures: ['C5w~', 'C5h rh'] }).items, 0), [{ start: 0, beats: 6, midi: 72 }], 'ligadura soma');

const comp = ensemble({ measures: ['C4+F4q >re D4h~ & bq he he b+ch', 'D4q rh.'], order: '1-2 1' }, -12);
same(comp.filter((n) => n.midi).map((n) => [n.start, n.beats, n.midi]), [[0, 1, 48], [0, 1, 53], [1.5, 3, 50], [8, 1, 48], [8, 1, 53], [9.5, 2, 50]], 'acordes e ligadura do acompanhamento');
same(comp.filter((n) => n.hit).slice(0, 5).map((n) => n.hit + n.start), ['b0', 'h1', 'h1.5', 'b2', 'c2'], 'batidas');

for (const song of SONGS) {
  const { bars, clicks } = pulse(song);
  const total = song.items.reduce((sum, i) => sum + i.beats, 0);
  check(clicks.every((c, i) => c.start < total && (!i || c.start > clicks[i - 1].start)), `${song.title}: batidas fora de ordem`);
  check(bars.every((b) => b.length > 0), `${song.title}: compasso vazio`);
}

const SOUNDS = JSON.parse(fs.readFileSync(new URL('../assets/som/banda/notas.json', import.meta.url))).notas;
const FOLDER = new URL('../../minhas-partituras/', import.meta.url);
let parts = 0;
if (fs.existsSync(new URL('lista.json', FOLDER))) {
  for (const { title, parts: list = [] } of JSON.parse(fs.readFileSync(new URL('lista.json', FOLDER)))) {
    const sizes = new Set();
    for (const part of list) {
      parts++;
      const data = JSON.parse(fs.readFileSync(new URL(part.notes, FOLDER)));
      const [top, bottom] = data.meter.split('/').map(Number);
      const full = (top * 4) / bottom;
      if (part.band) {
        // todo compasso (e toda voz dele) fecha a conta; toda batida e toda altura têm gravação perto
        const bank = Object.keys(SOUNDS[part.sound]);
        data.measures.forEach((bar, i) => bar.split(' & ').forEach((layer) => {
          const [total] = [ensemble({ measures: [`${layer} zq`] }, 0).at(-1).start];
          check(total === full, `${title}, ${part.name}, compasso ${i + 1}: ${total} tempos`);
        }));
        const notes = ensemble(data, part.shift);
        check(notes.every((n) => bank.some((k) => (n.hit ? k[0] === n.hit : Math.abs(k - n.midi) <= 4))), `${title}, ${part.name}: som sem gravação perto`);
        sizes.add(roadmap(data.order).length * full);
        continue;
      }
      const song = arrange(data);
      if (data.fill) {
        const played = arrange({ ...data, measures: data.measures.map((bar, i) => data.fill[i + 1] ?? bar) });
        sizes.add(Math.round(played.items.reduce((sum, i) => sum + i.beats, 0) * 1e6) / 1e6);
      }
      const mine = forAlto(song, part.shift);
      // escrita à mão, sem página para comparar: cada compasso tem de fechar a conta
      if (!part.files) pulse(song).bars.forEach((b, i) => check(b.length === b.full, `${title}, ${part.name}, compasso ${i + 1}: ${b.length} tempos`));
      sizes.add(Math.round(song.items.reduce((sum, i) => sum + i.beats, 0) * 1e6) / 1e6);
      check(mine.items.every((i) => !i.pitch || noteFor(i.pitch)), `${title}, ${part.name}: nota sem digitação`);
      check(song.items.every((i, k) => !i.pitch || (pitchToMidi(i.pitch) + part.shift - pitchToMidi(mine.items[k].pitch) + 9) % 12 === 0), `${title}, ${part.name}: altura trocada`);
      check((part.files ?? []).every((f) => fs.existsSync(new URL(f, FOLDER))), `${title}, ${part.name}: falta página`);
    }
    check(sizes.size <= 1, `${title}: partes de tamanhos diferentes`);
  }
}
// andamento que muda no meio: 2 tempos a 60, 2 a 120, contados em semínimas de 120
{
  const warp = tempoMap({ bpm: 120, tempos: [[0, 60], [2, 120]] });
  check([[0, 0], [1, 2], [2, 4], [4, 6]].every(([at, clock]) => Math.abs(warp(at) - clock) < 1e-9), 'relógio errado na mudança de andamento');
  check(tempoMap({ bpm: 90 })(3) === 3, 'sem mudança o relógio é o escrito');
  for (const song of SONGS.filter((s) => s.tempos)) {
    const clock = tempoMap(song);
    const total = song.items.reduce((sum, i) => sum + i.beats, 0);
    for (let at = 0.25; at <= total; at += 0.25) check(clock(at) > clock(at - 0.25), `${song.title}: relógio parado em ${at}`);
  }
}
console.log(`arranjo: ${parts} partes da pasta, ${bad} falha(s)`);
process.exit(bad ? 1 : 0);
