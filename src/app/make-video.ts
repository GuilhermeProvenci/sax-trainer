// Gerar vídeo.
import { keepAwake, recordable, studio, unlockAudio } from '../audio/audio.ts';
import { isDrums } from '../music/arrangement.ts';
import * as area from '../music/selection.ts';
import { VideoRoom } from '../video/video-room.ts';
import { cutBars } from '../video/video.ts';
import { DRUM_PART, drumPart } from './band-controls.ts';
import { groupStaves } from './group-view.ts';
import { closeIdeas } from './ideas-panel.ts';
import { listen, others, songBeat, timing, voicesNow } from './listen.ts';
import { openDrums, quit, setMode } from './modes.ts';
import { stage } from './parts.ts';
import { loopItems } from './repeat.ts';
import { playable, say, song } from './screen.ts';
import { state } from './state.ts';
import { prefs, setPref } from './storage.ts';

function reelDrum() {
  if (!state.reel.drum && state.reel.id) { openDrums(); state.reel.drum = state.drumDesk.filmed(state.reel.id); }
  return state.reel.drum ?? null;
}
// Põe a bateria para tocar do tempo a ao b, junto com o relógio do vídeo.
function rollDrums({ notes }, clock, a, b) {
  const level = prefs.mix[song().id]?.[state.reel.company || state.reel.alone ? DRUM_PART : state.reel.voice] ?? 1;
  state.drums.setPart(state.reel.company && prefs.drumOwn === false ? 0 : level);
  state.drums.playPattern({
    name: 'video', notes: notes.filter((n) => n.t >= a - 1e-6 && n.t < b - 1e-6), total: b, bpm: 60000 / clock.beat,
    when: studio().ctx.currentTime - clock.raw() / 1000, from: clock.begin, once: true,
  });
}
export const video = new VideoRoom({
  get stage() { return stage; },
  title: () => (state.reel.alone ? state.reel.drum.title : song().title),
  bars: () => (state.reel.alone ? state.reel.drum.bars.length : song().items.at(-1).bar + 1),
  casts: () => {
    const base = state.reel.alone ? ['drums'] : state.reel.id ? ['sax', 'drums', 'duo'] : ['sax'];
    if (!state.reel.alone && state.guitar) base.push('guitar');
    return base;
  },
  async kit() {
    const drum = reelDrum();
    if (!drum || !await state.drums.settled()) return null;
    return state.drums.film();
  },
  async guitar() {
    if (!state.guitar || !(await state.guitar.ready)) return null;
    return state.guitar;
  },
  prefs: () => prefs.video,
  save: (next) => setPref('video', next),
  music(from, to, cast) {
    const drum = cast === 'sax' || cast === 'guitar' ? null : reelDrum();
    if (state.reel.alone) return { drum, from, to, mates: [], beat: 60000 / drum.bpm };
    const s = song();
    const part = cutBars(s, from, to);
    const mates = groupStaves().map((m) => ({ ...m, ...cutBars({ ...m, meter: s.meter }, from, to) }));
    const { starts, lengths } = timing(s.items);
    return { part, mates, starts, lengths, drum, from, to, beat: songBeat(), style: prefs.names, label: s.parts?.find((p) => p.id === s.part)?.name ?? 'Você' };
  },
  async sound() { await unlockAudio(); return recordable(); },
  async play({ from, to, cast, onClock }) {
    const drum = cast !== 'sax' && cast !== 'guitar' && reelDrum();
    video.playing = cast;
    try {
      if (state.reel.alone) { await playAlone(drum, drum.time(from, 0), drum.time(to, drum.bars[to].beats), onClock); return; }
      const only = area.barRange(song(), from, to);
      const { starts, lengths } = timing(song().items);
      await listen(song().items, { from: only.a, beat: songBeat(), countIn: false, soon: 0.9, only, onClock(clock) {
        if (drum) rollDrums(drum, clock, starts[only.a], starts[only.b] + lengths[only.b]);
        onClock(clock);
      } });
    } finally { video.playing = false; }
  },
  stop: () => { if (state.listening) quit(); state.drums?.stopPattern(); state.reel?.cut?.(); },
  closed() {
    const { back } = state.reel;
    drumPart();
    state.reel = null;
    if (!back) return;
    setPref('song', back.song);
    state.tempoFor = back.song;
    setPref('tempo', back.tempo);
    setMode('drums');
    state.drumDesk.tempo(back.bpm);
  },
});
// Uma batida sem música: só o kit, no relógio do áudio.
async function playAlone(drum, a, b, onClock) {
  const { ctx } = studio();
  const beat = 60000 / drum.bpm, when = ctx.currentTime + 0.9, late = ctx.outputLatency || 0;
  const clock = { begin: a, beat, raw: () => (ctx.currentTime - when) * 1000, elapsed: () => (ctx.currentTime - late - when) * 1000 };
  rollDrums(drum, clock, a, b);
  onClock(clock);
  keepAwake(true);
  await new Promise((done) => { state.reel.cut = done; setTimeout(done, 900 + (b - a) * beat); });
  keepAwake(false);
}
function openVideo(bars = null) {
  if (!playable()) { say('Esta partitura ainda não tem notas para tocar.', 'bad'); return; }
  quit();
  if (state.idea) closeIdeas();
  // pula o silêncio do começo: abre onde alguém toca primeiro
  const s = song();
  const first = s.items.findIndex((i) => i.pitch);
  const heard = Math.min(...others().map((v) => v.notes[0]?.start ?? Infinity));
  let time = 0;
  const entry = s.items.find((i) => { time += i.beats; return time > heard + 1e-3; });
  const beats = [...others(), ...voicesNow()].find((v) => isDrums(v.sound) && v.notes.some((n) => n.hit));
  state.reel = { voice: beats?.id, id: beats && (beats.id.startsWith('bat:') ? `mine:${beats.id.slice(4)}` : `song:${s.id}:${beats.id}`) };
  video.show(bars ?? { from: Math.min(s.items[Math.max(0, first)].bar, entry?.bar ?? Infinity), to: s.items.at(-1).bar });
}

// Da música aberta: o trecho em laço, se houver, ou ela inteira.
export const openSongVideo = () => openVideo(loopItems() ? { from: state.loop.from, to: state.loop.to } : null);
// Da mesa de escrever: o trecho marcado.
export const filmPicked = () => openVideo(state.picked && area.about(song(), state.picked));
// Da Bateria: com música, o vídeo passa pela tela dela, que sabe tocar o sax junto, e volta no fim.
export function openDrumVideo() {
  state.drumDesk.stop();
  const drum = state.drumDesk.filmed();
  if (!drum) return;
  const id = state.drumDesk.chosen, voice = drum.voice;
  const back = { song: prefs.song, tempo: prefs.tempo, bpm: drum.bpm };
  if (drum.song) {
    const company = state.drumDesk.band().picked;
    setPref('song', drum.song);
    state.tempoFor = drum.song;
    setPref('tempo', Math.min(130, Math.max(50, Math.round((drum.bpm / (song().bpm ?? 100)) * 100))));
    setMode('songs');
    if (playable()) {
      state.reel = { id, voice, drum, company, back };
      const first = drum.bars.findIndex((bar) => bar.hits.length);
      video.show({ from: first, to: song().items.at(-1).bar }, 'drums');
      return;
    }
    setMode('drums');
  }
  state.reel = { id, voice, drum, alone: true };
  video.show({ from: 0, to: Math.min(7, drum.bars.length - 1) }, 'drums');
}
