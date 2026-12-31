// Os componentes de src/ui num navegador de teste: o que aparece, o que fica apertado e o que cada clique avisa.
// uso: node tools/test_ui.mjs
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { createServer } from 'vite';

const window = new Window();
Object.assign(globalThis, { window, document: window.document });
const vite = await createServer({ configFile: false, root: new URL('..', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), server: { middlewareMode: true, ws: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] }, oxc: { jsx: { runtime: 'automatic', importSource: 'react' } } });
try {
  const ui = async (name) => vite.ssrLoadModule(`/src/ui/${name}`);
  const { renderInto } = await vite.ssrLoadModule('/tools/render-into.ts');
  const { Choices } = await ui('choices.tsx');
  const { Shelf } = await ui('shelf.tsx');
  const { Ranges } = await ui('range.tsx');
  const { Stepper } = await ui('stepper.tsx');
  const { Checks } = await ui('checks.tsx');
  document.body.innerHTML = '<div id="a"><button data-view="x">do HTML</button></div><div id="b"></div><div id="c"></div><div id="d"></div><div id="e"></div>';
  // como a pessoa digita: o React só percebe o valor posto por baixo dele
  const type = (input, value) => { Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, value); input.dispatchEvent(new window.Event('input', { bubbles: true })); };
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
  type(input, '8');
  assert.deepEqual([value, $('c').querySelector('output').textContent], [8, '8%']);
  value = 5; range();
  assert.equal(input.value, '5');

  // mais de um apertado: cada botão diz se está
  renderInto('a', Choices, { onPick: () => {}, options: [{ id: 1, label: 'Um', on: true }, { id: 2, label: 'Dois', on: false }, { id: 3, label: 'Três', on: true }] });
  assert.deepEqual(pressed('a'), ['Um', 'Três']);

  // banda: a parte da pessoa fica fora da lista, o naipe fica no meio-termo e avisa todas as vozes dele
  const { BandList } = await vite.ssrLoadModule('/src/audio/band-views.tsx');
  got = [];
  const voices = [{ id: 'alto', name: 'Sax alto', group: 'Saxofones' }, { id: 'g1', name: 'Guitarra 1', group: 'Base' }, { id: 'g2', name: 'Guitarra 2', group: 'Base', made: true }];
  renderInto('b', BandList, { voices, part: 'alto', own: true, who: {}, picked: new Set(['g1']), mix: { g1: 0.5 }, onOwn: (on) => got.push(on), onPick: (ids, on) => got.push([ids, on]), onMix: (id, times) => got.push([id, times]) });
  const [mine, section, first] = all('b', 'input[type=checkbox]'), [volume] = all('b', 'input[type=range]');
  assert.deepEqual([all('b', '.voices .voice').length, section.indeterminate, first.checked, volume.value], [2, true, true, '50']);
  mine.click(); first.click();
  type(volume, '150');
  assert.deepEqual(got, [false, [['g1'], false], ['g1', 1.5]]);
  assert.match($('b').textContent, /o que guitarra 2 toca foi inventado/);

  // páginas do PDF: a miniatura só vem quando a página aparece, uma vez, e troca com o arquivo
  const { PdfPages } = await vite.ssrLoadModule('/src/score/score-views.tsx');
  const eyes = new Map(), tick = () => new Promise((done) => setTimeout(done, 30));
  globalThis.IntersectionObserver = class { constructor(seen) { this.seen = seen; } observe(el) { eyes.set(el, this); } disconnect() { this.seen = () => {}; } };
  got = [];
  const pages = (file, chosen) => renderInto('c', PdfPages, { file, count: 2, chosen: new Set(chosen), draw: async (i) => { got.push(i); return document.createElement('canvas'); }, onPick: () => {} });
  pages(1, [0]);
  for (let i = 0; i < 50 && eyes.size < 2; i++) await tick();
  assert.deepEqual([got, pressed('c')], [[], ['1']]);
  const [page] = all('c', 'button');
  eyes.get(page).seen([{ isIntersecting: true }]); await tick();
  pages(1, [0, 1]); await tick();
  assert.deepEqual([got, page.querySelectorAll('canvas').length, pressed('c')], [[0], 1, ['1', '2']], 'marcar uma página não apaga a miniatura');
  pages(2, []); await tick();
  assert.equal(all('c', 'canvas').length, 0, 'outro arquivo começa sem miniaturas');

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
  x.click();
  assert.deepEqual(got, [['x', false]]);
  console.log('componentes: escolhas, estante, deslizante, menos e mais, caixas de marcar');
} finally { await vite.close(); await window.happyDOM.close(); }
