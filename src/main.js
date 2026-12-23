// Sax Trainer: junta a cena 3D, o diagrama, a pauta e o som.
// Regras em practice.js, linkage/motion do sax em sax-*.js, nada disso depende daqui.
import { createStage } from './stage.js';
import { FingeringChart } from './fingering-chart.js';
import { Score, VERDICTS, scaleMarkup, melodyMarkup } from './score.js';
import { KEYS } from './fingering.js';
import { noteName, parsePitch, soundingPitch, midiToFrequency, ALTO_TRANSPOSITION } from './notes.js';
import { NOTES, LEVELS, noteFor, identify, isMatch, isSlip, isMastered, record, drawRound } from './practice.js';
import { SONGS, finish as finishSong } from './songs.js';
import { readFile, parseMusicXML } from './musicxml.js';
import { pitchOf } from './sheet-reader.js';
import { isPdf, openPdf, toBlob, savePages, removePages, loadPages, openSheet, readSong, closeSheet, parsePages, formatPages } from './sheet-file.js';
import { SheetView } from './sheet-view.js';
import { INSTRUMENTS, adopt, newPart, compose, correct, voicesOf, partOf, pagesKey, findPart, undo, canUndo } from './sheet-parts.js';
import { FIGURES, canEdit, barState, nextDoubt, edit } from './sheet-edit.js';
import { arrange, ensemble, forAlto, timeline, pulse, tempoMap } from './arrangement.js';
import { noteOn, noteOff, playNote, setInstrument, setTransposition, setVolume, setRoom, playTone, unlockAudio, keepAwake, studio, isSounding } from './audio.js';
import { openEar, microphones } from './ear.js';
import { TO_MEASURE, Holder, offsets, diagnose } from './tuning.js';
import { shape } from './expression.js';
import { Judge, KINDS } from './timing.js';
import { TunerPage } from './tuner-page.js';
import { loadBand, startBand, stopBand, setActive, setBandVolume, isPlaying } from './band.js';
import { BandPanel } from './band-panel.js';
import { MechanismPanel } from './mechanism-panel.js';
import { MECHANISMS, PIECES, mechanismOf } from './mechanisms.js';

const $ = (id) => document.getElementById(id);

// Tecla física do computador -> tecla do sax
const KEYBOARD = {
  KeyW: 'OCT',
  KeyS: 'L1', KeyD: 'L2', KeyF: 'L3', KeyA: 'BIS', KeyT: 'FRONT_F',
  KeyX: 'G#', KeyC: 'LPC', KeyV: 'LPB', KeyB: 'LPBb',
  Digit1: 'PALM_D', Digit2: 'PALM_Eb', Digit3: 'PALM_F',
  KeyQ: 'SIDE_Bb', KeyE: 'SIDE_C', KeyR: 'SIDE_E',
  KeyJ: 'R1', KeyK: 'R2', KeyL: 'R3',
  KeyN: 'RPEb', KeyM: 'RPC', KeyY: 'ALT_F#', KeyU: 'HIGH_F#',
};
const LETTERS = Object.fromEntries(Object.entries(KEYBOARD).map(([code, key]) => [key, code.replace(/Key|Digit/, '')]));

// ---------------------------------------------------------------- guardado no navegador
const load = (name, fallback) => {
  try { return { ...fallback, ...JSON.parse(localStorage.getItem(name) ?? '{}') }; } catch { return { ...fallback }; }
};
const save = (name, value) => { try { localStorage.setItem(name, JSON.stringify(value)); } catch { /* modo privado */ } };

const prefs = load('sax-trainer.settings.v1', {
  names: 'solfege', pitch: 'alto', instrument: 'recorded', volume: 70, latch: false, hands: 'on', labels: true, tempo: 80, guide: true, hideNames: false, level: 'first', song: 'ode', original: false,
  parts: {}, band: {}, own: true, bandVolume: 70, metronome: false, faster: false, mechanismSound: true, room: 'sala', mic: '', a4: 440, inTime: false, micDelay: 0,
});
const setPref = (key, value) => { prefs[key] = value; save('sax-trainer.settings.v1', prefs); };
let stats = load('sax-trainer.progress.v1', {});
let tuned = load('sax-trainer.tuning.v1', { notes: {}, date: '' });   // nota escrita (midi) -> cents
const bests = load('sax-trainer.takes.v1', {});   // música -> { percent, speed } da melhor vez
const mine = load('sax-trainer.scores.v1', { list: [] }).list; // partituras abertas pela pessoa
const local = [];             // partituras da pasta minhas-partituras, ao lado do site (não faz parte dele)
const opened = new Map();     // id -> MusicXML inteiro, só enquanto a página está aberta

// ---------------------------------------------------------------- peças da página
const app = $('app');
const stage = createStage({
  viewport: $('viewport'),
  onLoading: (bytes) => {
    // o som gravado só começa a baixar depois do sax, para não atrasar a tela
    if (bytes == null) { $('loading').remove(); setInstrument(prefs.instrument); }
    else $('loading').textContent = `Carregando o sax: ${(bytes / 1e6).toFixed(1).replace('.', ',')} MB`;
  },
  onError: (text) => { $('loading').textContent = text; },
  onHands: (text) => { $('hands-state').textContent = text; },
  onPart: (id) => { const found = mechanismOf(id); if (found && found !== mechanisms.current) openMechanism(found); },
  nameOf: (id) => PIECES[id]?.name ?? mechanismOf(id)?.name,
});
const chart = new FingeringChart($('chart'), { letters: LETTERS, onToggle: toggleKey });
const score = new Score($('score'), pickOnScore);
const sheet = new SheetView($('score'), pickOnSheet);
const panel = new BandPanel($('band'), {
  onPick: (ids) => { setPref('band', { ...prefs.band, [song().id]: ids }); bandChanged(); },
  onOwn: (on) => { setPref('own', on); bandChanged(); },
});

const mechanisms = new MechanismPanel({
  letters: LETTERS,
  sound: prefs.mechanismSound,
  onPick: openMechanism,
  onSpread: (value) => { closeMechanism(); stage.parts.spread(value); },
  onApart: () => { quit(); stage.parts.focus(mechanisms.current, true); mechanisms.phase('apart'); },
  onWork: () => showWorking(mechanisms.current),
  onSound: (on) => { setPref('mechanismSound', on); if (!on) noteOff(); },
  onKind: (kind) => stage.parts.glow(kind),
  onClose: closeMechanism,
});

// ---------------------------------------------------------------- estado
let mode = 'explore';
let note = null;              // nota mostrada
let shown = null;             // digitação que o app está mostrando (null: quem manda são as teclas)
let run = null;               // exercício ou música em andamento
let listening = false;
let take = null;              // tocando no tempo: { judge, clock, note, lap, … }
let working = false;          // um mecanismo está se mexendo sozinho
let ear = null;               // microfone ligado: { note: a que está soando, used, tracker, close }
let measuring = null;         // medindo a afinação do sax: { i, holder, notes }
let job = 0;                  // muda a cada ação: cancela o que estava tocando sozinho
let settle = 0;
let touchedAt = 0;            // última vez que uma tecla desceu ou subiu
let expanded = false;         // a partitura ocupa a tela
let loop = null;              // { song, from, to }: compassos que se repetem
let marking = null;           // escolhendo o trecho: { first } depois do primeiro clique
let editing = false;          // consertando as notas lidas de um PDF
let peek = false;             // com ela expandida, o sax aparece ao lado
const held = new Set();       // teclas seguradas no computador
const latched = new Set();    // teclas presas com um clique
const playerKeys = () => new Set([...held, ...latched]);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
const song = () => [...SONGS, ...mine, ...local].find((s) => s.id === prefs.song) ?? SONGS[0];
// mostrando a página original; playable: também temos as notas dela
const playable = () => song().items.length > 0;
const isSheet = () => mode === 'songs' && song().kind === 'sheet' && (prefs.original || !playable());
const level = () => LEVELS.find((l) => l.id === prefs.level) ?? LEVELS[0];
const name = (pitch) => noteName(pitch, prefs.names);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function say(text = '', kind = '') {
  $('status').textContent = text;
  $('status').className = kind;
  if (mode === 'tuner' && text) tunerPage.say(text, kind);
  barStatus();
}

function barStatus() {
  $('bar-status').textContent = $('status').textContent || (run ? $('run-count').textContent : '');
}

function title(text, prompt = false) {
  $('bar-note').textContent = text;
  $('note-name').textContent = text;
  $('note-name').classList.toggle('prompt', prompt);
}

// spelled: a grafia da partitura, que pode ser Ré♯ onde a tabela diz Mi♭
function showNote(next, keys = null, spelled = next?.pitch) {
  note = next;
  $('alternates').replaceChildren();
  if (!note) {
    $('note-detail').textContent = '';
    if (mode === 'explore') title('Clique numa nota da pauta ou aperte as teclas', true);
    if (mode === 'practice') title('Dez notas, no seu ritmo', true);
    if (mode === 'songs') title(song().title, true);
    if (mode === 'mechanisms') title('Clique numa peça do sax', true);
    if (!run) score.setCurrent(-1);
    return;
  }
  title(name(spelled));
  const written = `${noteName(spelled, 'letters')}${parsePitch(spelled).octave}`;
  $('note-detail').textContent = `${written} em letras, ${name(soundingPitch(note.pitch))} no piano`;
  if (mode !== 'explore') return;
  score.setCurrent(NOTES.indexOf(note));
  if (!note.alternates.length || !keys) return;
  const label = document.createElement('span');
  label.textContent = 'Digitações';
  const options = [{ name: 'Padrão', keys: note.keys }, ...note.alternates].map((option) => {
    const button = document.createElement('button');
    button.textContent = option.name;
    button.setAttribute('aria-pressed', String(option.keys.join() === [...keys].join()));
    button.addEventListener('click', () => presentNote(note, option.keys));
    return button;
  });
  $('alternates').append(label, ...options);
}

// Põe as teclas no sax, nas mãos e no diagrama.
function draw() {
  const looking = expanded && peek && run && !run.locked;
  const own = playerKeys();
  // olhando o sax no meio da música, com as mãos paradas: ele mostra como se faz
  const keys = shown ?? (looking && !own.size ? new Set(run.note.keys) : own);
  const target = run && (run.reveal || looking) && !run.locked ? run.note.keys : take?.note && !ear && prefs.guide ? take.note.keys : [];
  chart.update(keys, target);
  stage.setKeys(keys, new Set([...keys, ...target]));
  if (mode === 'mechanisms' && !working) mechanisms.show(keys, name);
}

// ---------------------------------------------------------------- mecanismos
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Desmonta a peça, monta de volta e mostra ela funcionando.
async function openMechanism(next) {
  stopAll();
  release();
  const mine = job;
  const loose = !next.fixed;
  mechanisms.open(next);
  stage.parts.focus(next, loose);
  mechanisms.phase(loose ? 'apart' : 'home');
  draw();
  if (!next.demo || calm()) return;
  await pause(loose ? 3200 : 900);
  if (mine === job) showWorking(next);
}

const ROUNDS = 3;
async function showWorking(m) {
  stopAll();
  release();
  const mine = job;
  stage.parts.focus(m, false);
  mechanisms.phase(m.demo ? 'work' : 'home');
  if (!m.demo) return;
  working = true;
  shown = new Set(m.demo[0][0]);
  draw();
  mechanisms.show(shown, name, m.demo[0]);
  await pause(calm() ? 0 : 900);
  for (let i = 0; i < m.demo.length * ROUNDS; i++) {
    if (mine !== job) return;
    const step = m.demo[i % m.demo.length];
    const heard = step[2] ? noteFor(step[2]) : identify(new Set(step[0]))?.note;
    shown = new Set(step[0]);
    draw();
    mechanisms.show(shown, name, step);
    if (prefs.mechanismSound && heard) noteOn(heard.midi); else noteOff();
    await pause(1900);
  }
  if (mine !== job) return;
  stopAll();
  release();
  draw();
  mechanisms.phase('home');
}

function closeMechanism() {
  if (!mechanisms.current) return;
  mechanisms.close();
  quit();
  stage.parts.focus(null);
}

function stepMechanism(way) {
  const i = MECHANISMS.indexOf(mechanisms.current);
  openMechanism(MECHANISMS[(i + way + MECHANISMS.length) % MECHANISMS.length]);
}

// ---------------------------------------------------------------- explorar
function presentNote(next, keys = next.keys, spelled = next.pitch) {
  stopAll();
  shown = new Set(keys);
  showNote(next, shown, spelled);
  say();
  draw();
  playNote(next.midi);
}

async function replay(next) {
  stopAll();
  const mine = job;
  shown = new Set();
  draw();
  await pause(260);
  if (mine === job) presentNote(next);
}

// Nota atual, na pauta do site ou na página original.
function setCurrent(i) {
  const playing = listening || !!run || !!take;
  score.setCurrent(i, { follow: playing });
  if (isSheet()) sheet.follow(song().items[i]?.place, playing);
}

