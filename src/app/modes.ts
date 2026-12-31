// Pauta e botões.
import { $, byId } from '../core/dom.ts';
import { createDrumDesk } from '../drums/drum-desk.ts';
import { createDrumPlugin } from '../drums/drum-plugin.ts';
import { createDrums } from '../drums/drums.ts';
import { createGuitarDesk } from '../guitar/guitar-desk.ts';
import { createGuitar } from '../guitar/guitar3d.ts';
import { useGuitar } from '../guitar/guitar-store.ts';
import { isDrums } from '../music/arrangement.ts';
import { NOTES, isMastered } from '../music/practice.ts';
import { SONGS } from '../music/songs.ts';
import { melodyMarkup, scaleMarkup } from '../score/score.ts';
import { drumPart, guitarBand } from './band-controls.ts';
import { editLabel, setEditing } from './correct.ts';
import { EMPTY, INVITE, drawShelf, layDesk, leafHead } from './desk.ts';
import { groupLabel, groupStaves } from './group-view.ts';
import { release, stopAll } from './keys.ts';
import { bandLabels, listen, songBeat, voicesNow } from './listen.ts';
import { learn, showSheet } from './original-sheet.ts';
import { app, mechanisms, panel, score, sheet, stage } from './parts.ts';
import { finishTake, judged } from './play-in-time.ts';
import { loopLabel } from './repeat.ts';
import { base, draw, fixable, isSheet, level, playable, say, showNote, song } from './screen.ts';
import { guitarModel, guitarTone, guitarViewing, handsLook, settingsFor, viewing } from './settings.ts';
import { state } from './state.ts';
import { local, mine, opened, prefs, setPref } from './storage.ts';
import { fill, renderTones } from './transpose.ts';
import { closeTuner, openTuner } from './tuner-mode.ts';
import { setWriting } from './write-notes.ts';
import { Shelf } from '../ui/shelf.tsx';
import { keepInView, renderInto } from '../ui/render-into.ts';

export function renderScore() {
  if (state.mode === 'mechanisms' || state.mode === 'tuner') return;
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
    app.classList.toggle('expanded', state.expanded);
    $('score-bar').hidden = !state.expanded;
    setPeek(state.peek);
  };
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!animate || calm || !document.startViewTransition) { apply(); return; }
  document.documentElement.classList.toggle('folha-desce', !on);
  // se outra começar antes do fim, o navegador pula esta: não é erro
  document.startViewTransition(apply).ready.catch(() => {});
}

export function setPeek(on) {
  const before = app.classList.contains('peek');
  state.peek = on;
  app.classList.toggle('peek', on);
  $('bar-peek').setAttribute('aria-pressed', String(on));
  if (before !== on || score.page !== state.expanded) redraw();
  draw();
}

export function quit() {
  if (state.take) { finishTake(); return; }
  state.marking = null;
  loopLabel();
  stopAll();
  release();
  showNote(null);
  say();
  draw();
}

export function controls() {
  $('bar-play').textContent = state.run || state.take ? 'Parar' : 'Tocar';
  $('song-play').textContent = state.take ? 'Parar' : 'Tocar';
  $('bar-listen').textContent = state.listening ? 'Parar' : 'Ouvir';
  $('desk-listen').textContent = state.listening ? 'Parar' : state.picked ? 'Ouvir trecho' : 'Ouvir';
  app.classList.toggle('running', !!state.run);
  $('run').hidden = !state.run;
  $('tongue').hidden = !state.run?.tongue;
  $('scale-play').textContent = state.listening ? 'Parar' : 'Tocar todas as notas';
  $('song-listen').textContent = state.listening ? 'Parar' : 'Ouvir';
  const mastered = NOTES.filter((n) => isMastered(state.stats, n.pitch)).length;
  $('mastery').textContent = mastered ? `Você domina ${mastered} de ${NOTES.length} notas, marcadas com um ponto na pauta.` : '';
}

