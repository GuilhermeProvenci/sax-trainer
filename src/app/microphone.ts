// Microfone, nos Ajustes.
import { microphones } from '../audio/ear.ts';
import { $ } from '../core/dom.ts';
import { tuningLabel } from './measure-tuning.ts';
import { toggleEar } from './sax-ear.ts';
import { state } from './state.ts';
import { prefs, setPref } from './storage.ts';

let levelAt = 0;
let quietSince = 0;
export function showLevel(volume, clipped = false) {
  if ($('settings').hidden || !$('mic-settings').open) return;
  const now = performance.now();
  if (volume != null && now - levelAt < 60) return;
  levelAt = now;
  const part = volume ? Math.max(0, Math.min(1, 1 + (20 * Math.log10(volume)) / 60)) : 0;    // 60 dB na barra
  ($('mic-level').firstElementChild as HTMLElement).style.width = `${Math.round(part * 100)}%`;
  $('mic-level').classList.toggle('clipped', clipped);
  $('mic-level').classList.toggle('low', part < 0.35);
  if (part >= 0.35) quietSince = now;
  const text = volume == null ? 'Teste o microfone para ver se o som do sax chega bem.'
    : clipped ? 'Está estourando. Afaste o microfone ou baixe o volume dele no Windows.'
      : now - quietSince < 1500 ? 'O som está chegando bem.' : 'Toque uma nota. Se a barra quase não andar, aproxime o microfone.';
  if ($('mic-state').textContent !== text) $('mic-state').textContent = text;
}

export async function listMicrophones() {
  let found = [];
  try { found = await microphones(); } catch { /* sem permissão ainda: fica só o padrão */ }
  $('mic').replaceChildren(new Option('O padrão do computador', ''), ...found.map((m) => new Option(m.name, m.id)));
  $('mic').value = found.some((m) => m.id === prefs.mic) ? prefs.mic : '';
}

export function setupMicrophone() {
  $('mic').addEventListener('change', async (event) => {
    setPref('mic', (event.target as HTMLInputElement).value);
    if (state.ear) { await toggleEar(); await toggleEar(); }
  });
  $('mic-settings').addEventListener('toggle', () => { listMicrophones(); tuningLabel(); showLevel(null); });
}
