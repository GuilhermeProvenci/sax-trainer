// Tocar no tempo.
import { keepAwake, unlockAudio } from '../audio/audio.ts';
import { $ } from '../core/dom.ts';
import { noteFor } from '../music/practice.ts';
import { Judge, KINDS } from '../music/timing.ts';
import { VERDICTS } from '../score/score.ts';
import { setEditing } from './correct.ts';
import { setCurrent } from './explore.ts';
import { release, stopAll } from './keys.ts';
import { NO_SOUND, follow, loadVoices, openBand, others, songBeat, speedUp } from './listen.ts';
import { controls, renderScore, tempo } from './modes.ts';
import { score } from './parts.ts';
import { barNumber, loopItems, setLoop } from './repeat.ts';
import { draw, pause, playable, say, showNote, song, title } from './screen.ts';
import { state } from './state.ts';
import { bests, prefs, save, setPref } from './storage.ts';

// As notas da pessoa, em milissegundos da música, com a duração das ligadas somada.
function toPlay(items, { starts, lengths, begin, region, beat, lap }, turn = 0) {
  const out = [];
  const end = region ? starts[region.to] + lengths[region.to] : Infinity;
  items.forEach((item, i) => {
    if (starts[i] < begin - 1e-6 || starts[i] >= end - 1e-6) return;
    const start = (starts[i] - begin + turn * (region ? lap : 0)) * beat;
    const stop = start + lengths[i] * beat;
    if (item.tied && out.length) out.at(-1).end = stop;
    else if (item.pitch) out.push({ i, bar: item.bar, start, end: stop, midi: noteFor(item.pitch).midi, lap: turn });
  });
  return out;
}

// Como saiu cada nota, para a partitura redesenhada não perder as cores.
export const judged = { song: null, kinds: new Map() };
function verdict(i, kind) {
  if (kind) judged.kinds.set(i, kind); else judged.kinds.delete(i);
  score.judge(i, kind);
}
export function clearVerdicts(id = null) {
  judged.song = id;
  judged.kinds.clear();
  $('take').hidden = true;
}

export function takeTime(now) {
  return state.take.clock.elapsed(now);
}

export async function perform({ from = Math.max(0, score.current), countIn = true, soon = 0.2, news = '' } = {}) {
  if (!playable()) return;
  setEditing(false);
  const { items } = song();
  const region = loopItems();
  if (region && (from < region.from || from > region.to)) from = region.from;
  stopAll();
  release();
  if (region && !items.slice(region.from, region.to + 1).some((item) => item.pitch && !item.tied)) { say('Nesta parte, o trecho marcado só tem pausa.'); return; }
  clearVerdicts(song().id);
  renderScore();
  const mine = state.job;
  const beat = songBeat();
  const judge = new Judge({ onMark: (n) => { if (state.take && n.lap === state.take.lap) verdict(n.i, n.kind); } });
  state.take = { judge, clock: null, note: null, lap: 0, tempo: prefs.tempo, whole: !region && !items.slice(0, from).some((item) => item.pitch), timer: 0 };
  controls();
  keepAwake(true);
  say(news || 'Preparando…');
  const [loaded] = await Promise.all([loadVoices(), unlockAudio()]);
  if (mine !== state.job) return;
  const clock = { ...openBand(items, from, beat, countIn, region, soon), region, mine };
  state.take.clock = clock;
  judge.add(toPlay(items, clock));
  if (region && clock.total > clock.lap) judge.add(toPlay(items, clock, 1));
  state.take.timer = setInterval(() => judge.advance(takeTime() - 60), 40);     // o microfone conta com um atraso
  if (!news) {
    say(!loaded ? NO_SOUND : state.ear && others().length ? 'Use fone: sem ele o microfone ouve a banda junto.'
      : state.ear ? 'Entre depois da contagem.' : 'Toque nas teclas do computador, ou ligue Ouvir meu sax para usar o seu.', loaded ? '' : 'bad');
  }
  if (countIn) countDown(clock, mine);
  const late = 130 + (state.ear ? Math.max(0, prefs.micDelay) : 0);
  const done = await follow(items, clock, {
    onNote(item, i) {
      const note = noteFor(item.pitch);
      state.take.note = note;
      state.shown = state.ear ? new Set(prefs.guide ? note.keys : []) : null;
      showNote(note, null, item.pitch);
      setCurrent(i);
      draw();
    },
    async onLap(turn) {
      await pause(late);                  // a última nota ainda está chegando pelo microfone
      if (mine !== state.job) return;
      judge.advance(takeTime());
      const { on, total } = judge.results(turn - 1);
      say(`Volta ${turn}: ${on} de ${total} no tempo.`, on === total ? 'good' : '');
      state.take.lap = turn;
      for (const n of judge.notes) if (n.lap === turn - 1) verdict(n.i, null);
      for (const n of judge.notes) if (n.lap === turn && n.kind) verdict(n.i, n.kind);
      judge.add(toPlay(items, clock, turn + 1));
    },
  });
  if (!done) return;
  if (region) {
    // acelerando: só sobe quando a volta saiu bem
    judge.advance(Infinity);
    const { on, total, share } = judge.results();
    const faster = share >= 0.8 ? speedUp() : '';
    perform({ from: region.from, countIn: false, soon: 0.04, news: `${on} de ${total} no tempo. ${faster || 'De novo, no mesmo andamento.'}` });
    return;
  }
  await pause(late);
  if (mine === state.job) finishTake();
}

