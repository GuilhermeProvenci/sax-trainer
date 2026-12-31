// Tom, parte e volumes de quem toca junto.
import { setBandVolume, setMix } from '../audio/band.ts';
import { isSax, muteSax, ownSax, saxOn, setHeard } from './heard.ts';
import { bandChanged, others, voicesNow } from './listen.ts';
import { quit } from './modes.ts';
import { keepScores } from './my-scores.ts';
import { base, song, songOf } from './screen.ts';
import { state } from './state.ts';
import { prefs, setPref } from './storage.ts';

export const DRUM_PART = 'bateria:propria';        // o volume da bateria da tela, guardado com o das outras vozes
export function drumPart() { state.drums?.setPart(prefs.drumOwn === false ? 0 : prefs.mix[state.drumDesk?.band()?.song]?.[DRUM_PART] ?? 1); }

// O quadro "Ouvir junto", aberto por um botão: o da Bateria e o da Guitarra são os da música que está na mesa de lá.
export function closeBand() { state.band = null; }
function toggleBand(opener: HTMLElement, shown: () => object) {
  state.band = state.band ? null : { opener, own: true, mixes: [], mix: {}, who: {}, ...shown() };
}
export const openSongBand = (opener: HTMLElement) => toggleBand(opener, () => ({
  voices: voicesNow(), part: song().part, picked: new Set(others().map((v) => v.id)), own: saxOn(song().id), mixes: base().mixes ?? [], mix: prefs.mix[song().id] ?? {},
}));
export const openDrumBand = (opener: HTMLElement) => toggleBand(opener, () => {
  const { song: id, voices, picked } = state.drumDesk.band();
  return { voices, picked: new Set(picked), own: prefs.drumOwn !== false, mix: prefs.mix[id] ?? {}, who: { label: 'A bateria', mix: DRUM_PART, hint: 'Desmarque para tocar na sua bateria com a banda acompanhando.' } };
});
export const openGuitarBand = (opener: HTMLElement) => toggleBand(opener, () => {
  const { song: id, voices, picked, own } = state.guitarDesk.band();
  return { voices, picked: new Set(picked), own: prefs.guitarOwn !== false, mix: prefs.mix[id] ?? {}, who: { label: 'A guitarra', mix: own, hint: 'Desmarque para tocar na sua guitarra com a banda acompanhando.' } };
});

// mudou a escolha de quem toca
export function pickBand(ids: Iterable<string>) {
  const picked = new Set(ids), list = [...picked];
  state.band = { ...state.band, picked };
  if (state.mode === 'guitar' || state.mode === 'drums') {
    // o instrumento da tela não está no quadro, mas segue soando nas outras
    const desk = state.mode === 'guitar' ? state.guitarDesk : state.drumDesk, { song: id, mine } = desk.band(), s = songOf(id);
    muteSax(id, !list.some((v) => isSax(s, v)));
    setHeard(id, [...list.filter((v) => !isSax(s, v)), ...mine ? [mine] : []]);
    desk.bandChanged();
    return;
  }
  setHeard(song().id, list);
  bandChanged();
}
export function pickVoices(ids: readonly string[], on: boolean) {
  const picked = new Set<string>(state.band.picked);
  for (const id of ids) if (on) picked.add(id); else picked.delete(id);
  pickBand(picked);
}
export const pickAll = (on: boolean) => pickVoices(state.band.voices.filter((v) => v.id !== state.band.part).map((v) => v.id), on);
// a parte da pessoa soa ou não
export function pickOwn(own: boolean) {
  state.band = { ...state.band, own };
  if (state.mode === 'guitar') { setPref('guitarOwn', own); state.guitarDesk.bandChanged(); return; }
  if (state.mode === 'drums') { setPref('drumOwn', own); drumPart(); return; }
  ownSax(song().id, own);
  bandChanged();
}
export function mixVoice(id: string, times: number) {
  state.band = { ...state.band, mix: { ...state.band.mix, [id]: times } };
  const s = state.mode === 'guitar' ? state.guitarDesk.band().song : state.mode === 'drums' ? state.drumDesk.band().song : song().id;
  setPref('mix', { ...prefs.mix, [s]: { ...prefs.mix[s], [id]: times } });
  setMix(prefs.mix[s]);
  drumPart();
}
export function bandVolume(value: number) { setPref('bandVolume', value); setBandVolume(value / 100); }

// a leitura não acha o andamento impresso: quem sabe é a pessoa
export function setBpm(value: number) {
  const s = base();
  const bpm = Math.round(value);
  if (!s.auto || !(bpm >= 30 && bpm <= 300)) return;
  if (state.listening) quit();
  s.bpm = bpm;
  keepScores();
}

export function setupBandControls() {
  setBandVolume(prefs.bandVolume / 100);
}
