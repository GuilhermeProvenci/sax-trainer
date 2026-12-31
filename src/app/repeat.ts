// Repetir um trecho.
import { isPlaying } from '../audio/band.ts';
import { $ } from '../core/dom.ts';
import { setCurrent } from './explore.ts';
import { relisten, speeding } from './listen.ts';
import { quit, renderScore } from './modes.ts';
import { score } from './parts.ts';
import { isSheet, playable, say, song } from './screen.ts';
import { state } from './state.ts';
import { prefs, setPref } from './storage.ts';

// Primeira e última nota dos compassos em laço, na lista da parte que está na tela.
export function loopItems() {
  if (state.loop?.song !== song().id) return null;
  const { items } = song();
  return { from: items.findIndex((i) => i.bar >= state.loop.from), to: items.findLastIndex((i) => i.bar <= state.loop.to) };
}
export function barNumber(bar) {
  return song().numbers?.[bar] ?? bar + 1;
}

export function loopLabel() {
  const on = state.mode === 'songs' && state.loop?.song === song().id;
  $('bar-loop').hidden = !playable();
  $('bar-faster').hidden = !on;
  $('bar-faster').setAttribute('aria-pressed', String(prefs.faster));
  $('bar-loop').setAttribute('aria-pressed', String(on || !!state.marking));
  $('bar-loop').textContent = on ? (state.loop.from === state.loop.to ? `Repetindo o ${barNumber(state.loop.from)}` : `Repetindo ${barNumber(state.loop.from)} a ${barNumber(state.loop.to)}`) : state.marking ? 'Cancelar' : 'Repetir trecho';
}

export function setLoop(next) {
  state.loop = next;
  state.marking = null;
  const { current } = score;
  if (!isSheet()) { renderScore(); score.setCurrent(current); }
  loopLabel();
}

export function markLoop(i) {
  const { bar } = song().items[i];
  if (!state.marking.first) {
    state.marking.first = { bar };
    setCurrent(i);
    say(`Começa no compasso ${barNumber(bar)}. Agora clique numa nota do último compasso.`);
    return;
  }
  const [from, to] = [state.marking.first.bar, bar].sort((a, b) => a - b);
  setLoop({ song: song().id, from, to });
  setCurrent(loopItems().from);
  say('Trecho marcado. Toque ou ouça: ele volta ao começo sozinho.');
}

export function setupRepeat() {
  $('bar-faster').addEventListener('click', () => {
    setPref('faster', !prefs.faster);
    loopLabel();
    if (prefs.faster) say(speeding() ? `Ao ouvir, cada volta sobe 5%, de ${prefs.tempo}% até 100%.` : 'Já está em 100%. Baixe o andamento para começar devagar.');
    if (state.listening && isPlaying()) relisten();
  });
  $('bar-loop').addEventListener('click', () => {
    quit();
    if (state.marking || loopItems()) { setLoop(null); return; }
    state.marking = {};
    loopLabel();
    say('Clique numa nota do primeiro compasso do trecho.');
  });
}
