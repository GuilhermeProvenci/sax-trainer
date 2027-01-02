// Vista e ajustes.
import { setInstrument, setRoom, setTransposition, setStyle } from '../audio/audio.ts';
import { setGuitarPedals, setOwnGuitar } from '../audio/band.ts';
import { loadPedalboard, pedalPreset, type PedalState } from '../audio/guitar-pedals.ts';
import { TONES as AMPS } from '../audio/guitar-tones.ts';
import { ALTO_TRANSPOSITION } from '../core/notes.ts';
import { MODELS as GUITARS, modelFor } from '../guitar/guitar-models.ts';
import { useGuitar } from '../guitar/guitar-store.ts';
import { setMode } from './modes.ts';
import { stage } from './parts.ts';
import { refresh } from './site.ts';
import { state } from './state.ts';
import { prefs, setPref } from './storage.ts';

// Mãos: inteiras, com os braços apagados, sem mãos. Cada clique passa para a próxima.
export const HANDS: Record<string, { next: string; pressed: boolean | 'mixed'; name: string; title: string }> = {
  on: { next: 'dim', pressed: true, name: 'Mãos', title: 'Clique para apagar os braços e deixar só as mãos' },
  dim: { next: 'off', pressed: 'mixed', name: 'Só as mãos', title: 'Clique para esconder as mãos' },
  off: { next: 'on', pressed: false, name: 'Mãos', title: 'Clique para mostrar as mãos e os braços' },
};
export function handsLook(): string {
  return ({ true: 'on', false: 'off' })[prefs.hands] ?? (HANDS[prefs.hands] ? prefs.hands : 'on');
} // antes era só sim ou não
const hands = () => {
  stage.setHands(handsLook());
  state.guitar?.setHands(handsLook());
};
export function nextHands() { setPref('hands', HANDS[handsLook()].next); hands(); }
export function showLabels(on: boolean) { setPref('labels', on); stage.setLabelsVisible(on); }
export function lookFrom(view: string) { state.look = view; stage.look(view); }

export function drumView(view: string) { state.drums?.setView(view); setPref('drumView', view); refresh(); }
export function guitarViewing() {
  useGuitar.setState({ view: state.guitar?.view ?? null });
}
// a guitarra da tela: a que combina com a parte aberta ou a que a pessoa escolheu
export function guitarModel() {
  const { chosen, match } = guitarChoice();
  state.guitar?.setModel(chosen === 'auto' ? match : chosen);
}
export function guitarChoice() {
  return { chosen: GUITARS[prefs.guitarModel] ? prefs.guitarModel : 'auto', match: modelFor(state.guitarShown ?? {}) };
}
export function pickGuitar(id: string) { setPref('guitarModel', id); guitarModel(); }
// o timbre da guitarra da tela: o que a música pede ou um amplificador escolhido, com os ajustes da pessoa
export function guitarTone() {
  const { tone, now } = guitarSound();
  if (tone.amp) setOwnGuitar({ amp: tone.amp, times: tone.times, ...now });
}
export function guitarSound() {
  const { amp = 'musica', drive = 0, bright = 0, echo } = prefs.guitarTone ?? {}, tone = AMPS[amp] ?? AMPS.musica;
  return { amp, tone, now: { drive, bright, echo: echo ?? tone.echo ?? 0 } };
}
export function setGuitarTone(change: object) { setPref('guitarTone', change); guitarTone(); }
// Pedais de efeito da guitarra e do violão: o que a pessoa escolhe fica guardado e vale na hora.
export function guitarPedals(): PedalState {
  return loadPedalboard(prefs.guitarPedals);
}
function keepGuitarPedals(next: PedalState) {
  setPref('guitarPedals', next);
  setGuitarPedals(next);
}
export function flipPedal(id: string) {
  const now = guitarPedals();
  keepGuitarPedals({ ...now, on: now.on.includes(id) ? now.on.filter((item) => item !== id) : [...now.on, id] });
}
export function setPedalParam(id: string, key: string, value: number) {
  const now = guitarPedals();
  keepGuitarPedals({ ...now, params: { ...now.params, [id]: { ...now.params[id], [key]: value } } });
}
export function choosePedalPreset(name: string) {
  const preset = pedalPreset(name);
  if (preset) keepGuitarPedals(preset);
}
export function movePedal(id: string, by: number) {
  const now = guitarPedals(), at = now.order.indexOf(id), to = at + by;
  if (at < 0 || to < 0 || to >= now.order.length) return;
  const order = [...now.order];
  [order[at], order[to]] = [order[to], order[at]];
  keepGuitarPedals({ ...now, order });
}
export function resetPedals() { keepGuitarPedals(loadPedalboard(null)); }

// Ajustes vale para o instrumento que está na tela
export function settingsFor() {
  if (state.mode === 'guitar') { guitarTone(); guitarModel(); }
  if (state.mode === 'drums' && state.settings) state.drumPlugin?.show();
}
export function openSettings(open: boolean) {
  state.settings = open;
  if (open) settingsFor();
}
const pitch = () => setTransposition(prefs.pitch === 'alto' ? ALTO_TRANSPOSITION : 0);

export function setPitch(value: string) { setPref('pitch', value); pitch(); }
export function setNames(value: string) { setPref('names', value); setMode(state.mode); }

export function setupSettings() {
  hands();
  stage.setLabelsVisible(prefs.labels);
  guitarViewing();
  guitarModel();
  setGuitarPedals(guitarPedals());
  pitch();
  if (prefs.instrument === 'synth') setInstrument('synth');
  setRoom(prefs.room);
  // o estilo do sax (flavor, vibrato, brilho, ruído, eco) segue a pessoa em toda parte
  setStyle({ flavor: prefs.flavor, vibrato: prefs.vibrato, bright: prefs.bright, keys: prefs.keys / 100, echo: prefs.echo / 100 });
}
