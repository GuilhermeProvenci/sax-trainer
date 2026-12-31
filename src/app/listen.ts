// Ouvir junto.
import type { Listener } from '../core/types.ts';
import { keepAwake, noteOff, noteOn, studio, unlockAudio } from '../audio/audio.ts';
import { isPlaying, loadBand, setActive, setMix, startBand } from '../audio/band.ts';
import { setBendTime } from '../audio/guitar-tones.ts';
import { ALTO_TRANSPOSITION } from '../core/notes.ts';
import { pulse, tempoMap, timeline } from '../music/arrangement.ts';
import { forceAt, forceCurve } from '../music/dynamics.ts';
import { phrase } from '../music/expression.ts';
import { noteFor } from '../music/practice.ts';
import { setCurrent } from './explore.ts';
import { saxOn } from './heard.ts';
import { release, stopAll } from './keys.ts';
import { quit } from './modes.ts';
import { video } from './make-video.ts';
import { sayRest } from './original-sheet.ts';
import { score } from './parts.ts';
import { loopItems } from './repeat.ts';
import { draw, isSheet, pause, say, showNote, song } from './screen.ts';
import { bendOf } from './bends.ts';
import { state } from './state.ts';
import { prefs, setPref } from './storage.ts';

export function voicesNow() {
  return [...song().voices ?? [], ...state.drumDesk?.voicesFor(song().id) ?? []];
}
export function others() { const ids = prefs.band[song().id] ?? []; return voicesNow().filter((v) => v.id !== song().part && ids.includes(v.id)); }
export const ownSounds = () => saxOn(song().id) || !voicesNow().length;
export const hasCompany = () => voicesNow().some((v) => v.id !== song().part);
// no tempo quem faz a parte principal é a pessoa; sem banda, a batida guia
const activeVoices = () => (video.playing ? filmVoices() : [...(ownSounds() && !state.take ? ['lead'] : []), ...(prefs.metronome || (state.take && !others().length) ? ['click'] : []), ...(prefs.metronome || prefs.countIn || state.take ? ['count'] : []), ...others().map((v) => v.id)]);
// Quem soa num vídeo: o que se ouve na tela de onde ele foi aberto. Aparecendo a bateria, quem a toca é o kit dela.
const filmBand = () => {
  const { company, voice } = state.reel;
  const band = company ? voicesNow().filter((v) => v.id !== song().part && (company.includes(v.id) || v.id === voice)) : others();
  return video.playing === 'sax' ? band : band.filter((v) => v.id !== voice);
};
const filmVoices = () => [...((state.reel.company ? state.reel.company.includes(song().part) || state.reel.company.includes('melodia') : ownSounds()) ? ['lead'] : []), ...filmBand().map((v) => v.id)];
const needsBand = () => state.mode === 'songs' && (prefs.flavor !== 'natural' || prefs.metronome || prefs.countIn || !ownSounds() || others().length > 0);
export function songBeat() {
  return 60000 / (song().bpm * prefs.tempo / 100);
}
export function loadVoices() {
  return loadBand(['sax', ...(video.playing ? filmBand() : others()).map((v) => v.sound)]).then(() => true, () => false);
}

// Começo e duração de cada nota no relógio, já com as mudanças de andamento.
export function timing(items) {
  const warp = state.mode === 'songs' ? tempoMap(song()) : (at) => at;
  const starts = [];
  const lengths = [];
  items.reduce((at, item, i) => {
    starts[i] = warp(at);
    lengths[i] = warp(at + item.beats) - starts[i];
    return at + item.beats;
  }, 0);
  return { starts, lengths, warp };
}