function pickOnScore(i) {
  if (mode === 'explore') {
    const next = NOTES[i];
    if (next === note && shown && !listening) replay(next);
    else presentNote(next);
  } else if (mode === 'songs') {
    if (marking) { markLoop(i); return; }
    if (editing) { chooseToEdit(i); return; }
    // clicar numa nota da partitura expandida é perguntar como ela se faz
    if (expanded) setPeek(true);
    while (song().items[i].tied) i--;
    if (run) { say(); target(i); return; }
    const { pitch } = song().items[i];
    presentNote(noteFor(pitch), undefined, pitch);
    setCurrent(i);
    if (song().auto) offerSigns({ b: '♭', '#': '♯' }[pitch[1]] ?? '♮');
  }
}

function offerSigns(current) {
  $('bar-sign').hidden = false;
  for (const button of $('bar-sign').children) button.setAttribute('aria-pressed', String(button.dataset.sign === current));
}

// ---- corrigir a leitura: escolhe-se uma nota (ou pausa) e muda-se o que estiver errado
function setEditing(on) {
  on &&= canEdit(song()) && !isSheet();
  if (on === editing) return;
  if (on && (run || listening || take)) quit();
  editing = on;
  app.classList.toggle('editing', on);
  $('edit').hidden = !on;
  $('bar-edit').setAttribute('aria-pressed', String(on));
  if (on) setPeek(false);
  redraw();
  if (!on) { $('bar-sign').hidden = true; return; }
  const { items } = song();
  const start = score.current >= 0 ? score.current : partOf(song()).data.doubts.length ? nextDoubt(song(), -1) : items.findIndex((i) => i.pitch);
  chooseToEdit(start);
}

function chooseToEdit(i) {
  const { items } = song();
  while (items[i].tied) i--;
  const item = items[i];
  if (item.pitch) presentNote(noteFor(item.pitch), undefined, item.pitch);
  else { quit(); title('Pausa'); }
  setCurrent(i);
  if (item.pitch) offerSigns({ b: '♭', '#': '♯' }[item.pitch[1]] ?? '♮'); else $('bar-sign').hidden = true;
  editState();
}

const tempos = (n) => `${String(+n.toFixed(2)).replace('.', ',')}`;
function editState() {
  const s = song();
  const i = score.current;
  const item = s.items[i];
  if (!editing || !item) return;
  const { number, beats: has, full, doubt } = barState(s, i);
  const off = Math.abs(has - full) > 1e-3;
  $('edit-bar').textContent = off ? `Compasso ${number}: tem ${tempos(has)} de ${tempos(full)} tempos` : `Compasso ${number} completo`;
  $('edit-bar').classList.toggle('odd', off || doubt);
  $('edit-value').value = item.value;
  const on = { dot: item.dotted, triplet: item.triplet, tie: !!s.items[i + 1]?.tied };
  for (const button of $('edit').querySelectorAll('[data-edit]')) {
    const { edit: action } = button.dataset;
    if (action in on) button.setAttribute('aria-pressed', String(on[action]));
    if (action === 'step' || action === 'tie') button.disabled = !item.pitch;
    if (action === 'rest') button.textContent = item.pitch ? 'Virar pausa' : 'Virar nota';
  }
  $('edit-undo').disabled = !canUndo(s);
  const left = partOf(s).data.doubts.length;
  $('edit-next').hidden = !left;
  $('edit-next').textContent = `Próximo a conferir (${left})`;
}

function change(action, value) {
  const s = song();
  if (!editing || !s.items[score.current]) return;
  const done = edit(s, score.current, action, value);
  if (done.error) { say(done.error); return; }
  afterEdit(done.index);
}

function afterEdit(i) {
  const kept = keepScores();
  redraw();
  chooseToEdit(Math.min(Math.max(0, i), song().items.length - 1));
  if (!kept) say('Vale só até fechar a página: não coube no navegador.');
}

function undoEdit() {
  const s = song();
  if (!canUndo(s)) return;
  undo(s);
  afterEdit(score.current);
}

$('edit-value').append(...FIGURES.map(([value, label]) => new Option(label, value)));
$('edit-value').addEventListener('change', (event) => { change('value', event.target.value); event.target.blur(); });
$('edit').addEventListener('click', (event) => {
  const { edit: action, value } = event.target.dataset;
  if (action) change(action, value && Number(value));
});
$('edit-undo').addEventListener('click', undoEdit);
$('edit-next').addEventListener('click', () => { const i = nextDoubt(song(), score.current); if (i >= 0) chooseToEdit(i); });
$('bar-edit').addEventListener('click', () => setEditing(!editing));
// Tecla usada na correção? As setas andam também pelas pausas.
const EDIT_KEYS = { ArrowUp: ['step', 1], ArrowDown: ['step', -1], Delete: ['remove'], Backspace: ['remove'], Insert: ['insert'], Period: ['dot'], Digit7: ['value', 'w'], Digit6: ['value', 'h'], Digit5: ['value', 'q'], Digit4: ['value', 'e'], Digit3: ['value', 's'], Digit2: ['value', 't'] };
function editKey(event) {
  if (event.ctrlKey || event.metaKey) { if (event.code !== 'KeyZ') return false; undoEdit(); return true; }
  if (event.altKey) return false;
  if (event.code === 'Escape' && !listening) { setEditing(false); return true; }
  if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
    const step = event.code === 'ArrowRight' ? 1 : -1;
    const { items } = song();
    let i = score.current + step;
    while (items[i]?.tied) i += step;
    if (items[i]) chooseToEdit(i);
    return true;
  }
  const todo = EDIT_KEYS[event.code];
  if (!todo) return false;
  change(todo[0], event.shiftKey && todo[0] === 'step' ? todo[1] * 7 : todo[1]);
  return true;
}

// Conserta uma nota lida errado: vale para ela e para as iguais que vêm depois no
// compasso, como qualquer acidente, e fica guardado.
function respell(i, sign) {
  const s = song();
  const { pitch: old, bar } = s.items[i];
  const pitch = old[0] + ({ '♯': '#', '♭': 'b' }[sign] ?? '') + old.at(-1);
  if (pitch === old) return;
  if (!noteFor(pitch)) { say(`${name(pitch)} nesta altura fica fora da extensão do sax.`); return; }
  if (s.sheets && partOf(s).data) {
    correct(s, i, pitch);
    const kept = keepScores();
    redraw();
    pickOnScore(i);
    editState();
    say(kept ? 'Nota corrigida na partitura.' : 'Nota corrigida, mas só até fechar a página: não coube no navegador.');
    return;
  }
  let held = true;             // ainda dentro da ligadura que sai desta nota
  const items = s.items.map((item, k) => {
    if (k < i || item.pitch !== old) { if (k > i) held = false; return item; }
    held &&= k === i || item.tied;
    return item.bar === bar || held ? { ...item, pitch } : item;
  });
  Object.assign(s, finishSong({ ...s, items }));
  if (s.sheets) Object.assign(partOf(s), { edited: true, frozen: { ...partOf(s).frozen, items, range: s.range } });
  const kept = keepScores();
  redraw();
  pickOnScore(i);
  say(kept ? 'Nota corrigida na partitura.' : 'Nota corrigida, mas só até fechar a página: não coube no navegador.');
}

// ---------------------------------------------------------------- partitura original
const ORIGIN = { note: '', bar: 'O acidente vem de antes, no mesmo compasso.', key: 'Vem da armadura.' };

function pickOnSheet(found) {
  if (playable()) {
    const near = (p) => p && p.page === found.page && Math.hypot(p.x - found.x, p.y - found.y) < found.space * 1.1;
    const same = song().items.flatMap((item, i) => (near(item.place) ? [i] : []));
    // nota de trecho repetido: a passagem mais perto de onde se está
    const i = same.sort((a, b) => Math.abs(a - score.current) - Math.abs(b - score.current))[0];
    if (i != null) { pickOnScore(i); return; }
    // na página de outro instrumento, o que está impresso não é o que o alto toca
    if (song().shift % 12 !== ALTO_TRANSPOSITION) return;
  }
  if (expanded) setPeek(true);
  offerSigns(found.accidental);
  const pitch = pitchOf(found);
  const next = noteFor(pitch);
  if (!next) {
    quit();
    title(name(pitch));
    say(`${name(pitch)} nesta altura fica fora da extensão do sax.`);
    return;
  }
  presentNote(next, undefined, pitch);
  say(found.source === 'key' && found.accidental === '♮' ? '' : ORIGIN[found.source] ?? '');
}

$('bar-sign').addEventListener('click', (event) => {
  const { sign } = event.target.dataset;
  if (!sign) return;
  if (playable() && song().auto && song().items[score.current]?.pitch) { respell(score.current, sign); return; }
  if (!sheet.pick) return;
  sheet.pick = { ...sheet.pick, accidental: sign, source: 'chosen' };
  pickOnSheet(sheet.pick);
});

const FOLDER = new URL('../../minhas-partituras/', import.meta.url);
const loadFiles = (files) => Promise.all(files.map(async (name) => {
  const response = await fetch(new URL(name, FOLDER).href);
  if (!response.ok) throw new Error(`Não achei ${name} na pasta minhas-partituras.`);
  return response.blob();
}));

// Páginas que a pessoa já deixou na pasta dela. Na primeira vez, abre direto nelas.
async function findLocal() {
  const response = await fetch(new URL('lista.json', FOLDER).href).catch(() => null);
  if (!response?.ok) return;
  const list = await response.json().catch(() => []);
  const read = async ({ parts, ...s }) => {
    // uma parte só, ou a banda: cada uma com suas páginas e notas
    const rows = await Promise.all((parts ?? [{ ...s, id: 'unica', name: s.title }]).map(async (p) => {
      const data = p.notes && await fetch(new URL(p.notes, FOLDER).href).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const row = { shift: ALTO_TRANSPOSITION, sound: 'sax', group: 'Outros', ...p };
      if (!data) return row;
      if (p.band) return { ...row, notes: ensemble(data, row.shift), made: !!data.made };
      const read = arrange(data);
      // compassos só de cifra: a página fica como é, mas na banda o instrumento toca algo
      const played = data.fill ? arrange({ ...data, measures: data.measures.map((bar, i) => data.fill[i + 1] ?? bar) }) : read;
      return { ...row, read, notes: timeline(played.items, row.shift), made: !!data.fill };
    }));
    const voices = rows.filter((r) => Array.isArray(r.notes)).map(({ id, name, group, sound, notes, made }) => ({ id, name, group, sound, notes, made }));
    const sheets = rows.filter((r) => !r.band);      // guitarra, piano e bateria só acompanham
    // a parte escolhida, escrita para o sax alto
    const choose = (id) => {
      const row = sheets.find((r) => r.id === id) ?? sheets[0];
      return {
        by: 'partitura sua', items: [], ...(row.read && forAlto(row.read, row.shift)), id: s.id, title: s.title, kind: 'sheet',
        files: row.files, pages: row.files.length, sheet: `${s.id}:${row.id}`, shift: row.shift, part: row.id, parts: sheets.map(({ id: key, name: label }) => ({ id: key, name: label })),
        voices: voices.length > 1 ? voices : [], choose,
      };
    };
    return choose(prefs.parts[s.id]);
  };
  local.push(...await Promise.all(list.map(read)));
  const [first] = local;
  if (!first) return;
  const version = `${first.id}:${first.parts.length}:${first.voices.length}`;   // mudou desde a última visita: mostra de novo
  const fresh = prefs.seen !== version && mode === 'explore' && !shown && !playerKeys().size;
  if (fresh) { setPref('seen', version); setPref('song', first.id); }
  renderSongs();
  if (fresh) { setMode('songs'); expand(true); } else if (mode === 'songs') setMode('songs');
}

// PDF aberto pela pessoa: além da página, as notas dela, lidas aqui mesmo.
const READER = 3;             // sobe quando o leitor melhora: as guardadas são lidas de novo
const LOOSE = 'Não coube no navegador: vai sumir ao fechar a página.';
const learning = new Set();
for (const s of mine) if (s.kind === 'sheet') compose(adopt(s, READER));
async function learn(s) {
  if (!s.sheets || !mine.includes(s)) return;
  for (const part of [partOf(s), ...s.sheets.filter((p) => p !== partOf(s))]) {
    const key = pagesKey(s, part);
    if (part.reader === READER || part.edited || learning.has(key)) continue;
    learning.add(key);
    let data = null;
    try { data = await readSong(key); } catch (error) { console.info('Leitura das notas:', error); continue; } finally { learning.delete(key); }
    if (!mine.includes(s) || !s.sheets.includes(part)) { closeSheet(key); continue; }     // removida enquanto lia
    part.reader = READER;
    if (data) { part.data = data; delete part.frozen; }
    const front = part === partOf(s);
    if (front) compose(s); else { s.voices = voicesOf(s); closeSheet(key); }
    const kept = !s.loose && keepScores();
    renderSongs();
    if (mode !== 'songs' || song() !== s) continue;
    if (data && front) setMode('songs'); else bandLabels();
    const news = data ? (front ? aboutReading(s) : aboutVoice(s, part)) : `Não consegui ler as notas ${s.sheets.length > 1 ? `da parte “${part.name}”` : 'desta partitura'} para tocar.${front ? ' Clique numa nota da página para ver no sax.' : ''}`;
    say(`${news}${kept ? '' : ` ${LOOSE}`}`);
  }
}

