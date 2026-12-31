// Tom: transpõe a música toda, com quem toca junto.
import { byId } from '../core/dom.ts';
import { TONES, toneOf } from '../music/tone.ts';
import { setCurrent } from './explore.ts';
import { setMode } from './modes.ts';
import { score } from './parts.ts';
import { base, isSheet, name, playable, plural, say, song } from './screen.ts';
import { state } from './state.ts';
import { prefs, setPref } from './storage.ts';

// Fechado, o seletor mostra só o principal; o detalhe da opção fica na lista aberta.
export function fill(select, options) {
  const face = document.createElement('button');
  face.append(document.createElement('selectedcontent'));
  select.replaceChildren(face, ...options.map(({ value, text, more, badge, on }) => {
    const option = new Option('', value, false, on);
    const label = document.createElement('span');
    label.textContent = text;
    option.append(label);
    for (const [text2, kind] of [[more, ''], [badge, 'original']]) {
      if (!text2) continue;
      const small = document.createElement('small');
      small.textContent = text2;
      small.className = kind;
      option.append(' ', small);
    }
    return option;
  }));
}

export function accidentals(key) {
  return (key ? `${Math.abs(key)}${key > 0 ? '♯' : '♭'}` : 'sem acidentes');
}
export function renderTones() {
  const s = base();
  const now = prefs.tones[s.id] ?? 0;
  const show = state.mode === 'songs' && playable() && !isSheet();
  for (const id of ['song-tone', 'bar-tone']) {
    byId(`${id}-row`).hidden = !show;
    if (!show) continue;
    fill(byId(id), TONES.map((n) => {
      const { tonic, mode: kind, key } = toneOf(s, n);
      const label = tonic ? `${name(`${tonic}4`)} ${kind}` : n ? `${plural(Math.abs(n), 'semitom', 'semitons')} ${n > 0 ? 'acima' : 'abaixo'}` : 'Tom original';
      return { value: n, text: label, more: accidentals(key), badge: n ? '' : 'original', on: n === now };
    }));
    const { tonic: home } = toneOf(s);
    byId(`${id}-row`).firstElementChild.textContent = !now ? 'Tom original' : home ? `Tom (original: ${name(`${home}4`)})` : 'Tom mudado';
  }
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
