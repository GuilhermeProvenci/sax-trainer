// Pauta e botões.
import { studio } from '../audio/audio.ts';
import { setBendTime } from '../audio/guitar-tones.ts';
import { places } from '../core/places.ts';
import { createDrumDesk } from '../drums/drum-desk.ts';
import { useDrums } from '../drums/drum-store.ts';
import { createDrumPlugin } from '../drums/drum-plugin.ts';
import { createDrums } from '../drums/drums.ts';
import { createGuitarDesk } from '../guitar/guitar-desk.ts';
import { createGuitar } from '../guitar/guitar3d.ts';
import { useGuitar } from '../guitar/guitar-store.ts';
import { NOTES, isMastered } from '../music/practice.ts';
import { SONGS } from '../music/songs.ts';
import { melodyMarkup, scaleMarkup } from '../score/score.ts';
import { closeBand, drumPart, openGuitarBand } from './band-controls.ts';
import { bendOf } from './bends.ts';
import { setEditing } from './correct.ts';
import { EMPTY, INVITE, layDesk, leafHead } from './desk.ts';
import { checkGroup, groupStaves } from './group-view.ts';
import { setCurrent } from './explore.ts';
import { chosenIds, heardOf, isSax, setHeard } from './heard.ts';
import { release, stopAll } from './keys.ts';
import { dropPiece } from './mechanisms-mode.ts';
import { heldSpot, listen, others, songBeat, timing } from './listen.ts';
import { learn, showSheet } from './original-sheet.ts';
import { score, sheet, stage } from './parts.ts';
import { finishTake, judged } from './play-in-time.ts';
import { base, draw, fixable, isSheet, level, playable, say, showNote, song, songOf } from './screen.ts';
import { guitarModel, guitarTone, guitarViewing, handsLook, settingsFor } from './settings.ts';
import { refresh, settle } from './site.ts';
import { state } from './state.ts';
import { local, mine, opened, prefs, setPref } from './storage.ts';
import { closeTuner, openTuner } from './tuner-mode.ts';
import { setWriting } from './write-notes.ts';

export function renderScore() {
  if (state.mode === 'mechanisms' || state.mode === 'tuner') return;
  settle();                  // a pauta se ajusta à largura que a tela lhe dá
  const style = prefs.names;
  if (isSheet()) {
    score.page = state.expanded || state.desk;
    showSheet();
    return;
  }
  if (state.mode === 'explore') {
    score.render(scaleMarkup(NOTES, { style, mastered: (p) => isMastered(state.stats, p) }), { fill: true, label: 'Todas as notas do sax' });
  } else if (state.mode === 'songs') {
    const { items, meter, key, changes, numbers, marks, dynamics, title: label } = song();
    if (state.desk && !mine.includes(base())) { score.render(EMPTY, { page: true, label: 'Nenhuma partitura', head: INVITE }); return; }
    const together = state.expanded && !state.editing ? groupStaves() : [];
    // com muitas pautas, menores, para caber mais de uma linha
    const leaf = Math.min(980, score.el.clientWidth - 66) - 92;
    const lineWidth = state.desk ? Math.max(420, leaf / 1.12) : state.expanded ? score.el.clientWidth * (together.length > 1 ? 1.25 : 1) / ((window.innerWidth > 900 ? 1.3 : 1) * { small: 0.78, normal: 1, big: 1.35 }[prefs.scoreSize]) : 0;
    score.render(melodyMarkup(items, { style, names: prefs.scoreNames, meter, key, changes, numbers, marks, dynamics, lineWidth, ...(together.length && { mates: together, label: song().parts?.find((p) => p.id === song().part)?.name ?? 'Você' }), loop: state.loop?.song === song().id ? state.loop : null, editing: state.editing }), { page: state.expanded || state.desk, label, head: state.desk ? leafHead() : null });
  } else if (state.run) {
    score.render(melodyMarkup(state.run.items, { style, names: !prefs.hideNames }), { fill: false, label: 'Notas do exercício' });
  } else {
    score.render(scaleMarkup(level().notes, { style, mastered: (p) => isMastered(state.stats, p) }), { fill: false, label: `Notas do grupo ${level().name}` });
  }
}