// Monta a banda a partir do compasso (ou da nota) pedido e devolve o relógio dela.
// at(t): ela já vinha tocando na Bateria; em que tempo está a hora t do áudio.
export function openBand(items, from, beat, countIn, region, soon, at = null, spot = null) {
  const { starts, lengths, warp } = timing(items);
  const span = (n) => { const start = warp(n.start); return { ...n, start, beats: warp(n.start + (n.beats ?? 0)) - start, swell: n.swell?.map(([at, times]) => [warp(n.start + at) - start, times]) }; };
  const written = pulse(song());
  const clicks = written.clicks.map((c) => ({ ...c, start: warp(c.start) }));
  const bars = written.bars.map((bar) => {
    const start = warp(bar.start);
    const rate = (warp(bar.start + bar.beat) - start) / bar.beat;     // a contagem segue o andamento do compasso
    return { ...bar, start, beat: bar.beat * rate, full: bar.full * rate };
  });
  const a = region ? starts[region.from] : 0;
  const b = region ? starts[region.to] + lengths[region.to] : 0;
  // acelerando, cada volta tem o seu andamento: agenda uma de cada vez
  const laps = speeding() || region?.once ? 1 : Math.ceil(LONG / (b - a));
  // num trecho que se repete, as notas dele, recortadas, tantas vezes quanto preciso
  const cut = (notes) => {
    if (!region) return notes;
    const inside = notes.filter((n) => (n.hit ? n.start >= a - 1e-6 : n.start + (n.beats ?? 0.01) > a + 1e-6) && n.start < b - 1e-6)
      .map((n) => { const start = Math.max(a, n.start); return { ...n, start, swell: start > n.start ? undefined : n.swell, beats: Math.min(b, n.start + (n.beats ?? 0)) - start }; });
    return Array.from({ length: laps }, (_, k) => inside.map((n) => ({ ...n, start: n.start + k * (b - a) }))).flat();
  };
  const line = timeline(items);
  const touches = phrase(line, written.bars, song().dynamics, prefs.depth);
  // quem acompanha segue a dinâmica do sax, sem ir tão longe
  const curve = song().dynamics?.length && prefs.depth ? forceCurve(song().dynamics, prefs.depth) : null;
  const along = (notes) => (curve ? notes.map((n) => (n.hit ? n : { ...n, loud: (n.loud ?? 1) * (forceAt(curve, n.start) / 0.56) ** 0.6 })) : notes);
  const lead = { id: 'lead', lead: true, sound: 'sax', notes: cut(line.map((n, i) => ({ ...span({ ...n, swell: touches[i].swell }), loud: touches[i].force / 0.6 }))) };
  const voices = [lead, ...voicesNow().filter((v) => v.id !== song().part).map((v) => ({ ...v, notes: cut(song().tempos ? along(v.notes).map(span) : along(v.notes)) }))];
  const active = activeVoices();
  // pula o silêncio do começo, mas só até o compasso em que alguém entra
  const { ctx } = studio();
  const when = ctx.currentTime + soon;
  let begin = at ? Math.max(0, at(when)) : spot ?? starts[from] ?? 0;
  const first = Math.min(...voices.filter((v) => active.includes(v.id) || (state.take && v.lead)).map((v) => v.notes.find((n) => n.start >= begin - 1e-6)?.start ?? Infinity));
  const entry = bars.findLast((b) => b.start <= first + 1e-6);
  if (!region && !at && spot == null && Number.isFinite(first) && entry.start > begin) begin = entry.start;
  const bar = bars.findLast((b) => b.start <= begin + 1e-6);
  const count = [];
  // voz à parte: tocando no tempo ela se ouve mesmo sem metrônomo
  if (countIn) for (let t = bar.full; t > 1e-6; t -= bar.beat) count.push({ start: begin - t, strong: t === bar.full });
  const lost = countIn ? bar.full : 0;
  setMix(prefs.mix[song().id] ?? {});
  setBendTime(bendOf(song().id));
  setActive(active);
  startBand([...voices, { id: 'count', sound: 'click', notes: count }, { id: 'click', sound: 'click', notes: cut(clicks).filter((c) => c.start >= begin - 1e-6) }], {
    from: begin - lost, beat: beat / 1000, when, key: (song().key ?? 0) - 3, transposition: prefs.pitch === 'alto' ? 0 : -ALTO_TRANSPOSITION, resume: !!at || spot != null,
  });
  if (at) state.drums?.stopPattern(when);
  const late = ctx.outputLatency || 0;     // fone sem fio atrasa: a tela espera o som
  return {
    first: Math.max(0, starts.findIndex((s, i) => s + lengths[i] > begin + 1e-6)),
    // milissegundos até este tempo da música soar
    until: (at) => (when + late + (at - begin + lost) * beat / 1000 - ctx.currentTime) * 1000,
    // o mesmo, antes de sair pela caixa: é a hora do som que se grava
    raw: () => (ctx.currentTime - when) * 1000 - lost * beat,
    // milissegundos da música que já soaram
    elapsed(now = performance.now()) {
      let at = ctx.currentTime - late + (now - performance.now()) / 1000;
      const stamp = ctx.getOutputTimestamp?.();       // mais exato, onde existe
      if (stamp?.contextTime > 0) {
        const fine = stamp.contextTime + (now - stamp.performanceTime) / 1000;
        if (Math.abs(fine - at) < 0.25) at = fine;
      }
      return (at - when) * 1000 - lost * beat;
    },
    // o tempo da música numa hora do relógio do áudio; num trecho que se repete, dentro dele
    at(t) {
      const now = begin - lost + ((t - when) * 1000) / beat;
      return region && now >= b ? a + ((now - a) % (b - a)) : now;
    },
    begin,
    beat,
    beats: count.map((c, k) => ({ left: begin - c.start, number: k + 1 })),
    starts,
    lengths,
    lap: b - a,
    total: region ? laps * (b - a) : Infinity,
  };
}
const LONG = 3000;            // tempos agendados de um trecho em laço, antes de recomeçar

