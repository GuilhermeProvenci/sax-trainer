// A afinação do sax.
import { Holder, TO_MEASURE, diagnose } from '../audio/tuning.ts';
import { ALTO_TRANSPOSITION } from '../core/notes.ts';
import { noteFor } from '../music/practice.ts';
import { useEar } from './ear-store.ts';
import { setMode } from './modes.ts';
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
export async function startMeasuring() {
  openSettings(false);
  setMode('explore');
  if (!state.ear) await toggleEar();
  if (!state.ear) return;           // sem microfone: o motivo já está na tela
  state.measuring = { i: -1, holder: new Holder(), notes: {} };
  useTuning();
  state.measure = { live: true, count: '', notes: [], advice: [] };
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
  useEar.setState({ hold: 0 });
  state.measure = { ...state.measure, count: `Nota ${state.measuring.i + 1} de ${TO_MEASURE.length}` };
  say(`Toque ${fullName(next)} e segure firme, sem tentar corrigir, até a barra encher.`);
}

export function measure(exact, steady) {
  const wanted = noteFor(TO_MEASURE[state.measuring.i]);
  const sounding = wanted.midi + ALTO_TRANSPOSITION;
  const got = state.measuring.holder.feed(exact, sounding, performance.now());
  if (!got) {
    useEar.setState({ hold: 0 });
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
  useEar.setState({ hold: got.part });
  const asked = `Toque ${fullName(wanted)} e segure firme, sem tentar corrigir, até a barra encher.`;
  const doubt = `Soa ${name(BY_MIDI.get(wanted.midi + (exact > sounding ? 1 : -1))?.pitch ?? wanted.pitch)}. Se os dedos estão certos, continue segurando.`;
  if (steady || got.far != null) { const text = got.far ? doubt : asked; if (state.message.text !== text) say(text); }
  if (got.cents == null) return;
  state.measuring.notes[wanted.midi] = got.cents;
  nextToMeasure();
}

export function stopMeasuring() {
  if (!state.measure) return;
  state.measuring = null;
  useTuning();
  state.measure = null;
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
  title('Assim soa o seu sax', true);
  say();
  state.measure = {
    live: false, count: '',
    notes: Object.entries<number>(notes).map(([id, cents]) => ({ id, cents, name: fullName(BY_MIDI.get(Number(id))), words: signed(cents) })),
    advice: [...advice(notes), 'A partir de agora o site reconhece as notas contando com isto.'],
  };
}

export function advice(notes) {
  const { millimetres, odd } = diagnose(notes);
  const values = Object.values<number>(notes);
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

export function forgetTuning() {
  state.tuned = { notes: {}, date: '' };
  save('sax-trainer.tuning.v1', state.tuned);
  useTuning();
}