// Outra parte do mesmo PDF ficou pronta: diz se ela anda junto com a da tela.
function aboutVoice(s, part) {
  const length = (id) => { const last = s.voices.find((v) => v.id === id)?.notes.at(-1); return last ? last.start + last.beats : 0; };
  const [top, bottom] = (s.meter ?? '4/4').split('/').map(Number);
  const apart = Math.round(Math.abs(length(part.id) - length(s.part)) / ((top * 4) / bottom));
  return `${part.name}: notas lidas, já toca no “Ouvir junto”.${apart > 1 && length(s.part) ? ` Ela termina ${apart} compassos ${length(part.id) > length(s.part) ? 'depois' : 'antes'} da sua: se saírem do passo, a leitura de uma delas perdeu alguma coisa.` : ''}`;
}

function aboutReading({ doubts, moved, repeats, shift, octave }) {
  return [
    `Notas lidas da página automaticamente${repeats ? ', com as repetições' : ''}.`,
    doubts.length ? `${plural(doubts.length, 'compasso não fechou', 'compassos não fecharam')} a conta e ${doubts.length > 1 ? 'estão marcados' : 'está marcado'} “conferir”.` : '',
    rewritten({ shift, octave: shift === ALTO_TRANSPOSITION ? 0 : octave, moved }),
    'Na dúvida, veja a página original.',
  ].filter(Boolean).join(' ');
}

async function showSheet() {
  const { title: label, files, sheet: id = song().id } = song();
  const still = () => isSheet() && (song().sheet ?? song().id) === id;
  sheet.message('Lendo a partitura…');
  try {
    const pages = await openSheet(id, files && await loadFiles(files));
    if (!still()) return;
    sheet.render(pages, { expanded, title: label });
    sheet.follow(song().items[score.current]?.place);
  } catch (error) { if (still()) sheet.message(error.message); }
}

// Pausa comprida: diz quanto falta, para não parecer que parou.
function sayRest(items, i) {
  let beats = 0;
  for (let k = i; items[k] && !items[k].pitch; k++) beats += items[k].beats;
  const [top, bottom] = (song().meter ?? '4/4').split('/').map(Number);
  const bars = Math.round(beats / ((top * 4) / bottom));
  if (mode === 'songs' && bars > 1) { say(`Pausa de ${bars} compassos.`); barStatus(); }
}

// ---------------------------------------------------------------- ouvir junto
const voicesNow = () => song().voices ?? [];
const others = () => { const ids = prefs.band[song().id] ?? []; return voicesNow().filter((v) => v.id !== song().part && ids.includes(v.id)); };
const ownSounds = () => prefs.own || !voicesNow().length;
// no tempo quem faz a parte principal é a pessoa; sem banda, a batida guia
const activeVoices = () => [...(ownSounds() && !take ? ['lead'] : []), ...(prefs.metronome || (take && !others().length) ? ['click'] : []), ...(prefs.metronome || take ? ['count'] : []), ...others().map((v) => v.id)];
const needsBand = () => mode === 'songs' && (prefs.metronome || !ownSounds() || others().length > 0);
const songBeat = () => 60000 / (song().bpm * prefs.tempo / 100);
const loadVoices = () => loadBand(['sax', ...others().map((v) => v.sound)]).then(() => true, () => false);

// Começo e duração de cada nota no relógio, já com as mudanças de andamento.
function timing(items) {
  const warp = mode === 'songs' ? tempoMap(song()) : (at) => at;
  const starts = [];
  const lengths = [];
  items.reduce((at, item, i) => {
    starts[i] = warp(at);
    lengths[i] = warp(at + item.beats) - starts[i];
    return at + item.beats;
  }, 0);
  return { starts, lengths, warp };
}

// Monta a banda a partir do compasso (ou da nota) pedido e devolve o relógio dela.
function openBand(items, from, beat, countIn, region, soon) {
  const { starts, lengths, warp } = timing(items);
  const span = (n) => { const start = warp(n.start); return { ...n, start, beats: warp(n.start + (n.beats ?? 0)) - start }; };
  const written = pulse(song());
  const clicks = written.clicks.map((c) => ({ ...c, start: warp(c.start) }));
  const bars = written.bars.map((bar) => {
    const start = warp(bar.start);
    const rate = (warp(bar.start + bar.beat) - start) / bar.beat;     // a contagem segue o andamento do compasso
    return { ...bar, start, beat: bar.beat * rate, full: bar.full * rate };
  });
  const a = region ? starts[region.from] : 0;
  const b = region ? starts[region.to] + lengths[region.to] : 0;
  // acelerando, cada volta tem o seu andamento: agenda uma de cada vez
  const laps = speeding() ? 1 : Math.ceil(LONG / (b - a));
  // num trecho que se repete, as notas dele, recortadas, tantas vezes quanto preciso
  const cut = (notes) => {
    if (!region) return notes;
    const inside = notes.filter((n) => (n.hit ? n.start >= a - 1e-6 : n.start + (n.beats ?? 0.01) > a + 1e-6) && n.start < b - 1e-6)
      .map((n) => { const start = Math.max(a, n.start); return { ...n, start, beats: Math.min(b, n.start + (n.beats ?? 0)) - start }; });
    return Array.from({ length: laps }, (_, k) => inside.map((n) => ({ ...n, start: n.start + k * (b - a) }))).flat();
  };
  const line = timeline(items);
  const force = shape(line, written.bars);
  const lead = { id: 'lead', lead: true, sound: 'sax', notes: cut(line.map((n, i) => ({ ...span(n), loud: force[i] / 0.6 }))) };
  const voices = [lead, ...voicesNow().filter((v) => v.id !== song().part).map((v) => ({ ...v, notes: cut(song().tempos ? v.notes.map(span) : v.notes) }))];
  const active = activeVoices();
  // pula o silêncio do começo, mas só até o compasso em que alguém entra
  let begin = starts[from] ?? 0;
  const first = Math.min(...voices.filter((v) => active.includes(v.id) || (take && v.lead)).map((v) => v.notes.find((n) => n.start >= begin - 1e-6)?.start ?? Infinity));
  const entry = bars.findLast((b) => b.start <= first + 1e-6);
  if (!region && Number.isFinite(first) && entry.start > begin) begin = entry.start;
  const bar = bars.findLast((b) => b.start <= begin + 1e-6);
  const count = [];
  // voz à parte: tocando no tempo ela se ouve mesmo sem metrônomo
  if (countIn) for (let t = bar.full; t > 1e-6; t -= bar.beat) count.push({ start: begin - t, strong: t === bar.full });
  const lost = countIn ? bar.full : 0;
  const { ctx } = studio();
  const when = ctx.currentTime + soon;
  setActive(active);
  startBand([...voices, { id: 'count', sound: 'click', notes: count }, { id: 'click', sound: 'click', notes: cut(clicks).filter((c) => c.start >= begin - 1e-6) }], {
    from: begin - lost, beat: beat / 1000, when, transposition: prefs.pitch === 'alto' ? 0 : -ALTO_TRANSPOSITION,
  });
  const heard = ctx.outputLatency || 0;     // fone sem fio atrasa: a tela espera o som
  return {
    first: Math.max(0, starts.findIndex((s, i) => s + lengths[i] > begin + 1e-6)),
    // milissegundos até este tempo da música soar
    until: (at) => (when + heard + (at - begin + lost) * beat / 1000 - ctx.currentTime) * 1000,
    // milissegundos da música que já soaram
    elapsed(now = performance.now()) {
      let at = ctx.currentTime - heard + (now - performance.now()) / 1000;
      const stamp = ctx.getOutputTimestamp?.();       // mais exato, onde existe
      if (stamp?.contextTime > 0) {
        const fine = stamp.contextTime + (now - stamp.performanceTime) / 1000;
        if (Math.abs(fine - at) < 0.25) at = fine;
      }
      return (at - when) * 1000 - lost * beat;
    },
    begin,
    beat,
    beats: count.map((c, k) => ({ left: begin - c.start, number: k + 1 })),
    starts,
    lengths,
    lap: b - a,
    total: region ? laps * (b - a) : Infinity,
  };
}
const LONG = 3000;            // tempos agendados de um trecho em laço, antes de recomeçar

// Mudou alguma voz: vale na hora, sem parar a música.
async function bandChanged() {
  bandLabels();
  if ((!listening && !take) || mode !== 'songs') return;
  if (!isPlaying()) { if (listening && needsBand()) relisten(); return; }
  setActive(activeVoices());
  if (!await loadVoices()) $('band-status').textContent = NO_SOUND;
}
const NO_SOUND = 'O som de algum instrumento não carregou. Recarregue a página para tentar de novo.';

function bandLabels() {
  const n = others().length;
  for (const id of ['song-band', 'bar-band']) {
    $(id).hidden = voicesNow().length < 2;
    $(id).textContent = n ? `Ouvir junto (${n})` : 'Ouvir junto';
    $(id).classList.toggle('has-band', n > 0 || !ownSounds());
  }
  $('band-status').textContent = '';
}

const speeding = () => prefs.faster && prefs.tempo < 100;
function speedUp() {
  if (!speeding()) return '';
  setPref('tempo', Math.min(100, prefs.tempo + 5));
  tempo();
  return `Agora a ${prefs.tempo}%.`;
}

const relisten = () => listen(song().items, { from: Math.max(0, score.current), beat: songBeat(), countIn: false });

// Toca uma lista de notas sozinho, mexendo o sax e as mãos.
async function listen(items, { from = 0, beat, countIn = true, note: news = '', soon = 0.15 }) {
  stopAll();
  $('take').hidden = true;
  const mine = job;
  listening = true;
  controls();
  const region = mode === 'songs' ? loopItems() : null;
  if (region && (from < region.from || from > region.to)) from = region.from;
  if (needsBand()) {
    keepAwake(true);
    say(news || 'Preparando os instrumentos…');
    const [loaded] = await Promise.all([loadVoices(), unlockAudio()]);
    if (mine !== job) return;
    say(loaded ? news : NO_SOUND);
    const clock = openBand(items, from, beat, countIn && prefs.metronome, region, soon);
    await followBand(items, { ...clock, region, mine });
    return;
  }
  // sem outra voz soando, não faz esperar as pausas do começo
  while (!region && items[from] && !items[from].pitch) from++;
  const line = timeline(items);
  const force = shape(line, mode === 'songs' ? pulse(song()).bars : []);
  const forces = items.filter((item) => item.pitch && !item.tied);
  const { lengths } = timing(items);
  let time = performance.now() + 60;
  const next = (i) => {
    if (i !== region?.to) return i + 1;
    const faster = speedUp();
    if (faster) { say(faster); beat = songBeat(); }
    return region.from;
  };
  for (let i = from; i < items.length; i = next(i)) {
    // se a página travou um instante, segue dali em vez de correr atrás
    if (performance.now() - time > 300) time = performance.now();
    await pause(time - performance.now());
    if (mine !== job) return;
    const item = items[i];
    const length = lengths[i] * beat;
    const again = i === region?.from;
    if (item.tied && !again) { time += length; continue; }
    if (item.pitch) {
      const note = noteFor(item.pitch);
      if (!items[i - 1]?.pitch && !again) say();
      shown = new Set(note.keys);
      showNote(note, null, item.pitch);
      setCurrent(i);
      draw();
      noteOn(note.midi, { velocity: force[forces.indexOf(item)], tongue: again || items[i - 1]?.pitch === item.pitch });
    } else {
      noteOff();
      if (items[i - 1]?.pitch) sayRest(items, i);
    }
    time += length;
  }
  await pause(time - performance.now());
  if (mine === job) endListening();
}

function endListening() {
  stopAll();
  release();
  showNote(null);
  draw();
}

// A banda toca no relógio do áudio; a tela vai atrás dele e pula o que já passou.
// Diz se chegou ao fim sem ninguém interromper.
async function follow(items, { first, until, starts, lengths, lap, total, region, mine }, { onNote, onLap = () => {} }) {
  let past = 0;               // tempos das voltas já dadas
  const next = (i) => {
    if (i !== region?.to) return i + 1;
    past += lap;
    return region.from;
  };
  let laps = 0;
  for (let i = first; i < items.length && past < total; i = next(i)) {
    await pause(until(past + starts[i]));
    if (mine !== job) return false;
    if (past > laps * lap) onLap(++laps);
    const item = items[i];
    if ((item.tied && i !== region?.from) || until(past + starts[i] + lengths[i]) < 0) continue;
    if (item.pitch) onNote(item, i);
    else if (i === first || items[i - 1]?.pitch) sayRest(items, i);
  }
  await pause(until(region ? starts[region.from] + total : starts.at(-1) + lengths.at(-1)) + (region ? 0 : 250));
  return mine === job;
}

async function followBand(items, clock) {
  const { region } = clock;
  const done = await follow(items, clock, {
    onNote(item, i) {
      const note = noteFor(item.pitch);
      if (!items[i - 1]?.pitch && i !== region?.from) say();
      shown = new Set(note.keys);
      showNote(note, null, item.pitch);
      setCurrent(i);
      draw();
    },
  });
  if (!done) return;
  if (!region) { endListening(); return; }
  const news = speedUp();
  listen(items, { from: region.from, beat: songBeat(), countIn: false, note: news, soon: 0.04 });
}