async function countDown({ until, begin, beats }, mine) {
  for (const { left, number } of beats) {
    await pause(until(begin - left));
    if (mine !== state.job) return;
    title(String(number));
  }
}

// O que a pessoa tocou. at: hora em que o som começou, no relógio da página.
export function played(midi, at) {
  if (state.take?.clock) state.take.judge.play(midi, takeTime(at));
}

export function finishTake() {
  if (!state.take) return;
  const { judge, whole, tempo: speed, clock } = state.take;
  judge.advance(clock ? takeTime() : 0);
  const result = judge.results();
  const complete = judge.next >= judge.notes.length;
  stopAll();
  release();
  showNote(null);
  say();
  draw();
  if (result.total < 4) return;
  showTake(result, { speed, complete: complete && whole });
}

const VERDICT_NAMES = {
  on: ['no tempo', 'no tempo'], early: ['adiantada', 'adiantadas'], behind: ['atrasada', 'atrasadas'],
  joined: ['repetida sem atacar', 'repetidas sem atacar'], wrong: ['errada', 'erradas'], missed: ['não saiu', 'não saíram'],
};
function showTake(result, { speed, complete }) {
  const { total, on, share, offsets, octave, worst } = result;
  const delay = state.ear ? result.delay : 0;
  const s = song();
  const percent = Math.round(share * 100);
  const key = s.levels ? `${s.id}:${s.part}` : s.id;      // cada nível tem o seu recorde
  const best = bests[key];
  const record = complete && (!best || percent * speed > best.percent * best.speed);
  $('take-title').textContent = `${on} de ${total} no tempo`;
  $('take-about').textContent = !complete ? `Um pedaço, a ${speed}% do andamento.`
    : record ? `${best ? `Seu melhor até agora: antes era ${best.percent}% a ${best.speed}% do andamento.` : `${percent}% das notas, a ${speed}% do andamento.`}`
      : `A ${speed}% do andamento. Seu melhor: ${best.percent}% das notas a ${best.speed}%.`;
  if (record) { bests[key] = { percent, speed }; save('sax-trainer.takes.v1', bests); }
  $('take-kinds').replaceChildren(...KINDS.filter((kind) => result[kind] || kind === 'on').map((kind) => {
    const row = document.createElement('li');
    row.className = kind;
    const sign = document.createElement('b');
    sign.textContent = VERDICTS[kind];
    row.append(sign, `${result[kind]} ${VERDICT_NAMES[kind][result[kind] === 1 ? 0 : 1]}`);
    return row;
  }));
  const x = (ms) => 170 + Math.max(-1, Math.min(1, ms / 250)) * 160;
  $('take-spread').hidden = !offsets.length;
  $('take-spread').firstElementChild.innerHTML = `<rect class="zone" x="${x(-90)}" width="${x(90) - x(-90)}" height="58"/><path class="middle" d="M170 0V58"/>${
    offsets.map((ms, k) => `<circle cx="${x(ms).toFixed(1)}" cy="${(12 + ((k * 13) % 35)).toFixed(0)}" r="4"/>`).join('')}`;
  $('take-advice').textContent = delay ? `Quase tudo saiu uns ${Math.abs(delay)} ms ${delay > 0 ? 'atrasado' : 'adiantado'}, sempre igual. Se você sentiu que tocou certo, é o atraso do aparelho.`
    : octave > 1 ? `${octave} notas saíram na oitava errada: confira o polegar na chave de oitava.`
      : result.early > 2 * result.behind && result.early > 2 ? 'Você está correndo. Escute a batida antes de cada nota.'
        : result.behind > 2 * result.early && result.behind > 2 ? 'Você está chegando depois. Prepare os dedos da próxima nota antes, ou baixe o andamento.'
          : share === 1 ? 'Tudo no tempo. Suba o andamento.' : '';
  $('take-delay').hidden = !delay;
  $('take-delay').textContent = `Descontar ${Math.abs(delay)} ms daqui para a frente`;
  $('take-delay').onclick = () => { micDelay(prefs.micDelay + delay); $('take-delay').hidden = true; $('take-advice').textContent = 'Descontado. Toque de novo para conferir.'; };
  $('take-train').hidden = !worst || share > 0.95;
  if (worst) {
    const [a, b] = [barNumber(worst.from), barNumber(worst.to)];
    $('take-train').textContent = a === b ? `Treinar o compasso ${a}` : `Treinar compassos ${a} e ${b}`;
    $('take-train').title = 'Repete só este trecho, mais devagar';
    $('take-train').onclick = () => {
      setPref('tempo', Math.max(50, prefs.tempo - 15));
      tempo();
      setLoop({ song: song().id, from: worst.from, to: worst.to });
      perform({ from: loopItems().from });
    };
  }
  $('take').hidden = false;
}

function micDelay(ms) {
  setPref('micDelay', Math.max(-100, Math.min(400, Math.round(ms) || 0)));
  $('mic-delay').value = prefs.micDelay;
}

export function setupPlayInTime() {
  $('mic-delay').addEventListener('change', (event) => micDelay(Number((event.target as HTMLInputElement).value)));
  $('take-close').addEventListener('click', () => { $('take').hidden = true; });
  $('take-again').addEventListener('click', () => perform({ from: loopItems()?.from ?? 0 }));
}
