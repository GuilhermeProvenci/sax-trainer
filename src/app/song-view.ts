// O que os botões da música mostram, igual na coluna e na barra da partitura.
import type { Pick } from '../ui/fields.tsx';
import { hasCompany, heldSpot, others, ownSounds } from './listen.ts';
import { song, songOf } from './screen.ts';
import { state } from './state.ts';
import { opened, prefs } from './storage.ts';

// As partes que se pode ler; null: só há uma.
export function partsShown(): { label: string; options: Pick[] } | null {
  const now = song(), parts = now.choose || now.sheets || opened.has(now.id) ? now.parts : [];
  if (parts.length < 2) return null;
  return { label: now.levels ? 'Nível' : 'Parte', options: parts.map((p) => ({ value: p.id, text: p.name, on: p.id === now.part })) };
}
// As versões da música que está na Bateria ou na Guitarra; null: só há uma.
export function deskVersions(): Pick[] | null {
  const s = state.deskSong && songOf(state.deskSong);
  if (!(s?.choose || s?.sheets) || !(s.parts?.length > 1)) return null;
  return s.parts.map((p) => ({ value: p.id, text: p.name, on: p.id === s.part }));
}
// As batidas por minuto que se contam com o pé: em 12/8, a semínima pontuada.
export function footTempo() {
  const [top, bottom] = (song().meter ?? '4/4').split('/').map(Number);
  const foot = Math.round((song().bpm ?? 100) * (prefs.tempo / 100) / (bottom === 8 && top % 3 === 0 && top > 3 ? 1.5 : 4 / bottom));
  return `${foot} batidas por minuto${prefs.tempo === 100 ? ', o original' : ''}`;
}
export function bandButton(id: string) {
  const n = others().length;
  return {
    hidden: !hasCompany(), children: n ? `Ouvir junto (${n})` : 'Ouvir junto', className: n > 0 || !ownSounds() ? 'has-band' : '',
    'aria-expanded': state.band?.opener.id === id, 'aria-controls': 'band',
  };
}
export const listenWord = () => (state.listening ? 'Pausar' : heldSpot() != null ? 'Continuar' : 'Ouvir');
