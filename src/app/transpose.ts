// Tom: transpõe a música toda, com quem toca junto.
import type { Pick } from '../ui/fields.tsx';
import { TONES, toneOf } from '../music/tone.ts';
import { setCurrent } from './explore.ts';
import { setMode } from './modes.ts';
import { score } from './parts.ts';
import { base, isSheet, name, playable, plural, say, song } from './screen.ts';
import { state } from './state.ts';
import { prefs, setPref } from './storage.ts';

export function accidentals(key) {
  return (key ? `${Math.abs(key)}${key > 0 ? '♯' : '♭'}` : 'sem acidentes');
}
// O que o seletor de tom mostra; null: aqui não se muda o tom.
export function tones(): { label: string; options: Pick[] } | null {
  if (state.mode !== 'songs' || !playable() || isSheet()) return null;
  const s = base();
  const now = prefs.tones[s.id] ?? 0;
  const { tonic: home } = toneOf(s);
  return {
    label: !now ? 'Tom original' : home ? `Tom (original: ${name(`${home}4`)})` : 'Tom mudado',
    options: TONES.map((n) => {
      const { tonic, mode: kind, key } = toneOf(s, n);
      const label = tonic ? `${name(`${tonic}4`)} ${kind}` : n ? `${plural(Math.abs(n), 'semitom', 'semitons')} ${n > 0 ? 'acima' : 'abaixo'}` : 'Tom original';
      return { value: n, text: label, more: accidentals(key), badge: n ? '' : 'original', on: n === now };
    }),
  };
}

export function chooseTone(semitones) {
  const { current } = score;
  const { [base().id]: _, ...rest } = prefs.tones;
  setPref('tones', semitones ? { ...rest, [base().id]: semitones } : rest);
  setMode('songs');
  if (current >= 0) setCurrent(current);
  const { moved } = song();
  if (semitones && moved) say(`${moved} ${moved > 1 ? 'notas mudaram' : 'nota mudou'} de oitava para caber no sax.`);
}
