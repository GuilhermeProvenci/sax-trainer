// Teclas.
import { keepAwake, noteOff, noteOn } from '../audio/audio.ts';
import { stopBand } from '../audio/band.ts';
import { NOTES, identify, isSlip } from '../music/practice.ts';
import { KEYS } from '../sax/fingering.ts';
import { closeBand } from './band-controls.ts';
import { pickOnScore } from './explore.ts';
import { KEYBOARD } from './keyboard.ts';
import { video } from './make-video.ts';
import { stopMeasuring } from './measure-tuning.ts';
import { closeMechanism, piecePhase, stepMechanism } from './mechanisms-mode.ts';
import { expand, quit, renderScore, setPeek } from './modes.ts';
import { closePages, usePdf } from './open-file.ts';
import { chart, score, stage } from './parts.ts';
import { played, takeTime } from './play-in-time.ts';
import { hit, touchAt } from './practice-run.ts';
import { draw, held, isSheet, latched, playerKeys, say, showNote, song } from './screen.ts';
import { openSettings } from './settings.ts';
import { refresh } from './site.ts';
import { rest } from '../ui/drift.ts';
import { state } from './state.ts';
import { prefs } from './storage.ts';
import { editKey } from './write-notes.ts';

function press(key) {
  if (state.measuring) quit();
  if (state.listening || state.working) { stopAll(); piecePhase('home'); }
  state.shown = null;
  if (key && state.run && !state.run.locked && isSlip(state.run.note, key)) {
    state.run.slips++;
    state.run.missed++;
    chart.slip(key);
    say(`${KEYS[key].label} não entra nesta nota.`, 'bad');
  }
}

// Espera um instante: os dedos nunca chegam nem saem todos juntos.
function changed() {
  clearTimeout(state.settle);
  state.touchedAt = performance.now();
  state.settle = setTimeout(evaluate, 45);
  draw();
}

export function evaluate(attack = false) {
  const keys = playerKeys();
  const found = identify(keys);
  if (state.take) {
    const at = attack ? performance.now() : state.touchedAt;
    // o Dó♯ do meio é com tudo solto: só conta se for a vez dele
    if (found && (keys.size || attack || (state.take.clock && state.take.judge.expected(takeTime(at)) === found.note.midi))) {
      noteOn(found.note.midi, { velocity: touchAt(score.current), tongue: attack });
      played(found.note.midi, at);
    } else { noteOff(); if (state.take.clock) state.take.judge.stop(takeTime(at)); }
    return;
  }
  if (state.run) {
    if (state.run.locked) return;
    const match = found?.note === state.run.note;
    if (!match) {
      if (state.run.tongue) { state.run.tongue = false; refresh(); say(); }
      if (found && keys.size && state.run.kind === 'song') noteOn(found.note.midi);
      else noteOff();
    } else if (!state.run.tongue || attack) hit();
    return;
  }
  if (state.mode !== 'explore') {
    if (found && keys.size) noteOn(found.note.midi);
    else noteOff();
    return;
  }
  if (found && (keys.size || attack)) {
    noteOn(found.note.midi, { tongue: attack });
    showNote(found.note);
    say(found.name ? `Digitação alternativa: ${found.name}.` : '');
  } else {
    noteOff();
    if (!keys.size) { showNote(null); say(); } else say('Continue: esta combinação ainda não forma uma nota.');
  }
}

export function toggleKey(key) {
  // clicar no diagrama parte da digitação mostrada
  if (state.shown && !state.listening) { latched.clear(); for (const k of state.shown) latched.add(k); }
  const down = !latched.has(key);
  press(down ? key : null);
  if (down) latched.add(key); else latched.delete(key);
  changed();
}

export function release() {
  held.clear();
  latched.clear();
  state.shown = null;
}

// keep: a música segue em outra tela, que a encerra na hora em que entrar
export function stopAll(keep = false) {
  state.job++;
  clearTimeout(state.settle);
  noteOff();
  rest(score.el);
  state.songClock = state.held = null;
  if (!keep) { stopBand(); if (state.mode !== 'drums') state.drums?.stopPattern(); }
  keepAwake(false);
  if (state.listening || state.working) { state.listening = state.working = false; state.shown = null; }
  if (state.run) { state.run = null; renderScore(); }
  if (state.take) { clearInterval(state.take.timer); state.take = null; }
  stopMeasuring();
}