// ---------------------------------------------------------------- tocar no tempo
// As notas da pessoa, em milissegundos da música, com a duração das ligadas somada.
function toPlay(items, { starts, lengths, begin, region, beat, lap }, turn = 0) {
  const out = [];
  const end = region ? starts[region.to] + lengths[region.to] : Infinity;
  items.forEach((item, i) => {
    if (starts[i] < begin - 1e-6 || starts[i] >= end - 1e-6) return;
    const start = (starts[i] - begin + turn * (region ? lap : 0)) * beat;
    const stop = start + lengths[i] * beat;
    if (item.tied && out.length) out.at(-1).end = stop;
    else if (item.pitch) out.push({ i, bar: item.bar, start, end: stop, midi: noteFor(item.pitch).midi, lap: turn });
  });
  return out;
}

// Como saiu cada nota, para a partitura redesenhada não perder as cores.
const judged = { song: null, kinds: new Map() };
function verdict(i, kind) {
  if (kind) judged.kinds.set(i, kind); else judged.kinds.delete(i);
  score.judge(i, kind);
}
function clearVerdicts(id = null) {
  judged.song = id;
  judged.kinds.clear();
  $('take').hidden = true;
}

const takeTime = (now) => take.clock.elapsed(now);

async function perform({ from = Math.max(0, score.current), countIn = true, soon = 0.2, news = '' } = {}) {
  if (!playable()) return;
  setEditing(false);
  const { items } = song();
  const region = loopItems();
  if (region && (from < region.from || from > region.to)) from = region.from;
  stopAll();
  release();
  if (region && !items.slice(region.from, region.to + 1).some((item) => item.pitch && !item.tied)) { say('Nesta parte, o trecho marcado só tem pausa.'); return; }
  clearVerdicts(song().id);
  renderScore();
  const mine = job;
  const beat = songBeat();
  const judge = new Judge({ onMark: (n) => { if (take && n.lap === take.lap) verdict(n.i, n.kind); } });
  take = { judge, clock: null, note: null, lap: 0, tempo: prefs.tempo, whole: !region && !items.slice(0, from).some((item) => item.pitch), timer: 0 };
  controls();
  keepAwake(true);
  say(news || 'Preparando…');
  const [loaded] = await Promise.all([loadVoices(), unlockAudio()]);
  if (mine !== job) return;
  const clock = { ...openBand(items, from, beat, countIn, region, soon), region, mine };
  take.clock = clock;
  judge.add(toPlay(items, clock));
  if (region && clock.total > clock.lap) judge.add(toPlay(items, clock, 1));
  take.timer = setInterval(() => judge.advance(takeTime() - 60), 40);     // o microfone conta com um atraso
  if (!news) {
    say(!loaded ? NO_SOUND : ear && others().length ? 'Use fone: sem ele o microfone ouve a banda junto.'
      : ear ? 'Entre depois da contagem.' : 'Toque nas teclas do computador, ou ligue Ouvir meu sax para usar o seu.', loaded ? '' : 'bad');
  }
  if (countIn) countDown(clock, mine);
  const late = 130 + (ear ? Math.max(0, prefs.micDelay) : 0);
  const done = await follow(items, clock, {
    onNote(item, i) {
      const note = noteFor(item.pitch);
      take.note = note;
      shown = ear ? new Set(prefs.guide ? note.keys : []) : null;
      showNote(note, null, item.pitch);
      setCurrent(i);
      draw();
    },
    async onLap(turn) {
      await pause(late);                  // a última nota ainda está chegando pelo microfone
      if (mine !== job) return;
      judge.advance(takeTime());
      const { on, total } = judge.results(turn - 1);
      say(`Volta ${turn}: ${on} de ${total} no tempo.`, on === total ? 'good' : '');
      take.lap = turn;
      for (const n of judge.notes) if (n.lap === turn - 1) verdict(n.i, null);
      for (const n of judge.notes) if (n.lap === turn && n.kind) verdict(n.i, n.kind);
      judge.add(toPlay(items, clock, turn + 1));
    },
  });
  if (!done) return;
  if (region) {
    // acelerando: só sobe quando a volta saiu bem
    judge.advance(Infinity);
    const { on, total, share } = judge.results();
    const faster = share >= 0.8 ? speedUp() : '';
    perform({ from: region.from, countIn: false, soon: 0.04, news: `${on} de ${total} no tempo. ${faster || 'De novo, no mesmo andamento.'}` });
    return;
  }
  await pause(late);
  if (mine === job) finishTake();
}

async function countDown({ until, begin, beats }, mine) {
  for (const { left, number } of beats) {
    await pause(until(begin - left));
    if (mine !== job) return;
    title(String(number));
  }
}

// O que a pessoa tocou. at: hora em que o som começou, no relógio da página.
function played(midi, at) {
  if (take?.clock) take.judge.play(midi, takeTime(at));
}

function finishTake() {
  if (!take) return;
  const { judge, whole, tempo: speed, clock } = take;
  judge.advance(clock ? takeTime() : 0);
  const result = judge.results();
  const complete = judge.next >= judge.notes.length;
  stopAll();
  release();
  showNote(null);
  say();
  draw();
  if (result.total < 4) return;
  showTake(result, { speed, complete: complete && whole });
}

const VERDICT_NAMES = {
  on: ['no tempo', 'no tempo'], early: ['adiantada', 'adiantadas'], behind: ['atrasada', 'atrasadas'],
  joined: ['repetida sem atacar', 'repetidas sem atacar'], wrong: ['errada', 'erradas'], missed: ['não saiu', 'não saíram'],
};
function showTake(result, { speed, complete }) {
  const { total, on, share, offsets, octave, worst } = result;
  const delay = ear ? result.delay : 0;
  const s = song();
  const percent = Math.round(share * 100);
  const best = bests[s.id];
  const record = complete && (!best || percent * speed > best.percent * best.speed);
  $('take-title').textContent = `${on} de ${total} no tempo`;
  $('take-about').textContent = !complete ? `Um pedaço, a ${speed}% do andamento.`
    : record ? `${best ? `Seu melhor até agora: antes era ${best.percent}% a ${best.speed}% do andamento.` : `${percent}% das notas, a ${speed}% do andamento.`}`
      : `A ${speed}% do andamento. Seu melhor: ${best.percent}% das notas a ${best.speed}%.`;
  if (record) { bests[s.id] = { percent, speed }; save('sax-trainer.takes.v1', bests); }
  $('take-kinds').replaceChildren(...KINDS.filter((kind) => result[kind] || kind === 'on').map((kind) => {
    const row = document.createElement('li');
    row.className = kind;
    const sign = document.createElement('b');
    sign.textContent = VERDICTS[kind];
    row.append(sign, `${result[kind]} ${VERDICT_NAMES[kind][result[kind] === 1 ? 0 : 1]}`);
    return row;
  }));
  const x = (ms) => 170 + Math.max(-1, Math.min(1, ms / 250)) * 160;
  $('take-spread').hidden = !offsets.length;
  $('take-spread').firstElementChild.innerHTML = `<rect class="zone" x="${x(-90)}" width="${x(90) - x(-90)}" height="58"/><path class="middle" d="M170 0V58"/>${
    offsets.map((ms, k) => `<circle cx="${x(ms).toFixed(1)}" cy="${(12 + ((k * 13) % 35)).toFixed(0)}" r="4"/>`).join('')}`;
  $('take-advice').textContent = delay ? `Quase tudo saiu uns ${Math.abs(delay)} ms ${delay > 0 ? 'atrasado' : 'adiantado'}, sempre igual. Se você sentiu que tocou certo, é o atraso do aparelho.`
    : octave > 1 ? `${octave} notas saíram na oitava errada: confira o polegar na chave de oitava.`
      : result.early > 2 * result.behind && result.early > 2 ? 'Você está correndo. Escute a batida antes de cada nota.'
        : result.behind > 2 * result.early && result.behind > 2 ? 'Você está chegando depois. Prepare os dedos da próxima nota antes, ou baixe o andamento.'
          : share === 1 ? 'Tudo no tempo. Suba o andamento.' : '';
  $('take-delay').hidden = !delay;
  $('take-delay').textContent = `Descontar ${Math.abs(delay)} ms daqui para a frente`;
  $('take-delay').onclick = () => { micDelay(prefs.micDelay + delay); $('take-delay').hidden = true; $('take-advice').textContent = 'Descontado. Toque de novo para conferir.'; };
  $('take-train').hidden = !worst || share > 0.95;
  if (worst) {
    const [a, b] = [barNumber(worst.from), barNumber(worst.to)];
    $('take-train').textContent = a === b ? `Treinar o compasso ${a}` : `Treinar compassos ${a} e ${b}`;
    $('take-train').title = 'Repete só este trecho, mais devagar';
    $('take-train').onclick = () => {
      setPref('tempo', Math.max(50, prefs.tempo - 15));
      tempo();
      setLoop({ song: song().id, from: worst.from, to: worst.to });
      perform({ from: loopItems().from });
    };
  }
  $('take').hidden = false;
}

function micDelay(ms) {
  setPref('micDelay', Math.max(-100, Math.min(400, Math.round(ms) || 0)));
  $('mic-delay').value = prefs.micDelay;
}
$('mic-delay').addEventListener('change', (event) => micDelay(Number(event.target.value)));
$('take-close').addEventListener('click', () => { $('take').hidden = true; });
$('take-again').addEventListener('click', () => perform({ from: loopItems()?.from ?? 0 }));

// ---------------------------------------------------------------- repetir um trecho
// Primeira e última nota dos compassos em laço, na lista da parte que está na tela.
function loopItems() {
  if (loop?.song !== song().id) return null;
  const { items } = song();
  return { from: items.findIndex((i) => i.bar >= loop.from), to: items.findLastIndex((i) => i.bar <= loop.to) };
}
const barNumber = (bar) => song().numbers?.[bar] ?? bar + 1;

function loopLabel() {
  const on = mode === 'songs' && loop?.song === song().id;
  $('bar-loop').hidden = !playable();
  $('bar-faster').hidden = !on;
  $('bar-faster').setAttribute('aria-pressed', String(prefs.faster));
  $('bar-loop').setAttribute('aria-pressed', String(on || !!marking));
  $('bar-loop').textContent = on ? (loop.from === loop.to ? `Repetindo o ${barNumber(loop.from)}` : `Repetindo ${barNumber(loop.from)} a ${barNumber(loop.to)}`) : marking ? 'Cancelar' : 'Repetir trecho';
}

function setLoop(next) {
  loop = next;
  marking = null;
  const { current } = score;
  if (!isSheet()) { renderScore(); score.setCurrent(current); }
  loopLabel();
}

function markLoop(i) {
  const { bar } = song().items[i];
  if (!marking.first) {
    marking.first = { bar };
    setCurrent(i);
    say(`Começa no compasso ${barNumber(bar)}. Agora clique numa nota do último compasso.`);
    return;
  }
  const [from, to] = [marking.first.bar, bar].sort((a, b) => a - b);
  setLoop({ song: song().id, from, to });
  setCurrent(loopItems().from);
  say('Trecho marcado. Toque ou ouça: ele volta ao começo sozinho.');
}

$('bar-faster').addEventListener('click', () => {
  setPref('faster', !prefs.faster);
  loopLabel();
  if (prefs.faster) say(speeding() ? `Ao ouvir, cada volta sobe 5%, de ${prefs.tempo}% até 100%.` : 'Já está em 100%. Baixe o andamento para começar devagar.');
  if (listening && isPlaying()) relisten();
});
$('bar-loop').addEventListener('click', () => {
  quit();
  if (marking || loopItems()) { setLoop(null); return; }
  marking = {};
  loopLabel();
  say('Clique numa nota do primeiro compasso do trecho.');
});

// ---------------------------------------------------------------- praticar e músicas
function start(kind) {
  if (kind === 'song' && !playable()) return;
  setEditing(false);
  clearVerdicts();
  const region = kind === 'song' ? loopItems() : null;
  let from = kind === 'song' ? Math.max(0, score.current) : 0;
  if (region && (from < region.from || from > region.to)) from = region.from;
  stopAll();
  release();
  if (region && !song().items.slice(region.from, region.to + 1).some((item) => item.pitch && !item.tied)) {
    say('Nesta parte, o trecho marcado só tem pausa.');
    return;
  }
  const items = kind === 'song' ? song().items
    : drawRound(level().notes, stats).map((n, i) => ({ pitch: n.pitch, beats: 1, value: 'q', bar: Math.floor(i / 4) }));
  run = { kind, items, region, lap: 1, lapMissed: 0, i: -1, slips: 0, missed: 0, clean: 0, times: [], again: new Set(), marks: new Map(), reveal: false, locked: false };
  renderScore();
  say();
  controls();
  target(from);
}

