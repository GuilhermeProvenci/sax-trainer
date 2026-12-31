// O site inteiro numa página de mentira, sem 3D: abrir cada tela e fazer o principal em cada uma.
// uso: node tools/test_app.mjs
import assert from 'node:assert/strict';
import { openPage, until, wait } from './fake-page.mjs';

const { window, $, all, button, pressed, text, load, close } = await openPage('<div id="root"></div>');
const { error, warn } = console, wrong = [];
console.error = (...all) => { const said = all.map((a) => a?.stack ?? a).join(' '); if (!/WebGL|3D/i.test(said)) wrong.push(said.slice(0, 600)); };
console.warn = () => {};
process.on('unhandledRejection', (e) => wrong.push(String(e?.stack ?? e).slice(0, 600)));
const key = (code) => { for (const type of ['keydown', 'keyup']) document.body.dispatchEvent(new window.KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true })); };
const put = (id, value) => { const el = $(id), of = { SELECT: window.HTMLSelectElement, INPUT: window.HTMLInputElement }[el.tagName]; Object.getOwnPropertyDescriptor(of.prototype, 'value').set.call(el, value); for (const type of ['input', 'change']) el.dispatchEvent(new window.Event(type, { bubbles: true })); };
const mode = async (name) => { all('#modes button').find((b) => b.dataset.mode === name).click(); await wait(20); };
let code = 0;
try {
  await load('src/main.tsx');
  await wait(50);
  assert.deepEqual(pressed('#modes'), ['Explorar']);
  assert.ok(all('#score .note').length > 25, 'a pauta com todas as notas');

  await mode('practice');
  $('practice-start').click(); await wait(20);
  assert.equal($('run').hidden, false);
  assert.match(text('run-count'), /1/);
  button('#run', 'Parar').click(); await wait(20);
  assert.equal($('run').hidden, true);

  await mode('songs');
  assert.ok(all('#song-list button').length > 20);
  button('#song-list', 'Greensleeves').click(); await wait(20);
  assert.equal(text('note-name'), 'Greensleeves');
  put('tempo', '80'); await wait(20);
  assert.equal(text('tempo-value'), '80%');
  $('song-listen').click();
  await until(() => text('song-listen') === 'Pausar', 'começar a ouvir');
  // pausa de verdade: para no ponto, com a nota na tela, e continua dali
  const { state } = await load('src/app/state.ts'), { studio } = await load('src/audio/audio.ts');
  const spot = () => state.songClock(studio().ctx.currentTime);
  await until(() => state.songClock && spot() > 1.7, 'passar da primeira nota');
  const stoodAt = spot(), name = text('note-name');
  $('song-listen').click(); await wait(300);
  assert.equal(text('song-listen'), 'Continuar');
  assert.equal(state.listening, false);
  assert.ok(Math.abs(state.held.spot - stoodAt) < 0.15, 'guarda o ponto exato');
  assert.equal(text('note-name'), name, 'a nota continua na tela');
  assert.ok(state.shown?.size, 'e os dedos também');
  $('song-listen').click(); await until(() => state.songClock, 'continuar');
  assert.ok(Math.abs(spot() - stoodAt) < 0.4, `segue de onde parou (${stoodAt.toFixed(2)} -> ${spot().toFixed(2)})`);
  await wait(300); assert.equal(text('song-listen'), 'Pausar');
  $('song-listen').click(); await wait(20);
  all('#score .note')[0].dispatchEvent(new window.MouseEvent('click', { bubbles: true })); await wait(20);
  // outra nota escolhida: a pausa não vale mais
  $('score-expand').click(); await wait(30);
  assert.equal($('score-bar').hidden, false);
  $('bar-loop').click(); await wait(20);
  assert.equal(text('bar-loop'), 'Cancelar');
  $('bar-loop').click(); await wait(20);
  assert.equal(text('bar-loop'), 'Repetir trecho', 'cancelar cancela mesmo');
  key('Escape'); await wait(30);

  await mode('write');
  all('#shelf-start button')[0].click(); await wait(20);
  assert.equal($('add').hidden, false);
  $('new-title').value = 'Teste';
  all('#add-new .primary')[0].click(); await wait(50);
  assert.equal($('add').hidden, true);
  assert.deepEqual(pressed('#shelf-list'), ['Teste8 compassos, 4/4']);
  for (const letter of ['C', 'E', 'G']) { key(`Key${letter}`); await wait(10); }
  assert.equal($('desk-undo').disabled, false);
  $('bar-add').click(); await wait(20);
  assert.deepEqual(pressed('#shelf-list'), ['Teste9 compassos, 4/4']);
  $('desk-undo').click(); await wait(20);
  assert.deepEqual(pressed('#shelf-list'), ['Teste8 compassos, 4/4']);
  $('desk-listed').click(); await wait(20);
  await mode('songs');
  assert.ok(button('#song-list', 'Teste'), 'guardada, aparece em Músicas');

  await mode('mechanisms');
  all('#mech-list button')[2].click(); await wait(30);
  assert.equal($('piece').hidden, false);
  const piece = text('piece-name');
  $('piece-next').click(); await wait(30);
  assert.notEqual(text('piece-name'), piece);
  $('piece-close').click(); await wait(20);
  assert.equal($('piece').hidden, true);

  await mode('tuner');
  assert.equal(text('tuner-a'), '440 Hz');
  $('tuner-a-more').click(); await wait(20);
  assert.equal(text('tuner-a'), '441 Hz');
  assert.equal(all('#tuner-map button').length, 33);
  all('#tuner-map button')[4].click(); await wait(20);
  assert.equal($('tuner-free').hidden, false);

  await mode('drums'); await wait(50);
  assert.ok(all('#drum-list button').length >= 4);
  await mode('guitar'); await wait(50);
  assert.ok(all('#guitar-list button').length > 5);

  await mode('explore');
  $('settings-open').click(); await wait(20);
  assert.equal($('settings').hidden, false);
  put('names', 'letters'); await wait(30);
  put('volume', '40'); await wait(20);
  assert.equal(text('volume-value'), '40%');
  $('settings-close').click(); await wait(20);
  assert.equal($('settings').hidden, true);
  assert.equal(JSON.parse(localStorage.getItem('sax-trainer.settings.v1')).names, 'letters', 'fica guardado');

  assert.deepEqual(wrong, [], 'nenhum erro no console');
  console.log('site inteiro: as oito telas e os ajustes respondem');
} catch (e) { error(e, wrong.join('\n')); code = 1; }
await close();
process.exit(code);
