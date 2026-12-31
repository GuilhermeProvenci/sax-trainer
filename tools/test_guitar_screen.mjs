// A tela da guitarra: cada música uma vez na estante e a troca de guitarra com a música andando, sem parar.
// A cena 3D e as gravações são de mentira; a mesa, a folha e a banda são as do site.
// uso: node tools/test_guitar_screen.mjs
import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import { createServer } from 'vite';

const window = new Window({ url: 'http://localhost/' });
Object.assign(globalThis, { window, document: window.document, localStorage: window.localStorage, HTMLElement: window.HTMLElement });
globalThis.requestAnimationFrame = (run) => setTimeout(() => run(performance.now()), 10);
globalThis.cancelAnimationFrame = clearTimeout;
// som de mentira: o relógio anda, e cada nota marcada fica anotada
const param = () => new Proxy({ value: 0 }, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
const heard = [];
const node = () => { const own = {}; return new Proxy(own, { get: (t, k) => { if (k in t) return t[k]; if (k === 'connect') return (to) => to; if (k === 'start') return (at) => heard.push(at); if (['disconnect', 'stop', 'addEventListener', 'setPeriodicWave'].includes(k)) return () => {}; if (typeof k === 'symbol' || k === 'then') return undefined; return (t[k] = param()); }, set: (t, k, v) => { t[k] = v; return true; } }); };
const buffer = (n = 44100) => ({ duration: n / 44100, length: n, sampleRate: 44100, numberOfChannels: 1, getChannelData: () => new Float32Array(n), copyToChannel() {} });
class Audio {
  constructor() { return new Proxy(this, { get: (t, k) => (k in t ? t[k] : /^create/.test(String(k)) ? node : undefined) }); }
  sampleRate = 44100; state = 'running'; outputLatency = 0; destination = node(); audioWorklet = { addModule: async () => {} };
  get currentTime() { return performance.now() / 1000; }
  async resume() {}
  async decodeAudioData() { return buffer(); }
  createBuffer(_, n) { return buffer(n); }
}
globalThis.AudioContext = window.AudioContext = Audio;
let slow = 0;                    // quanto uma gravação demora a chegar
globalThis.fetch = async (url) => { if (slow) await wait(slow); return { ok: true, json: async () => ({ notas: new Proxy({}, { get: () => ({ l52a: 1, s52a: 1, b1: 1 }) }) }), arrayBuffer: async () => new ArrayBuffer(8), text: async () => '', url }; };
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const until = async (ok, what) => { for (const end = Date.now() + 5000; !ok();) { if (Date.now() > end) assert.fail(`não aconteceu: ${what}`); await wait(10); } };

const vite = await createServer({ configFile: false, root: new URL('..', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), server: { middlewareMode: true, ws: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] }, oxc: { jsx: { runtime: 'automatic', importSource: 'react' } } });
let code = 0;
try {
  const load = (path) => vite.ssrLoadModule(`/src/${path}`);
  const { GuitarScreen } = await load('screens/GuitarScreen.tsx');
  const { renderInto } = await load('ui/render-into.ts');
  const { createGuitarDesk } = await load('guitar/guitar-desk.ts');
  const band = await load('audio/band.ts');
  document.body.innerHTML = '<div id="app"></div>';
  const app = document.getElementById('app');
  renderInto(app, GuitarScreen, {});

  // uma música com três guitarras e baixo, e uma melodia sem guitarra
  const line = (midi, step) => Array.from({ length: 64 / step }, (_, i) => ({ midi: midi + (i % 3), start: i * step, beats: step }));
  const items = Array.from({ length: 64 }, (_, i) => ({ midi: 64 + (i % 5), beats: 1, bar: i >> 2 }));
  const songs = [
    { id: 'tres', title: 'Três guitarras', bpm: 120, meter: '4/4', items, voices: [
      { id: 'g1', name: 'Guitarra 1', sound: 'guitarra-metal', notes: line(45, 1) }, { id: 'g2', name: 'Guitarra 2', sound: 'guitarra-metal', notes: line(52, 0.5) },
      { id: 'v', name: 'Violão', sound: 'guitarra-limpa', notes: line(57, 2) }, { id: 'b', name: 'Baixo', sound: 'baixo', notes: line(33, 1) }] },
    { id: 'so', title: 'Só melodia', bpm: 100, meter: '4/4', items },
  ];
  const parts = {}, left = [], scene = { played: [], stopped: 0, ready: Promise.resolve(), warm: async () => {}, play(o) { this.played.push(o); }, stop() { this.stopped++; }, reach: async () => null, onTouch() {} };
  let picked = ['g1', 'g2', 'b'];      // o violão fica fora: a gravação dele só é buscada na troca
  const desk = createGuitarDesk({
    scene, songs: () => songs, tuneOf: () => 0, companionsOf: () => [], mixOf: () => ({}), tone: () => 'musica', own: () => true, style: () => 'solfege',
    pickedOf: (_, voices) => voices.map((v) => v.id).filter((id) => !picked || picked.includes(id)),
    partOf: (id) => parts[id], onPart: (id, voice) => { parts[id] = voice; },
    onLeft: (_, voice, on) => { left.push(voice); if (picked) picked = [...new Set([...on, voice])]; },
    onStart() {}, onOpen() {}, onView() {}, onBand() {},
  });
  desk.enter(null, 'tres');
  const all = (q) => [...app.querySelectorAll(q)], button = (q, text) => all(`${q} button`).find((b) => b.textContent.includes(text));
  const pressed = (q) => all(`${q} button`).filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);
  const text = (id) => document.getElementById(id).textContent;

  // a estante
  assert.equal(all('#guitar-list button').filter((b) => b.textContent.includes('Três guitarras')).length, 1, 'cada música aparece uma vez');
  assert.ok(button('#guitar-list', '2 guitarras e 1 violão'), 'a linha diz quantas são');
  assert.deepEqual(all('#guitar-parts button').map((b) => b.textContent), ['Guitarra 1', 'Guitarra 2', 'Violão']);
  assert.deepEqual(pressed('#guitar-parts'), ['Guitarra 1']);
  const systems = all('#guitar-score svg.system').length;
  assert.ok(systems > 1, 'a folha saiu');

  // parado, a troca só muda a folha
  button('#guitar-parts', 'Guitarra 2').click();
  assert.equal(text('guitar-by'), 'Guitarra 2');
  assert.equal(scene.played.length, 0, 'parado continua parado');

  // tocando: o tempo da música não pula nem volta, e o som nunca para
  const at = () => desk.debug().at;
  button('#guitar-play', 'Tocar').click();
  await until(() => at() > 0.5, 'a música começar');
  assert.equal(text('guitar-start'), 'Parar');
  for (const [name, voice, late] of [['Violão', 'v', 400], ['Guitarra 1', 'g1', 0], ['Guitarra 2', 'g2', 0]]) {
    slow = late;
    const before = at(), clock = performance.now(), plays = scene.played.length, stops = scene.stopped;
    button('#guitar-parts', name).click();
    assert.deepEqual(pressed('#guitar-parts'), [name]);
    assert.equal(text('guitar-by'), name);
    assert.equal(text('guitar-start'), 'Parar', 'o botão continua em Parar');
    assert.ok(band.isPlaying(), 'o som segue na troca');
    await until(() => scene.played.length > plays, `a mão passar para ${name}`);
    assert.ok(band.isPlaying());
    assert.equal(scene.stopped, stops, 'a cena não para');
    await wait(180);
    const should = before + ((performance.now() - clock) / 1000) * 2;      // 120 bpm: dois tempos por segundo
    assert.ok(Math.abs(at() - should) < 0.15, `o tempo seguiu: ${at().toFixed(2)}, esperado ${should.toFixed(2)}`);
    assert.equal(desk.band().own, voice);
    assert.ok(!desk.band().picked.includes(voice), 'a que está na tela não toca duas vezes');
    assert.equal(desk.band().picked.length, 3, 'as outras três acompanham');
    const lit = all('#guitar-score .note.current')[0];
    assert.ok(lit, 'a nota que soa fica acesa');
  }
  assert.deepEqual(left, ['g1', 'g2', 'v', 'g1'], 'a que saiu volta para a banda');

  // duas trocas seguidas, antes de a primeira ficar pronta: vale a última
  button('#guitar-parts', 'Violão').click(); button('#guitar-parts', 'Guitarra 1').click();
  await wait(250);
  assert.deepEqual(pressed('#guitar-parts'), ['Guitarra 1']);
  assert.equal(desk.band().own, 'g1');
  assert.ok(desk.debug().playing);

  // com quem acompanha escolhido à mão, a que sai continua soando
  picked = ['b'];
  button('#guitar-parts', 'Violão').click();
  assert.deepEqual(desk.band().picked.sort(), ['b', 'g1']);
  await wait(200);

  // repetindo o compasso, a repetição segue na outra guitarra
  button('#guitar-play', 'Ouvir o compasso').click();
  await until(() => at() > 0.2, 'o compasso tocar');
  button('#guitar-parts', 'Guitarra 2').click();
  await wait(250);
  assert.equal(document.getElementById('guitar-loop').getAttribute('aria-pressed'), 'true');
  assert.ok(desk.debug().playing);

  // parar durante a troca para mesmo
  button('#guitar-play', 'Tocar').click();
  await until(() => at() > 0, 'tocar de novo');
  button('#guitar-parts', 'Guitarra 1').click(); button('#guitar-play', 'Parar').click();
  await wait(250);
  assert.ok(!desk.debug().playing && !band.isPlaying(), 'parou');
  assert.equal(text('guitar-start'), 'Tocar');

  // cada música lembra a sua guitarra; sem escolha a fazer, os botões somem
  button('#guitar-list', 'Só melodia').click();
  assert.equal(document.getElementById('guitar-parts'), null);
  button('#guitar-list', 'Três guitarras').click();
  assert.deepEqual(pressed('#guitar-parts'), ['Guitarra 1'], 'volta na que ficou');
  button('#guitar-list', 'Acordes').click();
  assert.ok(all('.chord-card').length > 2 && document.getElementById('guitar-play').hidden);
  button('#guitar-kinds', 'menor').click();
  assert.match(pressed('#guitar-kinds')[0], /menor/);
  desk.leave();
  assert.ok(heard.length > 5, 'as notas foram marcadas');
  console.log(`guitarra na tela: ${all('#guitar-list button').length} linhas na estante, três trocas tocando sem pular tempo, repetição e parada certas`);
} catch (error) { console.error(error); code = 1; }
await vite.close();
process.exit(code);