function target(i) {
  while (run.items[i] && (!run.items[i].pitch || run.items[i].tied)) i++;
  const { region } = run;
  if (region && (i > region.to || !run.items[i])) {
    // fim do trecho: volta ao começo e diz como foi
    const slips = run.missed - run.lapMissed;
    say(`${slips ? `${slipCount(slips)} na volta ${run.lap}.` : `Volta ${run.lap} sem erro!`} De novo.`, slips ? '' : 'good');
    run.lap++;
    run.lapMissed = run.missed;
    run.marks.clear();
    renderScore();
    target(region.from);
    return;
  }
  if (!run.items[i]) { finish(); return; }
  Object.assign(run, { i, note: noteFor(run.items[i].pitch), slips: 0, locked: false, t0: performance.now(), helped: false });
  run.reveal = run.kind === 'song' && prefs.guide;
  // mesma nota de novo: é preciso atacar outra vez
  run.tongue = isMatch(run.note, playerKeys()) || (!!ear?.used && ear.note === run.note);
  const hide = run.kind === 'practice' && prefs.hideNames;
  showNote(run.note, null, run.items[i].pitch);
  if (hide) { title('Que nota é esta?', true); $('note-detail').textContent = ''; }
  setCurrent(i);
  const pitched = run.items.filter((item, k) => item.pitch && !item.tied && (!region || (k >= region.from && k <= region.to)));
  $('run-count').textContent = `Nota ${pitched.indexOf(run.items[i]) + 1} de ${pitched.length}`;
  $('tongue').hidden = !run.tongue || !!ear;
  if (run.tongue && ear) say('Mesma nota: ataque de novo com a língua.');
  else if (run.tongue) say(run.note.keys.length ? 'Mesma nota: toque Espaço para repetir.' : 'Esta é com tudo solto: toque Espaço.');
  barStatus();
  draw();
  // a nota já estava soando no sax quando chegou a vez dela
  if (ear && !ear.used && ear.note === run.note) { ear.used = true; hit({ silent: true }); }
}

// silent: a nota já soou no sax da pessoa
async function hit({ silent = false } = {}) {
  const { note: done, i, kind } = run;
  const clean = run.slips === 0 && !run.helped;
  run.tongue = false;
  const kindOfHit = clean ? 'done' : 'late';
  for (let k = i; k === i || run.items[k]?.tied; k++) { run.marks.set(k, kindOfHit); score.mark(k, kindOfHit); }
  if (!silent) noteOn(done.midi, { tongue: true });
  if (clean) run.clean++;
  if (kind === 'song') {
    say();
    target(i + 1);
    return;
  }
  const ms = performance.now() - run.t0;
  record(stats, done.pitch, { clean, ms });
  save('sax-trainer.progress.v1', stats);
  run.times.push(ms);
  if (!clean) run.again.add(done.pitch);
  run.locked = true;
  say(clean ? 'Isso!' : 'Certo. Ela volta mais vezes até sair limpa.', 'good');
  title(name(done.pitch));
  draw();
  const mine = job;
  await pause(750);
  if (mine !== job || !run) return;
  noteOff();
  latched.clear();
  say();
  target(i + 1);
}

function finish() {
  const { kind, clean, items, times, again, missed } = run;
  const total = items.filter((item) => item.pitch && !item.tied).length;
  run = null;
  score.setCurrent(-1);
  setTimeout(() => { if (!run && !listening) noteOff(); }, 500);
  controls();
  if (kind === 'practice') {
    const seconds = (times.reduce((a, b) => a + b, 0) / times.length / 1000).toFixed(1).replace('.', ',');
    title(`${clean} de ${total} de primeira`, true);
    $('note-detail').textContent = `${seconds} s por nota, em média`;
    say(again.size ? `Vale repetir: ${[...again].map(name).join(', ')}.` : 'Nenhum escorregão. Tente outro grupo de notas.');
  } else {
    title(`Você tocou ${song().title}`, true);
    $('note-detail').textContent = missed ? `${slipCount(missed)} no caminho` : `Sem nenhuma ${ear ? 'nota' : 'tecla'} errada`;
    say();
  }
  $('practice-start').textContent = 'Praticar de novo';
  draw();
}

const slipCount = (n) => (ear ? plural(n, 'nota errada', 'notas erradas') : plural(n, 'tecla errada', 'teclas erradas'));

// ---------------------------------------------------------------- o sax da pessoa, pelo microfone
const BY_MIDI = new Map(NOTES.map((n) => [n.midi, n]));

// midi: a nota escrita que está soando
function showTuning(cents, midi = null) {
  const idle = cents == null;
  const off = Math.round(cents ?? 0);
  $('tuner').classList.toggle('idle', idle);
  $('tuner').classList.toggle('good', !idle && Math.abs(off) <= 8);
  if (idle) { $('tuner-text').textContent = 'Toque uma nota no sax'; return; }
  $('tuner').querySelector('i').style.left = `${50 + Math.max(-50, Math.min(50, off))}%`;
  const beside = Math.abs(off) >= 30 && BY_MIDI.get(midi + Math.sign(off));
  $('tuner-text').textContent = Math.abs(off) <= 8 ? 'Afinada' : `${Math.abs(off)} cents ${off > 0 ? 'alta' : 'baixa'}${beside ? `, perto de ${name(beside.pitch)}` : ''}`;
}

function heard({ type, midi, cents, exact, steady, at, level: volume, clipped }) {
  if (!ear) return;
  if (type === 'level') {
    // vem antes das notas de cada escuta
    if (take?.clock) { const midi = take.judge.expected(takeTime() - prefs.micDelay); ear.tracker.expected = midi == null ? null : midi + ALTO_TRANSPOSITION; showLevel(volume, clipped); return; }
    const wanted = measuring ? noteFor(TO_MEASURE[measuring.i]) : run && !run.locked ? run.note : null;
    ear.tracker.expected = wanted ? wanted.midi + ALTO_TRANSPOSITION : null;
    showLevel(volume, clipped);
    return;
  }
  if (mode === 'mechanisms') return;
  if (mode === 'tuner') { tunerPage.hear(isSounding() ? { type: 'off' } : { type, exact }); return; }
  // o que sai da caixa de som não é o sax da pessoa
  if (listening || isSounding()) { ear.note = null; showTuning(null); return; }
  if (take) {
    const late = ear.latency + prefs.micDelay;
    if (type === 'off') { showTuning(null); if (take.clock) take.judge.stop(takeTime(performance.now() - 90 - late)); }
    else if (at != null) played(midi - ALTO_TRANSPOSITION, at - late);
    if (cents != null) showTuning(cents, midi - ALTO_TRANSPOSITION);
    return;
  }
  if (type === 'off') { ear.note = null; showTuning(null); if (measuring) { measuring.holder.rest(); $('measure-hold').value = 0; } return; }
  if (measuring) { if (exact != null) measure(exact, steady); return; }
  if (cents != null) showTuning(cents, midi - ALTO_TRANSPOSITION);
  if (type === 'tune') return;
  const next = BY_MIDI.get(midi - ALTO_TRANSPOSITION);
  if (!next) { if (steady) say('Esta nota fica fora da extensão do sax alto.'); return; }
  const fresh = type === 'attack' || next !== ear.note;
  if (fresh) ear.used = false;
  ear.note = next;
  if (!run) {
    if (!fresh || next === note) return;
    release();
    shown = new Set(next.keys);
    showNote(next, shown);
    say();
    draw();
    return;
  }
  if (run.locked || ear.used) return;
  if (next === run.note) {
    ear.used = true;
    hit({ silent: true });
  } else if (steady) {
    ear.used = true;
    run.slips++;
    run.missed++;
    const apart = next.midi - run.note.midi;
    const what = Math.abs(apart) === 12 ? `Saiu uma oitava ${apart > 0 ? 'acima' : 'abaixo'}.` : `Saiu ${name(next.pitch)}.`;
    say(run.kind === 'practice' && prefs.hideNames ? `${what} Não é essa.` : `${what} A nota é ${name(run.items[run.i].pitch)}.`, 'bad');
  }
}

function earLabel() {
  for (const id of ['ear', 'bar-ear']) $(id).setAttribute('aria-pressed', String(!!ear));
  $('tuner').hidden = !ear;
  tunerPage.micOn(!!ear);
  showTuning(null);
  $('mic-test').textContent = ear ? 'Desligar o microfone' : 'Testar o microfone';
  showLevel(null);
}

// O reconhecimento conta com o que já se mediu deste sax.
function useTuning() {
  tunerPage.learn(tuned.notes);
  if (!ear) return;
  const off = measuring ? () => 0 : offsets(tuned.notes);
  ear.tracker.offset = (midi) => off(midi - ALTO_TRANSPOSITION);
}

async function toggleEar() {
  if (ear) { ear.close(); ear = null; earLabel(); stopMeasuring(); say(); return; }
  try {
    const next = { note: null, used: false };
    Object.assign(next, await openEar((event) => { if (ear === next) heard(event); }, {
      device: prefs.mic,
      onLost: () => { if (ear === next) { ear = null; earLabel(); stopMeasuring(); say('O microfone foi desligado.', 'bad'); } },
    }));
    ear = next;
    useTuning();
    earLabel();
    listMicrophones();
    say('Ouvindo. O som fica só neste computador.');
  } catch (error) { say(error.message, 'bad'); }
}
for (const id of ['ear', 'bar-ear', 'mic-test', 'tuner-start', 'tuner-stop']) $(id).addEventListener('click', toggleEar);

// ---------------------------------------------------------------- microfone, nos Ajustes
let levelAt = 0;
let quietSince = 0;
function showLevel(volume, clipped = false) {
  if ($('settings').hidden || !$('mic-settings').open) return;
  const now = performance.now();
  if (volume != null && now - levelAt < 60) return;
  levelAt = now;
  const part = volume ? Math.max(0, Math.min(1, 1 + (20 * Math.log10(volume)) / 60)) : 0;    // 60 dB na barra
  $('mic-level').firstElementChild.style.width = `${Math.round(part * 100)}%`;
  $('mic-level').classList.toggle('clipped', clipped);
  $('mic-level').classList.toggle('low', part < 0.35);
  if (part >= 0.35) quietSince = now;
  const text = volume == null ? 'Teste o microfone para ver se o som do sax chega bem.'
    : clipped ? 'Está estourando. Afaste o microfone ou baixe o volume dele no Windows.'
      : now - quietSince < 1500 ? 'O som está chegando bem.' : 'Toque uma nota. Se a barra quase não andar, aproxime o microfone.';
  if ($('mic-state').textContent !== text) $('mic-state').textContent = text;
}

async function listMicrophones() {
  let found = [];
  try { found = await microphones(); } catch { /* sem permissão ainda: fica só o padrão */ }
  $('mic').replaceChildren(new Option('O padrão do computador', ''), ...found.map((m) => new Option(m.name, m.id)));
  $('mic').value = found.some((m) => m.id === prefs.mic) ? prefs.mic : '';
}
$('mic').addEventListener('change', async (event) => {
  setPref('mic', event.target.value);
  if (ear) { await toggleEar(); await toggleEar(); }
});
$('mic-settings').addEventListener('toggle', () => { listMicrophones(); tuningLabel(); showLevel(null); });

// ---------------------------------------------------------------- a afinação do sax
const signed = (cents) => (cents ? `${cents > 0 ? '+' : '−'}${Math.abs(cents)}` : '0');
// Há dois Dós entre as notas medidas: diz qual.
function fullName({ midi, pitch }) {
  const place = midi <= 64 ? ' grave' : midi < 72 ? '' : midi <= 76 ? ' do meio' : ' agudo';
  return name(pitch) + place;
}
const tunedCount = () => Object.keys(tuned.notes).length;

function tuningLabel() {
  $('tuning-state').textContent = tunedCount()
    ? `Medido em ${new Date(tuned.date).toLocaleDateString('pt-BR')}. O site usa esta medição para reconhecer as suas notas.`
    : 'Se o site mostra outra nota, meça: você segura nove notas e ele aprende como o seu sax soa. Toque alguns minutos antes, porque sax frio sai baixo.';
  $('tuning-measure').textContent = tunedCount() ? 'Medir de novo' : 'Medir meu sax';
  $('tuning-forget').hidden = !tunedCount();
}

async function startMeasuring() {
  openSettings(false);
  setMode('explore');
  if (!ear) await toggleEar();
  if (!ear) return;           // sem microfone: o motivo já está na tela
  measuring = { i: -1, holder: new Holder(), notes: {} };
  useTuning();
  app.classList.add('measuring');
  $('measure').hidden = $('measure-live').hidden = false;
  $('measure-result').hidden = true;
  nextToMeasure();
}

function nextToMeasure() {
  measuring.i++;
  if (measuring.i >= TO_MEASURE.length) { finishMeasuring(); return; }
  const next = noteFor(TO_MEASURE[measuring.i]);
  measuring.holder.clear();
  shown = new Set(next.keys);
  showNote(next);
  draw();
  $('measure-hold').value = 0;
  $('measure-count').textContent = `Nota ${measuring.i + 1} de ${TO_MEASURE.length}`;
  say(`Toque ${fullName(next)} e segure firme, sem tentar corrigir, até a barra encher.`);
}

