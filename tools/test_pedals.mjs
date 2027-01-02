// Pedais da guitarra: catálogo, valores guardados, combinações prontas e a cadeia de áudio que liga e desliga.
// uso: node tools/test_pedals.mjs
import assert from 'node:assert/strict';
import { PEDALS, PEDAL_ORDER, PEDAL_PRESETS, buildPedalboard, factoryPedals, loadPedalboard, pedalPreset, pedalWords } from '../src/audio/guitar-pedals.ts';

// fábrica: todos na ordem, nenhum ligado, cada botão no valor de fábrica
const base = factoryPedals();
assert.deepEqual(base.order, PEDAL_ORDER);
assert.deepEqual(base.on, []);
assert.equal(base.params.overdrive.drive, 12);
assert.equal(base.params.delay.time, 0.36);

// o que vem do navegador não é confiado: ids conhecidos, sem repetição, valores dentro dos limites
const dirty = loadPedalboard({
  order: ['delay', 'nao-existe', 'delay', 'eq3'],
  on: ['delay', 'fantasma', 'delay', 'fuzz'],
  params: { delay: { time: 99, feedback: -3, mix: 'alto', extra: 1 }, overdrive: { drive: 500 }, eq3: null },
});
assert.deepEqual(dirty.order.slice(0, 4), ['delay', 'eq3', 'compressor', 'overdrive']);
assert.equal(dirty.order.length, PEDAL_ORDER.length);
assert.deepEqual(new Set(dirty.order), new Set(PEDAL_ORDER), 'todos os pedais aparecem uma vez');
assert.deepEqual(dirty.on, ['delay', 'fuzz']);
assert.equal(dirty.params.delay.time, 2, 'tempo limitado ao máximo');
assert.equal(dirty.params.delay.feedback, 0, 'repetição limitada ao mínimo');
assert.equal(dirty.params.delay.mix, 0.25, 'texto inválido fica no valor de fábrica');
assert.equal(dirty.params.overdrive.drive, 48, 'ganho limitado ao máximo');
assert.equal(dirty.params.eq3.low, 0, 'pedal com lixo fica de fábrica');
assert.equal('extra' in dirty.params.delay, false);
assert.deepEqual(loadPedalboard('lixo'), base);
assert.deepEqual(loadPedalboard({ on: 'overdrive' }), base);
assert.deepEqual(loadPedalboard(null), base);

// como a pessoa lê cada botão
assert.equal(pedalWords(PEDALS.overdrive.params.drive, 12), '12 dB');
assert.equal(pedalWords(PEDALS.delay.params.time, 0.36), '360 ms');
assert.equal(pedalWords(PEDALS.delay.params.feedback, 0.35), '35%');
assert.equal(pedalWords(PEDALS.compressor.params.attack, 0.01), '10 ms');
assert.equal(pedalWords(PEDALS.wah.params.q, 6), '6.0');

// combinações prontas mexem nos pedais certos e deixam a ordem deles na frente
const metal = pedalPreset('metal');
assert.deepEqual([...metal.on].sort(), ['compressor', 'delay', 'eq3', 'overdrive', 'reverb'].sort());
assert.deepEqual(metal.order.slice(0, 5), metal.on);
assert.ok(metal.params.delay.mix > 0, 'o metal tem um resto de delay');
assert.deepEqual([...pedalPreset('clean').on].sort(), ['chorus', 'compressor', 'eq3', 'reverb'].sort());
assert.equal(pedalPreset('nada'), null);
assert.ok(PEDAL_PRESETS.some((p) => p.id === 'metal' && /Bat Country/.test(p.name)));
for (const { id } of PEDAL_PRESETS) assert.ok(pedalPreset(id), `combinação ${id} existe`);

