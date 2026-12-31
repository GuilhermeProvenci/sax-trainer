// A tela da Bateria: escrever, tocar e o marcador, que anda também nas pausas e nos compassos vazios.
// uso: node tools/test_drum_screen.mjs
import assert from 'node:assert/strict';
import { openPage, wait } from './fake-page.mjs';

const { $, all, button, load, close } = await openPage();
// um quadro por vez, quando o teste pede
let frames = [];
globalThis.requestAnimationFrame = (run) => frames.push(run);
globalThis.cancelAnimationFrame = () => { frames = []; };
const frame = () => { const now = frames; frames = []; for (const run of now) run(performance.now()); };
let code = 0;
try {
  const { renderInto } = await load('tools/render-into.ts');
  await load('src/app/main.ts');          // a mesma ordem de módulos do site
  const { DrumScreen } = await load('src/screens/DrumScreen.tsx');
  const { createDrumDesk } = await load('src/drums/drum-desk.ts');
  renderInto('app', DrumScreen, {});

  let at = null;
  const hits = [], kit = {
    letters: new Set('bchsr'), ready: async () => true, hit: (p) => hits.push(p), playPattern() { at = 0; }, stopPattern() { at = null; }, update() {}, setTempo() {}, position: () => at, timeAt: () => at,
  };
  const items = Array.from({ length: 12 }, (_, i) => ({ midi: 64, beats: 1, bar: i >> 2 }));
  const songs = [{ id: 'vazio', title: 'Com compasso vazio', bpm: 100, meter: '4/4', items, voices: [{ id: 'd', name: 'Bateria', sound: 'bateria', notes: [{ hit: 'b', start: 0, beats: 1, loud: 1 }, { hit: 'c', start: 8, beats: 1, loud: 1 }] }] }];
  const desk = createDrumDesk({ kit, songs: () => songs, mixOf: () => ({}), pickedOf: () => [], onLink() {} });
  desk.enter();
  assert.equal($('drums-play').textContent, 'Tocar');

  // o marcador anda em toda a música, com ou sem batida
  button('#drum-list', 'Com compasso vazio').click();
  $('drums-play').click();
  for (let i = 0; i < 50 && at == null; i++) await wait(10);
  assert.equal($('drums-play').textContent, 'Pausar');
  const spot = () => { const [cursor] = all('#drum-sheet-score .drum-cursor').filter((r) => !r.hasAttribute('hidden')); return cursor && `${cursor.closest('svg').dataset.row}:${Math.round(cursor.getAttribute('x'))}`; };
  const seen = new Set();
  for (at = 0; at < 12; at++) { frame(); seen.add(spot()); }
  assert.equal(seen.size, 12, 'doze tempos, doze lugares');
  $('drums-play').click(); await wait(5);
  assert.equal($('drums-play').textContent, 'Tocar');

  // escrever: a peça entra no cursor, desfaz e refaz
  $('drums-new').click(); await wait(5);
  assert.equal($('drums-copy').textContent, 'Duplicar');
  assert.equal($('drum-undo').disabled, true);
  const heads = () => $('drum-sheet-score').innerHTML.length, blank = heads();
  all('#drums-pads button').find((b) => b.dataset.piece === 'c').click(); await wait(5);
  assert.deepEqual(hits, ['c']);
  assert.ok(heads() > blank, 'a nota apareceu na pauta');
  $('drum-undo').click(); await wait(5);
  assert.equal(heads(), blank);
  $('drum-redo').click(); await wait(5);
  assert.ok(heads() > blank);
  $('drum-add').click(); await wait(5);
  assert.ok(button('#drum-list', '5 compassos'), 'a estante conta o compasso novo');
  $('drums-delete').click(); await wait(5);
  assert.ok(!button('#drum-list', 'Minha bateria'));
  console.log('bateria: marcador nas pausas, escrita, desfazer e estante certos');
} catch (error) { console.error(error); code = 1; }
await close();
process.exit(code);