export const TEMPO = ['tempo', 'bar-tempo'];
export function tempo() {
  // as batidas por minuto que se contam com o pé: em 12/8, a semínima pontuada
  const [top, bottom] = (song().meter ?? '4/4').split('/').map(Number);
  const foot = Math.round((song().bpm ?? 100) * (prefs.tempo / 100) / (bottom === 8 && top % 3 === 0 && top > 3 ? 1.5 : 4 / bottom));
  for (const id of TEMPO) {
    byId(id).value = prefs.tempo;
    byId(`${id}-value`).textContent = `${prefs.tempo}%`;
    byId(id).title = `${foot} batidas por minuto${prefs.tempo === 100 ? ', o original' : ''}`;
  }
}

// A música que está tocando e pode seguir do mesmo ponto na outra tela: { song, at(t), bpm }.
function carried(next) {
  if (['drums', 'guitar'].includes(next) && state.mode === 'songs' && state.listening && state.songClock) {
    // sozinho, o sax cala ao trocar de tela: a música segue de onde ele parou
    const now = state.songClock.alone ? state.songClock() : 0;
    return { song: song().id, at: state.songClock.alone ? () => now : state.songClock, bpm: 60000 / songBeat() };
  }
  if (state.mode === 'drums' && ['songs', 'guitar'].includes(next)) return state.drumDesk?.handOver() ?? null;
  return state.mode === 'guitar' && ['songs', 'drums'].includes(next) ? state.guitarDesk?.handOver() ?? null : null;
}
// Chegou da Bateria ou da Guitarra tocando: a mesma música, no andamento de lá e com a banda que se ouvia.
function takeOver({ song: id, bpm, drums: drumVoice, heard }) {
  setPref('song', id);
  state.tempoFor = id;
  setPref('tempo', Math.min(130, Math.max(50, Math.round((bpm / (song().bpm ?? 100)) * 100))));
  if (!prefs.band[id]?.length) {
    const heardThere = heard ?? prefs.drumBand?.[id];
    const company = voicesNow().filter((v) => v.id !== song().part && (isDrums(v.sound) ? v.id === drumVoice : !heardThere || heardThere.includes(v.id))).map((v) => v.id);
    setPref('band', { ...prefs.band, [id]: company });
  }
  renderSongs();
}

