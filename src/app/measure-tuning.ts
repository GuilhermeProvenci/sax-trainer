// A afinação do sax.
import { Holder, TO_MEASURE, diagnose } from '../audio/tuning.ts';
import { $, byId } from '../core/dom.ts';
import { ALTO_TRANSPOSITION } from '../core/notes.ts';
import { noteFor } from '../music/practice.ts';
import { setMode } from './modes.ts';
import { app } from './parts.ts';
import { BY_MIDI, showTuning, toggleEar, useTuning } from './sax-ear.ts';
import { draw, name, say, showNote, title } from './screen.ts';
import { openSettings } from './settings.ts';
import { state } from './state.ts';
import { save } from './storage.ts';

const signed = (cents) => (cents ? `${cents > 0 ? '+' : '−'}${Math.abs(cents)}` : '0');
// Há dois Dós entre as notas medidas: diz qual.
export function fullName({ midi, pitch }) {
  const place = midi <= 64 ? ' grave' : midi < 72 ? '' : midi <= 76 ? ' do meio' : ' agudo';
  return name(pitch) + place;
}
const tunedCount = () => Object.keys(state.tuned.notes).length;

export function tuningLabel() {
  $('tuning-state').textContent = tunedCount()
    ? `Medido em ${new Date(state.tuned.date).toLocaleDateString('pt-BR')}. O site usa esta medição para reconhecer as suas notas.`
    : 'Se o site mostra outra nota, meça: você segura nove notas e ele aprende como o seu sax soa. Toque alguns minutos antes, porque sax frio sai baixo.';
  $('tuning-measure').textContent = tunedCount() ? 'Medir de novo' : 'Medir meu sax';
  $('tuning-forget').hidden = !tunedCount();
}

export async function startMeasuring() {
  openSettings(false);
  setMode('explore');
  if (!state.ear) await toggleEar();
  if (!state.ear) return;           // sem microfone: o motivo já está na tela
  state.measuring = { i: -1, holder: new Holder(), notes: {} };
  useTuning();
  app.classList.add('measuring');
  $('measure').hidden = $('measure-live').hidden = false;
  $('measure-result').hidden = true;
  nextToMeasure();
}

export function nextToMeasure() {
  state.measuring.i++;
  if (state.measuring.i >= TO_MEASURE.length) { finishMeasuring(); return; }
  const next = noteFor(TO_MEASURE[state.measuring.i]);
  state.measuring.holder.clear();
  state.shown = new Set(next.keys);
  showNote(next);
  draw();
  $('measure-hold').value = 0;
  $('measure-count').textContent = `Nota ${state.measuring.i + 1} de ${TO_MEASURE.length}`;
  say(`Toque ${fullName(next)} e segure firme, sem tentar corrigir, até a barra encher.`);
}

export function measure(exact, steady) {
  const wanted = noteFor(TO_MEASURE[state.measuring.i]);
  const sounding = wanted.midi + ALTO_TRANSPOSITION;
  const got = state.measuring.holder.feed(exact, sounding, performance.now());
  if (!got) {
    $('measure-hold').value = 0;
    showTuning(null);
    const other = BY_MIDI.get(Math.round(exact) - ALTO_TRANSPOSITION);
    if (steady && other && state.measuring.holder.taken == null) {
      const apart = other.midi - wanted.midi;
      say(Math.abs(apart) === 12 ? `Saiu uma oitava ${apart > 0 ? 'acima' : 'abaixo'}. Tente de novo.`
        : `Chegou ${fullName(other)}. Confira os dedos e se as chaves fecham até o fim, ou pule esta nota.`, 'bad');
    }
    return;
  }
  showTuning((exact - sounding) * 100, wanted.midi);
  $('measure-hold').value = got.part;
  const asked = `Toque ${fullName(wanted)} e segure firme, sem tentar corrigir, até a barra encher.`;
  const doubt = `Soa ${name(BY_MIDI.get(wanted.midi + (exact > sounding ? 1 : -1))?.pitch ?? wanted.pitch)}. Se os dedos estão certos, continue segurando.`;
  if (steady || got.far != null) { const text = got.far ? doubt : asked; if ($('status').textContent !== text) say(text); }
  if (got.cents == null) return;
  state.measuring.notes[wanted.midi] = got.cents;
  nextToMeasure();
}

export function stopMeasuring() {
  if ($('measure').hidden) return;
  state.measuring = null;
  useTuning();
  app.classList.remove('measuring');
  $('measure').hidden = true;
}

function finishMeasuring() {
  const { notes } = state.measuring;
  state.measuring = null;
  state.shown = null;
  showNote(null);
  draw();
  if (Object.keys(notes).length < 3) {
    stopMeasuring();
    say('Preciso de pelo menos três notas para conhecer o seu sax.', 'bad');
    return;
  }
  state.tuned = { notes, date: new Date().toISOString() };
  save('sax-trainer.tuning.v1', state.tuned);
  useTuning();
  tuningLabel();
  title('Assim soa o seu sax', true);
  say();
  $('measure-notes').replaceChildren(...Object.entries(notes).map(([midi, cents]) => {
    const row = document.createElement('li');
    row.classList.toggle('fine', Math.abs(cents) <= 12);
    const label = document.createElement('span');
    label.textContent = fullName(BY_MIDI.get(Number(midi)));
    const gauge = document.createElement('div');
    gauge.className = 'gauge';
    const dot = document.createElement('i');
    dot.style.left = `${50 + Math.max(-46, Math.min(46, cents * 0.58))}%`;
    gauge.append(dot);
    const value = document.createElement('span');
    value.className = 'cents';
    value.textContent = signed(cents);
    row.append(label, gauge, value);
    return row;
  }));
  $('measure-advice').replaceChildren(...[...advice(notes), 'A partir de agora o site reconhece as notas contando com isto.'].map((text) => Object.assign(document.createElement('p'), { textContent: text })));
  $('measure-live').hidden = true;
  $('measure-result').hidden = false;
}

export function advice(notes) {
  const { millimetres, odd } = diagnose(notes);
  const values = Object.values(notes);
  if (values.every((c) => Math.abs(c) <= 12)) return ['Seu sax está afinado. Não precisa mexer na boquilha.'];
  const out = [];
  const step = Math.min(5, Math.round(Math.abs(millimetres)));
  if (step >= 2) {
    out.push(millimetres > 0 ? `No geral ele está alto. Puxe a boquilha uns ${step} mm para fora e meça de novo.`
      : `No geral ele está baixo. Empurre a boquilha uns ${step} mm para dentro e meça de novo.`);
    if (millimetres > 15) out.push('É muito para ser só isso. Tire a boquilha com a palheta e sopre nela sozinha: deve soar Lá, 880 Hz. Se soar mais alto, você está mordendo demais.');
    else if (millimetres > 8) out.push('É bastante: morder forte a boquilha também sobe as notas. Solte um pouco a mordida.');
  }
  const [worst] = odd;
  if (worst) {
    const which = fullName(BY_MIDI.get(worst.midi));
    out.push(worst.cents > 0 ? `${which} sai alto mesmo descontando a boquilha. Veja se as chaves desta nota fecham até o fim e se nenhum outro dedo encosta em uma chave.`
      : `${which} sai baixo mesmo descontando a boquilha. Sopre com o ar mais firme e veja se as chaves que deviam ficar abertas estão abertas.`);
  }
  if (!out.length) out.push('Ele está perto do certo; o resto se ajusta tocando.');
  return out;
}

export function setupMeasureTuning() {
  for (const id of ['tuning-measure', 'tuner-guided']) byId(id).addEventListener('click', startMeasuring);
}
