// Tom, parte e volumes de quem toca junto.
import { setBandVolume } from '../audio/band.ts';
import { $, byId } from '../core/dom.ts';
import { voicesNow } from './listen.ts';
import { quit } from './modes.ts';
import { choosePart, keepScores } from './my-scores.ts';
import { panel } from './parts.ts';
import { base, song } from './screen.ts';
import { state } from './state.ts';
import { prefs, setPref } from './storage.ts';
import { chooseTone } from './transpose.ts';

export const DRUM_PART = 'bateria:propria';        // o volume da bateria da tela, guardado com o das outras vozes
export function drumPart() { state.drums?.setPart(prefs.drumOwn === false ? 0 : prefs.mix[state.drumDesk?.band()?.song]?.[DRUM_PART] ?? 1); }

export function setupBandControls() {
  for (const id of ['song-tone', 'bar-tone']) byId(id).addEventListener('change', (event) => { chooseTone(Number((event.target as HTMLInputElement).value)); (event.target as HTMLElement).blur(); });
  for (const id of ['song-part', 'bar-part']) byId(id).addEventListener('change', (event) => { choosePart((event.target as HTMLInputElement).value); (event.target as HTMLElement).blur(); });
  for (const id of ['song-band', 'bar-band']) byId(id).addEventListener('click', (event) => {
    if (!panel.open) panel.render({ voices: voicesNow(), part: song().part, picked: prefs.band[song().id] ?? [], own: prefs.own, mixes: base().mixes, mix: prefs.mix[song().id] });
    panel.toggle(event.currentTarget as HTMLElement);
  });
  $('drums-mix').addEventListener('click', (event) => {
    if (!panel.open) {
      const { song: id, voices, picked } = state.drumDesk.band();
      panel.render({ voices, picked, own: prefs.drumOwn !== false, mix: prefs.mix[id], self: { label: 'A bateria', mix: DRUM_PART, hint: 'Desmarque para tocar na sua bateria com a banda acompanhando.' } });
    }
    panel.toggle(event.currentTarget as HTMLElement);
  });
  $('guitar-mix').addEventListener('click', (event) => {
    if (!panel.open) {
      const { song: id, voices, picked, own } = state.guitarDesk.band();
      panel.render({ voices, picked, own: prefs.guitarOwn !== false, mix: prefs.mix[id], self: { label: 'A guitarra', mix: own, hint: 'Desmarque para tocar na sua guitarra com a banda acompanhando.' } });
    }
    panel.toggle(event.currentTarget as HTMLElement);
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
    if (state.listening) quit();
    s.bpm = bpm;
    keepScores();
  });
}
