// O que está na tela: a nota, a música, os avisos.
import { $ } from '../core/dom.ts';
import { noteName, parsePitch, soundingPitch } from '../core/notes.ts';
import { LEVELS, NOTES } from '../music/practice.ts';
import { SONGS } from '../music/songs.ts';
import { inTone } from '../music/tone.ts';
import { canEdit } from '../score/sheet-edit.ts';
import { presentNote } from './explore.ts';
import { chart, mechanisms, score, stage } from './parts.ts';
import { state } from './state.ts';
import { local, mine, prefs } from './storage.ts';
import { tunerPage } from './tuner-mode.ts';
import { Choices } from '../ui/choices.tsx';
import { renderInto } from '../ui/render-into.ts';

export const held = new Set();       // teclas seguradas no computador
export const latched = new Set();    // teclas presas com um clique
export function playerKeys() {
  return new Set([...held, ...latched]);
}
export function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}
// a música como está guardada: é nela que se mexe (corrigir, trocar de parte, remover)
export function base() {
  return [...SONGS, ...mine, ...local].find((s) => s.id === prefs.song) ?? SONGS[0];
}
// a que se vê e se toca, no tom escolhido; a página original fica no tom impresso
const toned: { from: any; semitones?: number; song?: any } = { from: null };
export function song() {
  const from = base();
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
  $('status').textContent = text;
  $('status').className = kind;
  $('desk-say').textContent = state.desk ? text : '';
  $('desk-say').className = kind;
  if (state.mode === 'tuner' && text) tunerPage.say(text, kind);
  barStatus();
}

export function barStatus() {
  $('bar-status').textContent = $('status').textContent || (state.run ? $('run-count').textContent : '');
}

export function title(text, prompt = false) {
  $('bar-note').textContent = text;
  $('note-name').textContent = text;
  $('note-name').classList.toggle('prompt', prompt);
}

// As outras digitações da nota mostrada.
function alternates(keys) {
  const { note } = state, others = state.mode === 'explore' && keys ? note?.alternates ?? [] : [];
  const all = others.length ? [{ name: 'Padrão', keys: note.keys }, ...others] : [];
  renderInto('alternates', Choices, {
    name: all.length ? 'Digitações' : '',
    chosen: all.findIndex((option) => option.keys.join() === [...keys].join()),
    onPick: (i) => presentNote(note, all[i].keys),
    options: all.map(({ name: label }, id) => ({ id, label })),
  });
}

// spelled: a grafia da partitura, que pode ser Ré♯ onde a tabela diz Mi♭
export function showNote(next, keys = null, spelled = next?.pitch) {
  state.note = next;
  alternates(keys);
  if (!state.note) {
    $('note-detail').textContent = '';
    if (state.mode === 'explore') title('Clique numa nota da pauta ou aperte as teclas', true);
    if (state.mode === 'practice') title('Dez notas, no seu ritmo', true);
    if (state.mode === 'songs') title(song().title, true);
    if (state.mode === 'mechanisms') title('Clique numa peça do sax', true);
    if (!state.run) score.setCurrent(-1);
    return;
  }
  title(name(spelled));
  const written = `${noteName(spelled, 'letters')}${parsePitch(spelled).octave}`;
  $('note-detail').textContent = `${written} em letras, ${name(soundingPitch(state.note.pitch))} no piano`;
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
  if (state.mode === 'mechanisms' && !state.working) mechanisms.show(keys, name);
}
