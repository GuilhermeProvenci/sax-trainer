// Trocar entre Músicas, Bateria e Guitarra: a mesma música, no mesmo ponto, sem parar. E escolher a versão em qualquer uma.
import assert from 'node:assert/strict';
import { openPage, until, wait } from './fake-page.mjs';

const { window, $, all, button, text, load, close } = await openPage('<div id="root"></div>');
const { error } = console, wrong = [];
console.error = (...a) => { const said = a.map((x) => x?.stack ?? x).join(' '); if (!/WebGL|3D/i.test(said)) wrong.push(said.slice(0, 600)); };
console.warn = () => {};
process.on('unhandledRejection', (e) => wrong.push(String(e?.stack ?? e).slice(0, 600)));
const tab = (name) => all('#modes button').find((b) => b.dataset.mode === name).click();
const put = (id, value) => { const el = $(id), of = { SELECT: window.HTMLSelectElement, INPUT: window.HTMLInputElement }[el.tagName]; Object.getOwnPropertyDescriptor(of.prototype, 'value').set.call(el, value); for (const type of ['input', 'change']) el.dispatchEvent(new window.Event(type, { bubbles: true })); };
let code = 0;
try {
  await load('src/main.tsx');
  const { state } = await load('src/app/state.ts'), { prefs } = await load('src/app/storage.ts'), { local } = await load('src/app/storage.ts');
  const { songOf, song } = await load('src/app/screen.ts'), { studio } = await load('src/audio/audio.ts');
  const { heardOf, saxOn } = await load('src/app/heard.ts');
  // sem 3D na página de mentira: uma bateria e uma guitarra que só contam o tempo
  let beat0 = null; const now = () => studio().ctx.currentTime, quiet = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  state.drums = Object.assign(quiet, {
    letters: new Set('bchsr'), ready: async () => true, settled: async () => true,
    playPattern({ from = 0, when = now(), bpm }) { beat0 = { from, when, pulse: 60 / bpm }; return true; }, stopPattern() { beat0 = null; }, setTempo() {},
    timeAt: (t) => (beat0 ? beat0.from + (t - beat0.when) / beat0.pulse : null),
    position: () => { const at = beat0 && beat0.from + (now() - beat0.when) / beat0.pulse; return beat0 && now() >= beat0.when ? at : null; },
  });
  await wait(50);
  const probe = () => ({ mode: state.mode, song: state.mode === 'songs' ? prefs.song : state.deskSong, spot: state.mode === 'songs' ? (state.songClock ? state.songClock(studio().ctx.currentTime) : null) : state.mode === 'guitar' ? state.guitarDesk.place()?.spot : state.drumDesk.place()?.spot });

  tab('songs'); await wait(20);
  button('#song-list', 'Greensleeves').click(); await wait(20);
  const id = prefs.song;
  $('song-listen').click();
  await until(() => state.songClock && probe().spot > 1.5, 'a música andar');
  let last = probe().spot, clock = performance.now();
  const beat = 60 / (songOf(id).bpm * prefs.tempo / 100);
  const follows = (name) => {
    const { song, spot } = probe(), due = last + (performance.now() - clock) / 1000 / beat;
    assert.equal(song, id, `${name}: a mesma música`);
    assert.ok(Math.abs(spot - due) < 1, `${name}: no mesmo ponto (${spot?.toFixed(2)}, esperado ${due.toFixed(2)})`);
    last = spot; clock = performance.now();
  };
  for (const name of ['guitar', 'drums', 'songs', 'drums', 'guitar', 'songs']) {
    tab(name);
    await until(() => (name === 'songs' ? state.listening && state.songClock : probe().spot != null && /Pausar/.test(text(name === 'guitar' ? 'guitar-start' : 'drums-play'))), `${name} seguir tocando`);
    await wait(500);
    follows(name);
  }
  // duas trocas seguidas, sem dar tempo de a primeira entrar
  tab('drums'); tab('guitar'); tab('songs'); tab('guitar'); await wait(700);
  assert.match(text('guitar-start'), /Pausar/, 'troca rápida não para a música');
  follows('troca rápida');
  tab('songs'); await wait(300);
  $('song-listen').click(); await wait(50);
  assert.equal(state.listening, false);

  // pausa na Guitarra e na Bateria: continua do ponto exato
  for (const [name, play] of [['guitar', 'guitar-start'], ['drums', 'drums-play']]) {
    tab(name); await wait(80);
    $(play).click(); await until(() => text(play) === 'Pausar' && (name === 'guitar' ? state.guitarDesk.debug().at : state.drums.position()) != null, `${name} tocar`); await wait(900);
    const stood = probe().spot; $(play).click(); await wait(200);
    assert.equal(text(play), 'Tocar');
    assert.ok(Math.abs(probe().spot - stood) < 0.2, `${name}: parou no ponto (${stood} -> ${probe().spot})`);
    $(play).click(); await until(() => text(play) === 'Pausar' && (name === 'guitar' ? state.guitarDesk.debug().at : state.drums.position()) != null, `${name} continuar`);
    assert.ok(Math.abs(probe().spot - stood) < 0.6, `${name}: segue dali (${stood} -> ${probe().spot})`);
    $(play).click(); await wait(30);
  }
  tab('songs'); await wait(50);

  // parada: a mesma música, no mesmo ponto e no mesmo compasso
  const { setCurrent } = await load('src/app/explore.ts');
  const { score } = await load('src/app/parts.ts');
  const { pulse, tempoMap } = await load('src/music/arrangement.ts');
  const { timing } = await load('src/app/listen.ts');
  const barAt = (sid, sp) => { const s = songOf(sid), warp = tempoMap(s); return pulse(s).bars.findLastIndex((b) => warp(b.start) <= sp + 1e-3); };
  const songBar = () => { const s = song(), i = score.current; return state.held && state.held.song === s.id && state.held.current === i ? barAt(s.id, state.held.spot) : s.items[i]?.bar; };
  // passa pelas três telas parada e confere o compasso em cada uma
  const sameBar = async (sid, bar, what) => {
    tab('guitar'); await wait(60);
    const g = state.guitarDesk.place(), gs = state.deskSong, gb = g && barAt(gs, g.spot);
    tab('drums'); await wait(60);
    const d = state.drumDesk.place(), ds = state.deskSong, db = d && barAt(ds, d.spot);
    tab('songs'); await wait(60);
    assert.equal(gs, sid, `${what}: Guitarra na mesma música`);
    assert.equal(ds, sid, `${what}: Bateria na mesma música`);
    assert.equal(gb, bar, `${what}: Guitarra no compasso ${bar}`);
    assert.equal(db, bar, `${what}: Bateria no compasso ${bar}`);
    assert.equal(songBar(), bar, `${what}: Músicas no compasso ${bar}`);
    assert.equal(prefs.song, sid, `${what}: a música não muda`);
    return { g, d };
  };
  setCurrent(12);
  tab('guitar'); await wait(60);
  assert.equal(state.deskSong, id);
  const spot = probe().spot; assert.ok(spot > 2, 'parada, guarda o ponto');
  tab('drums'); await wait(60); tab('songs'); await wait(60);
  assert.equal(prefs.song, id);
  tab('guitar'); await wait(60);
  assert.ok(Math.abs(probe().spot - spot) < 2, 'ida e volta não perde o ponto');

  // qualquer nota ou pausa, inclusive a última: cada tela abre no compasso em que a música parou
  const items = song().items;
  for (const i of [items.findIndex((x) => !x.pitch), Math.floor(items.length / 2), items.length - 1].filter((k) => k >= 0)) {
    tab('songs'); await wait(30);
    setCurrent(i); await wait(20);
    await sameBar(id, items[i].bar, `parada no item ${i}`);
  }
  // no meio de uma nota: o ponto exato vai e volta
  const mid = items.findIndex((x, k) => x.pitch && x.beats >= 1 && k > 4);
  setCurrent(mid); await wait(20);
  $('song-listen').click();
  const { starts, lengths } = timing(song().items);
  await until(() => state.listening && state.songClock && state.songClock(now()) >= starts[mid] + lengths[mid] * 0.45, 'pausar no meio da nota');
  $('song-listen').click(); await wait(60);
  const midSpot = state.held.spot, midBar = barAt(id, midSpot);
  assert.ok(midSpot > starts[mid], 'parou no meio da nota');
  const midSeen = await sameBar(id, midBar, 'pausa no meio da nota');
  assert.ok(Math.abs(midSeen.g.spot - midSpot) < 1e-6 && Math.abs(midSeen.d.spot - midSpot) < 1e-6, 'o meio da nota fica exato nas três telas');

  // andamento da Guitarra acima de 130% das Músicas (170 bpm): não fica preso nem troca o compasso
  tab('guitar'); await wait(60);
  put('guitar-tempo', '170'); await wait(60);
  assert.equal(Math.round(state.guitarDesk.place().bpm), 170);
  tab('drums'); await wait(60);
  assert.equal(Math.round(state.drumDesk.place().bpm), 170);
  assert.equal(barAt(id, state.drumDesk.place().spot), midBar, 'Bateria a 170 bpm no mesmo compasso');
  tab('songs'); await wait(60);
  const pct = Math.round(170 / (songOf(id).bpm ?? 100) * 100);
  assert.equal(prefs.tempo, pct, 'as Músicas aceitam o andamento da Guitarra');
  assert.equal(barAt(id, state.held.spot), midBar, 'Músicas a 170 bpm no mesmo compasso');
  // voltando a tocar a 170: segue do mesmo compasso e no mesmo andamento
  $('song-listen').click(); await until(() => state.listening && state.songClock, 'tocar a 170 bpm');
  await wait(350);
  tab('guitar'); await until(() => /Pausar/.test(text('guitar-start')) && state.guitarDesk.debug().at != null, 'Guitarra a 170 bpm');
  await wait(250);
  const g170 = state.guitarDesk.place();
  assert.equal(Math.round(g170.bpm), 170, 'Guitarra segue a 170 bpm');
  tab('songs'); await until(() => state.listening && state.songClock, 'Músicas a 170 bpm');
  assert.equal(prefs.tempo, pct, 'andamento preservado na volta');
  assert.ok(Math.abs(state.songClock(now()) - g170.spot) < 2, 'segue do mesmo ponto a 170 bpm');
  $('song-listen').click(); await wait(40);
  // de volta ao andamento original
  tab('guitar'); await wait(60);
  put('guitar-tempo', String(songOf(id).bpm)); await wait(40);
  tab('songs'); await wait(60);
  assert.equal(prefs.tempo, 100);

  // uma música da pasta, com dois níveis e a voz: a versão se troca na Guitarra e na Bateria, sem parar
  const bars = (row) => ({ meter: '4/4', bpm: 120, measures: Array.from({ length: 40 }, () => row) }), files = {
    'lista.json': [{ id: 'teste', title: 'Da pasta', by: 'eu', parts: [
      { id: 'facil', name: 'Fácil', group: 'Solo', sound: 'sax', shift: -9, level: true, notes: 'a' }, { id: 'media', name: 'Média', group: 'Solo', sound: 'sax', shift: -9, level: true, first: true, notes: 'b' },
      { id: 'voz', name: 'Melodia da voz', group: 'Solo', sound: 'sax', shift: -9, level: true, notes: 'c' },
      { id: 'g', name: 'Guitarra', group: 'Guitarras', sound: 'guitarra-metal', shift: 0, band: true, notes: 'd' }, { id: 'bat', name: 'Bateria', group: 'Base', sound: 'bateria', shift: 0, band: true, notes: 'e' }] }],
    a: bars('B4w'), b: bars('B4h D5h'), c: bars('B4q D5q E5q F#5q'), d: { ...bars('A2q A2q C3q D3q:p4'), measures: ['rw', 'rw', ...bars('A2q A2q C3q D3q:p4').measures.slice(2)] }, e: bars('bq cq bq cq') };
  const { fetch } = globalThis;
  globalThis.fetch = async (url, ...rest) => {
    const u = String(url);
    const name = u.split('minhas-partituras/')[1] ?? u.split('/partituras/')[1];
    return name && files[name] ? { ok: true, json: async () => files[name] } : fetch(url, ...rest);
  };
  const { findLocal } = await load('src/app/original-sheet.ts');
  await findLocal(); await wait(50);
  assert.ok(local.some((s) => s.id === 'teste'), 'a da pasta entrou');
  tab('songs'); await wait(30); button('#song-list', 'Da pasta').click(); await wait(30);
  assert.equal(songOf('teste').part, 'media');
  tab('songs'); await wait(30);
  assert.equal(prefs.song, 'teste', 'clicar na aba em que já está não volta à música de antes');
  $('song-listen').click(); await until(() => state.songClock && probe().spot > 1, 'tocar a da pasta');
  const pick = async (box, label) => { const { chooseVersion } = await load('src/app/my-scores.ts'); assert.ok($(box), `${box} aparece`); chooseVersion(label); };
  for (const [name, box, play, part] of [['guitar', 'guitar-version', 'guitar-start', 'voz'], ['drums', 'drums-version', 'drums-play', 'facil']]) {
    tab(name); await until(() => /Pausar/.test(text(play)) && probe().spot != null, `${name} seguir`); await wait(300);
    const before = probe().spot, t0 = performance.now();
    await pick(box, part); await wait(400);
    assert.equal(songOf('teste').part, part);
    assert.match(text(play), /Pausar/, `${name}: trocar a versão não para`);
    assert.ok(Math.abs(probe().spot - before - (performance.now() - t0) / 500) < 0.6, `${name}: nem pula (${before} -> ${probe().spot})`);
    const { getActive } = { getActive: () => (name === 'guitar' ? state.guitarDesk : state.drumDesk).band().picked }, on = getActive();
    assert.ok(on.includes(part), `${name}: ouve-se a versão escolhida (${on})`);
    assert.ok(!on.includes('media') && !on.includes(part === 'voz' ? 'facil' : 'voz'), `${name}: só ela (${on})`);
  }
  tab('songs'); await until(() => state.listening && state.songClock, 'voltar tocando');
  assert.equal(prefs.song, 'teste'); assert.equal(songOf('teste').part, 'facil', 'a versão vai junto');
  const { choosePart } = await load('src/app/my-scores.ts');
  choosePart('voz'); await wait(300);
  assert.equal(state.listening, true, 'nas Músicas também não para');
  assert.equal(songOf('teste').part, 'voz');
  // parada no começo, passar pela Guitarra, que só entra depois, não muda o ponto
  $('song-listen').click(); await wait(30);
  setCurrent(0); tab('guitar'); await wait(60); tab('drums'); await wait(60);
  assert.ok(probe().spot < 0.01, `segue no começo (${probe().spot})`);
  // parada em compasso com a guitarra em pausa (compasso 2) e com notas: a troca fica no compasso
  const its = song().items;
  for (const i of [its.findIndex((x) => x.bar === 2), its.findIndex((x) => x.bar === 2) + 1, its.findIndex((x) => x.bar === 5)]) {
    tab('songs'); await wait(30);
    setCurrent(i); await wait(20);
    const seen = await sameBar('teste', its[i].bar, `da pasta no item ${i}`);
    assert.ok(seen.g && seen.d, 'as duas telas abrem a música');
  }
  assert.ok(saxOn(id) && heardOf);
  assert.deepEqual(wrong, [], 'nenhum erro no console');
  console.log('abas: a música segue');
} catch (e) { error(e, wrong.join('\n')); code = 1; }
await close();
process.exit(code);