function measure(exact, steady) {
  const wanted = noteFor(TO_MEASURE[measuring.i]);
  const sounding = wanted.midi + ALTO_TRANSPOSITION;
  const got = measuring.holder.feed(exact, sounding, performance.now());
  if (!got) {
    $('measure-hold').value = 0;
    showTuning(null);
    const other = BY_MIDI.get(Math.round(exact) - ALTO_TRANSPOSITION);
    if (steady && other && measuring.holder.taken == null) {
      const apart = other.midi - wanted.midi;
      say(Math.abs(apart) === 12 ? `Saiu uma oitava ${apart > 0 ? 'acima' : 'abaixo'}. Tente de novo.`
        : `Chegou ${fullName(other)}. Confira os dedos e se as chaves fecham até o fim, ou pule esta nota.`, 'bad');
    }
    return;
  }
  showTuning((exact - sounding) * 100, wanted.midi);
  $('measure-hold').value = got.part;
  const asked = `Toque ${fullName(wanted)} e segure firme, sem tentar corrigir, até a barra encher.`;
  const doubt = `Soa ${name(BY_MIDI.get(wanted.midi + (exact > sounding ? 1 : -1))?.pitch ?? wanted.pitch)}. Se os dedos estão certos, continue segurando.`;
  if (steady || got.far != null) { const text = got.far ? doubt : asked; if ($('status').textContent !== text) say(text); }
  if (got.cents == null) return;
  measuring.notes[wanted.midi] = got.cents;
  nextToMeasure();
}

function stopMeasuring() {
  if ($('measure').hidden) return;
  measuring = null;
  useTuning();
  app.classList.remove('measuring');
  $('measure').hidden = true;
}

function finishMeasuring() {
  const { notes } = measuring;
  measuring = null;
  shown = null;
  showNote(null);
  draw();
  if (Object.keys(notes).length < 3) {
    stopMeasuring();
    say('Preciso de pelo menos três notas para conhecer o seu sax.', 'bad');
    return;
  }
  tuned = { notes, date: new Date().toISOString() };
  save('sax-trainer.tuning.v1', tuned);
  useTuning();
  tuningLabel();
  title('Assim soa o seu sax', true);
  say();
  $('measure-notes').replaceChildren(...Object.entries(notes).map(([midi, cents]) => {
    const row = document.createElement('li');
    row.classList.toggle('fine', Math.abs(cents) <= 12);
    const label = document.createElement('span');
    label.textContent = fullName(BY_MIDI.get(Number(midi)));
    const gauge = document.createElement('div');
    gauge.className = 'gauge';
    const dot = document.createElement('i');
    dot.style.left = `${50 + Math.max(-46, Math.min(46, cents * 0.58))}%`;
    gauge.append(dot);
    const value = document.createElement('span');
    value.className = 'cents';
    value.textContent = signed(cents);
    row.append(label, gauge, value);
    return row;
  }));
  $('measure-advice').replaceChildren(...[...advice(notes), 'A partir de agora o site reconhece as notas contando com isto.'].map((text) => Object.assign(document.createElement('p'), { textContent: text })));
  $('measure-live').hidden = true;
  $('measure-result').hidden = false;
}

function advice(notes) {
  const { millimetres, odd } = diagnose(notes);
  const values = Object.values(notes);
  if (values.every((c) => Math.abs(c) <= 12)) return ['Seu sax está afinado. Não precisa mexer na boquilha.'];
  const out = [];
  const step = Math.min(5, Math.round(Math.abs(millimetres)));
  if (step >= 2) {
    out.push(millimetres > 0 ? `No geral ele está alto. Puxe a boquilha uns ${step} mm para fora e meça de novo.`
      : `No geral ele está baixo. Empurre a boquilha uns ${step} mm para dentro e meça de novo.`);
    if (millimetres > 15) out.push('É muito para ser só isso. Tire a boquilha com a palheta e sopre nela sozinha: deve soar Lá, 880 Hz. Se soar mais alto, você está mordendo demais.');
    else if (millimetres > 8) out.push('É bastante: morder forte a boquilha também sobe as notas. Solte um pouco a mordida.');
  }
  const [worst] = odd;
  if (worst) {
    const which = fullName(BY_MIDI.get(worst.midi));
    out.push(worst.cents > 0 ? `${which} sai alto mesmo descontando a boquilha. Veja se as chaves desta nota fecham até o fim e se nenhum outro dedo encosta em uma chave.`
      : `${which} sai baixo mesmo descontando a boquilha. Sopre com o ar mais firme e veja se as chaves que deviam ficar abertas estão abertas.`);
  }
  if (!out.length) out.push('Ele está perto do certo; o resto se ajusta tocando.');
  return out;
}

for (const id of ['tuning-measure', 'tuner-guided']) $(id).addEventListener('click', startMeasuring);

// ---------------------------------------------------------------- afinador
const tunerPage = new TunerPage({
  notes: NOTES,
  short: (n) => name(n.pitch),
  full: fullName,
  advise: (known) => advice(known).slice(0, 2),
  reference: prefs.a4,
  onReference: (hertz) => setPref('a4', hertz),
  onTone: (midi) => playTone(midiToFrequency(midi + ALTO_TRANSPOSITION) * (prefs.a4 / 440)),
  calm,
});
let lent = false;             // o microfone foi ligado pelo afinador, e sai com ele

// Com a permissão já dada, abrir o afinador é pedir para ele ouvir.
async function openTuner() {
  tunerPage.learn(tuned.notes);
  tunerPage.open();
  if (ear) return;
  lent = true;
  let allowed = false;
  try { allowed = (await navigator.permissions.query({ name: 'microphone' })).state === 'granted'; } catch { /* navegador sem essa pergunta: espera o botão */ }
  if (allowed && mode === 'tuner' && !ear) toggleEar();
}

function closeTuner() {
  tunerPage.close();
  if (lent && ear) toggleEar();
  lent = false;
}
$('measure-again').addEventListener('click', startMeasuring);
$('measure-skip').addEventListener('click', nextToMeasure);
$('measure-cancel').addEventListener('click', quit);
$('measure-done').addEventListener('click', quit);
$('tuning-forget').addEventListener('click', () => {
  tuned = { notes: {}, date: '' };
  save('sax-trainer.tuning.v1', tuned);
  useTuning();
  tuningLabel();
});

// ---------------------------------------------------------------- teclas
function press(key) {
  if (measuring) quit();
  if (listening || working) { stopAll(); mechanisms.phase('home'); }
  shown = null;
  if (key && run && !run.locked && isSlip(run.note, key)) {
    run.slips++;
    run.missed++;
    chart.slip(key);
    say(`${KEYS[key].label} não entra nesta nota.`, 'bad');
  }
}

// Espera um instante: os dedos nunca chegam nem saem todos juntos.
function changed() {
  clearTimeout(settle);
  touchedAt = performance.now();
  settle = setTimeout(evaluate, 45);
  draw();
}

function evaluate(attack = false) {
  const keys = playerKeys();
  const found = identify(keys);
  if (take) {
    const at = attack ? performance.now() : touchedAt;
    // o Dó♯ do meio é com tudo solto: só conta se for a vez dele
    if (found && (keys.size || attack || (take.clock && take.judge.expected(takeTime(at)) === found.note.midi))) {
      noteOn(found.note.midi, { tongue: attack });
      played(found.note.midi, at);
    } else { noteOff(); if (take.clock) take.judge.stop(takeTime(at)); }
    return;
  }
  if (run) {
    if (run.locked) return;
    const match = found?.note === run.note;
    if (!match) {
      if (run.tongue) { run.tongue = false; $('tongue').hidden = true; say(); }
      if (found && keys.size && run.kind === 'song') noteOn(found.note.midi);
      else noteOff();
    } else if (!run.tongue || attack) hit();
    return;
  }
  if (mode !== 'explore') {
    if (found && keys.size) noteOn(found.note.midi);
    else noteOff();
    return;
  }
  if (found && (keys.size || attack)) {
    noteOn(found.note.midi, { tongue: attack });
    showNote(found.note);
    say(found.name ? `Digitação alternativa: ${found.name}.` : '');
  } else {
    noteOff();
    if (!keys.size) { showNote(null); say(); } else say('Continue: esta combinação ainda não forma uma nota.');
  }
}

function toggleKey(key) {
  // clicar no diagrama parte da digitação mostrada
  if (shown && !listening) { latched.clear(); for (const k of shown) latched.add(k); }
  const down = !latched.has(key);
  press(down ? key : null);
  if (down) latched.add(key); else latched.delete(key);
  changed();
}

function release() {
  held.clear();
  latched.clear();
  shown = null;
}

function stopAll() {
  job++;
  clearTimeout(settle);
  noteOff();
  stopBand();
  keepAwake(false);
  if (listening || working) { listening = working = false; shown = null; }
  if (run) { run = null; renderScore(); }
  if (take) { clearInterval(take.timer); take = null; }
  stopMeasuring();
  controls();
}

window.addEventListener('keydown', (event) => {
  if (editing && !panel.open && $('settings').hidden && !event.target.matches?.('input:not([type=checkbox]):not([type=range]), select, textarea') && editKey(event)) { event.preventDefault(); return; }
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.target.matches?.('input:not([type=checkbox]):not([type=range]), select, textarea')) return;
  if (!$('pages').hidden) { if (event.code === 'Escape') closePages(); return; }
  const settingsOpen = !$('settings').hidden;
  if (event.code === 'Escape') {
    if (panel.open) panel.toggle(panel.opener, false);
    else if (settingsOpen) openSettings(false);
    else if (mode === 'mechanisms') closeMechanism();
    else if (!$('take').hidden && !take) $('take').hidden = true;
    else if (run || listening || take || marking || !$('measure').hidden) quit();
    else if (expanded) expand(false);
    return;
  }
  if (mode === 'tuner') return;     // aqui quem toca é o sax
  if (event.code === 'KeyP' && mode === 'songs' && !event.repeat) { expand(!expanded); return; }
  if (event.code === 'KeyO' && expanded && !event.repeat) { setPeek(!peek); return; }
  if (settingsOpen && !event.repeat && event.code === 'KeyH') { stage.toggleDebug(); return; }
  if (settingsOpen && !event.repeat && event.code === 'KeyG') {
    const side = event.shiftKey ? 'R' : 'L';
    $('hands-state').textContent = `Mão ${side === 'L' ? 'esquerda' : 'direita'}: ${stage.turnHand(side)}.`;
    return;
  }
  if (event.code === 'Space') {
    if (event.target.matches?.('button, summary, input')) return;
    event.preventDefault();
    if (!event.repeat) evaluate(true);
    return;
  }
  if (event.code === 'ArrowRight' || event.code === 'ArrowLeft') {
    if (run || take || event.target.matches?.('input')) return;
    if (mode === 'mechanisms') { event.preventDefault(); stepMechanism(event.code === 'ArrowRight' ? 1 : -1); return; }
    const list = mode === 'explore' ? NOTES : mode === 'songs' && !isSheet() ? song().items : [];
    const step = event.code === 'ArrowRight' ? 1 : -1;
    let i = score.current < 0 ? (step > 0 ? 0 : list.length - 1) : score.current + step;
    while (list[i] && !list[i].pitch) i += step;
    if (list[i]) { event.preventDefault(); pickOnScore(i); }
    return;
  }
  const key = KEYBOARD[event.code];
  if (!key || event.repeat) return;
  if (prefs.latch) { toggleKey(key); return; }
  press(key);
  latched.clear();
  held.add(key);
  changed();
});

window.addEventListener('keyup', (event) => {
  const key = KEYBOARD[event.code];
  if (key && held.delete(key)) changed();
});
// Trocar de janela com uma tecla apertada não pode deixá-la presa.
window.addEventListener('blur', () => { if (held.size) { held.clear(); changed(); } });
// Botão clicado com o mouse solta o foco, para Espaço voltar a ser a língua.
document.addEventListener('click', (event) => { if (event.detail) event.target.closest?.('button')?.blur(); });

// ---------------------------------------------------------------- pauta e botões
function renderScore() {
  if (mode === 'mechanisms' || mode === 'tuner') return;
  const style = prefs.names;
  if (isSheet()) {
    score.page = expanded;
    showSheet();
    return;
  }
  if (mode === 'explore') {
    score.render(scaleMarkup(NOTES, { style, mastered: (p) => isMastered(stats, p) }), { fill: true, label: 'Todas as notas do sax' });
  } else if (mode === 'songs') {
    const { items, meter, key, changes, numbers, marks, title: label } = song();
    const lineWidth = expanded ? score.el.clientWidth / (window.innerWidth > 900 ? 1.3 : 1) : 0;
    score.render(melodyMarkup(items, { style, meter, key, changes, numbers, marks, lineWidth, loop: loop?.song === song().id ? loop : null, editing }), { page: expanded, label });
  } else if (run) {
    score.render(melodyMarkup(run.items, { style, names: !prefs.hideNames }), { fill: false, label: 'Notas do exercício' });
  } else {
    score.render(scaleMarkup(level().notes, { style, mastered: (p) => isMastered(stats, p) }), { fill: false, label: `Notas do grupo ${level().name}` });
  }
}

// Desenha de novo sem perder o ponto da música nem as notas já tocadas.
function redraw() {
  // a página original se ajusta sozinha à largura
  if (isSheet() && score.page === expanded) { sheet.settle(); return; }
  const { current, page, el } = score;
  const { scrollTop } = el;
  renderScore();
  if (page && score.page) el.scrollTop = scrollTop;      // redesenhar não tira a pessoa do lugar
  run?.marks.forEach((kind, i) => score.mark(i, kind));
  if (mode === 'songs' && judged.song === song().id) judged.kinds.forEach((kind, i) => score.judge(i, kind));
  score.setCurrent(current);
}

