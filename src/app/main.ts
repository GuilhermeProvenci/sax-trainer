// Sax Trainer: junta a cena 3D, o diagrama, a pauta e o som.
// Regras em practice.js, linkage/motion do sax em sax-*.js, nada disso depende daqui.
import { createStage } from '../sax/stage.ts';
import { FingeringChart } from '../sax/fingering-chart.ts';
import { Score, VERDICTS, scaleMarkup, melodyMarkup } from '../score/score.ts';
import { KEYS } from '../sax/fingering.ts';
import { noteName, parsePitch, soundingPitch, midiToFrequency, ALTO_TRANSPOSITION } from '../core/notes.ts';
import { NOTES, LEVELS, noteFor, identify, isMatch, isSlip, isMastered, record, drawRound } from '../music/practice.ts';
import { SONGS, finish as finishSong } from '../music/songs.ts';
import { readFile, parseMusicXML } from '../music/musicxml.ts';
import { pitchOf } from '../score/sheet-reader.ts';
import { isPdf, openPdf, toBlob, savePages, removePages, loadPages, openSheet, readSong, closeSheet, parsePages, formatPages } from '../score/sheet-file.ts';
import { SheetView } from '../score/sheet-view.ts';
import { INSTRUMENTS, adopt, newPart, compose, correct, voicesOf, partOf, pagesKey, findPart, undo, canUndo, redo, canRedo, remember } from '../score/sheet-parts.ts';
import { FIGURES, canEdit, barState, nextDoubt, edit } from '../score/sheet-edit.ts';
import { arrange, ensemble, forAlto, rekey, timeline, pulse, tempoMap, isDrums } from '../music/arrangement.ts';
import { TONES, toneOf, inTone } from '../music/tone.ts';
import { writeNote, addBar, removeBar, setDynamic, dynamicAt, toData, emptyBar, rebar, overwrite } from '../music/writing.ts';
import * as area from '../music/selection.ts';
import { ideas, KINDS as IDEAS } from '../music/ideas.ts';
import { AddScore } from '../score/add-score.ts';
import { fetchScore } from '../music/library.ts';
import { FLAVORS } from '../audio/flavors.ts';
import { noteOn, noteOff, playNote, setInstrument, setTransposition, setVolume, setRoom, setStyle, playTone, unlockAudio, keepAwake, studio, isSounding, recordable } from '../audio/audio.ts';
import { openEar, microphones } from '../audio/ear.ts';
import { TO_MEASURE, Holder, offsets, diagnose } from '../audio/tuning.ts';
import { phrase } from '../music/expression.ts';
import { forceCurve, forceAt } from '../music/dynamics.ts';
import { Judge, KINDS } from '../music/timing.ts';
import { TunerPage } from '../audio/tuner-page.ts';
import { loadBand, startBand, stopBand, setActive, setBandVolume, setMix, isPlaying, setOwnGuitar } from '../audio/band.ts';
import { BandPanel } from '../audio/band-panel.ts';
import { VideoRoom } from '../video/video-room.ts';
import { cutBars } from '../video/video.ts';
import { MechanismPanel } from '../sax/mechanism-panel.ts';
import { MECHANISMS, PIECES, mechanismOf } from '../sax/mechanisms.ts';
import { createDrums } from '../drums/drums.ts';
import { createDrumDesk } from '../drums/drum-desk.ts';
import { createDrumPlugin } from '../drums/drum-plugin.ts';
import { createGuitar } from '../guitar/guitar3d.ts';
import { createGuitarDesk } from '../guitar/guitar-desk.ts';
import { MODELS as GUITARS, modelFor } from '../guitar/guitar-models.ts';
import { TONES as AMPS } from '../audio/guitar-tones.ts';
import { $, byId } from '../core/dom.ts';
import { siteUrl } from '../core/assets.ts';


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
  names: 'solfege', pitch: 'alto', instrument: 'recorded', volume: 70, latch: false, hands: 'on', labels: true, tempo: 100, guide: true, hideNames: false, level: 'first', song: 'ode', original: false,
  parts: {}, tones: {}, band: {}, own: true, group: {}, groupAlto: false, groupHear: true, flavor: 'natural', mix: {}, vibrato: 'natural', bright: 0, air: 0, keys: 0, echo: 100, scoreNames: true, scoreSize: 'normal', depth: 1, countIn: false, bandVolume: 70, metronome: false, faster: false, video: {}, mechanismSound: true, room: 'palco', mic: '', a4: 440, inTime: false, micDelay: 0,
});
const setPref = (key, value) => { prefs[key] = value; save('sax-trainer.settings.v1', prefs); };
// o ambiente padrão era a sala e ficou guardado sem ninguém escolher: passa para o palco, uma vez
if (!prefs.onStage) { if (prefs.room === 'sala') prefs.room = 'palco'; setPref('onStage', true); }
// sopro e ruído das chaves chegaram ligados sem ninguém pedir: desliga, uma vez
if (!prefs.quiet) { prefs.air = prefs.keys = 0; setPref('quiet', true); }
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
  // na Bateria o quadro é o da música que está na mesa de lá
  onPick: (ids) => {
    if (mode === 'guitar') { setPref('guitarBand', { ...prefs.guitarBand, [guitarDesk.band().song]: ids }); guitarDesk.bandChanged(); return; }
    if (mode === 'drums') { setPref('drumBand', { ...prefs.drumBand, [drumDesk.band().song]: ids }); drumDesk.bandChanged(); return; }
    setPref('band', { ...prefs.band, [song().id]: ids });
    bandChanged();
  },
  onOwn: (on) => { if (mode === 'guitar') { setPref('guitarOwn', on); guitarDesk.bandChanged(); return; } if (mode === 'drums') { setPref('drumOwn', on); drumPart(); return; } setPref('own', on); bandChanged(); },
  onMix: (id, times) => { const s = mode === 'guitar' ? guitarDesk.band().song : mode === 'drums' ? drumDesk.band().song : song().id; setPref('mix', { ...prefs.mix, [s]: { ...prefs.mix[s], [id]: times } }); setMix(prefs.mix[s]); drumPart(); },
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
let songClock = null;         // ouvindo uma música: em que tempo dela está a hora t do áudio
let take = null;              // tocando no tempo: { judge, clock, note, lap, … }
let working = false;          // um mecanismo está se mexendo sozinho
let ear = null;               // microfone ligado: { note: a que está soando, used, tracker, close }
let measuring = null;         // medindo a afinação do sax: { i, holder, notes }
let job = 0;                  // muda a cada ação: cancela o que estava tocando sozinho
let settle = 0;
let touchedAt = 0;            // última vez que uma tecla desceu ou subiu
let expanded = false;         // a partitura ocupa a tela
let loop = null;              // { song, from, to }: compassos que se repetem
let drums = null;             // cena 3D da bateria (modo Bateria)
let drumDesk = null;          // o que se toca e escreve no modo Bateria
let drumPlugin = null;
let guitar = null;            // cena 3D da guitarra (modo Guitarra)
let guitarDesk = null;
let guitarShown = null;       // a parte aberta nela: o modelo pode combinar com o som
let marking = null;           // escolhendo o trecho: { first } depois do primeiro clique
let picked = null;            // trecho marcado na mesa: { a, b }, as notas da primeira à última
let idea = null;              // o painel de gerar compasso aberto
let editing = false;          // consertando as notas lidas de um PDF
let desk = false;             // na tela Partitura: a mesma música, na mesa de escrever
let peek = false;             // com ela expandida, o sax aparece ao lado
const held = new Set();       // teclas seguradas no computador
const latched = new Set();    // teclas presas com um clique
const playerKeys = () => new Set([...held, ...latched]);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
// a música como está guardada: é nela que se mexe (corrigir, trocar de parte, remover)
const base = () => [...SONGS, ...mine, ...local].find((s) => s.id === prefs.song) ?? SONGS[0];
// a que se vê e se toca, no tom escolhido; a página original fica no tom impresso
const toned = { from: null };
function song() {
  const from = base();
  const semitones = prefs.original && from.kind === 'sheet' ? 0 : prefs.tones[from.id] ?? 0;
  if (!semitones) return from;
  const same = toned.from === from && toned.semitones === semitones && ['items', 'voices', 'bpm'].every((k) => toned[k] === from[k]);
  if (!same) Object.assign(toned, { from, semitones, items: from.items, voices: from.voices, bpm: from.bpm, song: inTone(from, semitones) });
  return toned.song;
}
const fixable = () => canEdit(base()) && song() === base();      // corrigir, só no tom escrito
// mostrando a página original; playable: também temos as notas dela
const playable = () => song().items.length > 0;
const isSheet = () => mode === 'songs' && song().kind === 'sheet' && (prefs.original || !playable());
const level = () => LEVELS.find((l) => l.id === prefs.level) ?? LEVELS[0];
const name = (pitch) => noteName(pitch, prefs.names);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function say(text = '', kind = '') {
  $('status').textContent = text;
  $('status').className = kind;
  $('desk-say').textContent = desk ? text : '';
  $('desk-say').className = kind;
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
    while (song().items[i].tied) i--;
    if (run) { say(); target(i); return; }
    const { pitch } = song().items[i];
    presentNote(noteFor(pitch), undefined, pitch);
    setCurrent(i);
    if (song().auto && song() === base()) offerSigns({ b: '♭', '#': '♯' }[pitch[1]] ?? '♮');
  }
}

function offerSigns(current) {
  $('bar-sign').hidden = false;
  for (const button of $('bar-sign').children) button.setAttribute('aria-pressed', String(button.dataset.sign === current));
}

// ---- corrigir a leitura: escolhe-se uma nota (ou pausa) e muda-se o que estiver errado
function setEditing(on) {
  on &&= fixable() && !isSheet();
  if (on === editing) return;
  if (on && (run || listening || take)) quit();
  editing = on;
  groupLabel();
  app.classList.toggle('editing', on);
  $('edit').hidden = !on;
  $('bar-edit').setAttribute('aria-pressed', String(on));
  if (on) setPeek(false);
  redraw();
  if (!on) { $('bar-sign').hidden = true; setWriting(false); return; }
  const { items } = song();
  const start = score.current >= 0 ? score.current : partOf(song()).data.doubts.length ? nextDoubt(song(), -1) : items.findIndex((i) => i.pitch);
  chooseToEdit(Math.max(0, start));
}

function chooseToEdit(i) {
  if (picked) pick(null);
  written = -1;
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
  $('pen-up').disabled = $('pen-down').disabled = !item.pitch;
  $('edit-mark').value = '';
  $('edit-mark').options[0].textContent = dynamicAt(s, i).map((m) => ({ '<': 'crescendo', '>': 'diminuindo' })[m] ?? m).join(', ') || 'Dinâmica';
  $('edit-undo').disabled = $('desk-undo').disabled = !canUndo(s);
  $('desk-redo').disabled = !canRedo(s);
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
  if (idea) idea.used = -1;
  afterEdit(score.current);
}

function redoEdit() {
  const s = song();
  if (!editing || !canRedo(s)) return;
  redo(s);
  afterEdit(score.current);
}

$('edit-value').append(...FIGURES.map(([value, label]) => new Option(label, value)));
$('edit-value').addEventListener('change', (event) => { change('value', (event.target as HTMLInputElement).value); (event.target as HTMLElement).blur(); });
$('edit').addEventListener('click', (event) => {
  const { edit: action, value } = (event.target as HTMLElement).dataset;
  if (action) change(action, value && Number(value));
});
$('edit-undo').addEventListener('click', undoEdit);
$('edit-next').addEventListener('click', () => { const i = nextDoubt(song(), score.current); if (i >= 0) chooseToEdit(i); });
// Sem os compassos guardados (músicas do site, MusicXML, outro tom), edita-se uma cópia.
$('bar-edit').addEventListener('click', () => { if (editing || fixable()) setEditing(!editing); else { quit(); copyToEdit(); } });
function editLabel() {
  const can = mode === 'songs' && playable() && !isSheet();
  $('bar-edit').hidden = !can;
  $('bar-edit').textContent = !fixable() ? 'Editar uma cópia' : base().kind === 'made' ? 'Editar' : 'Corrigir notas';
}

// ---- escrever: cada nota escolhida entra logo depois da marcada
const pen = { value: 'q', dot: false };
let writing = false;
let written = -1;             // a que acabou de ser escrita: a próxima vem depois, mesmo se for pausa
const PEN = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25, t: 0.125 };
const glyph = (value) => {
  const open = value === 'w' || value === 'h';
  const flags = { e: 1, s: 2, t: 3 }[value] ?? 0;
  return `<svg viewBox="0 0 18 30" aria-hidden="true"><ellipse cx="7" cy="24" rx="5" ry="3.6" transform="rotate(-20 7 24)" fill="${open ? 'none' : 'currentColor'}" stroke-width="1.8"/>${value === 'w' ? '' : '<path d="M11.6 22.5V3" fill="none" stroke-width="1.6"/>'}${Array.from({ length: flags }, (_, i) => `<path d="M11.6 ${3 + i * 5}c1 4 5 4 4.6 9" fill="none" stroke-width="1.8"/>`).join('')}</svg>`;
};
$('pen').append(...FIGURES.map(([value, label]) => {
  const button = document.createElement('button');
  button.dataset.pen = value;
  button.title = `${label} (tecla ${{ w: 7, h: 6, q: 5, e: 4, s: 3, t: 2 }[value]})`;
  button.setAttribute('aria-label', label);
  button.innerHTML = glyph(value);
  return button;
}), Object.assign(document.createElement('button'), { textContent: 'Ponto', title: 'Ponto de aumento (tecla ponto)' }));
$('pen').lastElementChild.dataset.pen = '.';

