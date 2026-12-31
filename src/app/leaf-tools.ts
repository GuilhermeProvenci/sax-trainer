// Mexer na folha: tom, compasso, andamento e escrever com o mouse.
import { places } from '../core/places.ts';
import { ALTO_TRANSPOSITION } from '../core/notes.ts';
import { noteFor } from '../music/practice.ts';
import { inTone, toneOf } from '../music/tone.ts';
import { rebar, toData } from '../music/writing.ts';
import { compose, partOf, remember } from '../score/sheet-parts.ts';
import { setMode } from './modes.ts';
import { keepScores } from './my-scores.ts';
import { score } from './parts.ts';
import { base, name, say } from './screen.ts';
import { state } from './state.ts';
import { inKey, put } from './write-notes.ts';

// Muda o que está guardado, e não só o que se vê: por isso passa pelo Desfazer.
function remake(todo) {
  const s = base();
  const part = partOf(s);
  try {
    const data = todo(s, part);
    remember(part);
    part.data = data;
    part.edited = true;
    compose(s);
    keepScores();
    setMode('songs');
  } catch (error) { say(error.message, 'bad'); }
}

// Escrever com o mouse: a nota fantasma mostra onde o clique vai pôr a nota.
const LETTER = 'CDEFGAB';

export const setKey = (semitones: number) => remake((s, part) => {
  const next = toData(inTone(s, semitones));
  Object.assign(part, { shift: ALTO_TRANSPOSITION });      // agora está escrita como o alto lê
  return { ...next, mode: toneOf(s).mode ?? undefined };
});
export const setMeter = (meter: string) => remake((s, part) => rebar(part.data, meter));

export function setupLeafTools() {
  const leaf = places.score;
  leaf.addEventListener('keydown', (event) => { if ((event.target as HTMLInputElement).matches('.leaf-head input')) { event.stopPropagation(); if (event.code === 'Enter' || event.code === 'Escape') (event.target as HTMLElement).blur(); } });
  leaf.addEventListener('change', ({ target }) => {
    if (!(target as HTMLInputElement).matches('.leaf-head input')) return;
    const s = base();
    s[(target as HTMLInputElement).name] = (target as HTMLInputElement).value.trim() || ((target as HTMLInputElement).name === 'title' ? 'Minha partitura' : 'escrita por você');
    (target as HTMLInputElement).value = s[(target as HTMLInputElement).name];
    keepScores();
  });
  leaf.addEventListener('pointermove', (event) => { if (state.writing && event.pointerType !== 'touch') score.ghost(score.spot(event), ['w', 'h'].includes(state.pen.value)); });
  leaf.addEventListener('pointerleave', () => score.ghost(null));
  leaf.addEventListener('click', (event) => {
    if (!state.writing) return;
    const spot = score.spot(event);
    if (!spot || spot.on) return;
    event.stopPropagation();
    const index = 30 + spot.step;             // a primeira linha é o Mi4
    const pitch = inKey(LETTER[index % 7], Math.floor(index / 7), spot.i);
    if (!noteFor(pitch)) { say(`${name(pitch)} nesta altura fica fora da extensão do sax.`); return; }
    put(spot.i, pitch);
  }, true);
}
