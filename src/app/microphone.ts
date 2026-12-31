// Microfone, nos Ajustes.
import { microphones } from '../audio/ear.ts';
import { useEar } from './ear-store.ts';
import { toggleEar } from './sax-ear.ts';
import { state } from './state.ts';
import { prefs, setPref } from './storage.ts';

let levelAt = 0;
let quietSince = 0;
let unfolded = false;          // a parte do microfone aberta nos Ajustes
export function showLevel(volume, clipped = false) {
  if (!state.settings || !unfolded) return;
  const now = performance.now();
  if (volume != null && now - levelAt < 60) return;
  levelAt = now;
  const part = volume ? Math.max(0, Math.min(1, 1 + (20 * Math.log10(volume)) / 60)) : 0;    // 60 dB na barra
  if (part >= 0.35) quietSince = now;
  const text = volume == null ? 'Teste o microfone para ver se o som do sax chega bem.'
    : clipped ? 'Está estourando. Afaste o microfone ou baixe o volume dele no Windows.'
      : now - quietSince < 1500 ? 'O som está chegando bem.' : 'Toque uma nota. Se a barra quase não andar, aproxime o microfone.';
  useEar.setState({ level: Math.round(part * 100), clipped, low: part < 0.35, about: text });
}

export async function listMicrophones() {
  try { useEar.setState({ microphones: await microphones() }); } catch { /* sem permissão ainda: fica só o padrão */ }
}

export async function chooseMicrophone(id: string) {
  setPref('mic', id);
  if (state.ear) { await toggleEar(); await toggleEar(); }
}
export function unfoldMicrophone(on: boolean) { unfolded = on; listMicrophones(); showLevel(null); }
