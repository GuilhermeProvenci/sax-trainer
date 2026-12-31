// Vista e ajustes.
import { setInstrument, setRoom, setTransposition } from '../audio/audio.ts';
import { setOwnGuitar } from '../audio/band.ts';
import { TONES as AMPS } from '../audio/guitar-tones.ts';
import { $, byId } from '../core/dom.ts';
import { ALTO_TRANSPOSITION } from '../core/notes.ts';
import { MODELS as GUITARS, modelFor } from '../guitar/guitar-models.ts';
import { setMode } from './modes.ts';
import { stage } from './parts.ts';
import { state } from './state.ts';
import { prefs, setPref } from './storage.ts';

// Mãos: inteiras, com os braços apagados, sem mãos. Cada clique passa para a próxima.
const HANDS = {
  on: { next: 'dim', pressed: 'true', name: 'Mãos', title: 'Clique para apagar os braços e deixar só as mãos' },
  dim: { next: 'off', pressed: 'mixed', name: 'Só as mãos', title: 'Clique para esconder as mãos' },
  off: { next: 'on', pressed: 'false', name: 'Mãos', title: 'Clique para mostrar as mãos e os braços' },
};
export function handsLook() {
  return ({ true: 'on', false: 'off' })[prefs.hands] ?? (HANDS[prefs.hands] ? prefs.hands : 'on');
} // antes era só sim ou não
const hands = () => {
  const { pressed, name, title } = HANDS[handsLook()];
  Object.assign($('hands-toggle'), { textContent: name, title }).setAttribute('aria-pressed', pressed);
  stage.setHands(handsLook());
  state.guitar?.setHands(handsLook());
};
const labels = () => { $('labels-toggle').setAttribute('aria-pressed', String(prefs.labels)); stage.setLabelsVisible(prefs.labels); };

export function viewing() { for (const b of $('drum-views').children) b.setAttribute('aria-pressed', String(b.dataset.view === state.drums.view)); }
export function guitarViewing() { for (const b of $('guitar-views').children) b.setAttribute('aria-pressed', String(b.dataset.view === state.guitar?.view)); }
// a guitarra da tela: a que combina com a parte aberta ou a que a pessoa escolheu
export function guitarModel() {
  const chosen = GUITARS[prefs.guitarModel] ? prefs.guitarModel : 'auto', match = modelFor(state.guitarShown ?? {});
  state.guitar?.setModel(chosen === 'auto' ? match : chosen);
  for (const b of $('guitar-models').children) b.setAttribute('aria-pressed', String(b.dataset.model === chosen));
  $('guitar-model-hint').textContent = chosen === 'auto' ? `Muda com a música. Nesta parte: ${GUITARS[match].name.toLowerCase()}.` : `${GUITARS[chosen].hint}.`;
}
// o timbre da guitarra da tela: o que a música pede ou um amplificador escolhido, com os ajustes da pessoa
export function guitarTone() {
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
// Ajustes mostra o do instrumento que está na tela
export function settingsFor() {
  const isDrum = state.mode === 'drums', isGuitar = state.mode === 'guitar';
  $('settings-title').textContent = isDrum ? 'Ajustes da bateria' : isGuitar ? 'Ajustes da guitarra' : 'Ajustes do sax';
  $('settings-sax').hidden = isDrum || isGuitar;
  $('settings-guitar').hidden = !isGuitar;
  if (isGuitar) { guitarTone(); guitarModel(); }
  $('settings-drums').hidden = !isDrum;
  if (isDrum && !$('settings').hidden) state.drumPlugin?.show();
}
export function openSettings(open) {
  $('settings').hidden = !open;
  if (open) settingsFor();
  $('settings-open').setAttribute('aria-expanded', String(open));
  (open ? $('settings-close') : $('settings-open')).focus({ preventScroll: true });
}
const pitch = () => setTransposition(prefs.pitch === 'alto' ? ALTO_TRANSPOSITION : 0);

export function setupSettings() {
  $('view').addEventListener('change', (event) => { stage.look((event.target as HTMLInputElement).value); (event.target as HTMLElement).blur(); });
  $('hands-toggle').addEventListener('click', () => { setPref('hands', HANDS[handsLook()].next); hands(); });
  hands();
  $('labels-toggle').addEventListener('click', () => { setPref('labels', !prefs.labels); labels(); });
  labels();
  $('drum-views').addEventListener('click', ({ target }) => { const { view } = (target as HTMLElement).dataset; if (view) { state.drums?.setView(view); setPref('drumView', view); viewing(); } });
  $('guitar-views').addEventListener('click', ({ target }) => { const { view } = (target as HTMLElement).dataset; if (view) { state.guitar?.setView(view); setPref('guitarView', view); guitarViewing(); } });
  $('guitar-models').replaceChildren(...[['auto', { name: 'Combinar com a música' }], ...Object.entries(GUITARS)].map(([id, { name: label }]) => {
    const b = document.createElement('button');
    b.dataset.model = id;
    if (id !== 'auto') { const img = new Image(); img.src = `assets/guitarras/${id}.webp`; img.alt = ''; img.loading = 'lazy'; img.width = 84; img.height = 112; b.append(img); }
    b.append(label);
    b.addEventListener('click', () => { setPref('guitarModel', id); guitarModel(); });
    return b;
  }));
  $('guitar-tone').replaceChildren(...Object.entries(AMPS).map(([id, { name: label }]) => new Option(label, id)));
  $('guitar-tone').addEventListener('change', ({ target }) => { setPref('guitarTone', { amp: (target as HTMLInputElement).value }); guitarTone(); state.guitarDesk?.again(); });
  for (const id of ['drive', 'bright', 'echo']) {
    byId(`guitar-${id}`).addEventListener('input', ({ target }) => { setPref('guitarTone', { ...prefs.guitarTone, [id]: Number((target as HTMLInputElement).value) }); guitarTone(); });
    byId(`guitar-${id}`).addEventListener('change', () => state.guitarDesk?.again());
  }
  $('guitar-try').addEventListener('click', () => state.guitarDesk?.sample());
  $('settings-open').addEventListener('click', () => openSettings($('settings').hidden));
  $('settings-close').addEventListener('click', () => openSettings(false));

  $('names').value = prefs.names;
  $('names').addEventListener('change', (event) => { setPref('names', (event.target as HTMLInputElement).value); setMode(state.mode); });
  $('pitch').value = prefs.pitch;
  $('pitch').addEventListener('change', (event) => { setPref('pitch', (event.target as HTMLInputElement).value); pitch(); });
  pitch();
  $('instrument').value = prefs.instrument;
  if (prefs.instrument === 'synth') setInstrument('synth');
  $('instrument').addEventListener('change', (event) => { setPref('instrument', (event.target as HTMLInputElement).value); setInstrument(prefs.instrument); });
  $('room').value = prefs.room;
  setRoom(prefs.room);
  $('room').addEventListener('change', (event) => { setPref('room', (event.target as HTMLInputElement).value); setRoom(prefs.room); });
}
