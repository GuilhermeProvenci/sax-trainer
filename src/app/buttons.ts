// Os botões que ligam as telas.
import { places } from '../core/places.ts';
import { NOTES } from '../music/practice.ts';
import { SONGS } from '../music/songs.ts';
import { closeSheet, removePages } from '../score/sheet-file.ts';
import { compose, pagesKey, partOf } from '../score/sheet-parts.ts';
import { setEditing } from './correct.ts';
import { openDesk } from './desk.ts';
import { setCurrent } from './explore.ts';
import { checkGroup } from './group-view.ts';
import { heldSpot, holdSong, listen, relisten, songBeat } from './listen.ts';
import { quit, redraw, renderScore, setMode } from './modes.ts';
import { keepScores } from './my-scores.ts';
import { score, sheet } from './parts.ts';
import { perform } from './play-in-time.ts';
import { start } from './practice-run.ts';
import { base, draw, isSheet, say, song } from './screen.ts';
import { refresh } from './site.ts';
import { state } from './state.ts';
import { mine, opened, prefs, setPref } from './storage.ts';

const dropPages = (key) => { closeSheet(key); removePages(key).catch(() => {}); };
// Troca entre a pauta do site e a página original, no mesmo ponto da música.
export function showOriginal(on: boolean) {
  setEditing(false);
  setPref('original', on);
  checkGroup();
  const { current } = score;
  const { ratio } = sheet;
  state.sign = null;
  sheet.clear();
  sheet.ratio = ratio;
  renderScore();
  state.run?.marks.forEach((kind, i) => score.mark(i, kind));
  setCurrent(current);
}

export function playSong() { if (state.run || state.take) quit(); else if (prefs.inTime) perform(); else start('song'); }
export function playScale() {
  if (state.listening) { quit(); return; }
  listen(NOTES.map((n) => ({ pitch: n.pitch, beats: 1 })), { beat: 700 });
}
export function listenSong() {
  if (state.listening) { holdSong(); return; }
  const spot = heldSpot(), { items } = song();
  // acabou: ouvir de novo é do começo
  const over = spot == null && score.current > 0 && score.current >= items.findLastIndex((item) => item.pitch && !item.tied);
  listen(items, { from: over ? 0 : Math.max(0, score.current), beat: songBeat(), spot, countIn: spot == null });
}
// Recomeça a música do primeiro compasso.
export function restartSong() {
  if (state.listening) { holdSong(); return; }
  const { items } = song();
  listen(items, { from: 0, beat: songBeat(), countIn: true });
}
// Metade do andamento (½ tempo).
export function halfTime() { setPref('tempo', 50); }
// Andamento original da partitura.
export function originalTempo() { setPref('tempo', 100); }
// Ver as teclas da nota que se procura.
export function reveal() {
  state.run.reveal = true;
  state.run.helped = true;
  refresh();
  draw();
}
export function goTo(next: string) {
  if (next === 'write') { openDesk(); return; }
  state.desk = false;
  setMode(next, { carry: true });
}
export function flipInTime() {
  setPref('inTime', !prefs.inTime);
  if (!state.run && !state.take && !state.listening) say(prefs.inTime ? 'Tocar agora anda sozinho, com contagem, e marca o que saiu no tempo.' : 'Tocar agora espera você em cada nota.');
}
// mudou o andamento no meio: segue dali no novo
export function tempoRest() { if (state.listening && state.mode === 'songs') relisten(); else if (state.take) perform(); }

export function dropPart() {
  const s = base();
  const part = partOf(s);
  if (!confirm(`Remover a parte “${part.name}”? As outras ficam.`)) return;
  if (state.listening) quit();
  dropPages(pagesKey(s, part));
  s.sheets.splice(s.sheets.indexOf(part), 1);
  compose(s);
  setPref('band', { ...prefs.band, [s.id]: (prefs.band[s.id] ?? []).filter((id) => id !== part.id) });
  keepScores();
  setMode('songs');
}
export function dropSong() {
  if (!confirm(`Remover “${song().title}” deste navegador?`)) return;
  opened.delete(song().id);
  for (const key of song().sheets?.map((p) => pagesKey(song(), p)) ?? []) dropPages(key);
  for (const key of [song().id, `${song().id}:pdf`]) removePages(key).catch(() => {});
  mine.splice(mine.indexOf(base()), 1);
  keepScores();
  setPref('song', (state.desk && mine.at(-1)?.id) || SONGS[0].id);
  setMode('songs');
}

let drawnWidth = 0;
export function setupButtons() {
  new ResizeObserver(() => {
    const width = score.el.clientWidth;
    if (isSheet()) sheet.settle();
    else if ((state.expanded || state.desk) && width !== drawnWidth) redraw();
    drawnWidth = width;
  }).observe(places.score);
}