// Desenha de novo sem perder o ponto da música nem as notas já tocadas.
export function redraw() {
  // a página original se ajusta sozinha à largura
  if (isSheet() && score.page === (state.expanded || state.desk)) { sheet.settle(); return; }
  const { current, page, el } = score;
  const { scrollTop } = el;
  renderScore();
  if (page && score.page) el.scrollTop = scrollTop;      // redesenhar não tira a pessoa do lugar
  state.run?.marks.forEach((kind, i) => score.mark(i, kind));
  if (state.mode === 'songs' && judged.song === song().id) judged.kinds.forEach((kind, i) => score.judge(i, kind));
  score.setCurrent(current);
  if (state.picked) score.area(state.picked.a, state.picked.b);
}

export function expand(on, { animate = true } = {}) {
  if (on === state.expanded) return;
  state.expanded = on;
  if (!on) setEditing(false);
  state.peek = state.peek && on;
  const apply = () => {
    state.unfolded = state.expanded;
    setPeek(state.peek);
    settle();
  };
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!animate || calm || !document.startViewTransition) { apply(); return; }
  document.documentElement.classList.toggle('folha-desce', !on);
  // se outra começar antes do fim, o navegador pula esta: não é erro
  document.startViewTransition(apply).ready.catch(() => {});
}

export function setPeek(on) {
  const before = state.peeked;
  state.peek = state.peeked = on;
  if (before !== on || score.page !== state.expanded) redraw();
  draw();
}

export function quit() {
  if (state.take) { finishTake(); return; }
  state.marking = null;
  stopAll();
  release();
  showNote(null);
  say();
  draw();
}

// Músicas, Bateria e Guitarra são a mesma música vista de três jeitos: trocar entre elas não a para nem a troca.
const SHARED = ['songs', 'drums', 'guitar'];
const deskOf = (mode: string) => ({ drums: state.drumDesk, guitar: state.guitarDesk })[mode];
interface Flow { from: string; song: string; spot: number; bpm: number; at?: (t: number) => number; heard?: string[] }
let arrived: { song: string; spot: number } | null = null;      // onde a mesa abriu: se ninguém mexeu, o ponto que vale é o de antes
let kept: string | null = null;            // o que já estava na mesa e ficou, porque a música de lá não abre nela

// O que se ouve nas Músicas e pode seguir do mesmo ponto: { song, at(t), bpm, heard }.
export function flowing(): Flow | null {
  if (state.mode !== 'songs' || !state.listening || !state.songClock) return null;
  // sozinho, o sax cala ao trocar de tela: a música segue de onde ele parou
  const clock = state.songClock, now = clock(studio().ctx.currentTime);
  return { from: 'songs', song: song().id, spot: now, at: clock.alone ? () => now : clock, bpm: 60000 / songBeat(), heard: others().map((v) => v.id) };
}
// Saindo de uma das três: a música e o ponto dela; com `at`, ela está tocando e quem recebe a encerra.
function leaving(next: string): Flow | null {
  const from = state.mode;
  if (from === 'songs') {
    const live = SHARED.includes(next) ? flowing() : null;
    if (live) return live;
    const spot = heldSpot() ?? (score.current > 0 && playable() ? timing(song().items).starts[score.current] ?? 0 : 0);
    return { from, song: song().id, spot: state.listening && state.songClock ? state.songClock(studio().ctx.currentTime) : spot, bpm: 60000 / songBeat() };
  }
  const desk = deskOf(from), place = desk?.place(), live = place && SHARED.includes(next) ? desk.handOver() : null;
  const still = place && arrived && place.song === arrived.song && Math.abs(place.spot - arrived.spot) < 1e-6;
  if (!live && state.place && (still || desk?.chosen === kept)) return { ...state.place, from, bpm: still ? place.bpm : state.place.bpm };       // só passou por ali: vale a música de antes
  return place ? { from, ...place, ...live } : null;
}
// Chegou de outra tela: a mesma música e o mesmo andamento.
function takeOver({ song: id, bpm }: Flow) {
  if (id !== prefs.song) setPref('song', id);
  state.tempoFor = id;
  // sem prender ao controle das Músicas (50 a 130%): a Guitarra e a Bateria vão de 40 a 220 bpm
  setPref('tempo', Math.max(1, Math.round((bpm / (song().bpm ?? 100)) * 100)));
  refresh();
}

