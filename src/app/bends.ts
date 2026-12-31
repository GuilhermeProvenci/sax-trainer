// Em quanto tempo a corda chega ao alto do bend: cada música tem o seu, em segundos.
import { BEND, setBendTime } from '../audio/guitar-tones.ts';
import { songOf } from './screen.ts';
import { state } from './state.ts';
import { prefs, setPref } from './storage.ts';

// o da pessoa; senão, o que a partitura pede ("bend" na lista.json); senão, o comum
export const bendOf = (id: string | null): number => (id && (prefs.bends?.[id] ?? songOf(id)?.bend)) || BEND;
export function pickBend(ms: number) { setPref('bends', { ...prefs.bends, [state.deskSong]: ms / 1000 }); setBendTime(ms / 1000); }
export function resetBend() {
  const { [state.deskSong]: _, ...rest } = prefs.bends ?? {};
  setPref('bends', rest);
  setBendTime(bendOf(state.deskSong));
}