function setWriting(on) {
  writing = on && editing;
  $('write').classList.toggle('writing', writing);
  app.classList.toggle('writing-now', writing);
  $('write-on').setAttribute('aria-pressed', String(writing));
  if (!writing) return;
  $('pen-notes').replaceChildren(...'CDEFGAB'.split('').map((letter) => {
    const button = document.createElement('button');
    button.dataset.letter = letter;
    button.textContent = name(`${letter}4`);
    button.title = `Tecla ${letter}`;
    return button;
  }));
  setPen();
}

function setPen(next) {
  if (next === '.') pen.dot = !pen.dot; else if (next) { pen.value = next; pen.dot = false; }
  for (const button of $('pen').children) button.setAttribute('aria-pressed', String(button.dataset.pen === '.' ? pen.dot : button.dataset.pen === pen.value));
}

// Esta letra com o acidente que a armadura dá naquele ponto da música.
function inKey(letter, octave, i) {
  const { items, changes = {} } = song();
  let { key = 0 } = song();
  for (const [bar, change] of Object.entries(changes)) if (Number(bar) <= items[i].bar && change.key != null) key = change.key;
  const sign = key > 0 && 'FCGDAEB'.slice(0, key).includes(letter) ? '#' : key < 0 && 'BEADGCF'.slice(0, -key).includes(letter) ? 'b' : '';
  return `${letter}${sign}${octave}`;
}

// A mais perto da última que veio antes.
function pitchNear(letter, i) {
  const { items } = song();
  const before = items.slice(0, i + 1).findLast((item) => item.pitch)?.pitch ?? 'B4';
  const near = noteFor(before)?.midi ?? 71;
  const away = (pitch) => Math.abs(noteFor(pitch).midi - near);
  return [3, 4, 5, 6].map((octave) => inKey(letter, octave, i)).filter((p) => noteFor(p)).sort((a, b) => away(a) - away(b))[0];
}

function write(letter) {
  const s = song();
  let i = score.current;
  if (!writing || !s.items[i]) return;
  const pitch = letter && pitchNear(letter, i);
  if (s.items[i].pitch || i === written) {
    do i++; while (s.items[i]?.tied);
    if (!s.items[i]) {
      const more = addBar(s, i - 1);
      if (more.error) { say(more.error); return; }
      i = more.index;
    }
  }
  put(i, pitch);
}

function put(i, pitch) {
  const done = writeNote(song(), i, pitch, PEN[pen.value] * (pen.dot ? 1.5 : 1));
  if (done.error) { say(done.error); return; }
  afterEdit(done.written);
  written = done.written;
}

$('write-on').addEventListener('click', () => setWriting(!writing));
$('pen').addEventListener('click', (event) => { const next = (event.target as HTMLElement).closest('button')?.dataset.pen; if (next) setPen(next); });
$('pen-notes').addEventListener('click', ({ target }) => { if ((target as HTMLElement).dataset.letter) write((target as HTMLElement).dataset.letter); });
$('pen-rest').addEventListener('click', () => write(null));
for (const [id, way] of [['pen-up', 7], ['pen-down', -7]]) byId(id).addEventListener('click', () => change('step', way));
const bars = (todo) => () => { const done = todo(song(), score.current); if (done.error) say(done.error); else afterEdit(done.index); };
$('bar-add').addEventListener('click', bars(addBar));
$('bar-cut').addEventListener('click', bars(removeBar));
$('edit-mark').addEventListener('change', ({ target }) => { const mark = (target as HTMLInputElement).value; bars((s, i) => setDynamic(s, i, mark === 'none' ? null : mark))(); (target as HTMLElement).blur(); });
// Tecla usada na correção? As setas andam também pelas pausas.
const EDIT_KEYS = { ArrowUp: ['step', 1], ArrowDown: ['step', -1], Delete: ['remove'], Backspace: ['remove'], Insert: ['insert'], Period: ['dot'], Digit7: ['value', 'w'], Digit6: ['value', 'h'], Digit5: ['value', 'q'], Digit4: ['value', 'e'], Digit3: ['value', 's'], Digit2: ['value', 't'] };
function editKey(event) {
  if (desk && pickKey(event)) return true;
  if (event.ctrlKey || event.metaKey) { if (event.code !== 'KeyZ') return false; undoEdit(); return true; }
  if (event.altKey) return false;
  if (event.code === 'Escape' && !listening && !desk) { setEditing(false); return true; }
  if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
    const step = event.code === 'ArrowRight' ? 1 : -1;
    const { items } = song();
    let i = score.current + step;
    while (items[i]?.tied) i += step;
    if (items[i]) chooseToEdit(i);
    return true;
  }
  if (writing) {
    const letter = /^Key([A-G])$/.exec(event.code)?.[1];
    if (letter) { write(letter); return true; }
    if (event.code === 'Digit0' || event.code === 'KeyR') { write(null); return true; }
    if (event.code === 'Backspace') { undoEdit(); return true; }
    const figure = EDIT_KEYS[event.code]?.[0] === 'value' ? EDIT_KEYS[event.code][1] : event.code === 'Period' ? '.' : null;
    if (figure) { setPen(figure); return true; }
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
  const { sign } = (event.target as HTMLElement).dataset;
  if (!sign) return;
  if (playable() && song().auto && song() === base() && song().items[score.current]?.pitch) { respell(score.current, sign); return; }
  if (!sheet.pick) return;
  sheet.pick = { ...sheet.pick, accidental: sign, source: 'chosen' };
  pickOnSheet(sheet.pick);
});

const FOLDER = siteUrl('../minhas-partituras/');
const loadFiles = (files) => Promise.all(files.map(async (name) => {
  const response = await fetch(new URL(name, FOLDER).href);
  if (!response.ok) throw new Error(`Não achei ${name} na pasta minhas-partituras.`);
  return response.blob();
}));

// Páginas que a pessoa já deixou na pasta dela: entram na lista, sem abrir nada sozinhas.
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
      if (p.band) return { ...row, notes: ensemble(data, row.shift), tuning: data.tuning, made: !!data.made };
      const read = arrange(data);
      // compassos só de cifra: a página fica como é, mas na banda o instrumento toca algo
      const played = data.fill ? arrange({ ...data, measures: data.measures.map((bar, i) => data.fill[i + 1] ?? bar) }) : read;
      return { ...row, read, notes: timeline(played.items, row.shift), made: !!data.fill };
    }));
    const voices = rows.filter((r) => Array.isArray(r.notes)).map(({ id, name, group, sound, pan, notes, made, level, tuning }) => ({ id, name, group, sound, pan, notes, made, level, tuning }));
    const sheets = rows.filter((r) => !r.band);      // guitarra, piano e bateria só acompanham
    // a parte escolhida, escrita para o sax alto
    const choose = (id) => {
      const row = sheets.find((r) => r.id === id) ?? sheets.find((r) => r.first) ?? sheets[0];
      // um nível não toca por cima do outro; quem lê a segunda voz ouve a melodia do nível que abre
      const melody = row.level ? row : sheets.find((r) => r.level && r.first);
      const heard = voices.filter((v) => !v.level || v.id === melody?.id).map((v) => (v.level && v.id !== row.id ? { ...v, name: 'Melodia' } : v));
      const staves = sheets.filter((r) => r.read && (!r.level || r === melody)).map((r) => ({ id: r.id, name: r.level && r !== row ? 'Melodia' : r.name, shift: r.shift, group: r.group, read: r.read }));
      return {
        by: s.by ?? 'partitura sua', items: [], ...(row.read && forAlto(row.read, row.shift)), id: s.id, title: s.title,
        kind: row.files ? 'sheet' : 'score',      // sem página escaneada, vale a pauta do site
        files: row.files, pages: row.files?.length ?? 0, sheet: `${s.id}:${row.id}`, shift: row.shift, part: row.id, parts: sheets.map(({ id: key, name: label }) => ({ id: key, name: label })),
        voices: heard.length > 1 ? heard : [], levels: !!row.level, mixes: s.mixes, staves, choose,
      };
    };
    return choose(prefs.parts[s.id]);
  };
  // uma música com defeito fica de fora sozinha, sem esconder as outras
  const done = await Promise.allSettled(list.map(read));
  for (const [i, r] of done.entries()) if (r.status === 'rejected') console.warn(`Partitura ${list[i].id}:`, r.reason);
  local.push(...done.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])));
  if (!local.length) return;
  // antes o site abria sozinho na primeira da pasta e a deixava escolhida: desfaz, uma vez só
  if (prefs.seen) {
    if (prefs.song === prefs.seen.split(':')[0]) setPref('song', SONGS[0].id);
    setPref('seen', undefined);
  }
  renderSongs();
  drumDesk?.refresh();
  guitarDesk?.refresh();
  if (mode === 'songs') setMode('songs');
}

// PDF aberto pela pessoa: além da página, as notas dela, lidas aqui mesmo.
const READER = 3;             // sobe quando o leitor melhora: as guardadas são lidas de novo
const LOOSE = 'Não coube no navegador: vai sumir ao fechar a página.';
const learning = new Set();
for (const s of mine) {
  if (s.kind === 'sheet') compose(adopt(s, READER));
  else if (s.kind === 'made') compose(s);
}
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
    if (mode !== 'songs' || base() !== s) continue;
    if (data && front) setMode('songs'); else bandLabels();
    const news = data ? (front ? aboutReading(s) : aboutVoice(s, part)) : `Não consegui ler as notas ${s.sheets.length > 1 ? `da parte “${part.name}”` : 'desta partitura'} para tocar.${front ? ' Dê um duplo clique numa nota da página para ver no sax.' : ''}`;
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

// ---------------------------------------------------------------- ver em grupo
// As outras partes que têm pauta: [{ id, name, group, shift, read }], read como o músico dela lê.
const drawn = new Map();
function stavesOf(s) {
  if (s.staves) return s.staves;
  if (s.sheets) return s.sheets.filter((p) => p.data).map((p) => ({ id: p.id, name: p.name, group: p.group, shift: p.shift, read: arrange(p.data) }));
  const xml = opened.get(s.id);
  if (!xml || !(s.parts?.length > 1)) return [];
  if (!drawn.has(xml)) drawn.set(xml, s.parts.map(({ id, name: label }) => { const read = parseMusicXML(xml, id, s.alone); return { id, name: label, group: '', shift: ALTO_TRANSPOSITION, read }; }));
  return drawn.get(xml);
}
const matesOf = (s) => {
  const mine = stavesOf(s).find((p) => p.id === s.part);
  // primeiro quem é do mesmo naipe
  return stavesOf(s).filter((p) => p.id !== s.part).sort((a, b) => (b.group === mine?.group) - (a.group === mine?.group));
};
const MOST = 5;               // pautas além da principal que ainda se leem
const groupIds = () => {
  const ids = prefs.group[base().id] ?? [];
  const all = matesOf(base());
  const chosen = all.filter((p) => ids.includes(p.id));
  // passou a ler a parte de um deles: o lugar fica com outro, e o grupo não diminui
  if (ids.includes(base().part)) chosen.push(...all.filter((p) => !ids.includes(p.id)).slice(0, 1));
  return chosen.slice(0, MOST);
};
function groupStaves() {
  const semitones = prefs.tones[base().id] ?? 0;
  return groupIds().map((p) => {
    const { items, key, changes } = prefs.groupAlto ? rekey(forAlto(p.read, p.shift), semitones) : rekey(p.read, semitones);
    return { label: p.name, items, key, changes };
  });
}

const SIZES = ['Só a minha', 'Dueto', 'Trio', 'Quarteto', 'Quinteto', 'Sexteto'];
function drawGroup() {
  const all = matesOf(base());
  const now = groupIds();
  $('group-sizes').replaceChildren(...SIZES.slice(0, Math.min(all.length, MOST) + 1).map((label, n) => {
    const button = document.createElement('button');
    button.textContent = label;
    button.setAttribute('aria-pressed', String(now.length === n));
    button.addEventListener('click', () => setGroup(all.slice(0, n).map((p) => p.id)));
    return button;
  }));
  $('group-list').replaceChildren(...all.map((p) => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    label.className = 'check';
    Object.assign(input, { type: 'checkbox', checked: now.includes(p), disabled: now.length >= MOST && !now.includes(p) });
    input.addEventListener('change', () => setGroup(input.checked ? [...now.map((x) => x.id), p.id] : now.filter((x) => x !== p).map((x) => x.id)));
    label.append(input, p.name);
    return label;
  }));
  $('group-alto').checked = prefs.groupAlto;
  $('group-hear').checked = prefs.groupHear;
}
function setGroup(ids) {
  setPref('group', { ...prefs.group, [base().id]: ids });
  if (prefs.groupHear) hearGroup();
  drawGroup();
  groupLabel();
  redraw();
}
function hearGroup() {
  const ids = groupIds().map((p) => p.id);
  setPref('band', { ...prefs.band, [base().id]: voicesNow().filter((v) => ids.includes(v.id)).map((v) => v.id) });
  bandChanged();
}
function groupLabel() {
  const show = mode === 'songs' && playable() && !isSheet() && !editing && matesOf(base()).length > 0;
  $('bar-group').hidden = !show;
  const n = show ? groupIds().length : 0;
  $('bar-group').textContent = n ? `${SIZES[n]} na tela` : 'Ver em grupo';
  $('bar-group').classList.toggle('has-band', n > 0);
  if (!show) openGroup(false);
}
function openGroup(on) {
  $('group').hidden = !on;
  $('bar-group').setAttribute('aria-expanded', String(on));
  if (!on) return;
  drawGroup();
  const box = $('bar-group').getBoundingClientRect();
  $('group').style.left = `${Math.max(8, Math.min(box.left, window.innerWidth - $('group').offsetWidth - 8))}px`;
  $('group').style.top = `${box.bottom + 8}px`;
  $('group').querySelector('button').focus({ preventScroll: true });
}
$('bar-group').addEventListener('click', () => openGroup($('group').hidden));
document.addEventListener('pointerdown', ({ target }) => { if (!$('group').hidden && !$('group').contains(target) && !$('bar-group').contains(target)) openGroup(false); });
$('group-alto').addEventListener('change', ({ target }) => { setPref('groupAlto', (target as HTMLInputElement).checked); redraw(); });
$('group-hear').addEventListener('change', ({ target }) => { setPref('groupHear', (target as HTMLInputElement).checked); if ((target as HTMLInputElement).checked) hearGroup(); });