// A cena 3D da bateria, a mesa e o timbre dela: nascem na primeira vez que alguém precisa.
export function openDrums() {
  if (!state.drums) {
    state.drums = createDrums({
      viewport: $('viewport'),
      onLoading: (text) => { $('drum-say').textContent = text ?? ''; },
      onError: (text) => { $('drum-say').textContent = text; },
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
    // quem acompanha a bateria: a escolha feita aqui; senão, a das Músicas mais o sax; senão, todas
    pickedOf: (s, voices) => {
      const ids = prefs.drumBand?.[s.id] ?? (prefs.band[s.id]?.length ? [...prefs.band[s.id], s.part, 'melodia'] : null);
      return voices.map((v) => v.id).filter((id) => !ids || ids.includes(id));
    },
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
    viewport: $('viewport'),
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
    pickedOf: (s, voices) => {
      const ids = prefs.guitarBand?.[s.id] ?? (prefs.band[s.id]?.length ? [...prefs.band[s.id], s.part] : null);
      return voices.map((v) => v.id).filter((id) => !ids || ids.includes(id));
    },
    tone: () => prefs.guitarTone?.amp ?? 'musica',
    own: () => prefs.guitarOwn !== false,
    style: () => prefs.names,
    // a bateria que vinha tocando sai na hora em que a guitarra entra
    onStart: (when) => state.drums?.stopPattern(when),
    onOpen: (shown) => { state.guitarShown = shown; guitarModel(); },
    partOf: (id) => prefs.guitarParts?.[id],
    onPart: (id, voice) => { if (prefs.guitarParts?.[id] !== voice) setPref('guitarParts', { ...prefs.guitarParts, [id]: voice }); },
    // trocou de guitarra: a que estava na mão passa a tocar com a banda, mesmo onde a pessoa já tinha escolhido quem acompanha
    onLeft: (id, voice, heard) => { const ids = prefs.guitarBand?.[id] ?? (prefs.band[id]?.length ? heard : null); if (ids && !ids.includes(voice)) setPref('guitarBand', { ...prefs.guitarBand, [id]: [...ids, voice] }); },
    onView: (view) => { state.guitar.setView(view); setPref('guitarView', view); guitarViewing(); },
    onBand: guitarBand,
  });
  window.__guitarDesk = state.guitarDesk;
}

export function setMode(next, { carry = false } = {}) {
  const on = carry ? carried(next) : null;
  if (panel.open) panel.toggle(panel.opener, false);
  mechanisms.close();
  stopAll(!!on);
  if (on && next === 'songs') takeOver(on);
  release();
  $('take').hidden = true;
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
  app.dataset.mode = next;
  layDesk();
  sheet.clear();
  score.current = -1;
  setEditing(false);
  editLabel();
  groupLabel();
  app.classList.toggle('is-sheet', isSheet());
  app.classList.toggle('silent', next === 'songs' && !playable());
  $('sheet-hint').hidden = next !== 'songs' || playable();
  $('bar-sign').hidden = true;
  const both = next === 'songs' && song().kind === 'sheet' && playable();
  for (const id of ['song-original', 'bar-original']) {
    byId(id).hidden = !both;
    byId(id).setAttribute('aria-pressed', String(prefs.original));
  }
  for (const button of $('modes').children as Iterable<HTMLElement>) button.setAttribute('aria-pressed', String(button.dataset.mode === (state.desk ? 'write' : next)));
  // cada música abre no andamento dela
  if (state.tempoFor !== prefs.song) { state.tempoFor = prefs.song; setPref('tempo', 100); }
  tempo();
  $('song-bpm-row').hidden = !(next === 'songs' && song().auto);
  $('song-bpm').value = song().bpm ?? '';
  bandLabels();
  renderTones();
  state.marking = null;
  loopLabel();
  if (next === 'songs') showChosenSong();
  $('practice-start').textContent = 'Começar';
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
    viewing();
    state.drumDesk.enter(on);
  } else if (next === 'guitar') {
    openGuitar();
    const stageCanvas = window.__sax?.renderer?.domElement;
    if (stageCanvas) stageCanvas.hidden = true;
    state.guitar.setHands(handsLook());
    state.guitar.setVisible(true);
    guitarViewing();
    state.guitarDesk.enter(on, song().id);
  } else if (on) listen(song().items, { at: on.at, beat: songBeat(), countIn: false });
  settingsFor();
}

const showChosenSong = () => keepInView($('song-scroll'), $('song-list').querySelector('[aria-pressed="true"]'), 30);

export function openSong(id) { setPref('song', id); renderSongs(); setMode('songs'); }

export function renderSongs() {
  const row = (s) => ({
    id: s.id,
    title: s.title,
    about: s.kind === 'sheet' && !s.items.length ? `${s.pages} ${s.pages === 1 ? 'página' : 'páginas'}` : `${s.range} notas`,
    hint: s.kind === 'sheet' ? 'Partitura original' : `${s.by[0].toUpperCase()}${s.by.slice(1)}, ${s.meter}${s.from ? `. Edição: ${s.from}` : ''}`,
  });
  renderInto('song-list', Shelf, {
    apart: true,
    chosen: song().id,
    onPick: openSong,
    groups: [
      { name: 'Para começar', items: SONGS.filter((s) => !s.hard).map(row) },
      { name: 'Mais difíceis', items: SONGS.filter((s) => s.hard).map(row) },
      { name: 'Suas partituras', items: [...local, ...mine.filter((s) => !s.draft)].map(row) },
    ],
  });
  drawShelf();
  const own = mine.includes(base());
  $('song-remove').hidden = !own;
  $('song-add').hidden = !(own && song().sheets && song().kind === 'sheet') || !!song().loose;
  const parts = song().choose || song().sheets || opened.has(song().id) ? song().parts : [];
  $('song-part-remove').hidden = !(own && song().sheets?.length > 1);
  for (const id of ['song-part', 'bar-part']) {
    byId(`${id}-row`).hidden = parts.length < 2;
    byId(`${id}-row`).firstElementChild.textContent = song().levels ? 'Nível' : 'Parte';
    fill(byId(id), parts.map((p) => ({ value: p.id, text: p.name, on: p.id === song().part })));
  }
}