function expand(on, { animate = true } = {}) {
  if (on === expanded) return;
  expanded = on;
  if (!on) setEditing(false);
  peek = peek && on;
  const apply = () => {
    app.classList.toggle('expanded', expanded);
    $('score-bar').hidden = !expanded;
    setPeek(peek);
  };
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!animate || calm || !document.startViewTransition) { apply(); return; }
  document.documentElement.classList.toggle('folha-desce', !on);
  // se outra começar antes do fim, o navegador pula esta: não é erro
  document.startViewTransition(apply).ready.catch(() => {});
}

function setPeek(on) {
  const before = app.classList.contains('peek');
  peek = on;
  app.classList.toggle('peek', on);
  $('bar-peek').setAttribute('aria-pressed', String(on));
  if (before !== on || score.page !== expanded) redraw();
  draw();
}

function quit() {
  if (take) { finishTake(); return; }
  marking = null;
  loopLabel();
  stopAll();
  release();
  showNote(null);
  say();
  draw();
}

function controls() {
  $('bar-play').textContent = run || take ? 'Parar' : 'Tocar';
  $('song-play').textContent = take ? 'Parar' : 'Tocar';
  $('bar-listen').textContent = listening ? 'Parar' : 'Ouvir';
  app.classList.toggle('running', !!run);
  $('run').hidden = !run;
  $('tongue').hidden = !run?.tongue;
  $('scale-play').textContent = listening ? 'Parar' : 'Tocar todas as notas';
  $('song-listen').textContent = listening ? 'Parar' : 'Ouvir';
  const mastered = NOTES.filter((n) => isMastered(stats, n.pitch)).length;
  $('mastery').textContent = mastered ? `Você domina ${mastered} de ${NOTES.length} notas, marcadas com um ponto na pauta.` : '';
}

function setMode(next) {
  if (panel.open) panel.toggle(panel.opener, false);
  mechanisms.close();
  stopAll();
  release();
  $('take').hidden = true;
  if (mode === 'tuner') closeTuner();
  mode = next;
  if (next === 'tuner') openTuner();
  stage.parts.open(next === 'mechanisms');
  if (next !== 'songs') expand(false, { animate: false });
  app.dataset.mode = next;
  sheet.clear();
  score.current = -1;
  setEditing(false);
  $('bar-edit').hidden = !(next === 'songs' && canEdit(song()) && !isSheet());
  app.classList.toggle('is-sheet', isSheet());
  app.classList.toggle('silent', next === 'songs' && !playable());
  $('sheet-hint').hidden = next !== 'songs' || playable();
  $('bar-sign').hidden = true;
  const both = next === 'songs' && song().kind === 'sheet' && playable();
  for (const id of ['song-original', 'bar-original']) {
    $(id).hidden = !both;
    $(id).setAttribute('aria-pressed', String(prefs.original));
  }
  for (const button of $('modes').children) button.setAttribute('aria-pressed', String(button.dataset.mode === next));
  $('song-bpm-row').hidden = !(next === 'songs' && song().auto);
  $('song-bpm').value = song().bpm ?? '';
  bandLabels();
  marking = null;
  loopLabel();
  if (next === 'songs') showChosenSong();
  $('practice-start').textContent = 'Começar';
  renderScore();
  showNote(null);
  say();
  draw();
  if (next === 'songs') learn(song());
}

// Traz a música escolhida para dentro da lista visível, sem mexer na página.
function showChosenSong() {
  const list = $('song-scroll');
  const view = list.getBoundingClientRect();
  const box = $('song-list').querySelector('[aria-pressed="true"]')?.getBoundingClientRect();
  if (!box) return;
  if (box.top < view.top) list.scrollTop += box.top - view.top - 30;
  else if (box.bottom > view.bottom - 24) list.scrollTop += box.bottom - view.bottom + 40;
}

function renderSongs() {
  const groups = [['Para começar', SONGS.filter((s) => !s.hard)], ['Mais difíceis', SONGS.filter((s) => s.hard)], ['Suas partituras', [...local, ...mine]]];
  $('song-list').replaceChildren(...groups.filter(([, list]) => list.length).flatMap(([heading, list]) => {
    const head = document.createElement('h2');
    head.textContent = heading;
    return [head, ...list.map((s) => {
      const button = document.createElement('button');
      const label = document.createElement('span');
      const range = document.createElement('small');
      label.textContent = s.title;
      range.textContent = s.kind === 'sheet' && !s.items.length ? `${s.pages} ${s.pages === 1 ? 'página' : 'páginas'}` : `${s.range} notas`;
      button.append(label, range);
      button.title = s.kind === 'sheet' ? 'Partitura original' : `${s.by[0].toUpperCase()}${s.by.slice(1)}, ${s.meter}${s.from ? `. Edição: ${s.from}` : ''}`;
      button.setAttribute('aria-pressed', String(s.id === song().id));
      button.addEventListener('click', () => { setPref('song', s.id); renderSongs(); setMode('songs'); });
      return button;
    })];
  }));
  const own = mine.includes(song());
  $('song-remove').hidden = !own;
  $('song-add').hidden = !(own && song().sheets) || !!song().loose;
  const parts = song().choose || song().sheets || opened.has(song().id) ? song().parts : [];
  $('song-part-remove').hidden = !(own && song().sheets?.length > 1);
  for (const id of ['song-part', 'bar-part']) {
    $(`${id}-row`).hidden = parts.length < 2;
    $(id).replaceChildren(...parts.map((p) => new Option(p.name, p.id, false, p.id === song().part)));
  }
}

// ---------------------------------------------------------------- partituras da pessoa
function keepScores() {
  try { localStorage.setItem('sax-trainer.scores.v1', JSON.stringify({ list: mine.filter((s) => !s.loose).map(({ voices, ...s }) => s) })); return true; } catch { return false; }
}

// O arquivo inteiro fica guardado: sem ele não há troca de parte nem vozes juntas.
async function reopenScores() {
  const list = mine.filter((s) => s.kind !== 'sheet' && s.parts?.length > 1);
  await Promise.all(list.map(async (s) => {
    try {
      const [file] = await loadPages(s.id);
      const xml = await file.text();
      const { voices } = parseMusicXML(xml, s.part);
      opened.set(s.id, xml);
      s.voices = voices;
    } catch { /* aberta antes de o arquivo ser guardado: segue com a parte que tem */ }
  }));
  if (list.includes(song())) { renderSongs(); bandLabels(); }
}

function addScore(id, xml, fallback, part) {
  const read = parseMusicXML(xml, part);
  const next = finishSong({ ...read, id, title: read.title ?? fallback });
  const at = mine.findIndex((s) => s.id === id);
  if (at < 0) mine.push(next); else mine[at] = next;
  if (!opened.has(id)) savePages(id, [new Blob([xml])]).catch(() => {});
  opened.set(id, xml);
  const kept = keepScores();
  setPref('song', id);
  renderSongs();
  setMode('songs');
  say([
    `${next.parts.find((p) => p.id === next.part).name}: ${plural(next.items.at(-1).bar + 1, 'compasso', 'compassos')}.`,
    rewritten(next),
    next.skipped ? 'Os saltos D.S., D.C. e coda não são seguidos.' : '',
    kept ? '' : 'Não coube no navegador: vai sumir ao fechar a página.',
  ].filter(Boolean).join(' '));
}

// O que mudou ao passar a parte de outro instrumento para o sax alto.
function rewritten({ shift, octave, moved }) {
  const other = shift !== ALTO_TRANSPOSITION ? `Reescrita para o sax alto${octave ? `, ${Math.abs(octave)} ${Math.abs(octave) > 1 ? 'oitavas' : 'oitava'} ${octave > 0 ? 'acima' : 'abaixo'}` : ''}.` : '';
  return [other, moved ? `${moved} ${moved > 1 ? 'notas mudaram' : 'nota mudou'} de oitava para caber no sax.` : ''].filter(Boolean).join(' ');
}

// Troca a parte na tela sem sair do compasso em que se está.
function choosePart(id) {
  const old = song();
  const bar = old.items[score.current]?.bar;
  if (old.choose) {
    setPref('parts', { ...prefs.parts, [old.id]: id });
    local[local.indexOf(old)] = old.choose(id);
    renderSongs();
    setMode('songs');
    say(rewritten(song()));
  } else if (old.sheets) {
    old.part = id;
    compose(old);
    keepScores();
    renderSongs();
    setMode('songs');
    say(old.auto ? rewritten(old) : 'Lendo as notas desta parte.');
  } else addScore(old.id, opened.get(old.id), old.title, id);
  const i = bar == null ? -1 : song().items.findIndex((item) => item.bar >= bar && item.pitch && !item.tied);
  if (i >= 0) setCurrent(i);
}

let adding = null;             // a partitura que vai ganhar outra parte
$('song-open').addEventListener('click', () => { adding = null; $('song-file').click(); });
$('song-add').addEventListener('click', async () => {
  adding = song();
  // o PDF fica guardado com a partitura; se não coube, a pessoa mostra de novo onde está
  const [file] = await loadPages(`${adding.id}:pdf`).catch(() => null) ?? [];
  if (!file) { say('Escolha o PDF de novo.'); $('song-file').click(); return; }
  const into = adding;
  adding = null;
  try { await choosePages(file, into); } catch (error) { say(error.message, 'bad'); }
});
$('song-file').addEventListener('change', async (event) => {
  const [file] = event.target.files;
  const into = adding;
  event.target.value = '';
  adding = null;
  if (!file) return;
  try {
    if (await isPdf(file)) { await choosePages(file, into); return; }
    if (into) { say('Este arquivo não é um PDF.', 'bad'); return; }
    addScore(`minha-${Date.now()}`, await readFile(file), file.name.replace(/\.\w+$/, ''));
  } catch (error) { say(error.message, 'bad'); }
});
// Escolher, num PDF com a banda inteira, as páginas da parte que interessa.
let pdf = null;
let chosen = new Set();
let source = null;            // o arquivo aberto, para guardar com a partitura
let receiver = null;           // partitura que recebe a parte; null: partitura nova
$('pages-instrument').append(...INSTRUMENTS.map((i) => new Option(i.name, i.id)));

function closePages() {
  pdf?.close();
  pdf = null;
  $('pages').hidden = true;
  $('pages-grid').replaceChildren();
}

function markPages(write = true) {
  [...$('pages-grid').children].forEach((button, i) => button.setAttribute('aria-pressed', String(chosen.has(i))));
  if (write) $('pages-list').value = formatPages(chosen);
  $('pages-open').disabled = !chosen.size;
}

async function choosePages(file, into = null) {
  say('Abrindo o PDF…');
  pdf = await openPdf(file);
  say();
  source = file;
  receiver = into;
  const mineNow = pdf;
  $('pages-title').textContent = into ? `Outra parte de “${into.title}”` : 'Que páginas são a sua parte?';
  $('pages-name-row').hidden = !!into;
  $('pages-open').textContent = into ? 'Adicionar' : 'Abrir';
  $('pages-instrument').value = into ? INSTRUMENTS.find((i) => !into.sheets.some((p) => p.instrument === i.id)).id : 'alto';
  chosen = new Set(into ? [] : pdf.count <= 4 ? Array.from({ length: pdf.count }, (_, i) => i) : [0]);
  $('pages-name').value = file.name.replace(/\.pdf$/i, '').replace(/^[0-9a-f]{10,}[_-]/i, '').replace(/[_\s]+/g, ' ').trim().slice(0, 60);
  $('pages-status').textContent = `${pdf.count} páginas. Clique nas ${into ? 'dessa' : 'da sua'} parte ou escreva os números, como 1-3.`;
  $('pages').hidden = false;
  const watch = new IntersectionObserver((entries) => entries.forEach(async ({ isIntersecting, target }) => {
    if (!isIntersecting) return;
    watch.unobserve(target);
    const small = await mineNow.draw(Number(target.dataset.i), 460).catch(() => null);
    if (small && pdf === mineNow) target.prepend(small);
  }), { root: $('pages-grid'), rootMargin: '300px' });
  $('pages-grid').replaceChildren(...Array.from({ length: pdf.count }, (_, i) => {
    const button = document.createElement('button');
    const number = document.createElement('span');
    button.dataset.i = i;
    button.setAttribute('aria-label', `Página ${i + 1}`);
    number.textContent = i + 1;
    button.append(number);
    button.addEventListener('click', () => { if (!chosen.delete(i)) chosen.add(i); markPages(); });
    watch.observe(button);
    return button;
  }));
  markPages();
  $('pages-list').focus();
  $('pages-list').select();
  if (into || pdf.count <= 4) return;
  // PDF com texto: acha sozinho as páginas do sax alto, se a pessoa ainda não mexeu
  const before = formatPages(chosen);
  const found = findPart(await mineNow.heads().catch(() => []));
  if (!found || pdf !== mineNow || formatPages(chosen) !== before) return;
  chosen = new Set(found.pages);
  markPages();
  $('pages-grid').children[found.pages[0]].scrollIntoView({ block: 'nearest' });
  $('pages-status').textContent = `Pelo texto do PDF, o sax alto está ${found.pages.length > 1 ? 'nas páginas' : 'na página'} ${formatPages(chosen)}. Confira nas miniaturas.`;
}

