// Praticar e músicas.
import { noteOff, noteOn } from '../audio/audio.ts';
import { $ } from '../core/dom.ts';
import { forceAt, forceCurve } from '../music/dynamics.ts';
import { drawRound, isMatch, noteFor, record } from '../music/practice.ts';
import { setEditing } from './correct.ts';
import { setCurrent } from './explore.ts';
import { release, stopAll } from './keys.ts';
import { controls, renderScore } from './modes.ts';
import { score } from './parts.ts';
import { clearVerdicts } from './play-in-time.ts';
import { loopItems } from './repeat.ts';
import { barStatus, draw, latched, level, name, pause, playable, playerKeys, plural, say, showNote, song, title } from './screen.ts';
import { state } from './state.ts';
import { prefs, save } from './storage.ts';

export function start(kind) {
  if (kind === 'song' && !playable()) return;
  setEditing(false);
  clearVerdicts();
  const region = kind === 'song' ? loopItems() : null;
  let from = kind === 'song' ? Math.max(0, score.current) : 0;
  if (region && (from < region.from || from > region.to)) from = region.from;
  stopAll();
  release();
  if (region && !song().items.slice(region.from, region.to + 1).some((item) => item.pitch && !item.tied)) {
    say('Nesta parte, o trecho marcado só tem pausa.');
    return;
  }
  const items = kind === 'song' ? song().items
    : drawRound(level().notes, state.stats).map((n, i) => ({ pitch: n.pitch, beats: 1, value: 'q', bar: Math.floor(i / 4) }));
  state.run = { kind, items, region, lap: 1, lapMissed: 0, i: -1, slips: 0, missed: 0, clean: 0, times: [], again: new Set(), marks: new Map(), reveal: false, locked: false };
  renderScore();
  say();
  controls();
  target(from);
}

export function target(i) {
  while (state.run.items[i] && (!state.run.items[i].pitch || state.run.items[i].tied)) i++;
  const { region } = state.run;
  if (region && (i > region.to || !state.run.items[i])) {
    // fim do trecho: volta ao começo e diz como foi
    const slips = state.run.missed - state.run.lapMissed;
    say(`${slips ? `${slipCount(slips)} na volta ${state.run.lap}.` : `Volta ${state.run.lap} sem erro!`} De novo.`, slips ? '' : 'good');
    state.run.lap++;
    state.run.lapMissed = state.run.missed;
    state.run.marks.clear();
    renderScore();
    target(region.from);
    return;
  }
  if (!state.run.items[i]) { finish(); return; }
  Object.assign(state.run, { i, note: noteFor(state.run.items[i].pitch), slips: 0, locked: false, t0: performance.now(), helped: false });
  state.run.reveal = state.run.kind === 'song' && prefs.guide;
  // mesma nota de novo: é preciso atacar outra vez
  state.run.tongue = isMatch(state.run.note, playerKeys()) || (!!state.ear?.used && state.ear.note === state.run.note);
  const hide = state.run.kind === 'practice' && prefs.hideNames;
  showNote(state.run.note, null, state.run.items[i].pitch);
  if (hide) { title('Que nota é esta?', true); $('note-detail').textContent = ''; }
  setCurrent(i);
  const pitched = state.run.items.filter((item, k) => item.pitch && !item.tied && (!region || (k >= region.from && k <= region.to)));
  $('run-count').textContent = `Nota ${pitched.indexOf(state.run.items[i]) + 1} de ${pitched.length}`;
  $('tongue').hidden = !state.run.tongue || !!state.ear;
  if (state.run.tongue && state.ear) say('Mesma nota: ataque de novo com a língua.');
  else if (state.run.tongue) say(state.run.note.keys.length ? 'Mesma nota: toque Espaço para repetir.' : 'Esta é com tudo solto: toque Espaço.');
  barStatus();
  draw();
  // a nota já estava soando no sax quando chegou a vez dela
  if (state.ear && !state.ear.used && state.ear.note === state.run.note) { state.ear.used = true; hit({ silent: true }); }
}

// Com dinâmica escrita, a nota que a pessoa toca aqui também sai p ou f.
export function touchAt(i) {
  const { dynamics, items } = song();
  if (!dynamics?.length || !prefs.depth || i < 0) return undefined;
  return forceAt(forceCurve(dynamics, prefs.depth), items.slice(0, i).reduce((sum, item) => sum + item.beats, 0));
}

// silent: a nota já soou no sax da pessoa
export async function hit({ silent = false } = {}) {
  const { note: done, i, kind } = state.run;
  const clean = state.run.slips === 0 && !state.run.helped;
  state.run.tongue = false;
  const kindOfHit = clean ? 'done' : 'late';
  for (let k = i; k === i || state.run.items[k]?.tied; k++) { state.run.marks.set(k, kindOfHit); score.mark(k, kindOfHit); }
  if (!silent) noteOn(done.midi, { velocity: kind === 'song' ? touchAt(i) : undefined, tongue: true });
  if (clean) state.run.clean++;
  if (kind === 'song') {
    say();
    target(i + 1);
    return;
  }
  const ms = performance.now() - state.run.t0;
  record(state.stats, done.pitch, { clean, ms });
  save('sax-trainer.progress.v1', state.stats);
  state.run.times.push(ms);
  if (!clean) state.run.again.add(done.pitch);
  state.run.locked = true;
  say(clean ? 'Isso!' : 'Certo. Ela volta mais vezes até sair limpa.', 'good');
  title(name(done.pitch));
  draw();
  const mine = state.job;
  await pause(750);
  if (mine !== state.job || !state.run) return;
  noteOff();
  latched.clear();
  say();
  target(i + 1);
}

function finish() {
  const { kind, clean, items, times, again, missed } = state.run;
  const total = items.filter((item) => item.pitch && !item.tied).length;
  state.run = null;
  score.setCurrent(-1);
  setTimeout(() => { if (!state.run && !state.listening) noteOff(); }, 500);
  controls();
  if (kind === 'practice') {
    const seconds = (times.reduce((a, b) => a + b, 0) / times.length / 1000).toFixed(1).replace('.', ',');
    title(`${clean} de ${total} de primeira`, true);
    $('note-detail').textContent = `${seconds} s por nota, em média`;
    say(again.size ? `Vale repetir: ${[...again].map(name).join(', ')}.` : 'Nenhum escorregão. Tente outro grupo de notas.');
  } else {
    title(`Você tocou ${song().title}`, true);
    $('note-detail').textContent = missed ? `${slipCount(missed)} no caminho` : `Sem nenhuma ${state.ear ? 'nota' : 'tecla'} errada`;
    say();
  }
  $('practice-start').textContent = 'Praticar de novo';
  draw();
}

const slipCount = (n) => (state.ear ? plural(n, 'nota errada', 'notas erradas') : plural(n, 'tecla errada', 'teclas erradas'));