// Mudou alguma voz: vale na hora, sem parar a música.
export async function bandChanged() {
  state.bandNote = '';
  if ((!state.listening && !state.take) || state.mode !== 'songs') return;
  if (!isPlaying()) { if (state.listening && needsBand()) relisten(); return; }
  setActive(activeVoices());
  if (!await loadVoices()) state.bandNote = NO_SOUND;
}
export const NO_SOUND = 'O som de algum instrumento não carregou. Recarregue a página para tentar de novo.';

export function speeding() {
  return prefs.faster && prefs.tempo < 100;
}
export function speedUp() {
  if (!speeding()) return '';
  setPref('tempo', Math.min(100, prefs.tempo + 5));
  return `Agora a ${prefs.tempo}%.`;
}

// Pausa: o som para e a nota, os dedos e a marca ficam onde estão.
export function holdSong() {
  const { shown, songClock } = state;
  if (!songClock) { quit(); return; }
  const { ctx } = studio(), spot = Math.max(0, songClock(ctx.currentTime - (songClock.alone ? 0 : ctx.outputLatency || 0)));
  stopAll();
  state.shown = shown;
  state.held = { song: song().id, spot, current: score.current };
  draw();
}
// O ponto em que a música ficou pausada; null: não está, ou a pessoa já foi para outra nota.
export const heldSpot = (): number | null => (state.held?.song === song().id && state.held.current === score.current ? state.held.spot : null);

export function relisten() {
  return listen(song().items, { from: Math.max(0, score.current), beat: songBeat(), countIn: false });
}

// Toca uma lista de notas sozinho, mexendo o sax e as mãos.
// only: { a, b }, toca só estas notas, uma vez.
// at(t): a música já vem tocando na Bateria (ver openBand).
export async function listen(items, { from = 0, beat, countIn = true, note: news = '', soon = 0.15, only = null, onClock = null, at = null, spot = null }: { from?: number; beat: number; countIn?: boolean; note?: string; soon?: number; only?: { a: number; b: number } | null; onClock?: any; at?: any; spot?: number | null }) {
  stopAll(!!at);
  state.held = null;
  state.result = null;
  const mine = state.job;
  state.listening = true;
  if (at) state.songClock = at;           // trocando de tela de novo antes de ela entrar, a música ainda segue
  const region: { from: any; to: any; once?: boolean } | null = only ? { from: only.a, to: only.b, once: true } : state.mode === 'songs' && !at ? loopItems() : null;
  if (region && (from < region.from || from > region.to)) { from = region.from; spot = null; }
  if (spot != null) {                      // continuando da pausa: a nota em que ela caiu, mesmo no meio
    const { starts, lengths } = timing(items), k = starts.findIndex((s, i) => s + lengths[i] > spot + 1e-6);
    if (k >= 0) from = k; else spot = null;
  }
  if (needsBand() || onClock || at) {
    keepAwake(true);
    say(news || 'Preparando os instrumentos…');
    const [loaded] = await Promise.all([loadVoices(), unlockAudio()]);
    if (mine !== state.job) return;
    say(loaded ? news : NO_SOUND);
    const clock = openBand(items, from, beat, countIn && (prefs.metronome || prefs.countIn), region, soon, at, spot);
    if (state.mode === 'songs') state.songClock = clock.at;
    onClock?.(clock);
    await followBand(items, { ...clock, region, mine });
    return;
  }
  // sem outra voz soando, não faz esperar as pausas do começo
  while (!region && spot == null && items[from] && !items[from].pitch) from++;
  const line = timeline(items);
  const touches = state.mode === 'songs' ? phrase(line, pulse(song()).bars, song().dynamics, prefs.depth) : phrase(line);
  const attacks = items.filter((item) => item.pitch && !item.tied);
  const { starts, lengths } = timing(items);
  let time = performance.now() + 60, skip = spot == null ? 0 : Math.max(0, spot - starts[from]);      // o que já soou da primeira nota
  const next = (i) => {
    if (i !== region?.to) return i + 1;
    if (region.once) return items.length;
    const faster = speedUp();
    if (faster) { say(faster); beat = songBeat(); }
    return region.from;
  };
  for (let i = from; i < items.length; i = next(i)) {
    // se a página travou um instante, segue dali em vez de correr atrás
    if (performance.now() - time > 300) time = performance.now();
    await pause(time - performance.now());
    if (mine !== state.job) return;
    const item = items[i];
    const gone = skip, length = (lengths[i] - gone) * beat;
    const again = i === region?.from || (i === from && spot != null);
    skip = 0;
    // sem banda, o relógio é o da página
    const began = time;
    if (state.mode === 'songs') state.songClock = Object.assign(() => starts[i] + Math.min(lengths[i], gone + Math.max(0, performance.now() - began) / beat), { alone: true });
    if (item.tied && !again) { score.pass(i); time += length; continue; }
    if (item.pitch) {
      const note = noteFor(item.pitch);
      if (!items[i - 1]?.pitch && !again) say();
      state.shown = new Set(note.keys);
      showNote(note, null, item.pitch);
      setCurrent(i);
      draw();
      const { force, swell } = touches[attacks.indexOf(item)] ?? {};
      noteOn(note.midi, { velocity: force, swell: swell?.map(([at, times]) => [(at * beat) / 1000, times]), tongue: again || items[i - 1]?.pitch === item.pitch });
    } else {
      noteOff();
      if (items[i - 1]?.pitch) sayRest(items, i);
      for (const [k, stop] of restStops(i).entries()) {
        await pause(time + ((stop.t / item.beats) * lengths[i] - gone) * beat - performance.now());
        if (mine !== state.job) return;
        score.pass(i, k);
      }
    }
    time += length;
  }
  await pause(time - performance.now());
  if (mine === state.job) endListening();
}