// A mesa abriu outra folha: a música dela, com o bend que ela pede.
const opened3d = (shown) => { state.deskSong = shown.song ?? null; setBendTime(bendOf(state.deskSong)); };

// A cena 3D da bateria, a mesa e o timbre dela: nascem na primeira vez que alguém precisa.
export function openDrums() {
  if (!state.drums) {
    state.drums = createDrums({
      viewport: places.viewport,
      onLoading: (text) => useDrums.setState({ say: text ?? '' }),
      onError: (say) => useDrums.setState({ say }),
    });
    window.__drums = state.drums;
    if (prefs.drumView) state.drums.setView(prefs.drumView);
  }
  state.drumDesk ??= createDrumDesk({
    kit: state.drums,
    // a que está aberta nas Músicas vem no tom escolhido lá
    songs: () => [...local, ...mine.filter((s) => !s.draft), ...SONGS].map((s) => (s.id === prefs.song ? song() : s)),
    footHat: () => state.drumPlugin?.footHat ?? 'nao',
    mixOf: (id) => { drumPart(); return prefs.mix[id] ?? {}; },
    pickedOf: heardOf,
    own: () => prefs.drumOwn !== false,
    onOpen: opened3d,
    // a bateria recém-ligada já entra marcada no "Ouvir junto" da música
    onLink: (drumId, songId) => {
      if (songId) setPref('band', { ...prefs.band, [songId]: [...new Set([...prefs.band[songId] ?? [], `bat:${drumId}`])] });
    },
  });
  state.drumPlugin ??= createDrumPlugin({ kit: state.drums, audition: (piece) => state.drums.audition(piece), onFoot: () => state.drumDesk.again() });
  state.drums.setSoundContext((isHeavy, used) => state.drumPlugin.context(isHeavy, used));
  state.drums.onStage(() => state.drumDesk.pads());
}

// A cena 3D da guitarra e a mesa dela, também só quando alguém precisa.
function openGuitar() {
  guitarTone();
  state.guitar ??= createGuitar({
    viewport: places.viewport,
    onLoading: (text) => useGuitar.setState({ say: text ?? '' }),
    onError: (say) => useGuitar.setState({ say }),
  });
  if (state.guitarDesk) return;
  window.__guitar = state.guitar;
  if (prefs.guitarView) state.guitar.setView(prefs.guitarView);
  state.guitarDesk = createGuitarDesk({
    scene: state.guitar,
    songs: () => [...local, ...mine.filter((s) => !s.draft), ...SONGS].map((s) => (s.id === prefs.song ? song() : s)),
    tuneOf: (id) => (id === prefs.song && song() !== base() ? prefs.tones[id] ?? 0 : 0),
    companionsOf: (id) => state.drumDesk?.voicesFor(id) ?? [],
    mixOf: (id) => prefs.mix[id] ?? {},
    pickedOf: heardOf,
    tone: () => prefs.guitarTone?.amp ?? 'musica',
    own: () => prefs.guitarOwn !== false,
    style: () => prefs.names,
    // a bateria que vinha tocando sai na hora em que a guitarra entra
    onStart: (when) => state.drums?.stopPattern(when),
    onOpen: (shown) => { opened3d(shown); state.guitarShown = shown; guitarModel(); },
    partOf: (id) => prefs.guitarParts?.[id],
    onPart: (id, voice) => { if (prefs.guitarParts?.[id] !== voice) setPref('guitarParts', { ...prefs.guitarParts, [id]: voice }); },
    // trocou de guitarra: a que estava na mão passa a tocar com a banda, mesmo onde a pessoa já tinha escolhido quem acompanha
    onLeft: (id, voice) => { const ids = chosenIds(id); if (ids && prefs.guitarOwn !== false) setHeard(id, [...ids, voice]); },
    onView: (view) => { state.guitar.setView(view); setPref('guitarView', view); guitarViewing(); },
    onBand: openGuitarBand,
  });
  window.__guitarDesk = state.guitarDesk;
}

