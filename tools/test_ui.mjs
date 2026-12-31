// Os componentes de src/ui num navegador de teste: o que aparece, o que fica apertado e o que cada clique avisa.
// uso: node tools/test_ui.mjs
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { createServer } from 'vite';

const window = new Window();
Object.assign(globalThis, { window, document: window.document });
const vite = await createServer({ configFile: false, root: new URL('..', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), server: { middlewareMode: true, ws: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] }, oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } } });
try {
  const ui = async (name) => vite.ssrLoadModule(`/src/ui/${name}`);
  const { renderInto } = await ui('render-into.ts');
  const { Choices } = await ui('choices.tsx');
  const { Shelf } = await ui('shelf.tsx');
  const { Ranges } = await ui('range.tsx');
  const { Stepper } = await ui('stepper.tsx');
  const { Checks } = await ui('checks.tsx');
  document.body.innerHTML = '<div id="a"><button data-view="x">do HTML</button></div><div id="b"></div><div id="c"></div><div id="d"></div><div id="e"></div>';
  const $ = (id) => document.getElementById(id), all = (id, q) => [...$(id).querySelectorAll(q)];
  const pressed = (id) => all(id, 'button').filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);

  // só um apertado; o clique avisa o id do jeito que veio, número ou texto vazio
  let got = [];
  const choices = (chosen) => renderInto('a', Choices, { mark: 'view', chosen, onPick: (id) => { got.push(id); choices(id); }, options: [{ id: 0, label: 'Zero' }, { id: '', label: 'Vazio' }, { id: 2, drawing: '<svg></svg>', spoken: 'Dois' }] });
  choices(0);
  assert.equal(all('a', 'button').length, 3, 'o que estava no HTML dá lugar ao componente');
  assert.deepEqual(pressed('a'), ['Zero']);
  const second = all('a', 'button')[1];
  second.click();
  assert.deepEqual([got, pressed('a')], [[''], ['Vazio']]);
  assert.equal(all('a', 'button')[1], second, 'o botão é o mesmo depois de redesenhar: o foco fica');
  assert.ok(all('a', 'button')[2].querySelector('svg') && all('a', 'button')[2].getAttribute('aria-label') === 'Dois');

  // estante: grupo vazio some, e sem nada aparece o recado
  got = [];
  const shelf = (groups) => renderInto('b', Shelf, { groups, chosen: '2', onPick: (id) => got.push(id), empty: 'Nada ainda' });
  shelf([{ name: 'Cheio', items: [{ id: '1', title: 'Um', about: 'detalhe' }, { id: '2', title: 'Dois' }] }, { name: 'Vazio', items: [] }]);
  assert.deepEqual([all('b', 'h2').map((h) => h.textContent), all('b', 'small').length, pressed('b')], [['Cheio'], 1, ['Dois']]);
  all('b', 'button')[0].click();
  assert.deepEqual(got, ['1']);
  shelf([]);
  assert.equal($('b').textContent, 'Nada ainda');

  // deslizante: arrastar e voltar ao valor de antes tem de mexer também no controle
  let value = 5;
  const range = () => renderInto('c', Ranges, { list: [{ label: 'Volume', min: 0, max: 10, step: 1, value, words: `${value}%`, onSlide: (v) => { value = v; range(); } }] });
  range();
  const input = $('c').querySelector('input');
  input.value = '8'; input.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.deepEqual([value, $('c').querySelector('output').textContent], [8, '8%']);
  value = 5; range();
  assert.equal(input.value, '5');

  // menos e mais param nos limites
  got = [];
  renderInto('d', Stepper, { id: 'toms', label: 'Tons', value: 3, min: 1, max: 3, onStep: (by) => got.push(by) });
  const [less, more] = all('d', 'button');
  assert.deepEqual([less.disabled, more.disabled], [false, true]);
  less.click();
  assert.deepEqual(got, [-1]);

  got = [];
  renderInto('e', Checks, { onChange: (...a) => got.push(a), list: [{ id: 'x', label: 'Flauta', on: true }, { id: 'y', label: 'Trompa', on: false, disabled: true }] });
  const [x, y] = all('e', 'input');
  assert.deepEqual([x.checked, y.checked, y.disabled], [true, false, true]);
  x.checked = false; x.dispatchEvent(new window.Event('change', { bubbles: true }));
  assert.deepEqual(got, [['x', false]]);
  console.log('componentes: escolhas, estante, deslizante, menos e mais, caixas de marcar');
} finally { await vite.close(); await window.happyDOM.close(); }