// cadeia de áudio de mentira: guarda as ligações e os parâmetros de cada nó
function fakeCtx() {
  const nodes = [];
  const param = (value = 0) => ({ value });
  const make = (kind, extra = {}) => {
    const node = { kind, edges: [], ...extra };
    node.connect = (to) => { node.edges.push(to); return to; };
    node.disconnect = (to) => { if (to) node.edges = node.edges.filter((e) => e !== to); else node.edges = []; };
    node.start = () => { node.started = true; };
    node.stop = () => { node.stopped = true; };
    node.wave = new Float32Array(0);
    if (kind === 'shaper') Object.defineProperty(node, 'curve', { set(v) { node.wave = v; }, get() { return node.wave; } });
    nodes.push(node);
    return node;
  };
  return {
    nodes,
    ctx: {
      createGain: () => make('gain', { gain: param(1) }),
      createWaveShaper: () => make('shaper', { oversample: 'none' }),
      createBiquadFilter: () => make('filter', { type: 'allpass', frequency: param(350), Q: param(1), gain: param(0) }),
      createDynamicsCompressor: () => make('comp', { threshold: param(-24), ratio: param(12), attack: param(0.003), release: param(0.25) }),
      createDelay: () => make('delay', { delayTime: param(0) }),
      createOscillator: () => make('osc', { type: 'sine', frequency: param(440) }),
      createConvolver: () => make('convolver', { buffer: null }),
      createBuffer: () => ({ duration: 0, length: 44100 }),
    },
  };
}
const reaches = (from, to) => { const seen = new Set(); const walk = (n) => { if (n === to) return true; if (seen.has(n)) return false; seen.add(n); return n.edges.some(walk); }; return walk(from); };

{
  const { ctx, nodes } = fakeCtx(), board = buildPedalboard(ctx, factoryPedals());
  assert.ok(reaches(board.input, board.output), 'sem pedais, o som passa direto');
  assert.equal(board.input.edges.length, 1);
  assert.equal(board.input.edges[0], board.output);

  const state = factoryPedals();
  state.on = ['overdrive'];
  board.update(state);
  const shaper = nodes.find((n) => n.kind === 'shaper');
  assert.ok(shaper && shaper.wave.length === 2049, 'overdrive ligado criou o modelador');
  assert.ok(board.input.edges.length === 1 && reaches(board.input.edges[0], shaper), 'o som entra no overdrive');
  assert.ok(reaches(shaper, board.output), 'e sai dele para a saída');

  // mexer num botão atualiza o mesmo pedal, sem criar outro
  const before = nodes.length;
  state.params.overdrive = { ...state.params.overdrive, drive: 24 };
  board.update(state);
  assert.equal(nodes.length, before, 'ajustar ganho não refaz a cadeia');
  assert.equal(nodes.filter((n) => n.kind === 'shaper').length, 1);

  // segundo pedal entra depois; a ordem muda as ligações
  state.on = ['overdrive', 'delay'];
  board.update(state);
  const delay = nodes.find((n) => n.kind === 'delay');
  assert.ok(delay && delay.delayTime.value === 0.36, 'delay entrou com o tempo de fábrica');
  assert.ok(reaches(board.input.edges[0], shaper) && reaches(shaper, delay), 'primeiro o overdrive, depois o delay');
  state.order = ['delay', 'overdrive', ...PEDAL_ORDER.filter((id) => !['delay', 'overdrive'].includes(id))];
  state.params.delay = { ...state.params.delay, time: 0.5 };
  board.update(state);
  assert.equal(delay.delayTime.value, 0.5, 'ajustar o delay muda o nó existente');
  assert.ok(board.input.edges[0].edges.includes(delay), 'agora o delay vem antes');
  assert.equal(nodes.filter((n) => n.kind === 'delay').length, 1, 'o delay não foi recriado');

  // desligar um tira o pedal da frente e mantém o outro
  state.on = ['delay'];
  board.update(state);
  assert.ok(board.input.edges[0].edges.includes(delay), 'só o delay ficou na frente');
  assert.equal(reaches(board.input, shaper), false, 'o overdrive saiu do caminho');
  board.dispose();
  assert.equal(board.input.edges.length, 0, 'descartar solta as ligações');

  // chorus: o LFO começa ao ligar e para ao desligar (ou descartar)
  const chorus = buildPedalboard(ctx, { ...factoryPedals(), on: ['chorus'] });
  const lfo = nodes.find((n) => n.kind === 'osc');
  assert.ok(lfo?.started, 'o chorus ligou o LFO');
  chorus.dispose();
  assert.ok(lfo.stopped, 'descartar o chorus para o LFO');
  const one = buildPedalboard(ctx, { ...factoryPedals(), on: ['chorus'] });
  one.update(factoryPedals());
  const oscs = nodes.filter((n) => n.kind === 'osc');
  assert.ok(oscs.at(-1).stopped, 'desligar o chorus para o LFO');
  one.dispose();
}
console.log('pedais: catálogo, valores guardados, combinações e cadeia de áudio');