// carry: a pessoa trocou de aba; on: a música que segue na mesma tela, com outra parte (flowing)
export function setMode(next, { carry = false, on: same = null }: { carry?: boolean; on?: Flow | null } = {}) {
  const from = state.mode, left = carry && from !== next && SHARED.includes(from) ? leaving(next) : null;
  if (carry && from !== next && SHARED.includes(from)) state.place = left && { ...left, at: undefined };
  const on = same ?? (left?.at ? left : null);
  // só entre as três telas da mesma música: clicar na aba em que já está ou vir de outra tela não usa o ponto antigo
  const place: Flow | null = on ?? (carry && from !== next && SHARED.includes(from) && SHARED.includes(next) ? state.place : null);
  if (on && !same) setHeard(on.song, (on.heard ?? []).filter((id) => !isSax(songOf(on.song) ?? {}, id)));
  closeBand();
  dropPiece();
  stopAll(!!on);
  if (place && !same && next === 'songs' && place.from !== 'songs') takeOver(place);
  release();
  state.result = null;
  if (state.mode === 'tuner') closeTuner();
  // saindo do modo Bateria: esconde a cena 3D da bateria
  if (state.mode === 'drums' && next !== 'drums') {
    state.drumDesk.leave();
    state.drums?.setVisible(false);
    const stageCanvas = window.__sax?.renderer?.domElement;
    if (stageCanvas) stageCanvas.hidden = false;
  }
  if (state.mode === 'guitar' && next !== 'guitar') {
    state.guitarDesk.leave();
    state.guitar.setVisible(false);
    const stageCanvas = window.__sax?.renderer?.domElement;
    if (stageCanvas) stageCanvas.hidden = false;
  }
  state.mode = next;
  if (next === 'tuner') openTuner();
  stage.parts.open(next === 'mechanisms');
  if (next !== 'songs') expand(false, { animate: false });
  state.visit++;
  layDesk();
  settle();
  sheet.clear();
  score.current = -1;
  setEditing(false);
  checkGroup();
  state.sign = null;
  // cada música abre no andamento dela
  if (state.tempoFor !== prefs.song) { state.tempoFor = prefs.song; setPref('tempo', 100); }
  state.bandNote = '';
  state.marking = null;
  state.practiced = false;
  renderScore();
  showNote(null);
  say();
  draw();
  if (next === 'songs') learn(base());
  if (state.desk && fixable()) { setEditing(true); setWriting(true); }

  // entrando no modo Bateria: cria a cena 3D, mostra seu canvas e esconde o do sax
  if (next === 'drums') {
    openDrums();
    const stageCanvas = window.__sax?.renderer?.domElement;
    if (stageCanvas) stageCanvas.hidden = true;
    state.drums.setVisible(true);
    state.drums.resize();
    state.drumDesk.enter(place);
    kept = place && state.deskSong !== place.song ? state.drumDesk.chosen : null;
  } else if (next === 'guitar') {
    openGuitar();
    const stageCanvas = window.__sax?.renderer?.domElement;
    if (stageCanvas) stageCanvas.hidden = true;
    state.guitar.setHands(handsLook());
    state.guitar.setVisible(true);
    guitarViewing();
    state.guitarDesk.enter(place, song().id);
    kept = place && state.deskSong !== place.song ? state.guitarDesk.chosen : null;
  } else if (on) listen(song().items, { at: on.at, beat: songBeat(), countIn: false });
  else if (next === 'songs' && place && place.song === song().id && playable()) {
    // parada, a música abre no mesmo ponto: a nota ou pausa daquele instante (não a próxima, que pode ser noutro compasso)
    const items = song().items, { starts, lengths } = timing(items);
    const end = starts.length ? starts.at(-1) + lengths.at(-1) : 0;
    const spot = Math.max(0, Math.min(place.spot, end));
    let i = items.findLastIndex((_, k) => starts[k] <= spot + 1e-3);
    if (i < 0) i = 0;
    if (items[i]) {
      setCurrent(i);
      if (spot > 1e-3 && spot < end - 1e-3) state.held = { song: song().id, spot, current: i };
    }
  }
  arrived = !on && place ? deskOf(next)?.place() ?? null : null;
  settingsFor();
}

export function openSong(id) { setPref('song', id); setMode('songs'); }

