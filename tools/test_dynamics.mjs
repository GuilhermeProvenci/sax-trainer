// node tools/test_dynamics.mjs — dinâmica escrita: leitura, lugar na repetição, curva de
// força, crescendo dentro da nota, desenho na pauta e as partituras da pasta.
import fs from 'node:fs';
import { readDynamics, forceCurve, forceAt, swellOf, isHairpin } from '../src/music/dynamics.ts';
import { phrase, shape } from '../src/music/expression.ts';
import { arrange, timeline, pulse } from '../src/music/arrangement.ts';
import { inTone } from '../src/music/tone.ts';
import { melodyMarkup } from '../src/score/score.ts';

let bad = 0;
const check = (ok, text) => { if (!ok) { bad++; console.log('FALHA', text); } };
const throws = (fn) => { try { fn(); return false; } catch { return true; } };
check(throws(() => readDynamics('mff@0')) && throws(() => readDynamics('p')), 'dinâmica inválida tem de avisar');

const song = arrange({ meter: '4/4', bpm: 100, keys: { 1: 0 }, measures: ['C5w', 'D5h E5h', 'F5w'], order: '1-2 1-3', dynamics: { 1: 'p@0 <@0', 2: 'f@0', 3: 'pp@0' } });
check(JSON.stringify(song.dynamics.map((d) => [d.mark, d.bar, d.start])) === JSON.stringify([['p', 0, 0], ['<', 0, 0], ['f', 1, 4], ['p', 2, 8], ['<', 2, 8], ['f', 3, 12], ['pp', 4, 16]]), 'lugar no caminho tocado');
const curve = forceCurve(song.dynamics);
check(forceAt(curve, 0) < forceAt(curve, 2) && forceAt(curve, 2) < forceAt(curve, 4), 'crescendo sobe');
check(forceAt(curve, 8, true) > 2 * forceAt(curve, 8), 'piano súbito: quem chega ainda é forte');
check(swellOf(curve, 0, 4) && !swellOf(curve, 4, 2), 'só cresce por dentro a nota do crescendo');
const line = timeline(song.items);
const touched = phrase(line, pulse(song).bars, song.dynamics);
check(touched[0].force < touched[1].force && touched[0].swell.at(-1)[1] > 2, 'a força segue o escrito');
check(JSON.stringify(phrase(line, []).map((t) => t.force)) === JSON.stringify(shape(line, [])), 'sem dinâmica nada muda');
check(inTone(song, 3).dynamics === song.dynamics, 'mudar o tom não perde a dinâmica');
// sinal dentro de uma pausa comprida, que se desenha num símbolo só (M.I.A., 31/12/2026: quebrava, e a folha velha ficava na tela)
const quiet = arrange({ meter: '4/4', bpm: 100, keys: { 1: 0 }, measures: ['rw', 'rw', 'rw', 'C5w', 'rw', 'rw', 'rw', 'C5w'], dynamics: { 2: 'p@0', 3: '<@0', 4: 'f@0 >@2', 6: 'p@0', 7: '<@0', 8: 'f@0' } });
for (const lineWidth of [0, 300]) {
  let svg = ''; try { ({ svg } = melodyMarkup(quiet.items, { meter: '4/4', style: 'solfege', dynamics: quiet.dynamics, lineWidth })); } catch (error) { svg = `undefined ${error.message}`; }
  check(!/NaN|undefined/.test(svg) && (svg.match(/class="loudness"/g) ?? []).length === 2, `sinal dentro da pausa comprida, linha ${lineWidth}: ${svg.slice(0, 80)}`);
}
for (const lineWidth of [0, 300]) {
  const { svg, height } = melodyMarkup(song.items, { meter: '4/4', style: 'solfege', dynamics: song.dynamics, lineWidth });
  check((svg.match(/class="loudness"/g) ?? []).length === 5 && (svg.match(/class="hairpin"/g) ?? []).length >= 2 && !/NaN|undefined/.test(svg), `desenho, linha ${lineWidth}`);
  check(height > melodyMarkup(song.items, { meter: '4/4', style: 'solfege', lineWidth }).height, 'abre espaço embaixo da pauta');
}

let seen = 0;
const FOLDER = new URL('../../minhas-partituras/', import.meta.url);
const ORDER = ['pp', 'p', 'mp', 'mf', 'f', 'ff'];
if (fs.existsSync(new URL('lista.json', FOLDER))) for (const { title, parts = [] } of JSON.parse(fs.readFileSync(new URL('lista.json', FOLDER)))) for (const part of parts) {
  const data = JSON.parse(fs.readFileSync(new URL(part.notes, FOLDER)));
  if (!data.dynamics) continue;
  seen++;
  const whole = arrange(data), { dynamics } = whole;
  for (const lineWidth of [0, 1100]) check(!throws(() => melodyMarkup(whole.items, { ...whole, style: 'solfege', lineWidth })), `${title}, ${part.name}: a pauta não se desenha (linha ${lineWidth})`);
  let level = 'mf';
  dynamics.forEach((d, i) => {
    const where = `${title}, ${part.name}, compasso ${d.bar + 1}`;
    if (i) check(d.start >= dynamics[i - 1].start, `${where}: fora de ordem`);
    if (!isHairpin(d.mark)) { level = d.mark; return; }
    const next = dynamics[i + 1];
    check(next && !isHairpin(next.mark), `${where}: ${d.mark} sem nível no fim`);
    if (next) check(Math.sign(ORDER.indexOf(next.mark) - ORDER.indexOf(level)) === (d.mark === '<' ? 1 : -1), `${where}: ${d.mark} de ${level} para ${next.mark}`);
  });
}
console.log(`dinâmica: ${seen} parte(s) da pasta, ${bad} falha(s)`);
process.exit(bad ? 1 : 0);