$('pages-list').addEventListener('input', (event) => {
  chosen = new Set(parsePages(event.target.value, pdf.count) ?? []);
  markPages(false);
});
$('pages-cancel').addEventListener('click', closePages);
$('pages-open').addEventListener('click', async () => {
  const list = [...chosen].sort((a, b) => a - b);
  const from = pdf;
  const file = source;
  const into = receiver;
  const id = into?.id ?? `minha-${Date.now()}`;
  const s = into ?? { id, kind: 'sheet', title: $('pages-name').value.trim() || 'Partitura', by: 'partitura sua', sheets: [], items: [] };
  const part = newPart(s, $('pages-instrument').value, list.length);
  const key = pagesKey(s, part);
  $('pages-open').disabled = true;
  try {
    const blobs = [];
    for (const [k, i] of list.entries()) {
      $('pages-status').textContent = `Preparando a página ${k + 1} de ${list.length}…`;
      blobs.push(await toBlob(await from.draw(i)));
      if (pdf !== from) return;            // cancelou no meio
    }
    let kept = true;
    try { await savePages(key, blobs); } catch { kept = false; }
    openSheet(key, blobs).catch(() => {});
    s.sheets.push(part);
    if (into) {
      s.voices = voicesOf(s);
      s.parts = s.sheets.map(({ id: k, name: label }) => ({ id: k, name: label }));
      setPref('band', { ...prefs.band, [id]: [...new Set([...prefs.band[id] ?? [], part.id])] });
      keepScores();
      closePages();
      renderSongs();
      setMode('songs');
      say(`${part.name} entrou. Lendo as notas para tocar junto.${kept ? '' : ' As páginas não couberam no navegador: ao reabrir, só as notas ficam.'}`);
      return;
    }
    savePages(`${id}:pdf`, [file]).catch(() => {});
    if (!kept) s.loose = true;
    mine.push(compose(s));
    if (kept) keepScores();
    closePages();
    setPref('song', id);
    renderSongs();
    setMode('songs');
    expand(true);
    say(kept ? 'Lendo as notas para poder tocar. Enquanto isso, clique numa nota para ver no sax.' : LOOSE);
  } catch (error) {
    $('pages-status').textContent = error.message;
    $('pages-open').disabled = false;
  }
});

for (const id of ['song-part', 'bar-part']) $(id).addEventListener('change', (event) => { choosePart(event.target.value); event.target.blur(); });
for (const id of ['song-band', 'bar-band']) $(id).addEventListener('click', (event) => {
  if (!panel.open) panel.render({ voices: voicesNow(), part: song().part, picked: prefs.band[song().id] ?? [], own: prefs.own });
  panel.toggle(event.currentTarget);
});
$('band-all').addEventListener('click', () => panel.all(true));
$('band-none').addEventListener('click', () => panel.all(false));
$('band-volume').value = prefs.bandVolume;
$('band-volume').addEventListener('input', (event) => { setPref('bandVolume', Number(event.target.value)); setBandVolume(prefs.bandVolume / 100); });
setBandVolume(prefs.bandVolume / 100);
// a leitura não acha o andamento impresso: quem sabe é a pessoa
$('song-bpm').addEventListener('change', (event) => {
  const s = song();
  const bpm = Math.round(Number(event.target.value));
  if (!s.auto || !(bpm >= 30 && bpm <= 300)) { event.target.value = s.bpm; return; }
  if (listening) quit();
  s.bpm = bpm;
  keepScores();
});
const dropPages = (key) => { closeSheet(key); removePages(key).catch(() => {}); };
$('song-part-remove').addEventListener('click', () => {
  const s = song();
  const part = partOf(s);
  if (!confirm(`Remover a parte “${part.name}”? As outras ficam.`)) return;
  if (listening) quit();
  dropPages(pagesKey(s, part));
  s.sheets.splice(s.sheets.indexOf(part), 1);
  compose(s);
  setPref('band', { ...prefs.band, [s.id]: (prefs.band[s.id] ?? []).filter((id) => id !== part.id) });
  keepScores();
  renderSongs();
  setMode('songs');
});
$('song-remove').addEventListener('click', () => {
  if (!confirm(`Remover “${song().title}” deste navegador?`)) return;
  opened.delete(song().id);
  for (const key of song().sheets?.map((p) => pagesKey(song(), p)) ?? []) dropPages(key);
  for (const key of [song().id, `${song().id}:pdf`]) removePages(key).catch(() => {});
  mine.splice(mine.indexOf(song()), 1);
  keepScores();
  setPref('song', SONGS[0].id);
  renderSongs();
  setMode('songs');
});

$('modes').addEventListener('click', (event) => { const next = event.target.dataset.mode; if (next) setMode(next); });
$('scale-play').addEventListener('click', () => {
  if (listening) { quit(); return; }
  listen(NOTES.map((n) => ({ pitch: n.pitch, beats: 1 })), { beat: 700 });
});
$('song-listen').addEventListener('click', () => {
  if (listening) { quit(); return; }
  listen(song().items, { from: Math.max(0, score.current), beat: songBeat() });
});
// Troca entre a pauta do site e a página original, no mesmo ponto da música.
function showOriginal(on) {
  setEditing(false);
  setPref('original', on);
  $('bar-edit').hidden = !canEdit(song()) || isSheet();
  const { current } = score;
  const { ratio } = sheet;
  app.classList.toggle('is-sheet', isSheet());
  $('bar-sign').hidden = true;
  for (const id of ['song-original', 'bar-original']) $(id).setAttribute('aria-pressed', String(on));
  sheet.clear();
  sheet.ratio = ratio;
  renderScore();
  run?.marks.forEach((kind, i) => score.mark(i, kind));
  setCurrent(current);
}
for (const id of ['song-original', 'bar-original']) $(id).addEventListener('click', () => showOriginal(!prefs.original));
const playSong = () => { if (run || take) quit(); else if (prefs.inTime) perform(); else start('song'); };
$('song-play').addEventListener('click', playSong);
$('score-expand').addEventListener('click', () => expand(true));
$('bar-close').addEventListener('click', () => expand(false));
$('bar-peek').addEventListener('click', () => setPeek(!peek));
$('bar-play').addEventListener('click', playSong);
$('bar-listen').addEventListener('click', () => $('song-listen').click());
let drawnWidth = 0;
new ResizeObserver(() => {
  const width = score.el.clientWidth;
  if (isSheet()) sheet.settle();
  else if (expanded && width !== drawnWidth) redraw();
  drawnWidth = width;
}).observe($('score'));
$('practice-start').addEventListener('click', () => start('practice'));
$('reveal').addEventListener('click', () => { run.reveal = true; run.helped = true; draw(); });
$('tongue').addEventListener('click', () => evaluate(true));

const stop = document.createElement('button');
stop.textContent = 'Parar';
stop.addEventListener('click', quit);
$('run').lastElementChild.append(stop);

for (const l of LEVELS) $('level').append(new Option(l.name, l.id));
$('level').value = level().id;
$('level-about').textContent = level().about;
$('level').addEventListener('change', (event) => { setPref('level', event.target.value); $('level-about').textContent = level().about; setMode('practice'); });

const bindCheck = (id, pref, after = () => {}) => {
  $(id).checked = prefs[pref];
  $(id).addEventListener('change', (event) => { setPref(pref, event.target.checked); after(); });
};
bindCheck('hide-names', 'hideNames');
bindCheck('guide', 'guide');
const inTime = () => { $('in-time').checked = prefs.inTime; $('bar-time').setAttribute('aria-pressed', String(prefs.inTime)); };
bindCheck('in-time', 'inTime', inTime);
$('bar-time').addEventListener('click', () => {
  setPref('inTime', !prefs.inTime);
  inTime();
  if (!run && !take && !listening) say(prefs.inTime ? 'Tocar agora anda sozinho, com contagem, e marca o que saiu no tempo.' : 'Tocar agora espera você em cada nota.');
});
inTime();
$('mic-delay').value = prefs.micDelay;
bindCheck('metronome', 'metronome', () => bandChanged());
bindCheck('latch', 'latch', () => { release(); draw(); });

const TEMPO = ['tempo', 'bar-tempo'];
const tempo = () => { for (const id of TEMPO) { $(id).value = prefs.tempo; $(`${id}-value`).textContent = `${prefs.tempo}%`; } };
for (const id of TEMPO) $(id).addEventListener('input', (event) => { setPref('tempo', Number(event.target.value)); tempo(); });
// mudou o andamento no meio: segue dali no novo
for (const id of TEMPO) $(id).addEventListener('change', () => { if (listening && mode === 'songs') relisten(); else if (take) perform(); });
tempo();

// ---------------------------------------------------------------- vista e ajustes
$('view').addEventListener('change', (event) => { stage.look(event.target.value); event.target.blur(); });
// Mãos: inteiras, com os braços apagados, sem mãos. Cada clique passa para a próxima.
const HANDS = {
  on: { next: 'dim', pressed: 'true', name: 'Mãos', title: 'Clique para apagar os braços e deixar só as mãos' },
  dim: { next: 'off', pressed: 'mixed', name: 'Só as mãos', title: 'Clique para esconder as mãos' },
  off: { next: 'on', pressed: 'false', name: 'Mãos', title: 'Clique para mostrar as mãos e os braços' },
};
const handsLook = () => ({ true: 'on', false: 'off' })[prefs.hands] ?? (HANDS[prefs.hands] ? prefs.hands : 'on'); // antes era só sim ou não
const hands = () => {
  const { pressed, name, title } = HANDS[handsLook()];
  Object.assign($('hands-toggle'), { textContent: name, title }).setAttribute('aria-pressed', pressed);
  stage.setHands(handsLook());
};
$('hands-toggle').addEventListener('click', () => { setPref('hands', HANDS[handsLook()].next); hands(); });
hands();
const labels = () => { $('labels-toggle').setAttribute('aria-pressed', String(prefs.labels)); stage.setLabelsVisible(prefs.labels); };
$('labels-toggle').addEventListener('click', () => { setPref('labels', !prefs.labels); labels(); });
labels();

function openSettings(open) {
  $('settings').hidden = !open;
  $('settings-open').setAttribute('aria-expanded', String(open));
  (open ? $('settings-close') : $('settings-open')).focus({ preventScroll: true });
}
$('settings-open').addEventListener('click', () => openSettings($('settings').hidden));
$('settings-close').addEventListener('click', () => openSettings(false));

$('names').value = prefs.names;
$('names').addEventListener('change', (event) => { setPref('names', event.target.value); setMode(mode); });
const pitch = () => setTransposition(prefs.pitch === 'alto' ? ALTO_TRANSPOSITION : 0);
$('pitch').value = prefs.pitch;
$('pitch').addEventListener('change', (event) => { setPref('pitch', event.target.value); pitch(); });
pitch();
$('instrument').value = prefs.instrument;
if (prefs.instrument === 'synth') setInstrument('synth');
$('instrument').addEventListener('change', (event) => { setPref('instrument', event.target.value); setInstrument(prefs.instrument); });
$('room').value = prefs.room;
setRoom(prefs.room);
$('room').addEventListener('change', (event) => { setPref('room', event.target.value); setRoom(prefs.room); });
$('volume').value = prefs.volume;
$('volume').addEventListener('input', (event) => { setPref('volume', Number(event.target.value)); setVolume(prefs.volume / 100); });
setVolume(prefs.volume / 100);
$('reset-progress').addEventListener('click', () => {
  if (!confirm('Apagar os acertos guardados neste navegador?')) return;
  stats = {};
  save('sax-trainer.progress.v1', stats);
  setMode(mode);
});

// Onde os ombros ficam em relação à boca (ponta da boquilha).
if (stage.placement) {
  const STORE = 'sax-trainer.body.v1';
  const { body } = stage.placement.tune;
  Object.assign(body, load(STORE, body));
  const FIELDS = [
    ['dropL', 'Ombro esquerdo abaixo da boca', 0.05, 0.45],
    ['dropR', 'Ombro direito abaixo da boca', 0.05, 0.45],
    ['back', 'Ombros atrás da boca', -0.05, 0.25],
    ['halfWidth', 'Do pescoço a cada ombro', 0.1, 0.3],
    ['bodyShift', 'Corpo para a esquerda ou direita', -0.2, 0.2],
  ];
  for (const [key, label, min, max] of FIELDS) {
    const row = document.createElement('label');
    row.className = 'range';
    row.innerHTML = `<span>${label}: <output></output></span><input type="range" min="${min}" max="${max}" step="0.005">`;
    const input = row.querySelector('input');
    const show = () => { row.querySelector('output').textContent = `${Math.round(body[key] * 100)} cm`; };
    input.value = body[key];
    show();
    input.addEventListener('input', () => { body[key] = Number(input.value); show(); save(STORE, body); });
    $('arm-sliders').append(row);
  }
  $('arm-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(body));
      $('arm-copy').textContent = 'Valores copiados';
    } catch { $('arm-copy').textContent = 'O navegador não deixou copiar'; }
  });
}

renderSongs();
setMode('explore');
findLocal();
reopenScores();
