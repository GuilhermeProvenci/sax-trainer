// O que está na tela: a nota, a música, os avisos.
import { noteName, parsePitch, soundingPitch } from '../core/notes.ts';
import { LEVELS, NOTES } from '../music/practice.ts';
import { SONGS } from '../music/songs.ts';
import { inTone } from '../music/tone.ts';
import { canEdit } from '../score/sheet-edit.ts';
import { showPiece } from './mechanisms-mode.ts';
import { chart, score, stage } from './parts.ts';
import { state } from './state.ts';
import { local, mine, prefs } from './storage.ts';
import { tunerPage } from './tuner-mode.ts';

export const held = new Set();       // teclas seguradas no computador
export const latched = new Set();    // teclas presas com um clique
export function playerKeys() {
  return new Set([...held, ...latched]);
}
export function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}
// a música como está guardada: é nela que se mexe (corrigir, trocar de parte, remover)
export const songOf = (id: string) => [...SONGS, ...mine, ...local].find((s) => s.id === id);
export function base() {
  return songOf(prefs.song) ?? SONGS[0];
}
// a que se vê e se toca, no tom escolhido; a página original fica no tom impresso
const toned: { from: any; semitones?: number; song?: any } = { from: null };
export function song() {
  let from = base();
  const chosen = prefs.parts?.[from.id];
  if (from.choose && chosen) from = from.choose(chosen);
  const semitones = prefs.original && from.kind === 'sheet' ? 0 : prefs.tones[from.id] ?? 0;
  if (!semitones) return from;
  const same = toned.from === from && toned.semitones === semitones && ['items', 'voices', 'bpm'].every((k) => toned[k] === from[k]);
  if (!same) Object.assign(toned, { from, semitones, items: from.items, voices: from.voices, bpm: from.bpm, song: inTone(from, semitones) });
  return toned.song;
}
export function fixable() {
  return canEdit(base()) && song() === base();
}      // corrigir, só no tom escrito
// mostrando a página original; playable: também temos as notas dela
export function playable() {
  return song().items.length > 0;
}
export function isSheet() {
  return state.mode === 'songs' && song().kind === 'sheet' && (prefs.original || !playable());
}
export function level() {
  return LEVELS.find((l) => l.id === prefs.level) ?? LEVELS[0];
}
export function name(pitch) {
  return noteName(pitch, prefs.names);
}
export function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

export function say(text = '', kind = '') {
  state.message = { text, kind };
  if (state.mode === 'tuner' && text) tunerPage.say(text, kind);
}

export function title(text, prompt = false) {
  state.heading = { text, prompt };
}

// As outras digitações da nota mostrada.
export function alternates() {
  const { note, fingering } = state, others = state.mode === 'explore' && fingering ? note?.alternates ?? [] : [];
  return others.length ? [{ name: 'Padrão', keys: note.keys }, ...others].map((option) => ({ ...option, on: option.keys.join() === fingering.join() })) : [];
}

// spelled: a grafia da partitura, que pode ser Ré♯ onde a tabela diz Mi♭
export function showNote(next, keys = null, spelled = next?.pitch) {
  state.note = next;
  state.fingering = keys && [...keys];
  if (!state.note) {
    state.detail = '';
    if (state.mode === 'explore') title('Clique numa nota da pauta ou aperte as teclas', true);
    if (state.mode === 'practice') title('Dez notas, no seu ritmo', true);
    if (state.mode === 'songs') title(song().title, true);
    if (state.mode === 'mechanisms') title('Clique numa peça do sax', true);
    if (!state.run) score.setCurrent(-1);
    return;
  }
  title(name(spelled));
  const written = `${noteName(spelled, 'letters')}${parsePitch(spelled).octave}`;
  state.detail = `${written} em letras, ${name(soundingPitch(state.note.pitch))} no piano`;
  if (state.mode !== 'explore') return;
  score.setCurrent(NOTES.indexOf(state.note));
}

// Põe as teclas no sax, nas mãos e no diagrama.
export function draw() {
  const looking = state.expanded && state.peek && state.run && !state.run.locked;
  const own = playerKeys();
  // olhando o sax no meio da música, com as mãos paradas: ele mostra como se faz
  const keys = state.shown ?? (looking && !own.size ? new Set(state.run.note.keys) : own);
  const target = state.run && (state.run.reveal || looking) && !state.run.locked ? state.run.note.keys : state.take?.note && !state.ear && prefs.guide ? state.take.note.keys : [];
  chart.update(keys, target);
  stage.setKeys(keys, new Set([...keys, ...target]));
  if (state.mode === 'mechanisms' && !state.working) showPiece(keys);
}