function endListening() {
  stopAll();
  release();
  showNote(null);
  draw();
  if (state.picked) setCurrent(state.picked.a);
}

// A banda toca no relógio do áudio; a tela vai atrás dele e pula o que já passou.
// Diz se chegou ao fim sem ninguém interromper.
// Por onde a marca passa durante uma pausa, batida a batida.
const restStops = (i) => (state.mode === 'songs' && !isSheet() && score.track?.get(i)) || [];
export async function follow(items, { first, until, starts, lengths, lap, total, region, mine }, { onNote, onLap = () => {} }: { onNote: Listener; onLap?: Listener }) {
  let past = 0;               // tempos das voltas já dadas
  const next = (i) => {
    if (i !== region?.to) return i + 1;
    past += lap;
    return region.from;
  };
  let laps = 0;
  for (let i = first; i < items.length && past < total; i = next(i)) {
    await pause(until(past + starts[i]));
    if (mine !== state.job) return false;
    if (past > laps * lap) onLap(++laps);
    const item = items[i];
    if (until(past + starts[i] + lengths[i]) < 0) continue;
    if (item.tied && i !== region?.from && i !== first) { score.pass(i); continue; }
    if (item.pitch) onNote(item, i);
    else {
      if (i === first || items[i - 1]?.pitch) sayRest(items, i);
      const stops = restStops(i);
      const at = (stop) => past + starts[i] + (stop.t / item.beats) * lengths[i];
      for (const [k, stop] of stops.entries()) {
        if (stops[k + 1] && until(at(stops[k + 1])) < 0) continue;      // entrou no meio da pausa
        await pause(until(at(stop)));
        if (mine !== state.job) return false;
        score.pass(i, k);
      }
    }
  }
  await pause(until(region ? starts[region.from] + total : starts.at(-1) + lengths.at(-1)) + (region ? 0 : 250));
  return mine === state.job;
}

async function followBand(items, clock) {
  const { region } = clock;
  const done = await follow(items, clock, {
    onNote(item, i) {
      const note = noteFor(item.pitch);
      if (!items[i - 1]?.pitch && i !== region?.from) say();
      state.shown = new Set(note.keys);
      showNote(note, null, item.pitch);
      setCurrent(i);
      draw();
    },
  });
  if (!done) return;
  if (!region || region.once) { endListening(); return; }
  const news = speedUp();
  listen(items, { from: region.from, beat: songBeat(), countIn: false, note: news, soon: 0.04 });
}
