// Timbres da bateria: toda gravação citada existe e nenhum efeito pode aumentar o volume.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { SLOTS, KNOBS, FX, PRESETS, GROUPS, makeKit, voiceOf, banksOf, driveCurve, driveMakeup, DRIVE_ROOM } from '../src/drums/drum-kit.ts';
import { COUNTS, SIZES, FINISHES, layoutOf, lettersOf, stageFor } from '../src/drums/drum-layout.ts';
import { PIECES } from '../src/drums/drum-score.ts';
import { STEPS, pieceAt, yOf } from '../src/drums/drum-staff.ts';
import { drumNotes, HAND } from '../src/music/grooves.ts';

const base = new URL('../assets/som/banda/', import.meta.url);
const { notas } = JSON.parse(readFileSync(new URL('notas.json', base), 'utf8'));
const takes = (bank, letter, layer = '') => Object.keys(notas[bank]).filter((n) => n.startsWith(letter + layer));

for (const slot of SLOTS) {
  for (const sound of Object.keys(slot.sounds)) {
    const kit = makeKit({ pieces: { [slot.id]: { sound } } });
    for (const letter of slot.letters) for (const foot of [null, 'L']) {
      const voice = voiceOf(kit, letter, foot);
      assert.ok(banksOf(kit).includes(voice.bank), `${slot.id}/${sound}: a pasta ${voice.bank} não seria carregada`);
      assert.ok(Number.isFinite(voice.semitones) && voice.level > 0, `${slot.id}/${sound}/${letter}`);
      for (const sample of [voice.sample, voice.soft]) {
        const found = takes(voice.bank, sample);
        assert.ok(found.length, `${slot.id}/${sound}: falta a gravação ${sample} em ${voice.bank}`);
        for (const name of found) assert.ok(existsSync(new URL(`${voice.bank}/${name}.flac`, base)), `${voice.bank}/${name}.flac não existe`);
      }
    }
  }
}
// toda gravação da pasta está na lista e toda da lista está na pasta
for (const bank of Object.keys(notas).filter((k) => k.startsWith('bateria'))) {
  assert.deepEqual(readdirSync(new URL(`${bank}/`, base)).map((f) => f.replace('.flac', '')).sort(), Object.keys(notas[bank]).sort(), bank);
}
assert.notEqual(voiceOf(PRESETS.duplo.kit, 'b', 'L').sample, voiceOf(PRESETS.duplo.kit, 'b', 'R').sample, 'cada pé tem o seu bumbo');

// bumbo, caixa e chimbal de rock têm uma gravação para cada força
for (const letter of 'bch') for (const layer of 'pnf') assert.ok(takes('bateria-rock', letter, layer).length > 1, `${letter}${layer}`);

for (const [id, { group, label, about, kit }] of Object.entries(PRESETS)) {
  assert.ok(GROUPS[group] && label && about, `${id}: falta categoria, nome ou descrição`);
  for (const slot of SLOTS) {
    const set = kit.pieces[slot.id];
    assert.ok(slot.sounds[set.sound], `${id}: ${slot.id} pede o som ${set.sound}, que não existe`);
    for (const { id: knob, min, max } of KNOBS) assert.ok(set[knob] >= min && set[knob] <= max, `${id}: ${slot.id}.${knob}`);
  }
  for (const { id: knob, min, max } of FX) assert.ok(kit.fx[knob] >= min && kit.fx[knob] <= max, `${id}: ${knob}`);
  for (const { id: count, min, max } of COUNTS) assert.ok(kit.stage[count] >= min && kit.stage[count] <= max, `${id}: ${count}`);
  assert.ok(SIZES[kit.stage.size] && FINISHES[kit.stage.finish], `${id}: tamanho ou acabamento`);
}
for (const group of Object.keys(GROUPS)) assert.ok(Object.values(PRESETS).some((p) => p.group === group), `categoria vazia: ${group}`);
assert.deepEqual(banksOf(PRESETS.pesado.kit), ['bateria', 'bateria-rock']);

// toda letra da notação tem lugar na pauta, som e mão (ou pé)
const all = new Set(PIECES.map((p) => p.piece));
for (const { piece } of PIECES) {
  assert.ok(voiceOf(makeKit(), piece), `${piece} sem som`);
  assert.ok('bf'.includes(piece) !== !!HAND[piece], `${piece}: mão ou pé`);
  assert.equal(pieceAt(yOf(STEPS[piece]), piece, all), piece, `clicar na linha de ${piece}`);
}
assert.equal(pieceAt(yOf(4), 'h'), 'g', 'sem o tom grave, a linha é do surdo');
// a montagem cresce até ter tudo que a música pede, e só isso
const grown = stageFor({ kicks: 1, toms: 1 }, new Set('bchtjyvs'), true);
assert.deepEqual([grown.kicks, grown.toms, grown.floors, grown.chinas, grown.splashes], [2, 3, 2, 1, 1]);
for (const letter of 'jyvs') assert.ok(lettersOf(layoutOf(grown)).has(letter), letter);
// condução com a mão: o chimbal escrito junto vai para o pé
assert.deepEqual(drumNotes([{ start: 0, beats: 1, hit: 'r' }, { start: 0, beats: 1, hit: 'h' }]).map((n) => [n.piece, n.side]).sort(), [['f', null], ['r', 'R']]);

// A saturação arredonda, não aumenta. (Uma versão com ganho de 37 vezes por batida deixou o
// rock 20 dB mais alto que os outros kits.)
for (const amount of [0.05, 0.3, 0.6, 1]) {
  const curve = driveCurve(amount);
  curve.forEach((y, i) => {
    const x = (i / (curve.length - 1)) * 2 - 1;
    assert.ok(Math.abs(y) <= Math.abs(x) / DRIVE_ROOM + 1e-6, `saturação ${amount} aumenta ${x}`);
    assert.ok(Math.abs(y) * driveMakeup(amount) <= 1, `saturação ${amount} passa do máximo`);
  });
}
console.log('timbres da bateria: ok');