// ---------------------------------------------------------------- ouvir junto
const voicesNow = () => [...song().voices ?? [], ...drumDesk?.voicesFor(song().id) ?? []];
const others = () => { const ids = prefs.band[song().id] ?? []; return voicesNow().filter((v) => v.id !== song().part && ids.includes(v.id)); };
const ownSounds = () => prefs.own || !voicesNow().length;
const hasCompany = () => voicesNow().some((v) => v.id !== song().part);
// no tempo quem faz a parte principal é a pessoa; sem banda, a batida guia
const activeVoices = () => (video.playing ? filmVoices() : [...(ownSounds() && !take ? ['lead'] : []), ...(prefs.metronome || (take && !others().length) ? ['click'] : []), ...(prefs.metronome || prefs.countIn || take ? ['count'] : []), ...others().map((v) => v.id)]);
// Quem soa num vídeo: o que se ouve na tela de onde ele foi aberto. Aparecendo a bateria, quem a toca é o kit dela.
const filmBand = () => {
  const { company, voice } = reel;
  const band = company ? voicesNow().filter((v) => v.id !== song().part && (company.includes(v.id) || v.id === voice)) : others();
  return video.playing === 'sax' ? band : band.filter((v) => v.id !== voice);
};
const filmVoices = () => [...((reel.company ? reel.company.includes(song().part) || reel.company.includes('melodia') : ownSounds()) ? ['lead'] : []), ...filmBand().map((v) => v.id)];
const needsBand = () => mode === 'songs' && (prefs.flavor !== 'natural' || prefs.metronome || prefs.countIn || !ownSounds() || others().length > 0);
const songBeat = () => 60000 / (song().bpm * prefs.tempo / 100);
const loadVoices = () => loadBand(['sax', ...(video.playing ? filmBand() : others()).map((v) => v.sound)]).then(() => true, () => false);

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
// at(t): ela já vinha tocando na Bateria; em que tempo está a hora t do áudio.
function openBand(items, from, beat, countIn, region, soon, at = null) {
  const { starts, lengths, warp } = timing(items);
  const span = (n) => { const start = warp(n.start); return { ...n, start, beats: warp(n.start + (n.beats ?? 0)) - start, swell: n.swell?.map(([at, times]) => [warp(n.start + at) - start, times]) }; };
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
  const laps = speeding() || region?.once ? 1 : Math.ceil(LONG / (b - a));
  // num trecho que se repete, as notas dele, recortadas, tantas vezes quanto preciso
  const cut = (notes) => {
    if (!region) return notes;
    const inside = notes.filter((n) => (n.hit ? n.start >= a - 1e-6 : n.start + (n.beats ?? 0.01) > a + 1e-6) && n.start < b - 1e-6)
      .map((n) => { const start = Math.max(a, n.start); return { ...n, start, swell: start > n.start ? undefined : n.swell, beats: Math.min(b, n.start + (n.beats ?? 0)) - start }; });
    return Array.from({ length: laps }, (_, k) => inside.map((n) => ({ ...n, start: n.start + k * (b - a) }))).flat();
  };
  const line = timeline(items);
  const touches = phrase(line, written.bars, song().dynamics, prefs.depth);
  // quem acompanha segue a dinâmica do sax, sem ir tão longe
  const curve = song().dynamics?.length && prefs.depth ? forceCurve(song().dynamics, prefs.depth) : null;
  const along = (notes) => (curve ? notes.map((n) => (n.hit ? n : { ...n, loud: (n.loud ?? 1) * (forceAt(curve, n.start) / 0.56) ** 0.6 })) : notes);
  const lead = { id: 'lead', lead: true, sound: 'sax', notes: cut(line.map((n, i) => ({ ...span({ ...n, swell: touches[i].swell }), loud: touches[i].force / 0.6 }))) };
  const voices = [lead, ...voicesNow().filter((v) => v.id !== song().part).map((v) => ({ ...v, notes: cut(song().tempos ? along(v.notes).map(span) : along(v.notes)) }))];
  const active = activeVoices();
  // pula o silêncio do começo, mas só até o compasso em que alguém entra
  const { ctx } = studio();
  const when = ctx.currentTime + soon;
  let begin = at ? Math.max(0, at(when)) : starts[from] ?? 0;
  const first = Math.min(...voices.filter((v) => active.includes(v.id) || (take && v.lead)).map((v) => v.notes.find((n) => n.start >= begin - 1e-6)?.start ?? Infinity));
  const entry = bars.findLast((b) => b.start <= first + 1e-6);
  if (!region && !at && Number.isFinite(first) && entry.start > begin) begin = entry.start;
  const bar = bars.findLast((b) => b.start <= begin + 1e-6);
  const count = [];
  // voz à parte: tocando no tempo ela se ouve mesmo sem metrônomo
  if (countIn) for (let t = bar.full; t > 1e-6; t -= bar.beat) count.push({ start: begin - t, strong: t === bar.full });
  const lost = countIn ? bar.full : 0;
  setMix(prefs.mix[song().id] ?? {});
  setActive(active);
  startBand([...voices, { id: 'count', sound: 'click', notes: count }, { id: 'click', sound: 'click', notes: cut(clicks).filter((c) => c.start >= begin - 1e-6) }], {
    from: begin - lost, beat: beat / 1000, when, key: (song().key ?? 0) - 3, transposition: prefs.pitch === 'alto' ? 0 : -ALTO_TRANSPOSITION, resume: !!at,
  });
  if (at) drums?.stopPattern(when);
  const late = ctx.outputLatency || 0;     // fone sem fio atrasa: a tela espera o som
  return {
    first: Math.max(0, starts.findIndex((s, i) => s + lengths[i] > begin + 1e-6)),
    // milissegundos até este tempo da música soar
    until: (at) => (when + late + (at - begin + lost) * beat / 1000 - ctx.currentTime) * 1000,
    // o mesmo, antes de sair pela caixa: é a hora do som que se grava
    raw: () => (ctx.currentTime - when) * 1000 - lost * beat,
    // milissegundos da música que já soaram
    elapsed(now = performance.now()) {
      let at = ctx.currentTime - late + (now - performance.now()) / 1000;
      const stamp = ctx.getOutputTimestamp?.();       // mais exato, onde existe
      if (stamp?.contextTime > 0) {
        const fine = stamp.contextTime + (now - stamp.performanceTime) / 1000;
        if (Math.abs(fine - at) < 0.25) at = fine;
      }
      return (at - when) * 1000 - lost * beat;
    },
    // o tempo da música numa hora do relógio do áudio; num trecho que se repete, dentro dele
    at(t) {
      const now = begin - lost + ((t - when) * 1000) / beat;
      return region && now >= b ? a + ((now - a) % (b - a)) : now;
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
    byId(id).hidden = !hasCompany();
    byId(id).textContent = n ? `Ouvir junto (${n})` : 'Ouvir junto';
    byId(id).classList.toggle('has-band', n > 0 || !ownSounds());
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
// only: { a, b }, toca só estas notas, uma vez.
// at(t): a música já vem tocando na Bateria (ver openBand).
async function listen(items, { from = 0, beat, countIn = true, note: news = '', soon = 0.15, only = null, onClock = null, at = null }) {
  stopAll(!!at);
  $('take').hidden = true;
  const mine = job;
  listening = true;
  controls();
  const region = only ? { from: only.a, to: only.b, once: true } : mode === 'songs' && !at ? loopItems() : null;
  if (region && (from < region.from || from > region.to)) from = region.from;
  if (needsBand() || onClock || at) {
    keepAwake(true);
    say(news || 'Preparando os instrumentos…');
    const [loaded] = await Promise.all([loadVoices(), unlockAudio()]);
    if (mine !== job) return;
    say(loaded ? news : NO_SOUND);
    const clock = openBand(items, from, beat, countIn && (prefs.metronome || prefs.countIn), region, soon, at);
    if (mode === 'songs') songClock = clock.at;
    onClock?.(clock);
    await followBand(items, { ...clock, region, mine });
    return;
  }
  // sem outra voz soando, não faz esperar as pausas do começo
  while (!region && items[from] && !items[from].pitch) from++;
  const line = timeline(items);
  const touches = mode === 'songs' ? phrase(line, pulse(song()).bars, song().dynamics, prefs.depth) : phrase(line);
  const attacks = items.filter((item) => item.pitch && !item.tied);
  const { starts, lengths } = timing(items);
  let time = performance.now() + 60;
  const next = (i) => {
    if (i !== region?.to) return i + 1;
    if (region.once) return items.length;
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
    // sem banda, o relógio é o da página
    const began = time;
    if (mode === 'songs') songClock = Object.assign(() => starts[i] + Math.min(lengths[i], Math.max(0, performance.now() - began) / beat), { alone: true });
    if (item.tied && !again) { score.pass(i); time += length; continue; }
    if (item.pitch) {
      const note = noteFor(item.pitch);
      if (!items[i - 1]?.pitch && !again) say();
      shown = new Set(note.keys);
      showNote(note, null, item.pitch);
      setCurrent(i);
      draw();
      const { force, swell } = touches[attacks.indexOf(item)] ?? {};
      noteOn(note.midi, { velocity: force, swell: swell?.map(([at, times]) => [(at * beat) / 1000, times]), tongue: again || items[i - 1]?.pitch === item.pitch });
    } else {
      noteOff();
      if (items[i - 1]?.pitch) sayRest(items, i);
      for (const [k, stop] of restStops(i).entries()) {
        await pause(time + (stop.t / item.beats) * length - performance.now());
        if (mine !== job) return;
        score.pass(i, k);
      }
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
  if (picked) setCurrent(picked.a);
}

// A banda toca no relógio do áudio; a tela vai atrás dele e pula o que já passou.
// Diz se chegou ao fim sem ninguém interromper.
// Por onde a marca passa durante uma pausa, batida a batida.
const restStops = (i) => (mode === 'songs' && !isSheet() && score.track?.get(i)) || [];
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
    if (until(past + starts[i] + lengths[i]) < 0) continue;
    if (item.tied && i !== region?.from) { score.pass(i); continue; }
    if (item.pitch) onNote(item, i);
    else {
      if (i === first || items[i - 1]?.pitch) sayRest(items, i);
      const stops = restStops(i);
      const at = (stop) => past + starts[i] + (stop.t / item.beats) * lengths[i];
      for (const [k, stop] of stops.entries()) {
        if (stops[k + 1] && until(at(stops[k + 1])) < 0) continue;      // entrou no meio da pausa
        await pause(until(at(stop)));
        if (mine !== job) return false;
        score.pass(i, k);
      }
    }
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
  if (!region || region.once) { endListening(); return; }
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
  const key = s.levels ? `${s.id}:${s.part}` : s.id;      // cada nível tem o seu recorde
  const best = bests[key];
  const record = complete && (!best || percent * speed > best.percent * best.speed);
  $('take-title').textContent = `${on} de ${total} no tempo`;
  $('take-about').textContent = !complete ? `Um pedaço, a ${speed}% do andamento.`
    : record ? `${best ? `Seu melhor até agora: antes era ${best.percent}% a ${best.speed}% do andamento.` : `${percent}% das notas, a ${speed}% do andamento.`}`
      : `A ${speed}% do andamento. Seu melhor: ${best.percent}% das notas a ${best.speed}%.`;
  if (record) { bests[key] = { percent, speed }; save('sax-trainer.takes.v1', bests); }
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
$('mic-delay').addEventListener('change', (event) => micDelay(Number((event.target as HTMLInputElement).value)));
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

// Com dinâmica escrita, a nota que a pessoa toca aqui também sai p ou f.
function touchAt(i) {
  const { dynamics, items } = song();
  if (!dynamics?.length || !prefs.depth || i < 0) return undefined;
  return forceAt(forceCurve(dynamics, prefs.depth), items.slice(0, i).reduce((sum, item) => sum + item.beats, 0));
}

// silent: a nota já soou no sax da pessoa
async function hit({ silent = false } = {}) {
  const { note: done, i, kind } = run;
  const clean = run.slips === 0 && !run.helped;
  run.tongue = false;
  const kindOfHit = clean ? 'done' : 'late';
  for (let k = i; k === i || run.items[k]?.tied; k++) { run.marks.set(k, kindOfHit); score.mark(k, kindOfHit); }
  if (!silent) noteOn(done.midi, { velocity: kind === 'song' ? touchAt(i) : undefined, tongue: true });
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
  for (const id of ['ear', 'bar-ear']) byId(id).setAttribute('aria-pressed', String(!!ear));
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
for (const id of ['ear', 'bar-ear', 'mic-test', 'tuner-start', 'tuner-stop']) byId(id).addEventListener('click', toggleEar);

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
  setPref('mic', (event.target as HTMLInputElement).value);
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

for (const id of ['tuning-measure', 'tuner-guided']) byId(id).addEventListener('click', startMeasuring);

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
      noteOn(found.note.midi, { velocity: touchAt(score.current), tongue: attack });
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

// keep: a música segue em outra tela, que a encerra na hora em que entrar
function stopAll(keep = false) {
  job++;
  clearTimeout(settle);
  noteOff();
  songClock = null;
  if (!keep) { stopBand(); if (mode !== 'drums') drums?.stopPattern(); }
  keepAwake(false);
  if (listening || working) { listening = working = false; shown = null; }
  if (run) { run = null; renderScore(); }
  if (take) { clearInterval(take.timer); take = null; }
  stopMeasuring();
  controls();
}

window.addEventListener('keydown', (event) => {
  if (video.open) { if (event.code === 'Escape') { if (video.state === 'idle') video.close(); else video.halt(); } return; }
  if (editing && !panel.open && $('settings').hidden && !(event.target as HTMLInputElement).matches?.('input:not([type=checkbox]):not([type=range]), select, textarea') && editKey(event)) { event.preventDefault(); return; }
  if (mode === 'drums' && !(event.target as HTMLInputElement).matches?.('input, select, textarea') && !(event.code === 'Space' && (event.target as HTMLInputElement).matches?.('button')) && drumDesk?.key(event)) { event.preventDefault(); return; }
  if (mode === 'guitar' && !(event.target as HTMLInputElement).matches?.('input, select, textarea') && !(event.code === 'Space' && (event.target as HTMLInputElement).matches?.('button')) && guitarDesk?.key(event)) { event.preventDefault(); return; }
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if ((event.target as HTMLInputElement).matches?.('input:not([type=checkbox]):not([type=range]), select, textarea')) return;
  if (!$('pages').hidden) { if (event.code === 'Escape') closePages(); return; }
  const settingsOpen = !$('settings').hidden;
  if (event.code === 'Escape') {
    if (panel.open) panel.toggle(panel.opener, false);
    else if (!$('group').hidden) openGroup(false);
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
    if ((event.target as HTMLInputElement).matches?.('button, summary, input')) return;
    event.preventDefault();
    if (!event.repeat) evaluate(true);
    return;
  }
  if (event.code === 'ArrowRight' || event.code === 'ArrowLeft') {
    if (run || take || (event.target as HTMLInputElement).matches?.('input')) return;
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
document.addEventListener('click', (event) => { if (event.detail) (event.target as HTMLElement).closest?.('button')?.blur(); });

// ---------------------------------------------------------------- pauta e botões
function renderScore() {
  if (mode === 'mechanisms' || mode === 'tuner') return;
  const style = prefs.names;
  if (isSheet()) {
    score.page = expanded || desk;
    showSheet();
    return;
  }
  if (mode === 'explore') {
    score.render(scaleMarkup(NOTES, { style, mastered: (p) => isMastered(stats, p) }), { fill: true, label: 'Todas as notas do sax' });
  } else if (mode === 'songs') {
    const { items, meter, key, changes, numbers, marks, dynamics, title: label } = song();
    if (desk && !mine.includes(base())) { score.render(EMPTY, { page: true, label: 'Nenhuma partitura', head: INVITE }); return; }
    const together = expanded && !editing ? groupStaves() : [];
    // com muitas pautas, menores, para caber mais de uma linha
    const leaf = Math.min(980, score.el.clientWidth - 66) - 92;
    const lineWidth = desk ? Math.max(420, leaf / 1.12) : expanded ? score.el.clientWidth * (together.length > 1 ? 1.25 : 1) / ((window.innerWidth > 900 ? 1.3 : 1) * { small: 0.78, normal: 1, big: 1.35 }[prefs.scoreSize]) : 0;
    score.render(melodyMarkup(items, { style, names: prefs.scoreNames, meter, key, changes, numbers, marks, dynamics, lineWidth, ...(together.length && { mates: together, label: song().parts?.find((p) => p.id === song().part)?.name ?? 'Você' }), loop: loop?.song === song().id ? loop : null, editing }), { page: expanded || desk, label, head: desk ? leafHead() : null });
  } else if (run) {
    score.render(melodyMarkup(run.items, { style, names: !prefs.hideNames }), { fill: false, label: 'Notas do exercício' });
  } else {
    score.render(scaleMarkup(level().notes, { style, mastered: (p) => isMastered(stats, p) }), { fill: false, label: `Notas do grupo ${level().name}` });
  }
}

// Desenha de novo sem perder o ponto da música nem as notas já tocadas.
function redraw() {
  // a página original se ajusta sozinha à largura
  if (isSheet() && score.page === (expanded || desk)) { sheet.settle(); return; }
  const { current, page, el } = score;
  const { scrollTop } = el;
  renderScore();
  if (page && score.page) el.scrollTop = scrollTop;      // redesenhar não tira a pessoa do lugar
  run?.marks.forEach((kind, i) => score.mark(i, kind));
  if (mode === 'songs' && judged.song === song().id) judged.kinds.forEach((kind, i) => score.judge(i, kind));
  score.setCurrent(current);
  if (picked) score.area(picked.a, picked.b);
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
  $('desk-listen').textContent = listening ? 'Parar' : picked ? 'Ouvir trecho' : 'Ouvir';
  app.classList.toggle('running', !!run);
  $('run').hidden = !run;
  $('tongue').hidden = !run?.tongue;
  $('scale-play').textContent = listening ? 'Parar' : 'Tocar todas as notas';
  $('song-listen').textContent = listening ? 'Parar' : 'Ouvir';
  const mastered = NOTES.filter((n) => isMastered(stats, n.pitch)).length;
  $('mastery').textContent = mastered ? `Você domina ${mastered} de ${NOTES.length} notas, marcadas com um ponto na pauta.` : '';
}

const TEMPO = ['tempo', 'bar-tempo'];
let tempoFor = null;          // a música para a qual o andamento foi escolhido
function tempo() {
  // as batidas por minuto que se contam com o pé: em 12/8, a semínima pontuada
  const [top, bottom] = (song().meter ?? '4/4').split('/').map(Number);
  const foot = Math.round((song().bpm ?? 100) * (prefs.tempo / 100) / (bottom === 8 && top % 3 === 0 && top > 3 ? 1.5 : 4 / bottom));
  for (const id of TEMPO) {
    byId(id).value = prefs.tempo;
    byId(`${id}-value`).textContent = `${prefs.tempo}%`;
    byId(id).title = `${foot} batidas por minuto${prefs.tempo === 100 ? ', o original' : ''}`;
  }
}

// A música que está tocando e pode seguir do mesmo ponto na outra tela: { song, at(t), bpm }.
function carried(next) {
  if (['drums', 'guitar'].includes(next) && mode === 'songs' && listening && songClock) {
    // sozinho, o sax cala ao trocar de tela: a música segue de onde ele parou
    const now = songClock.alone ? songClock() : 0;
    return { song: song().id, at: songClock.alone ? () => now : songClock, bpm: 60000 / songBeat() };
  }
  if (mode === 'drums' && ['songs', 'guitar'].includes(next)) return drumDesk?.handOver() ?? null;
  return mode === 'guitar' && ['songs', 'drums'].includes(next) ? guitarDesk?.handOver() ?? null : null;
}
// Chegou da Bateria ou da Guitarra tocando: a mesma música, no andamento de lá e com a banda que se ouvia.
function takeOver({ song: id, bpm, drums: drumVoice, heard }) {
  setPref('song', id);
  tempoFor = id;
  setPref('tempo', Math.min(130, Math.max(50, Math.round((bpm / (song().bpm ?? 100)) * 100))));
  if (!prefs.band[id]?.length) {
    const heardThere = heard ?? prefs.drumBand?.[id];
    const company = voicesNow().filter((v) => v.id !== song().part && (isDrums(v.sound) ? v.id === drumVoice : !heardThere || heardThere.includes(v.id))).map((v) => v.id);
    setPref('band', { ...prefs.band, [id]: company });
  }
  renderSongs();
}

// A cena 3D da bateria, a mesa e o timbre dela: nascem na primeira vez que alguém precisa.
function openDrums() {
  if (!drums) {
    drums = createDrums({
      viewport: $('viewport'),
      onLoading: (text) => { $('drum-say').textContent = text ?? ''; },
      onError: (text) => { $('drum-say').textContent = text; },
    });
    window.__drums = drums;
    if (prefs.drumView) drums.setView(prefs.drumView);
  }
  drumDesk ??= createDrumDesk({
    kit: drums,
    // a que está aberta nas Músicas vem no tom escolhido lá
    songs: () => [...local, ...mine.filter((s) => !s.draft), ...SONGS].map((s) => (s.id === prefs.song ? song() : s)),
    footHat: () => drumPlugin?.footHat ?? 'nao',
    mixOf: (id) => { drumPart(); return prefs.mix[id] ?? {}; },
    // quem acompanha a bateria: a escolha feita aqui; senão, a das Músicas mais o sax; senão, todas
    pickedOf: (s, voices) => {
      const ids = prefs.drumBand?.[s.id] ?? (prefs.band[s.id]?.length ? [...prefs.band[s.id], s.part, 'melodia'] : null);
      return voices.map((v) => v.id).filter((id) => !ids || ids.includes(id));
    },
    // a bateria recém-ligada já entra marcada no "Ouvir junto" da música
    onLink: (drumId, songId) => {
      if (songId) setPref('band', { ...prefs.band, [songId]: [...new Set([...prefs.band[songId] ?? [], `bat:${drumId}`])] });
    },
  });
  drumPlugin ??= createDrumPlugin({ kit: drums, audition: (piece) => drums.audition(piece), onFoot: () => drumDesk.again() });
  drums.setSoundContext((isHeavy, used) => drumPlugin.context(isHeavy, used));
  drums.onStage(() => drumDesk.pads());
}

// A cena 3D da guitarra e a mesa dela, também só quando alguém precisa.
function openGuitar() {
  guitarTone();
  guitar ??= createGuitar({
    viewport: $('viewport'),
    onLoading: (text) => { $('guitar-say').textContent = text ?? ''; },
    onError: (text) => { $('guitar-say').textContent = text; },
  });
  if (guitarDesk) return;
  window.__guitar = guitar;
  if (prefs.guitarView) guitar.setView(prefs.guitarView);
  guitarDesk = createGuitarDesk({
    scene: guitar,
    songs: () => [...local, ...mine.filter((s) => !s.draft), ...SONGS].map((s) => (s.id === prefs.song ? song() : s)),
    tuneOf: (id) => (id === prefs.song && song() !== base() ? prefs.tones[id] ?? 0 : 0),
    companionsOf: (id) => drumDesk?.voicesFor(id) ?? [],
    mixOf: (id) => prefs.mix[id] ?? {},
    pickedOf: (s, voices) => {
      const ids = prefs.guitarBand?.[s.id] ?? (prefs.band[s.id]?.length ? [...prefs.band[s.id], s.part] : null);
      return voices.map((v) => v.id).filter((id) => !ids || ids.includes(id));
    },
    tone: () => prefs.guitarTone?.amp ?? 'musica',
    own: () => prefs.guitarOwn !== false,
    style: () => prefs.names,
    // a bateria que vinha tocando sai na hora em que a guitarra entra
    onStart: (when) => drums?.stopPattern(when),
    onOpen: (shown) => { guitarShown = shown; guitarModel(); },
  });
  window.__guitarDesk = guitarDesk;
}

function setMode(next, { carry = false } = {}) {
  const on = carry ? carried(next) : null;
  if (panel.open) panel.toggle(panel.opener, false);
  mechanisms.close();
  stopAll(!!on);
  if (on && next === 'songs') takeOver(on);
  release();
  $('take').hidden = true;
  if (mode === 'tuner') closeTuner();
  // saindo do modo Bateria: esconde a cena 3D da bateria
  if (mode === 'drums' && next !== 'drums') {
    drumDesk.leave();
    drums?.setVisible(false);
    const stageCanvas = window.__sax?.renderer?.domElement;
    if (stageCanvas) stageCanvas.hidden = false;
  }
  if (mode === 'guitar' && next !== 'guitar') {
    guitarDesk.leave();
    guitar.setVisible(false);
    const stageCanvas = window.__sax?.renderer?.domElement;
    if (stageCanvas) stageCanvas.hidden = false;
  }
  mode = next;
  if (next === 'tuner') openTuner();
  stage.parts.open(next === 'mechanisms');
  if (next !== 'songs') expand(false, { animate: false });
  app.dataset.mode = next;
  layDesk();
  sheet.clear();
  score.current = -1;
  setEditing(false);
  editLabel();
  groupLabel();
  app.classList.toggle('is-sheet', isSheet());
  app.classList.toggle('silent', next === 'songs' && !playable());
  $('sheet-hint').hidden = next !== 'songs' || playable();
  $('bar-sign').hidden = true;
  const both = next === 'songs' && song().kind === 'sheet' && playable();
  for (const id of ['song-original', 'bar-original']) {
    byId(id).hidden = !both;
    byId(id).setAttribute('aria-pressed', String(prefs.original));
  }
  for (const button of $('modes').children) button.setAttribute('aria-pressed', String(button.dataset.mode === (desk ? 'write' : next)));
  // cada música abre no andamento dela
  if (tempoFor !== prefs.song) { tempoFor = prefs.song; setPref('tempo', 100); }
  tempo();
  $('song-bpm-row').hidden = !(next === 'songs' && song().auto);
  $('song-bpm').value = song().bpm ?? '';
  bandLabels();
  renderTones();
  marking = null;
  loopLabel();
  if (next === 'songs') showChosenSong();
  $('practice-start').textContent = 'Começar';
  renderScore();
  showNote(null);
  say();
  draw();
  if (next === 'songs') learn(base());
  if (desk && fixable()) { setEditing(true); setWriting(true); }

  // entrando no modo Bateria: cria a cena 3D, mostra seu canvas e esconde o do sax
  if (next === 'drums') {
    openDrums();
    const stageCanvas = window.__sax?.renderer?.domElement;
    if (stageCanvas) stageCanvas.hidden = true;
    drums.setVisible(true);
    drums.resize();
    viewing();
    drumDesk.enter(on);
  } else if (next === 'guitar') {
    openGuitar();
    const stageCanvas = window.__sax?.renderer?.domElement;
    if (stageCanvas) stageCanvas.hidden = true;
    guitar.setHands(handsLook());
    guitar.setVisible(true);
    guitarViewing();
    guitarDesk.enter(on, song().id);
  } else if (on) listen(song().items, { at: on.at, beat: songBeat(), countIn: false });
  settingsFor();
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
  const groups = [['Para começar', SONGS.filter((s) => !s.hard)], ['Mais difíceis', SONGS.filter((s) => s.hard)], ['Suas partituras', [...local, ...mine.filter((s) => !s.draft)]]];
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
  drawShelf();
  const own = mine.includes(base());
  $('song-remove').hidden = !own;
  $('song-add').hidden = !(own && song().sheets && song().kind === 'sheet') || !!song().loose;
  const parts = song().choose || song().sheets || opened.has(song().id) ? song().parts : [];
  $('song-part-remove').hidden = !(own && song().sheets?.length > 1);
  for (const id of ['song-part', 'bar-part']) {
    byId(`${id}-row`).hidden = parts.length < 2;
    byId(`${id}-row`).firstElementChild.textContent = song().levels ? 'Nível' : 'Parte';
    fill(byId(id), parts.map((p) => ({ value: p.id, text: p.name, on: p.id === song().part })));
  }
}

// ---------------------------------------------------------------- partituras da pessoa
function keepScores() {
  try { localStorage.setItem('sax-trainer.scores.v1', JSON.stringify({ list: mine.filter((s) => !s.loose).map(({ voices, ...s }) => s) })); return true; } catch { return false; }
}

// O arquivo inteiro fica guardado: sem ele não há troca de parte nem vozes juntas.
async function reopenScores() {
  const list = mine.filter((s) => s.kind !== 'sheet' && !s.sheets && s.parts?.length > 1);
  await Promise.all(list.map(async (s) => {
    try {
      const [file] = await loadPages(s.id);
      const xml = await file.text();
      const { voices } = parseMusicXML(xml, s.part, s.alone);
      opened.set(s.id, xml);
      s.voices = voices;
    } catch { /* aberta antes de o arquivo ser guardado: segue com a parte que tem */ }
  }));
  if (list.includes(base())) { renderSongs(); bandLabels(); }
}

function addScore(id, xml, fallback, part, { alone, by, title: named } = {}) {
  const read = parseMusicXML(xml, part, alone);
  const next = finishSong({ ...read, id, alone, title: named ?? read.title ?? fallback, by: by ?? read.by });
  const at = mine.findIndex((s) => s.id === id);
  next.draft = at < 0 ? desk || undefined : mine[at].draft;
  if (at < 0) mine.push(next); else mine[at] = next;
  if (!opened.has(id)) savePages(id, [new Blob([xml])]).catch(() => {});
  opened.set(id, xml);
  const kept = keepScores();
  setPref('song', id);
  renderSongs();
  setMode('songs');
  say([
    `${next.parts.length > 1 ? `${next.parts.find((p) => p.id === next.part).name}: ` : ''}${plural(next.items.at(-1).bar + 1, 'compasso', 'compassos')}.`,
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
  const old = base();
  const bar = old.items[score.current]?.bar;
  if (old.choose) {
    setPref('parts', { ...prefs.parts, [old.id]: id });
    local[local.indexOf(old)] = old.choose(id);
    renderSongs();
    setMode('songs');
    if (!song().levels) say(rewritten(song()));
  } else if (old.sheets) {
    old.part = id;
    compose(old);
    keepScores();
    renderSongs();
    setMode('songs');
    say(old.auto ? rewritten(old) : 'Lendo as notas desta parte.');
  } else addScore(old.id, opened.get(old.id), old.title, id, { alone: old.alone, by: old.by, title: old.title });
  const i = bar == null ? -1 : song().items.findIndex((item) => item.bar >= bar && item.pitch && !item.tied);
  if (i >= 0) setCurrent(i);
}

// ---- tom: transpõe a música toda, com quem toca junto
// Fechado, o seletor mostra só o principal; o detalhe da opção fica na lista aberta.
function fill(select, options) {
  const face = document.createElement('button');
  face.append(document.createElement('selectedcontent'));
  select.replaceChildren(face, ...options.map(({ value, text, more, badge, on }) => {
    const option = new Option('', value, false, on);
    const label = document.createElement('span');
    label.textContent = text;
    option.append(label);
    for (const [text2, kind] of [[more, ''], [badge, 'original']]) {
      if (!text2) continue;
      const small = document.createElement('small');
      small.textContent = text2;
      small.className = kind;
      option.append(' ', small);
    }
    return option;
  }));
}

const accidentals = (key) => (key ? `${Math.abs(key)}${key > 0 ? '♯' : '♭'}` : 'sem acidentes');
function renderTones() {
  const s = base();
  const now = prefs.tones[s.id] ?? 0;
  const show = mode === 'songs' && playable() && !isSheet();
  for (const id of ['song-tone', 'bar-tone']) {
    byId(`${id}-row`).hidden = !show;
    if (!show) continue;
    fill(byId(id), TONES.map((n) => {
      const { tonic, mode: kind, key } = toneOf(s, n);
      const label = tonic ? `${name(`${tonic}4`)} ${kind}` : n ? `${plural(Math.abs(n), 'semitom', 'semitons')} ${n > 0 ? 'acima' : 'abaixo'}` : 'Tom original';
      return { value: n, text: label, more: accidentals(key), badge: n ? '' : 'original', on: n === now };
    }));
    const { tonic: home } = toneOf(s);
    byId(`${id}-row`).firstElementChild.textContent = !now ? 'Tom original' : home ? `Tom (original: ${name(`${home}4`)})` : 'Tom mudado';
  }
}

function chooseTone(semitones) {
  const { current } = score;
  const { [base().id]: _, ...rest } = prefs.tones;
  setPref('tones', semitones ? { ...rest, [base().id]: semitones } : rest);
  setMode('songs');
  if (current >= 0) setCurrent(current);
  const { moved } = song();
  if (semitones && moved) say(`${moved} ${moved > 1 ? 'notas mudaram' : 'nota mudou'} de oitava para caber no sax.`);
}

// ---- partitura escrita aqui: em branco, ou cópia de outra para mexer à vontade
function makeScore({ title: label, by, data, instrument = 'alto', extra, mixes }, news) {
  // draft: só na tela Partitura, até a pessoa escolher guardar em Músicas
  const s = { id: `minha-${Date.now()}`, kind: 'made', title: label, by, items: [], sheets: [], extra, mixes, draft: true };
  s.sheets.push({ ...newPart(s, instrument), data, edited: true });
  mine.push(compose(s));
  const kept = keepScores();
  setPref('song', s.id);
  renderSongs();
  setMode('songs');
  if (news) say(kept ? news : LOOSE);
  return s;
}

function writeNew({ title: label, instrument, key, mode: kind, meter, bpm, bars }) {
  makeScore({ title: label, by: 'escrita por você', instrument, data: { meter, bpm, mode: kind, keys: { 1: key }, meters: {}, marks: {}, dynamics: {}, doubts: [], measures: Array.from({ length: bars }, () => emptyBar(meter)) } });
  if (!desk) openDesk();
}

function copyToEdit() {
  const s = song();
  const picked = prefs.band[s.id] ?? [];
  const copy = makeScore({ title: `${s.title} (minha versão)`, by: s.by, data: toData(s), extra: voicesNow().filter((v) => v.id !== s.part), mixes: s.mixes });
  setPref('band', { ...prefs.band, [copy.id]: picked });
  openDesk();
  say('Esta é uma cópia sua: a original continua na lista.');
}

const adder = new AddScore({
  noteName: name,
  onNew: writeNew,
  onCopy: copyToEdit,
  onFile: (alone) => { adding = null; fileAlone = alone; $('song-file').click(); },
  async onPick(item, still) {
    const { data, file } = await fetchScore(item);
    if (!still()) return;
    const by = `${item.by}, ${item.shelf}`;
    if (data) makeScore({ title: item.title, by, data, instrument: 'do' }, 'Já está escrita para o sax alto. Mude o que quiser.');
    else { addScore(`minha-${Date.now()}`, await readFile(file), item.title, undefined, { alone: item.alone, by, title: item.title }); toDesk(); }
  },
});
$('song-new').addEventListener('click', () => openDesk({ invite: true }));

// ---- a mesa: a folha no meio, as partituras da pessoa ao lado, as ferramentas embaixo
const escaped = (text) => String(text ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const leafHead = () => {
  const s = base();
  const who = s.sheets ? partOf(s).name : s.parts?.find((p) => p.id === s.part)?.name;
  return `<div class="leaf-head"><input name="title" value="${escaped(s.title)}" aria-label="Nome da partitura" maxlength="80" autocomplete="off" spellcheck="false"><input name="by" value="${escaped(s.by)}" aria-label="Autor" maxlength="120" autocomplete="off" spellcheck="false"><p>${who && s.shift !== ALTO_TRANSPOSITION ? 'Reescrita para sax alto' : 'Sax alto'}</p></div>`;
};
const EMPTY = melodyMarkup([{ pitch: null, value: 'w', beats: 4, bar: 0 }, { pitch: null, value: 'w', beats: 4, bar: 1 }, { pitch: null, value: 'w', beats: 4, bar: 2 }], { style: 'solfege', meter: '4/4', lineWidth: 620, editing: true });
EMPTY.width = 382;            // onde a pauta acaba: assim ela fica no meio da folha
const INVITE = '<div class="leaf-empty"><h2>Uma folha em branco</h2><p>Escreva a sua música nota por nota, ou traga uma pronta: o site passa para o sax alto e você muda o que quiser.</p></div>';

// Chegou uma música de fora com a mesa aberta: vira logo uma que se pode editar.
function toDesk() {
  const from = base();
  if (!desk || fixable() || !mine.includes(from) || !playable()) return;
  copyToEdit();
  base().title = from.title;
  mine.splice(mine.indexOf(from), 1);
  opened.delete(from.id);
  removePages(from.id).catch(() => {});
  keepScores();
  renderSongs();
  redraw();
  say();
}

function openDesk({ invite = false } = {}) {
  desk = true;
  if (expanded) expand(false, { animate: false });
  const { [base().id]: turned, ...rest } = prefs.tones;
  // na mesa a música está sempre no tom em que foi guardada
  if (turned && mine.includes(base())) setPref('tones', rest);
  if (!mine.includes(base())) { const last = mine.at(-1); if (last) setPref('song', last.id); }
  renderSongs();
  setMode('songs');
  if (invite) adder.open(null);
}

// As ferramentas são as mesmas da partitura expandida: mudam de lugar, não de função.
function layDesk() {
  if (mode !== 'songs') desk = false;
  if (!desk || !fixable()) { pick(null); closeIdeas(); }
  $('desk-tools').hidden = !mine.includes(base()) || !fixable();
  app.classList.toggle('desk', desk);
  const tools = [$('edit'), $('bar-sign')];
  if (desk) { $('edit').append($('bar-sign')); $('tray-tools').append($('edit')); } else if ($('tray').contains($('edit'))) $('score-bar').querySelector('.twin').before(tools[1], tools[0]);
  if (!desk) return;
  const own = mine.includes(base());
  $('tray-copy').hidden = !own || fixable() || !playable();
  $('tray-tools').hidden = !own || !fixable();
  $('tray').hidden = !own;
  drawShelf();
}

function drawShelf() {
  if (!desk) return;
  const list = [...mine].reverse();
  $('shelf-list').replaceChildren(...list.map((s) => {
    const button = document.createElement('button');
    const about = document.createElement('small');
    const bars = (s.items.at(-1)?.bar ?? -1) + 1;
    about.textContent = bars ? `${plural(bars, 'compasso', 'compassos')}, ${s.meter}${s.draft ? '' : ', em Músicas'}` : 'Só a página';
    button.append(s.title, about);
    button.setAttribute('aria-pressed', String(s === base()));
    button.addEventListener('click', () => { setPref('song', s.id); renderSongs(); setMode('songs'); });
    return button;
  }));
  if (!list.length) { const p = document.createElement('p'); p.textContent = 'O que você escrever ou trazer fica guardado aqui, neste navegador.'; $('shelf-list').append(p); }
  const s = base();
  $('shelf-about').hidden = !mine.includes(s);
  if (!mine.includes(s)) return;
  $('desk-listed').checked = !s.draft;
  const can = fixable();
  $('desk-key').disabled = $('desk-meter').disabled = !can || !!partOf(s).data.order;
  $('desk-key').replaceChildren(...TONES.map((n) => { const { tonic, mode: kind, key } = toneOf(s, n); return new Option(tonic ? `${name(`${tonic}4`)} ${kind}` : accidentals(key), n, false, !n); }));
  $('desk-meter').replaceChildren(...[...new Set([s.meter, '4/4', '3/4', '2/4', '6/8', '9/8', '12/8', '2/2', '5/4'])].map((m) => new Option(m, m, false, m === s.meter)));
  $('desk-bpm').value = s.bpm ?? 100;
}

$('shelf-start').addEventListener('click', ({ target }) => { if ((target as HTMLElement).dataset.start) adder.open(null, (target as HTMLElement).dataset.start); });
$('desk-copy').addEventListener('click', copyToEdit);
$('desk-listed').addEventListener('change', ({ target }) => {
  base().draft = !(target as HTMLInputElement).checked;
  keepScores();
  renderSongs();
  say((target as HTMLInputElement).checked ? 'Agora ela aparece na lista de Músicas.' : 'Saiu da lista de Músicas. Continua guardada aqui.');
});
$('desk-remove').addEventListener('click', () => $('song-remove').click());
$('desk-listen').addEventListener('click', () => {
  if (picked && !listening) listen(song().items, { from: picked.a, beat: songBeat(), only: picked });
  else $('song-listen').click();
});
$('desk-practice').addEventListener('click', () => {
  const bars = picked && area.about(song(), picked);
  desk = false;
  setMode('songs');
  // o trecho marcado vira o trecho que se repete
  if (bars) { setLoop({ song: song().id, from: bars.from, to: bars.to }); setCurrent(loopItems().from); say('Trecho marcado para repetir. Toque ou ouça.'); }
});

// ---- marcar um trecho: arrastando, com Shift, pelo número do compasso ou pelo botão
let clip = null;
function pick(range) {
  const s = song();
  picked = range && s.items[range.a] ? area.rangeOf(s, range.a, Math.min(range.b, s.items.length - 1)) : null;
  score.area(picked?.a, picked?.b);
  $('pick').hidden = !picked || !!idea;
  $('desk-pick').textContent = picked ? 'Marcar mais um' : 'Marcar compasso';
  $('desk-paste').hidden = !clip;
  if (!listening) $('desk-listen').textContent = picked ? 'Ouvir trecho' : 'Ouvir';
  $('desk-practice').textContent = picked ? 'Praticar trecho' : 'Praticar';
  if (!picked) { $('desk-ideas').textContent = 'Gerar compasso'; return; }
  const { from, to, whole, notes } = area.about(s, picked);
  const count = to - from + 1;
  $('pick-about').textContent = whole ? (count === 1 ? `Compasso ${barNumber(from)} marcado` : `${count} compassos marcados`) : `${plural(notes, 'nota marcada', 'notas marcadas')}`;
  $('pick').querySelector('[data-pick=remove]').textContent = count === 1 ? 'Tirar compasso' : 'Tirar compassos';
  $('desk-ideas').textContent = count === 1 ? 'Gerar compasso' : `Gerar ${count} compassos`;
}

// Marca e leva o cursor para o começo dela.
function pickAt(range) {
  while (song().items[range.a]?.tied) range = { ...range, a: range.a - 1 };
  chooseToEdit(range.a);
  pick(range);
}
const barAt = (i) => area.barRange(song(), song().items[i].bar);

function pickMore() {
  const s = song();
  if (!picked) { pickAt(barAt(score.current)); return; }
  const { from, to } = area.about(s, picked);
  pickAt(area.barRange(s, from, Math.min(to + 1, s.items.at(-1).bar)));
}

function applied(done) {
  if (done.error) { say(done.error, 'bad'); return false; }
  say();
  afterEdit(done.a ?? done.index);
  if (done.a != null) pick(done);
  return true;
}

const PICKED = {
  copy(s) { clip = area.copy(s, picked); $('desk-paste').hidden = false; say('Copiado. Marque onde colar.'); },
  cut(s) { clip = area.copy(s, picked); applied(area.clear(s, picked)); },
  duplicate: (s) => applied(area.duplicate(s, picked)),
  up: (s) => applied(area.move(s, picked, { steps: 1 })),
  down: (s) => applied(area.move(s, picked, { steps: -1 })),
  'octave-up': (s) => applied(area.move(s, picked, { steps: 7 })),
  'octave-down': (s) => applied(area.move(s, picked, { steps: -7 })),
  'half-up': (s) => applied(area.move(s, picked, { semitones: 1 })),
  'half-down': (s) => applied(area.move(s, picked, { semitones: -1 })),
  mirror: (s) => applied(area.mirror(s, picked)),
  backwards: (s) => applied(area.backwards(s, picked)),
  clear: (s) => applied(area.clear(s, picked)),
  remove: (s) => applied(area.removeBars(s, picked)),
  none: () => pick(null),
};
const pasteHere = () => { if (clip && song().items[score.current]) applied(area.paste(song(), picked?.a ?? score.current, clip)); };

$('pick').addEventListener('click', ({ target }) => { if ((target as HTMLElement).dataset.pick && picked) PICKED[(target as HTMLElement).dataset.pick](song()); });
$('pick-more').addEventListener('change', ({ target }) => { if (picked && (target as HTMLInputElement).value) PICKED[(target as HTMLInputElement).value](song()); (target as HTMLInputElement).value = ''; (target as HTMLElement).blur(); });
$('desk-undo').addEventListener('click', undoEdit);
$('desk-redo').addEventListener('click', redoEdit);
$('desk-pick').addEventListener('click', pickMore);
$('desk-paste').addEventListener('click', pasteHere);
$('desk-bar-add').addEventListener('click', () => $('bar-add').click());
$('desk-bar-cut').addEventListener('click', () => $('bar-cut').click());

// Teclas de trecho; devolve se usou a tecla.
function pickKey(event) {
  const s = song();
  const { code, shiftKey: shift } = event;
  if (event.ctrlKey || event.metaKey) {
    if (code === 'KeyY' || (code === 'KeyZ' && shift)) redoEdit();
    else if (code === 'KeyA') pickAt({ a: 0, b: s.items.length - 1 });
    else if (code === 'KeyV' && clip) pasteHere();
    else if ({ KeyC: 1, KeyX: 1, KeyD: 1 }[code]) {
      if (!picked) pick({ a: score.current, b: score.current });
      PICKED[{ KeyC: 'copy', KeyX: 'cut', KeyD: 'duplicate' }[code]](s);
    } else return false;
    return true;
  }
  if (code === 'Escape' && !listening) { if (idea) closeIdeas(); else pick(null); return true; }
  if (shift && (code === 'ArrowLeft' || code === 'ArrowRight')) {
    const way = code === 'ArrowRight' ? 1 : -1;
    const from = pivot ?? score.current;
    let end = (picked ? (picked.a < from ? picked.a : picked.b) : from) + way;
    if (!s.items[end]) return true;
    while (way < 0 && s.items[end].tied) end--;
    pick({ a: Math.min(from, end), b: Math.max(from, end) });
    pivot = from;
    return true;
  }
  if (!picked) { pivot = null; return false; }
  const todo = { ArrowUp: shift ? 'octave-up' : 'up', ArrowDown: shift ? 'octave-down' : 'down', Delete: 'clear', Backspace: 'clear' }[code];
  if (!todo) return false;
  PICKED[todo](s);
  return true;
}
let pivot = null;             // de onde a seleção com Shift começou

let drag = null;
$('score').addEventListener('pointerdown', (event) => {
  drag = null;
  if (!desk || !editing || event.button || event.pointerType === 'touch' || event.shiftKey || !(event.target as HTMLElement).closest?.('.leaf > svg')) return;
  const i = score.near(event);
  if (i != null) drag = { i, x: event.clientX, y: event.clientY, on: false };
});
window.addEventListener('pointermove', (event) => {
  if (!drag || !(event.buttons & 1)) return;
  if (!drag.on && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 9) return;
  const i = score.near(event);
  if (i == null || (!drag.on && i === drag.i)) return;
  if (listening) quit();
  drag.on = true;
  score.ghost(null);
  if (i !== drag.to) pick({ a: Math.min(i, drag.i), b: Math.max(i, drag.i) });
  drag.to = i;
});
window.addEventListener('pointerup', () => { if (drag?.on && picked) pickAt(picked); });
$('score').addEventListener('click', (event) => {
  if (!desk || !editing) return;
  const stop = () => { event.stopImmediatePropagation(); drag = null; };
  if (drag?.on) { stop(); return; }
  const bar = (event.target as HTMLElement).dataset?.bar;
  const i = event.shiftKey ? score.near(event) : null;
  if (bar != null) { stop(); pickAt(area.barRange(song(), Number(bar))); }
  else if (i != null) { stop(); const from = picked?.a ?? score.current; pickAt({ a: Math.min(from, i), b: Math.max(i, picked?.b ?? from) }); }
}, true);
$('score').addEventListener('dblclick', (event) => { if (desk && editing && (event.target as HTMLElement).closest?.('.note')) pickAt(barAt(score.near(event))); });

// um clique só escolhe a nota; duplo clique pergunta como ela se faz no sax
$('score').addEventListener('dblclick', (event) => {
  if (mode !== 'songs' || !expanded || editing || marking) return;
  if (isSheet() || (event.target as HTMLElement).closest?.('.note')) setPeek(true);
});

// ---- gerar vídeo
// de que se faz o vídeo aberto: { id e voice da bateria, drum (drum-desk.js, filmed), company: quem acompanha, se
// veio da Bateria, alone: é uma batida sem música, back: o que devolver ao fechar }
let reel = null;
function reelDrum() {
  if (!reel.drum && reel.id) { openDrums(); reel.drum = drumDesk.filmed(reel.id); }
  return reel.drum ?? null;
}
// Põe a bateria para tocar do tempo a ao b, junto com o relógio do vídeo.
function rollDrums({ notes }, clock, a, b) {
  const level = prefs.mix[song().id]?.[reel.company || reel.alone ? DRUM_PART : reel.voice] ?? 1;
  drums.setPart(reel.company && prefs.drumOwn === false ? 0 : level);
  drums.playPattern({
    name: 'video', notes: notes.filter((n) => n.t >= a - 1e-6 && n.t < b - 1e-6), total: b, bpm: 60000 / clock.beat,
    when: studio().ctx.currentTime - clock.raw() / 1000, from: clock.begin, once: true,
  });
}
const video = new VideoRoom({
  stage,
  title: () => (reel.alone ? reel.drum.title : song().title),
  bars: () => (reel.alone ? reel.drum.bars.length : song().items.at(-1).bar + 1),
  casts: () => (reel.alone ? ['drums'] : reel.id ? ['sax', 'drums', 'duo'] : ['sax']),
  async kit() {
    const drum = reelDrum();
    if (!drum || !await drums.settled()) return null;
    return drums.film();
  },
  prefs: () => prefs.video,
  save: (next) => setPref('video', next),
  music(from, to, cast) {
    const drum = cast === 'sax' ? null : reelDrum();
    if (reel.alone) return { drum, from, to, mates: [], beat: 60000 / drum.bpm };
    const s = song();
    const part = cutBars(s, from, to);
    const mates = groupStaves().map((m) => ({ ...m, ...cutBars({ ...m, meter: s.meter }, from, to) }));
    const { starts, lengths } = timing(s.items);
    return { part, mates, starts, lengths, drum, from, to, beat: songBeat(), style: prefs.names, label: s.parts?.find((p) => p.id === s.part)?.name ?? 'Você' };
  },
  async sound() { await unlockAudio(); return recordable(); },
  async play({ from, to, cast, onClock }) {
    const drum = cast !== 'sax' && reelDrum();
    video.playing = cast;
    try {
      if (reel.alone) { await playAlone(drum, drum.time(from, 0), drum.time(to, drum.bars[to].beats), onClock); return; }
      const only = area.barRange(song(), from, to);
      const { starts, lengths } = timing(song().items);
      await listen(song().items, { from: only.a, beat: songBeat(), countIn: false, soon: 0.9, only, onClock(clock) {
        if (drum) rollDrums(drum, clock, starts[only.a], starts[only.b] + lengths[only.b]);
        onClock(clock);
      } });
    } finally { video.playing = false; }
  },
  stop: () => { if (listening) quit(); drums?.stopPattern(); reel?.cut?.(); },
  closed() {
    const { back } = reel;
    drumPart();
    reel = null;
    if (!back) return;
    setPref('song', back.song);
    tempoFor = back.song;
    setPref('tempo', back.tempo);
    renderSongs();
    setMode('drums');
    drumDesk.tempo(back.bpm);
  },
});
// Uma batida sem música: só o kit, no relógio do áudio.
async function playAlone(drum, a, b, onClock) {
  const { ctx } = studio();
  const beat = 60000 / drum.bpm, when = ctx.currentTime + 0.9, late = ctx.outputLatency || 0;
  const clock = { begin: a, beat, raw: () => (ctx.currentTime - when) * 1000, elapsed: () => (ctx.currentTime - late - when) * 1000 };
  rollDrums(drum, clock, a, b);
  onClock(clock);
  keepAwake(true);
  await new Promise((done) => { reel.cut = done; setTimeout(done, 900 + (b - a) * beat); });
  keepAwake(false);
}
function openVideo(bars = null) {
  if (!playable()) { say('Esta partitura ainda não tem notas para tocar.', 'bad'); return; }
  quit();
  if (idea) closeIdeas();
  // pula o silêncio do começo: abre onde alguém toca primeiro
  const s = song();
  const first = s.items.findIndex((i) => i.pitch);
  const heard = Math.min(...others().map((v) => v.notes[0]?.start ?? Infinity));
  let time = 0;
  const entry = s.items.find((i) => { time += i.beats; return time > heard + 1e-3; });
  const beats = [...others(), ...voicesNow()].find((v) => isDrums(v.sound) && v.notes.some((n) => n.hit));
  reel = { voice: beats?.id, id: beats && (beats.id.startsWith('bat:') ? `mine:${beats.id.slice(4)}` : `song:${s.id}:${beats.id}`) };
  video.show(bars ?? { from: Math.min(s.items[Math.max(0, first)].bar, entry?.bar ?? Infinity), to: s.items.at(-1).bar });
}
$('song-video').addEventListener('click', () => openVideo(loopItems() ? { from: loop.from, to: loop.to } : null));
// Da Bateria: com música, o vídeo passa pela tela dela, que sabe tocar o sax junto, e volta no fim.
$('drums-video').addEventListener('click', () => {
  drumDesk.stop();
  const drum = drumDesk.filmed();
  if (!drum) return;
  const id = drumDesk.chosen, voice = drum.voice;
  const back = { song: prefs.song, tempo: prefs.tempo, bpm: drum.bpm };
  if (drum.song) {
    const company = drumDesk.band().picked;
    setPref('song', drum.song);
    tempoFor = drum.song;
    setPref('tempo', Math.min(130, Math.max(50, Math.round((drum.bpm / (song().bpm ?? 100)) * 100))));
    renderSongs();
    setMode('songs');
    if (playable()) {
      reel = { id, voice, drum, company, back };
      const first = drum.bars.findIndex((bar) => bar.hits.length);
      video.show({ from: first, to: song().items.at(-1).bar }, 'drums');
      return;
    }
    setMode('drums');
  }
  reel = { id, voice, drum, alone: true };
  video.show({ from: 0, to: Math.min(7, drum.bars.length - 1) }, 'drums');
});
$('desk-video').addEventListener('click', () => openVideo(picked && area.about(song(), picked)));

// ---- gerar compasso: três ideias que combinam com a música
const MOST_BARS = 8;
$('ideas-kinds').append(...IDEAS.map(([kind, label]) => { const button = document.createElement('button'); button.dataset.kind = kind; button.textContent = label; return button; }));

function openIdeas() {
  const s = song();
  if (!s.items[score.current]) return;
  if (partOf(s).data.order) { say('Nesta partitura, com repetições, não dá para gerar compassos.', 'bad'); return; }
  const { from, to } = area.about(s, picked ?? barAt(score.current));
  if (to - from + 1 > MOST_BARS) { say(`São no máximo ${MOST_BARS} compassos de cada vez.`, 'bad'); return; }
  say();
  idea = { from, many: to - from + 1, kind: idea?.kind ?? 'same', seed: Math.floor(Math.random() * 1e9), used: -1 };
  drawIdeas();
}

function drawIdeas() {
  const s = song();
  const { from, many, kind } = idea;
  const range = area.barRange(s, from, from + many - 1);
  if (listening) quit();
  idea.lists = ideas(s, range.a, { bars: many, kind, seed: idea.seed++ }).list;
  idea.used = -1;
  $('ideas').hidden = false;
  $('ideas-about').textContent = many === 1 ? `Ideias para o compasso ${barNumber(from)}` : `Ideias para os compassos ${barNumber(from)} a ${barNumber(from + many - 1)}`;
  $('ideas-next').textContent = many === 1 ? 'Próximo compasso' : 'Próximos compassos';
  for (const button of $('ideas-kinds').children) button.setAttribute('aria-pressed', String(button.dataset.kind === kind));
  const key = Object.entries(s.changes ?? {}).reduce((now, [bar, change]) => (Number(bar) <= from && change.key != null ? change.key : now), s.key ?? 0);
  $('ideas-list').replaceChildren(...idea.lists.map((list, k) => {
    const button = document.createElement('button');
    let bar = from;
    let left = null;
    const size = (b) => s.items.filter((i) => i.bar === b).reduce((sum, i) => sum + i.beats, 0);
    const items = list.map((t, n) => {
      if (left == null) left = size(bar); else if (left < 1e-3) left = size(++bar);
      left -= t.beats;
      return { pitch: t.pitch, value: t.figure?.[0] ?? 'w', dotted: !!t.figure?.[1], triplet: t.triplet, beats: t.beats, tied: !!list[n - 1]?.tie, bar };
    });
    const { width, height, svg } = melodyMarkup(items, { style: prefs.names, names: many === 1, key, editing: true });
    // sem o vazio de cima, que só as notas muito agudas usam
    const top = items.some((t) => t.pitch && noteFor(t.pitch).midi > 81) ? 6 : 34;
    button.innerHTML = `<svg viewBox="0 ${top} ${width} ${height - top - 4}" aria-hidden="true">${svg.replace(/ (tabindex|role|aria-label)="[^"]*"/g, '')}</svg>`;
    button.setAttribute('aria-label', `Ideia ${k + 1}: pôr na partitura e ouvir`);
    button.title = 'Pôr na partitura e ouvir';
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => useIdea(k));
    return button;
  }));
  chooseToEdit(range.a);
  pick(range);
}

function useIdea(k) {
  if (listening) quit();
  const s = song();
  // trocar de ideia tira a anterior: conta como uma mudança só
  if (idea.used >= 0) undo(s);
  const { from, many } = idea;
  const done = overwrite(s, area.barRange(s, from).a, idea.lists[k]);
  if (done.error) { say(done.error, 'bad'); return; }
  idea.used = k;
  const range = area.barRange(s, from, from + many - 1);
  afterEdit(range.a);
  pick(range);
  [...$('ideas-list').children].forEach((button, n) => button.setAttribute('aria-pressed', String(n === k)));
  // com o compasso de antes, para ouvir como encaixa
  const before = from > 0 ? area.barRange(s, from - 1) : range;
  listen(song().items, { from: before.a, beat: songBeat(), countIn: false, only: { a: before.a, b: range.b } });
}

function nextIdeas() {
  if (listening) quit();
  const from = idea.from + idea.many;
  while (from + idea.many - 1 > song().items.at(-1).bar) { const more = addBar(song(), song().items.length - 1); if (more.error) { say(more.error, 'bad'); return; } afterEdit(more.index); }
  idea.from = from;
  drawIdeas();
}

function closeIdeas() {
  if (!idea) return;
  if (listening) quit();
  idea = null;
  $('ideas').hidden = true;
  if (picked) pick(picked);
}

$('desk-ideas').addEventListener('click', () => { if (idea && !picked) closeIdeas(); openIdeas(); });
$('ideas-kinds').addEventListener('click', ({ target }) => { if ((target as HTMLElement).dataset.kind) { idea.kind = (target as HTMLElement).dataset.kind; drawIdeas(); } });
$('ideas-more').addEventListener('click', drawIdeas);
$('ideas-next').addEventListener('click', nextIdeas);
$('ideas-close').addEventListener('click', closeIdeas);
// Muda o que está guardado, e não só o que se vê: por isso passa pelo Desfazer.
function remake(todo) {
  const s = base();
  const part = partOf(s);
  try {
    const data = todo(s, part);
    remember(part);
    part.data = data;
    part.edited = true;
    compose(s);
    keepScores();
    renderSongs();
    setMode('songs');
  } catch (error) { drawShelf(); say(error.message, 'bad'); }
}
$('desk-key').addEventListener('change', ({ target }) => remake((s, part) => {
  const next = toData(inTone(s, Number((target as HTMLInputElement).value)));
  Object.assign(part, { shift: ALTO_TRANSPOSITION });      // agora está escrita como o alto lê
  return { ...next, mode: toneOf(s).mode ?? undefined };
}));
$('desk-meter').addEventListener('change', ({ target }) => remake((s, part) => rebar(part.data, (target as HTMLInputElement).value)));
$('desk-bpm').addEventListener('change', ({ target }) => { $('song-bpm').value = (target as HTMLInputElement).value; $('song-bpm').dispatchEvent(new Event('change')); (target as HTMLInputElement).value = base().bpm; });
$('score').addEventListener('keydown', (event) => { if ((event.target as HTMLInputElement).matches('.leaf-head input')) { event.stopPropagation(); if (event.code === 'Enter' || event.code === 'Escape') (event.target as HTMLElement).blur(); } });
$('score').addEventListener('change', ({ target }) => {
  if (!(target as HTMLInputElement).matches('.leaf-head input')) return;
  const s = base();
  s[(target as HTMLInputElement).name] = (target as HTMLInputElement).value.trim() || ((target as HTMLInputElement).name === 'title' ? 'Minha partitura' : 'escrita por você');
  (target as HTMLInputElement).value = s[(target as HTMLInputElement).name];
  keepScores();
  drawShelf();
});

// Escrever com o mouse: a nota fantasma mostra onde o clique vai pôr a nota.
const LETTER = 'CDEFGAB';
$('score').addEventListener('pointermove', (event) => { if (writing && event.pointerType !== 'touch') score.ghost(score.spot(event), pen.value === 'w' || pen.value === 'h'); });
$('score').addEventListener('pointerleave', () => score.ghost(null));
$('score').addEventListener('click', (event) => {
  if (!writing) return;
  const spot = score.spot(event);
  if (!spot || spot.on) return;
  event.stopPropagation();
  const index = 30 + spot.step;             // a primeira linha é o Mi4
  const pitch = inKey(LETTER[index % 7], Math.floor(index / 7), spot.i);
  if (!noteFor(pitch)) { say(`${name(pitch)} nesta altura fica fora da extensão do sax.`); return; }
  put(spot.i, pitch);
}, true);
let fileAlone;                // o instrumento de um MusicXML que não diz qual é
let adding = null;             // a partitura que vai ganhar outra parte
$('song-add').addEventListener('click', async () => {
  adding = base();
  // o PDF fica guardado com a partitura; se não coube, a pessoa mostra de novo onde está
  const [file] = await loadPages(`${adding.id}:pdf`).catch(() => null) ?? [];
  if (!file) { say('Escolha o PDF de novo.'); $('song-file').click(); return; }
  const into = adding;
  adding = null;
  try { await choosePages(file, into); } catch (error) { say(error.message, 'bad'); }
});
$('song-file').addEventListener('change', async (event) => {
  const [file] = (event.target as HTMLInputElement).files;
  const into = adding;
  (event.target as HTMLInputElement).value = '';
  adding = null;
  if (!file) return;
  try {
    if (await isPdf(file)) { await choosePages(file, into); return; }
    if (into) { say('Este arquivo não é um PDF.', 'bad'); return; }
    addScore(`minha-${Date.now()}`, await readFile(file), file.name.replace(/\.\w+$/, ''), undefined, { alone: fileAlone });
    toDesk();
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
  chosen = new Set(parsePages((event.target as HTMLInputElement).value, pdf.count) ?? []);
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
    desk = false;             // a página original se vê e se corrige em Músicas
    renderSongs();
    setMode('songs');
    expand(true);
    say(kept ? 'Lendo as notas para poder tocar. Enquanto isso, dê um duplo clique numa nota para ver no sax.' : LOOSE);
  } catch (error) {
    $('pages-status').textContent = error.message;
    $('pages-open').disabled = false;
  }
});

for (const id of ['song-tone', 'bar-tone']) byId(id).addEventListener('change', (event) => { chooseTone(Number((event.target as HTMLInputElement).value)); (event.target as HTMLElement).blur(); });
for (const id of ['song-part', 'bar-part']) byId(id).addEventListener('change', (event) => { choosePart((event.target as HTMLInputElement).value); (event.target as HTMLElement).blur(); });
for (const id of ['song-band', 'bar-band']) byId(id).addEventListener('click', (event) => {
  if (!panel.open) panel.render({ voices: voicesNow(), part: song().part, picked: prefs.band[song().id] ?? [], own: prefs.own, mixes: base().mixes, mix: prefs.mix[song().id] });
  panel.toggle(event.currentTarget);
});
const DRUM_PART = 'bateria:propria';        // o volume da bateria da tela, guardado com o das outras vozes
function drumPart() { drums?.setPart(prefs.drumOwn === false ? 0 : prefs.mix[drumDesk?.band()?.song]?.[DRUM_PART] ?? 1); }
$('drums-mix').addEventListener('click', (event) => {
  if (!panel.open) {
    const { song: id, voices, picked } = drumDesk.band();
    panel.render({ voices, picked, own: prefs.drumOwn !== false, mix: prefs.mix[id], self: { label: 'A bateria', mix: DRUM_PART, hint: 'Desmarque para tocar na sua bateria com a banda acompanhando.' } });
  }
  panel.toggle(event.currentTarget);
});
$('guitar-mix').addEventListener('click', (event) => {
  if (!panel.open) {
    const { song: id, voices, picked, own } = guitarDesk.band();
    panel.render({ voices, picked, own: prefs.guitarOwn !== false, mix: prefs.mix[id], self: { label: 'A guitarra', mix: own, hint: 'Desmarque para tocar na sua guitarra com a banda acompanhando.' } });
  }
  panel.toggle(event.currentTarget);
});
$('band-all').addEventListener('click', () => panel.all(true));
$('band-none').addEventListener('click', () => panel.all(false));
$('band-volume').value = prefs.bandVolume;
$('band-volume').addEventListener('input', (event) => { setPref('bandVolume', Number((event.target as HTMLInputElement).value)); setBandVolume(prefs.bandVolume / 100); });
setBandVolume(prefs.bandVolume / 100);
// a leitura não acha o andamento impresso: quem sabe é a pessoa
$('song-bpm').addEventListener('change', (event) => {
  const s = base();
  const bpm = Math.round(Number((event.target as HTMLInputElement).value));
  if (!s.auto || !(bpm >= 30 && bpm <= 300)) { (event.target as HTMLInputElement).value = s.bpm; return; }
  if (listening) quit();
  s.bpm = bpm;
  keepScores();
});
const dropPages = (key) => { closeSheet(key); removePages(key).catch(() => {}); };
$('song-part-remove').addEventListener('click', () => {
  const s = base();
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
  mine.splice(mine.indexOf(base()), 1);
  keepScores();
  setPref('song', (desk && mine.at(-1)?.id) || SONGS[0].id);
  renderSongs();
  setMode('songs');
});

$('modes').addEventListener('click', (event) => { const next = (event.target as HTMLElement).dataset.mode; if (next === 'write') openDesk(); else if (next) { desk = false; setMode(next, { carry: true }); } });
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
  editLabel();
  groupLabel();
  renderTones();
  const { current } = score;
  const { ratio } = sheet;
  app.classList.toggle('is-sheet', isSheet());
  $('bar-sign').hidden = true;
  for (const id of ['song-original', 'bar-original']) byId(id).setAttribute('aria-pressed', String(on));
  sheet.clear();
  sheet.ratio = ratio;
  renderScore();
  run?.marks.forEach((kind, i) => score.mark(i, kind));
  setCurrent(current);
}
for (const id of ['song-original', 'bar-original']) byId(id).addEventListener('click', () => showOriginal(!prefs.original));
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
  else if ((expanded || desk) && width !== drawnWidth) redraw();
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
$('level').addEventListener('change', (event) => { setPref('level', (event.target as HTMLInputElement).value); $('level-about').textContent = level().about; setMode('practice'); });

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
bindCheck('count-in', 'countIn');
bindCheck('score-names', 'scoreNames', () => redraw());
for (const [id, key, read] of [['score-size', 'scoreSize', String], ['depth', 'depth', Number]]) {
  byId(id).value = prefs[key];
  byId(id).addEventListener('change', (event) => { setPref(key, read((event.target as HTMLInputElement).value)); redraw(); });
}
bindCheck('latch', 'latch', () => { release(); draw(); });

tempo();
for (const id of TEMPO) byId(id).addEventListener('input', (event) => { setPref('tempo', Number((event.target as HTMLInputElement).value)); tempo(); });
// mudou o andamento no meio: segue dali no novo
for (const id of TEMPO) byId(id).addEventListener('change', () => { if (listening && mode === 'songs') relisten(); else if (take) perform(); });

tempo();

// ---------------------------------------------------------------- vista e ajustes
$('view').addEventListener('change', (event) => { stage.look((event.target as HTMLInputElement).value); (event.target as HTMLElement).blur(); });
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
  guitar?.setHands(handsLook());
};
$('hands-toggle').addEventListener('click', () => { setPref('hands', HANDS[handsLook()].next); hands(); });
hands();
const labels = () => { $('labels-toggle').setAttribute('aria-pressed', String(prefs.labels)); stage.setLabelsVisible(prefs.labels); };
$('labels-toggle').addEventListener('click', () => { setPref('labels', !prefs.labels); labels(); });
labels();

const viewing = () => { for (const b of $('drum-views').children) b.setAttribute('aria-pressed', String(b.dataset.view === drums.view)); };
$('drum-views').addEventListener('click', ({ target }) => { const { view } = (target as HTMLElement).dataset; if (view) { drums?.setView(view); setPref('drumView', view); viewing(); } });
const guitarViewing = () => { for (const b of $('guitar-views').children) b.setAttribute('aria-pressed', String(b.dataset.view === guitar?.view)); };
$('guitar-views').addEventListener('click', ({ target }) => { const { view } = (target as HTMLElement).dataset; if (view) { guitar?.setView(view); setPref('guitarView', view); guitarViewing(); } });
// a guitarra da tela: a que combina com a parte aberta ou a que a pessoa escolheu
function guitarModel() {
  const chosen = GUITARS[prefs.guitarModel] ? prefs.guitarModel : 'auto', match = modelFor(guitarShown ?? {});
  guitar?.setModel(chosen === 'auto' ? match : chosen);
  for (const b of $('guitar-models').children) b.setAttribute('aria-pressed', String(b.dataset.model === chosen));
  $('guitar-model-hint').textContent = chosen === 'auto' ? `Muda com a música. Nesta parte: ${GUITARS[match].name.toLowerCase()}.` : `${GUITARS[chosen].hint}.`;
}
$('guitar-models').replaceChildren(...[['auto', { name: 'Combinar com a música' }], ...Object.entries(GUITARS)].map(([id, { name: label }]) => {
  const b = document.createElement('button');
  b.dataset.model = id;
  if (id !== 'auto') { const img = new Image(); img.src = `assets/guitarras/${id}.webp`; img.alt = ''; img.loading = 'lazy'; img.width = 84; img.height = 112; b.append(img); }
  b.append(label);
  b.addEventListener('click', () => { setPref('guitarModel', id); guitarModel(); });
  return b;
}));
// o timbre da guitarra da tela: o que a música pede ou um amplificador escolhido, com os ajustes da pessoa
function guitarTone() {
  const { amp = 'musica', drive = 0, bright = 0, echo } = prefs.guitarTone ?? {}, tone = AMPS[amp] ?? AMPS.musica;
  const now = { drive, bright, echo: echo ?? tone.echo ?? 0 };
  if (tone.amp) setOwnGuitar({ amp: tone.amp, times: tone.times, ...now });
  $('guitar-tone').value = amp;
  $('guitar-tone-hint').textContent = tone.amp ? 'Vale para tudo o que a guitarra desta tela toca.' : 'Cada música com o som da partitura dela: limpo no dedilhado, distorcido no peso. Escolha um amplificador para mudar.';
  const words = { drive: (n) => (n ? `${n > 0 ? 'mais' : 'menos'} ${Math.abs(n)}` : 'a dele'), bright: (n) => (n ? `${n > 0 ? 'mais claro' : 'mais escuro'} ${Math.abs(n)}` : 'neutro'), echo: (n) => (n ? `${n}%` : 'nenhum') };
  for (const id of ['drive', 'bright', 'echo']) {
    byId(`guitar-${id}`).value = now[id];
    byId(`guitar-${id}-value`).textContent = words[id](now[id]);
    byId(`guitar-${id}`).disabled = !tone.amp || (id === 'drive' && ['limpo', 'jazz', 'cristal'].includes(tone.amp));
  }
}
$('guitar-tone').replaceChildren(...Object.entries(AMPS).map(([id, { name: label }]) => new Option(label, id)));
$('guitar-tone').addEventListener('change', ({ target }) => { setPref('guitarTone', { amp: (target as HTMLInputElement).value }); guitarTone(); guitarDesk?.again(); });
for (const id of ['drive', 'bright', 'echo']) {
  byId(`guitar-${id}`).addEventListener('input', ({ target }) => { setPref('guitarTone', { ...prefs.guitarTone, [id]: Number((target as HTMLInputElement).value) }); guitarTone(); });
  byId(`guitar-${id}`).addEventListener('change', () => guitarDesk?.again());
}
$('guitar-try').addEventListener('click', () => guitarDesk?.sample());
// Ajustes mostra o do instrumento que está na tela
function settingsFor() {
  const isDrum = mode === 'drums', isGuitar = mode === 'guitar';
  $('settings-title').textContent = isDrum ? 'Ajustes da bateria' : isGuitar ? 'Ajustes da guitarra' : 'Ajustes do sax';
  $('settings-sax').hidden = isDrum || isGuitar;
  $('settings-guitar').hidden = !isGuitar;
  if (isGuitar) { guitarTone(); guitarModel(); }
  $('settings-drums').hidden = !isDrum;
  if (isDrum && !$('settings').hidden) drumPlugin?.show();
}
function openSettings(open) {
  $('settings').hidden = !open;
  if (open) settingsFor();
  $('settings-open').setAttribute('aria-expanded', String(open));
  (open ? $('settings-close') : $('settings-open')).focus({ preventScroll: true });
}
$('settings-open').addEventListener('click', () => openSettings($('settings').hidden));
$('settings-close').addEventListener('click', () => openSettings(false));

$('names').value = prefs.names;
$('names').addEventListener('change', (event) => { setPref('names', (event.target as HTMLInputElement).value); setMode(mode); });
const pitch = () => setTransposition(prefs.pitch === 'alto' ? ALTO_TRANSPOSITION : 0);
$('pitch').value = prefs.pitch;
$('pitch').addEventListener('change', (event) => { setPref('pitch', (event.target as HTMLInputElement).value); pitch(); });
pitch();
$('instrument').value = prefs.instrument;
if (prefs.instrument === 'synth') setInstrument('synth');
$('instrument').addEventListener('change', (event) => { setPref('instrument', (event.target as HTMLInputElement).value); setInstrument(prefs.instrument); });
$('room').value = prefs.room;
setRoom(prefs.room);
$('room').addEventListener('change', (event) => { setPref('room', (event.target as HTMLInputElement).value); setRoom(prefs.room); });
// ---- jeito do som: cada controle mostra o valor em palavras ou por cento
const signedStep = (n) => (n ? `${n > 0 ? 'mais claro' : 'mais escuro'} ${Math.abs(n)}` : 'neutro');
const KNOBS = {
  bright: [signedStep, (n) => setStyle({ bright: n })],
  keys: [(n) => (n ? `${n}%` : 'nenhum'), (n) => setStyle({ keys: n / 100 })],
  echo: [(n) => `${n}%`, (n) => setStyle({ echo: n / 100 })],
  volume: [(n) => `${n}%`, (n) => setVolume(n / 100)],
};
const FACTORY = { flavor: 'natural', instrument: 'recorded', vibrato: 'natural', bright: 0, keys: 0, room: 'palco', echo: 100 };
function soundLabels() {
  for (const [id, [words, apply]] of Object.entries(KNOBS)) {
    byId(id).value = prefs[id];
    byId(`${id}-value`).textContent = words(prefs[id]);
    apply(prefs[id]);
  }
  for (const id of ['flavor', 'instrument', 'vibrato', 'room']) byId(id).value = prefs[id];
  setStyle({ flavor: prefs.flavor, vibrato: prefs.vibrato });
}
for (const id of Object.keys(KNOBS)) byId(id).addEventListener('input', (event) => { setPref(id, Number((event.target as HTMLInputElement).value)); soundLabels(); });
$('flavor').append(...Object.entries(FLAVORS).map(([id, { name: label }]) => new Option(label, id)));
for (const id of ['flavor', 'vibrato']) byId(id).addEventListener('change', (event) => { setPref(id, (event.target as HTMLInputElement).value); soundLabels(); });
soundLabels();
$('sound-reset').addEventListener('click', () => {
  for (const [key, value] of Object.entries(FACTORY)) setPref(key, value);
  setInstrument(prefs.instrument);
  setRoom(prefs.room);
  soundLabels();
});
// Uma frase curta, com notas soltas, ligadas e compridas, para ouvir o que mudou.
const TRY = [['D5', 0.5, 0.7], ['F#5', 0.5, 0.8], ['A5', 1, 1], [null, 0.5], ['A5', 0.5, 0.8], ['B5', 0.5, 0.9], ['A5', 0.5, 0.75], ['F#5', 2.5, 1.05], [null, 0.5], ['E5', 0.5, 0.55], ['D5', 3, 0.5]];
$('sound-try').addEventListener('click', async () => {
  quit();
  const mine = job;
  await Promise.all([loadBand(['sax']), unlockAudio()]);
  if (mine !== job) return;
  let start = 0;
  const notes = TRY.flatMap(([pitch, beats, loud]) => { const from = start; start += beats; return pitch ? [{ start: from, beats, loud, midi: noteFor(pitch).midi + ALTO_TRANSPOSITION }] : []; });
  setActive(['lead']);
  startBand([{ id: 'lead', lead: true, sound: 'sax', notes }], { beat: 0.55, when: studio().ctx.currentTime + 0.1, transposition: prefs.pitch === 'alto' ? 0 : -ALTO_TRANSPOSITION });
  await pause((start + 1) * 550);
  if (mine === job) stopBand();
});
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
