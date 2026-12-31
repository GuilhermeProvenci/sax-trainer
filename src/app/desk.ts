// A mesa: a folha no meio, as partituras da pessoa ao lado, as ferramentas embaixo.
import { ALTO_TRANSPOSITION } from '../core/notes.ts';
import * as area from '../music/selection.ts';
import { melodyMarkup } from '../score/score.ts';
import { removePages } from '../score/sheet-file.ts';
import { partOf } from '../score/sheet-parts.ts';
import { listenSong } from './buttons.ts';
import { setCurrent } from './explore.ts';
import { closeIdeas } from './ideas-panel.ts';
import { listen, songBeat } from './listen.ts';
import { expand, redraw, setMode } from './modes.ts';
import { adder, copyToEdit } from './my-copies.ts';
import { keepScores } from './my-scores.ts';
import { pick } from './passage.ts';
import { loopItems, setLoop } from './repeat.ts';
import { base, fixable, playable, say, song } from './screen.ts';
import { state } from './state.ts';
import { mine, opened, prefs, setPref } from './storage.ts';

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
  setMode('songs');
  if (invite) adder.open(null);
}

export function layDesk() {
  if (state.mode !== 'songs') state.desk = false;
  if (!state.desk || !fixable()) { pick(null); closeIdeas(); }
}

export function setupDesk() {
  EMPTY.width = 382;            // onde a pauta acaba: assim ela fica no meio da folha

}

export function listDraft(on: boolean) {
  base().draft = !on;
  keepScores();
  say(on ? 'Agora ela aparece na lista de Músicas.' : 'Saiu da lista de Músicas. Continua guardada aqui.');
}
export function listenDesk() {
  if (state.picked && !state.listening) listen(song().items, { from: state.picked.a, beat: songBeat(), only: state.picked });
  else listenSong();
}
export function practiceDesk() {
  const bars = state.picked && area.about(song(), state.picked);
  state.desk = false;
  setMode('songs');
  // o trecho marcado vira o trecho que se repete
  if (bars) { setLoop({ song: song().id, from: bars.from, to: bars.to }); setCurrent(loopItems().from); say('Trecho marcado para repetir. Toque ou ouça.'); }
}
