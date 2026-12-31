// Os botões que ligam as telas.
import { $, byId } from '../core/dom.ts';
import { LEVELS, NOTES } from '../music/practice.ts';
import { SONGS } from '../music/songs.ts';
import { closeSheet, removePages } from '../score/sheet-file.ts';
import { compose, pagesKey, partOf } from '../score/sheet-parts.ts';
import { editLabel, setEditing } from './correct.ts';
import { openDesk } from './desk.ts';
import { setCurrent } from './explore.ts';
import { groupLabel } from './group-view.ts';
import { evaluate, release } from './keys.ts';
import { bandChanged, listen, relisten, songBeat } from './listen.ts';
import { TEMPO, expand, quit, redraw, renderScore, renderSongs, setMode, setPeek, tempo } from './modes.ts';
import { keepScores } from './my-scores.ts';
import { app, score, sheet } from './parts.ts';
import { perform } from './play-in-time.ts';
import { start } from './practice-run.ts';
import { base, draw, isSheet, level, say, song } from './screen.ts';
import { state } from './state.ts';
import { mine, opened, prefs, setPref } from './storage.ts';
import { renderTones } from './transpose.ts';

const dropPages = (key) => { closeSheet(key); removePages(key).catch(() => {}); };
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
  state.run?.marks.forEach((kind, i) => score.mark(i, kind));
  setCurrent(current);
}
const playSong = () => { if (state.run || state.take) quit(); else if (prefs.inTime) perform(); else start('song'); };
let drawnWidth = 0;

const stop = document.createElement('button');

const bindCheck = (id, pref, after = () => {}) => {
  $(id).checked = prefs[pref];
  $(id).addEventListener('change', (event) => { setPref(pref, event.target.checked); after(); });
};
const inTime = () => { $('in-time').checked = prefs.inTime; $('bar-time').setAttribute('aria-pressed', String(prefs.inTime)); };

export function setupButtons() {
  $('song-part-remove').addEventListener('click', () => {
    const s = base();
    const part = partOf(s);
    if (!confirm(`Remover a parte “${part.name}”? As outras ficam.`)) return;
    if (state.listening) quit();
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
    setPref('song', (state.desk && mine.at(-1)?.id) || SONGS[0].id);
    renderSongs();
    setMode('songs');
  });

  $('modes').addEventListener('click', (event) => { const next = (event.target as HTMLElement).dataset.mode; if (next === 'write') openDesk(); else if (next) { state.desk = false; setMode(next, { carry: true }); } });
  $('scale-play').addEventListener('click', () => {
    if (state.listening) { quit(); return; }
    listen(NOTES.map((n) => ({ pitch: n.pitch, beats: 1 })), { beat: 700 });
  });
  $('song-listen').addEventListener('click', () => {
    if (state.listening) { quit(); return; }
    listen(song().items, { from: Math.max(0, score.current), beat: songBeat() });
  });
  for (const id of ['song-original', 'bar-original']) byId(id).addEventListener('click', () => showOriginal(!prefs.original));
  $('song-play').addEventListener('click', playSong);
  $('score-expand').addEventListener('click', () => expand(true));
  $('bar-close').addEventListener('click', () => expand(false));
  $('bar-peek').addEventListener('click', () => setPeek(!state.peek));
  $('bar-play').addEventListener('click', playSong);
  $('bar-listen').addEventListener('click', () => $('song-listen').click());
  new ResizeObserver(() => {
    const width = score.el.clientWidth;
    if (isSheet()) sheet.settle();
    else if ((state.expanded || state.desk) && width !== drawnWidth) redraw();
    drawnWidth = width;
  }).observe($('score'));
  $('practice-start').addEventListener('click', () => start('practice'));
  $('reveal').addEventListener('click', () => { state.run.reveal = true; state.run.helped = true; draw(); });
  $('tongue').addEventListener('click', () => evaluate(true));
  stop.textContent = 'Parar';
  stop.addEventListener('click', quit);
  $('run').lastElementChild.append(stop);

  for (const l of LEVELS) $('level').append(new Option(l.name, l.id));
  $('level').value = level().id;
  $('level-about').textContent = level().about;
  $('level').addEventListener('change', (event) => { setPref('level', (event.target as HTMLInputElement).value); $('level-about').textContent = level().about; setMode('practice'); });
  bindCheck('hide-names', 'hideNames');
  bindCheck('guide', 'guide');
  bindCheck('in-time', 'inTime', inTime);
  $('bar-time').addEventListener('click', () => {
    setPref('inTime', !prefs.inTime);
    inTime();
    if (!state.run && !state.take && !state.listening) say(prefs.inTime ? 'Tocar agora anda sozinho, com contagem, e marca o que saiu no tempo.' : 'Tocar agora espera você em cada nota.');
  });
  inTime();
  $('mic-delay').value = prefs.micDelay;
  bindCheck('metronome', 'metronome', () => bandChanged());
  bindCheck('count-in', 'countIn');
  bindCheck('score-names', 'scoreNames', () => redraw());
  for (const [id, key, read] of [['score-size', 'scoreSize', String], ['depth', 'depth', Number]] as const) {
    byId(id).value = prefs[key];
    byId(id).addEventListener('change', (event) => { setPref(key, read((event.target as HTMLInputElement).value)); redraw(); });
  }
  bindCheck('latch', 'latch', () => { release(); draw(); });

  tempo();
  for (const id of TEMPO) byId(id).addEventListener('input', (event) => { setPref('tempo', Number((event.target as HTMLInputElement).value)); tempo(); });
  // mudou o andamento no meio: segue dali no novo
  for (const id of TEMPO) byId(id).addEventListener('change', () => { if (state.listening && state.mode === 'songs') relisten(); else if (state.take) perform(); });

  tempo();
}
