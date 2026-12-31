// Repetir um trecho.
import { isPlaying } from '../audio/band.ts';
import { setCurrent } from './explore.ts';
import { relisten, speeding } from './listen.ts';
import { quit, renderScore } from './modes.ts';
import { score } from './parts.ts';
import { isSheet, say, song } from './screen.ts';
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

export function setLoop(next) {
  state.loop = next;
  state.marking = null;
  const { current } = score;
  if (!isSheet()) { renderScore(); score.setCurrent(current); }
}

export function markLoop(i) {
  const { bar } = song().items[i];
  if (!state.marking.first) {
    state.marking = { first: { bar } };
    setCurrent(i);
    say(`Começa no compasso ${barNumber(bar)}. Agora clique numa nota do último compasso.`);
    return;
  }
  const [from, to] = [state.marking.first.bar, bar].sort((a, b) => a - b);
  setLoop({ song: song().id, from, to });
  setCurrent(loopItems().from);
  say('Trecho marcado. Toque ou ouça: ele volta ao começo sozinho.');
}

export function flipFaster() {
  setPref('faster', !prefs.faster);
  if (prefs.faster) say(speeding() ? `Ao ouvir, cada volta sobe 5%, de ${prefs.tempo}% até 100%.` : 'Já está em 100%. Baixe o andamento para começar devagar.');
  if (state.listening && isPlaying()) relisten();
}
export function flipLoop() {
  const marking = !!state.marking;       // sair do que se fazia desmarca
  quit();
  if (marking || loopItems()) { setLoop(null); return; }
  state.marking = {};
  say('Clique numa nota do primeiro compasso do trecho.');
}
