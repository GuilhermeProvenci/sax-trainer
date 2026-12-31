// A mesa: a folha no meio, as partituras da pessoa ao lado, as ferramentas embaixo.
import { $ } from '../core/dom.ts';
import { ALTO_TRANSPOSITION } from '../core/notes.ts';
import * as area from '../music/selection.ts';
import { TONES, toneOf } from '../music/tone.ts';
import { melodyMarkup } from '../score/score.ts';
import { removePages } from '../score/sheet-file.ts';
import { partOf } from '../score/sheet-parts.ts';
import { setCurrent } from './explore.ts';
import { closeIdeas } from './ideas-panel.ts';
import { listen, songBeat } from './listen.ts';
import { expand, redraw, renderSongs, setMode } from './modes.ts';
import { adder, copyToEdit } from './my-copies.ts';
import { keepScores } from './my-scores.ts';
import { app } from './parts.ts';
import { pick } from './passage.ts';
import { loopItems, setLoop } from './repeat.ts';
import { base, fixable, name, playable, plural, say, song } from './screen.ts';
import { state } from './state.ts';
import { mine, opened, prefs, setPref } from './storage.ts';
import { accidentals } from './transpose.ts';

const escaped = (text) => String(text ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function leafHead() {
  const s = base();
  const who = s.sheets ? partOf(s).name : s.parts?.find((p) => p.id === s.part)?.name;
  return `<div class="leaf-head"><input name="title" value="${escaped(s.title)}" aria-label="Nome da partitura" maxlength="80" autocomplete="off" spellcheck="false"><input name="by" value="${escaped(s.by)}" aria-label="Autor" maxlength="120" autocomplete="off" spellcheck="false"><p>${who && s.shift !== ALTO_TRANSPOSITION ? 'Reescrita para sax alto' : 'Sax alto'}</p></div>`;
}
export const EMPTY = melodyMarkup([{ pitch: null, value: 'w', beats: 4, bar: 0 }, { pitch: null, value: 'w', beats: 4, bar: 1 }, { pitch: null, value: 'w', beats: 4, bar: 2 }], { style: 'solfege', meter: '4/4', lineWidth: 620, editing: true });
export const INVITE = '<div class="leaf-empty"><h2>Uma folha em branco</h2><p>Escreva a sua música nota por nota, ou traga uma pronta: o site passa para o sax alto e você muda o que quiser.</p></div>';

// Chegou uma música de fora com a mesa aberta: vira logo uma que se pode editar.
export function toDesk() {
  const from = base();
  if (!state.desk || fixable() || !mine.includes(from) || !playable()) return;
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

export function openDesk({ invite = false } = {}) {
  state.desk = true;
  if (state.expanded) expand(false, { animate: false });
  const { [base().id]: turned, ...rest } = prefs.tones;
  // na mesa a música está sempre no tom em que foi guardada
  if (turned && mine.includes(base())) setPref('tones', rest);
  if (!mine.includes(base())) { const last = mine.at(-1); if (last) setPref('song', last.id); }
  renderSongs();
  setMode('songs');
  if (invite) adder.open(null);
}

// As ferramentas são as mesmas da partitura expandida: mudam de lugar, não de função.
export function layDesk() {
  if (state.mode !== 'songs') state.desk = false;
  if (!state.desk || !fixable()) { pick(null); closeIdeas(); }
  $('desk-tools').hidden = !mine.includes(base()) || !fixable();
  app.classList.toggle('desk', state.desk);
  const tools = [$('edit'), $('bar-sign')];
  if (state.desk) { $('edit').append($('bar-sign')); $('tray-tools').append($('edit')); } else if ($('tray').contains($('edit'))) $('score-bar').querySelector('.twin').before(tools[1], tools[0]);
  if (!state.desk) return;
  const own = mine.includes(base());
  $('tray-copy').hidden = !own || fixable() || !playable();
  $('tray-tools').hidden = !own || !fixable();
  $('tray').hidden = !own;
  drawShelf();
}

export function drawShelf() {
  if (!state.desk) return;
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

export function setupDesk() {
  EMPTY.width = 382;            // onde a pauta acaba: assim ela fica no meio da folha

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
    if (state.picked && !state.listening) listen(song().items, { from: state.picked.a, beat: songBeat(), only: state.picked });
    else $('song-listen').click();
  });
  $('desk-practice').addEventListener('click', () => {
    const bars = state.picked && area.about(song(), state.picked);
    state.desk = false;
    setMode('songs');
    // o trecho marcado vira o trecho que se repete
    if (bars) { setLoop({ song: song().id, from: bars.from, to: bars.to }); setCurrent(loopItems().from); say('Trecho marcado para repetir. Toque ou ouça.'); }
  });
}