export function setupKeys() {
  window.addEventListener('keydown', (event) => {
    if (video.open) { if (event.code === 'Escape') { if (video.state === 'idle') video.close(); else video.halt(); } return; }
    if (state.editing && !state.band && !state.settings && !(event.target as HTMLInputElement).matches?.('input:not([type=checkbox]):not([type=range]), select, textarea') && editKey(event)) { event.preventDefault(); return; }
    if (state.mode === 'drums' && !(event.target as HTMLInputElement).matches?.('input, select, textarea') && !(event.code === 'Space' && (event.target as HTMLInputElement).matches?.('button')) && state.drumDesk?.key(event)) { event.preventDefault(); return; }
    if (state.mode === 'guitar' && !(event.target as HTMLInputElement).matches?.('input, select, textarea') && !(event.code === 'Space' && (event.target as HTMLInputElement).matches?.('button')) && state.guitarDesk?.key(event)) { event.preventDefault(); return; }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if ((event.target as HTMLInputElement).matches?.('input:not([type=checkbox]):not([type=range]), select, textarea')) return;
    if (usePdf.getState().open) { if (event.code === 'Escape') closePages(); return; }
    if (event.code === 'Escape') {
      if (state.band) closeBand();
      else if (state.grouping) state.grouping = null;
      else if (state.settings) openSettings(false);
      else if (state.mode === 'mechanisms') closeMechanism();
      else if (state.result && !state.take) state.result = null;
      else if (state.run || state.listening || state.take || state.marking || state.measure) quit();
      else if (state.expanded) expand(false);
      return;
    }
    if (state.mode === 'tuner') return;     // aqui quem toca é o sax
    if (event.code === 'KeyP' && state.mode === 'songs' && !event.repeat) { expand(!state.expanded); return; }
    if (event.code === 'KeyO' && state.expanded && !event.repeat) { setPeek(!state.peek); return; }
    if (state.settings && !event.repeat && event.code === 'KeyH') { stage.toggleDebug(); return; }
    if (state.settings && !event.repeat && event.code === 'KeyG') {
      const side = event.shiftKey ? 'R' : 'L';
      state.handsText = `Mão ${side === 'L' ? 'esquerda' : 'direita'}: ${stage.turnHand(side)}.`;
      return;
    }
    if (event.code === 'Space') {
      if ((event.target as HTMLInputElement).matches?.('button, summary, input')) return;
      event.preventDefault();
      if (!event.repeat) evaluate(true);
      return;
    }
    if (event.code === 'ArrowRight' || event.code === 'ArrowLeft') {
      if (state.run || state.take || (event.target as HTMLInputElement).matches?.('input')) return;
      if (state.mode === 'mechanisms') { event.preventDefault(); stepMechanism(event.code === 'ArrowRight' ? 1 : -1); return; }
      const list = state.mode === 'explore' ? NOTES : state.mode === 'songs' && !isSheet() ? song().items : [];
      const step = event.code === 'ArrowRight' ? 1 : -1;
      let i = score.current < 0 ? (step > 0 ? 0 : list.length - 1) : score.current + step;
      while (list[i] && !list[i].pitch) i += step;
      if (list[i]) { event.preventDefault(); pickOnScore(i); }
      return;
    }
    const key = KEYBOARD[event.code];
    if (!key || event.repeat) return;
    if (prefs.latch) { toggleKey(key); return; }
    press(key);
    latched.clear();
    held.add(key);
    changed();
  });

  window.addEventListener('keyup', (event) => {
    const key = KEYBOARD[event.code];
    if (key && held.delete(key)) changed();
  });
  // Trocar de janela com uma tecla apertada não pode deixá-la presa.
  window.addEventListener('blur', () => { if (held.size) { held.clear(); changed(); } });
  // Botão clicado com o mouse solta o foco, para Espaço voltar a ser a língua.
  document.addEventListener('click', (event) => { if (event.detail) (event.target as HTMLElement).closest?.('button')?.blur(); });
}
