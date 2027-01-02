// Tela da Bateria: o que tocar (batidas prontas, a bateria das músicas e as da pessoa),
// a pauta por peça e a escrita. O som e o kit 3D ficam em drums.ts.
import { GROOVES, DRUM_BPM, drumNotes } from '../music/grooves.ts';
import { withFootHat } from './drum-motion.ts';
import { STEP, LOUD, PIECES, readBar, writeBar, barsOf, notesOf } from './drum-score.ts';
import { systemMarkup, headMarkup, pieceAt, xOf, timeAt } from './drum-staff.ts';
import { beatsIn } from '../music/writing.ts';
import { pulse, tempoMap, timeline, isDrums } from '../music/arrangement.ts';
import { loadBand, startBand, stopBand, setActive, setMix, isPlaying } from '../audio/band.ts';
import { studio } from '../audio/audio.ts';
import { flushSync } from 'react-dom';
import { drums, useDrums } from './drum-store.ts';
import { drift, hold, holding, rest, watch } from '../ui/drift.ts';

const STORE = 'sax-trainer.drums.v1';
const NAMES = { rock: 'Rock', metal: 'Metal, com dois bumbos', jazz: 'Jazz', pop: 'Pop' };
const near = (a, b) => Math.abs(a - b) < 1e-4;
const { setState: show, getState: now } = useDrums;

// songs(): [{ id, title, meter, changes, items, bpm, tempos, voices, part }]
// footHat(): se o pé esquerdo marca o tempo no chimbal onde ele está livre (drum-motion.ts)
// pickedOf(song, voices): os ids das vozes que acompanham; mixOf(id): o volume de cada uma
export function createDrumDesk({ kit, songs, mixOf, pickedOf, onLink, onOpen = (_: any) => {}, own: ownOn = () => true, footHat = () => 'nao' }) {
  let own = [];
  try { own = JSON.parse(localStorage.getItem(STORE)) ?? []; } catch { /* começa vazio */ }
  const keep = () => { try { localStorage.setItem(STORE, JSON.stringify(own)); return true; } catch { return false; } };

  let chosen = 'groove:rock';
  let shown = null;            // { id, title, meter, bpm, bars, sections, song, mine }
  let held = null;                 // pausada: { at, cursor }, o ponto exato em que ficou
  let cursor = { bar: 0, at: 0 };
  let figure = 0.5;            // passo do cursor e da grade
  let force = 'normal';
  let pen = 'h';               // a última peça usada: decide entre chimbal fechado e aberto
  const per = 2;               // compassos por linha
  let wide = false;            // tocando uma batida pronta: a partitura ocupa a tela
  function expand() {
    wide = !wide;
    flushSync(() => show({ wide }));
    mark(cursor.bar, cursor.at, true);
    if (!playing) hide();
  }
  let playing = null;          // { only: compasso | null, band }
  let frame = 0;
  let copied = null;
  let played = [];             // notas em andamento: [{ t, bar, at }]
  const past = new Map();
  const future = new Map();

  const songOf = (id) => songs().find((s) => s.id === id);
  const drumVoices = (song) => (song?.voices ?? []).filter((v) => isDrums(v.sound) && v.notes.some((n) => n.hit));
  const barsFor = (song, notes) => {
    const written = song.items?.length ? pulse(song).bars : [];
    return barsOf(notes, written.map((b) => b.length), beatsIn(song.meter ?? '4/4'));
  };

  function open(id) {
    const [kind, key, voice] = id.split(':');
    if (kind === 'groove' && GROOVES[key]) {
      const g = GROOVES[key];
      return { id, title: NAMES[key], heavy: key === 'metal' ? 'metal' : key === 'rock', meter: g.meter, bpm: DRUM_BPM[key], sections: g.sections, bars: g.measures.map((m) => readBar(m, g.meter)) };
    }
    if (kind === 'song') {
      const song = songOf(key);
      if (!song) return null;
      const v = drumVoices(song).find((x) => x.id === voice);
      // música sem bateria escrita: a banda toca, e a folha fica em branco para quem quiser escrever
      if (!v && !song.items?.length) return null;
      const sections = Object.entries(song.marks ?? {}).map(([bar, label]) => ({ bar: Number(bar), label }));
      return { id, title: v ? `${song.title}: ${v.name}` : song.title, blank: !v, meter: song.meter ?? '4/4', bpm: song.bpm ?? 100, sections, heavy: v?.sound === 'bateria-metal' ? 'metal' : v?.sound === 'bateria-rock', bars: barsFor(song, v?.notes ?? []), song: key };
    }
    const mine = own.find((o) => o.id === key);
    return mine ? { id, title: mine.title, meter: mine.meter, bpm: mine.bpm, sections: mine.sections ?? [], heavy: mine.heavy, bars: mine.measures.map((m) => readBar(m, mine.meter)), song: mine.song, mine } : null;
  }

  // ---------------------------------------------------------------- estante e cabeça da folha
  function panel() {
    const bars = (n) => `${n} compasso${n === 1 ? '' : 's'}`;
    const { mine } = shown;
    show({
      chosen,
      groups: [
        { name: 'Minhas baterias', items: own.map((o) => ({ id: `mine:${o.id}`, title: o.title, about: `${bars(o.measures.length)}, ${o.meter}` })) },
        { name: 'Das músicas', items: songs().flatMap((s) => drumVoices(s).map((v) => ({ id: `song:${s.id}:${v.id}`, title: s.title, about: drumVoices(s).length > 1 ? v.name : `${s.meter ?? '4/4'}, ${Math.round(s.bpm ?? 100)} bpm` }))) },
        { name: 'Batidas prontas', items: Object.keys(GROOVES).map((k) => ({ id: `groove:${k}`, title: NAMES[k], about: `${bars(GROOVES[k].measures.length)}, ${GROOVES[k].meter}` })) },
      ],
      songs: songs().map((s) => ({ id: s.id, name: s.title })),
      page: {
        title: shown.title,
        by: mine ? (songOf(mine.song) ? `Bateria sua, toca com “${songOf(mine.song).title}”` : 'Bateria sua') : shown.blank ? 'Esta música não tem bateria escrita' : shown.song ? 'Bateria da música' : 'Batida pronta',
        mine: mine ? { meter: mine.meter, song: songOf(mine.song) ? mine.song : '' } : null,
      },
      silent: silent(),
      hint: mine ? 'Clique na pauta: a altura diz a peça. Teclas 0 a 9 escrevem no cursor, as setas andam.'
        : shown.blank ? 'Toque junto nas peças, ou escreva a bateria dela em “Editar uma cópia”.' : 'Toque nas peças para ouvir. Para mudar a batida, edite uma cópia.',
    });
    bandLabel();
  }
  const silent = () => !shown.bars.some((bar) => bar.hits.length);

  const tempoShown = (tempo) => show({ tempo });

  // as peças usadas na folha, e se o bumbo pede dois pés
  function used(doc = shown) {
    const letters = new Set(doc.bars.flatMap((bar) => bar.hits.map((h) => h.piece)));
    let twoFeet = false, from = 0, last = -9, run = 0;
    for (const bar of doc.bars) {
      for (const h of bar.hits.filter((x) => x.piece === 'b').sort((a, b) => a.at - b.at)) {
        if (from + h.at <= last) continue;
        // três seguidos um pé dá conta; quatro ou mais, não
        run = (from + h.at - last) * 60 / doc.bpm < 0.15 ? run + 1 : 0;
        if (run > 2) twoFeet = true;
        last = from + h.at;
      }
      from += bar.beats;
    }
    return { letters, twoFeet };
  }

  function choose(id) {
    stop();
    held = null;
    shown = open(id) ?? open('groove:rock');
    chosen = shown.id;
    onOpen(shown);
    // o kit do automático ganha as peças que esta partitura pede
    kit.setHeavy?.(shown.heavy || false, used());
    cursor = { bar: 0, at: 0 };
    panel();
    pads();
    tempoShown(shown.bpm);
    draw();
    drums.sheet.scrollTop = drums.sheet.scrollLeft = 0;
  }

  // ---------------------------------------------------------------- pauta
  const rowOf = (bar) => drums.score.children[Math.floor(bar / per)];

  function draw() {
    const { sheet } = drums, top = sheet.scrollTop;
    const systems = Array.from({ length: Math.ceil(shown.bars.length / per) }, (_, row) => {
      const drawn = systemMarkup(shown.bars.slice(row * per, (row + 1) * per), { row, per, first: row * per, meter: shown.meter, sections: shown.sections });
      return shown.mine ? drawn.replace('class="system"', 'class="system writable"') : drawn;
    });
    // o marcador vai logo em seguida para dentro do desenho novo
    flushSync(() => show({ systems, canPaste: !!copied, canUndo: !!past.get(chosen)?.length, canRedo: !!future.get(chosen)?.length }));
    sheet.scrollTop = top;
    if (shown.mine || playing) mark(cursor.bar, cursor.at); else hide();
  }

  const hide = () => { for (const rect of drums.score.querySelectorAll('.drum-cursor')) rect.setAttribute('hidden', ''); };

  // Põe o marcador no compasso e tempo dados, e rola até lá.
  function mark(bar, at, follow = false) {
    hide();
    const row = rowOf(bar);
    if (!row || !shown.bars[bar]) return;
    const rect = row.querySelector('.drum-cursor');
    rect.removeAttribute('hidden');
    rect.setAttribute('x', xOf(Math.floor(bar / per), per, bar % per, at, shown.bars[bar].beats) - 10);
    if (!follow) return;
    const { sheet } = drums;
    watch(sheet);
    if (holding(sheet)) return;
    const seen = sheet.getBoundingClientRect(), now = row.getBoundingClientRect();
    if (now.top < seen.top || now.bottom > seen.bottom) { hold(sheet); sheet.scrollTop += now.top - seen.top - 8; }
    // na faixa as linhas ficam lado a lado: acompanha o compasso para o lado
    const spot = rect.getBoundingClientRect();
    if (spot.left < seen.left + 40 || spot.right > seen.right - seen.width * 0.25) { hold(sheet); sheet.scrollLeft += spot.left - seen.left - seen.width * 0.2; } else if (playing && !shown.mine && !wide) drift(sheet, spot.left);
  }

  // O que há debaixo do ponteiro: { bar, at, piece, row }
  function under(event) {
    const svg = event.target.closest('svg.system');
    if (!svg) return null;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const row = Number(svg.dataset.row);
    const found = timeAt(row, per, point.x, (k) => (k >= 0 ? shown.bars[row * per + k]?.beats : null));
    if (!found) return null;
    const bar = row * per + found.k;
    const { beats } = shown.bars[bar];
    const grid = shown.mine ? figure : 0.5;
    const at = Math.max(0, Math.min(Math.round(found.raw / grid), Math.ceil(beats / grid) - 1)) * grid;
    return { bar, at, piece: pieceAt(point.y, pen, kit.letters), row, svg };
  }

  function hover(event) {
    for (const g of drums.score.querySelectorAll('.drum-ghost')) g.innerHTML = '';
    const spot = shown.mine && event && under(event);
    if (!spot) return;
    const x = xOf(spot.row, per, spot.bar % per, spot.at, shown.bars[spot.bar].beats);
    spot.svg.querySelector('.drum-ghost').innerHTML = headMarkup(spot.piece, x);
  }

  // ---------------------------------------------------------------- escrever
  function change(apply) {
    if (!shown.mine) return;
    const mine = shown.mine;
    if (!past.has(chosen)) past.set(chosen, []);
    past.get(chosen).push(JSON.stringify(mine.measures));
    if (past.get(chosen).length > 100) past.get(chosen).shift();
    future.delete(chosen);
    apply(shown.bars);
    mine.measures = shown.bars.map(writeBar);
    saved();
  }

  function saved() {
    const kept = keep();
    panel();
    if (!kept) show({ hint: 'Não coube no navegador: a bateria some ao fechar a página.' });
    draw();
    if (playing) restart(false);
  }

  function step(from, to) {
    const source = from.get(chosen)?.pop();
    if (!source || !shown.mine) return;
    if (!to.has(chosen)) to.set(chosen, []);
    to.get(chosen).push(JSON.stringify(shown.mine.measures));
    shown.mine.measures = JSON.parse(source);
    shown.bars = shown.mine.measures.map((m) => readBar(m, shown.meter));
    cursor.bar = Math.min(cursor.bar, shown.bars.length - 1);
    saved();
  }

  const find = (hits, piece, at) => hits.findIndex((h) => h.piece === piece && near(h.at, at));
  function toggle(piece) {
    pen = piece;
    pads();
    const { bar, at } = cursor;
    let added = false;
    change((bars) => {
      const hits = bars[bar].hits;
      const i = find(hits, piece, at);
      const same = i >= 0 && near(hits[i].loud, LOUD[force]);
      if (i >= 0) hits.splice(i, 1);
      if (same) return;
      // jeitos de tocar o mesmo prato: um tira o outro
      for (const other of ['ahf', 'rkx'].find((g) => g.includes(piece)) ?? '') {
        const j = find(hits, other, at);
        if (j >= 0) hits.splice(j, 1);
      }
      hits.push({ at, piece, loud: LOUD[force] });
      added = true;
    });
    if (added && !playing) kit.hit(piece);
  }

  function move(by) {
    let { bar, at } = cursor;
    at = Math.round((at + by * figure) / STEP) * STEP;
    if (at >= shown.bars[bar].beats - 1e-4) {
      if (bar === shown.bars.length - 1) { if (!shown.mine) return; change((bars) => bars.push({ beats: beatsIn(shown.meter), hits: [] })); }
      bar++; at = 0;
    } else if (at < -1e-4) {
      if (!bar) return;
      bar--; at = shown.bars[bar].beats - figure;
    }
    cursor = { bar, at };
    mark(bar, at, true);
  }

  const bars = {
    add: () => change((list) => { list.splice(cursor.bar + 1, 0, { beats: beatsIn(shown.meter), hits: [] }); cursor = { bar: cursor.bar + 1, at: 0 }; }),
    again: () => change((list) => { list.splice(cursor.bar + 1, 0, structuredClone(list[cursor.bar])); cursor = { bar: cursor.bar + 1, at: 0 }; }),
    clear: () => change((list) => { list[cursor.bar].hits = []; }),
    cut: () => {
      if (shown.bars.length > 1) change((list) => { list.splice(cursor.bar, 1); cursor = { bar: Math.min(cursor.bar, list.length - 1), at: 0 }; });
    },
    copy: () => { copied = structuredClone(shown.bars[cursor.bar]); draw(); },
    paste: () => {
      if (copied) change((list) => { list[cursor.bar].hits = structuredClone(copied.hits.filter((h) => h.at < list[cursor.bar].beats)); });
    },
  };

  function create(title, meter, bpm, measures, sections = [], song = '', heavy = false) {
    const id = `bat-${Date.now().toString(36)}`;
    own.unshift({ id, title, meter, bpm, measures, sections, song, heavy });
    keep();
    choose(`mine:${id}`);
    if (song) onLink(id, song);
  }

  // ---------------------------------------------------------------- tocar
  const bpmNow = () => Math.round(Math.min(220, Math.max(40, now().tempo)));       // o que cabe no controle

  function sequence(only, doc = shown) {
    const song = songOf(doc.song);
    const warp = song ? tempoMap(song) : (at) => at;
    const list = only == null ? doc.bars : [doc.bars[only]];
    const [top, bottom] = doc.meter.split('/').map(Number);
    const foot = bottom === 8 && top % 3 === 0 && top > 3 ? 1.5 : 4 / bottom;      // o tempo que o pé marca
    const { total } = notesOf(list);
    const notes = [];
    let from = 0;
    played = [];
    list.forEach((bar, k) => {
      const n = only ?? k;
      for (let at = 0; at < bar.beats - 1e-4; at += STEP) played.push({ t: warp(from + at), bar: n, at });
      notes.push(...withFootHat(notesOf([bar]).notes, footHat(), bar.beats, bar.beats, foot).map((h) => ({ ...h, start: from + h.start })));
      from += bar.beats;
    });
    return { notes: drumNotes(notes.map((n) => ({ ...n, start: warp(n.start) }))), total: warp(total), warp };
  }

  // O que o vídeo precisa de uma bateria (a da mesa, se não disser qual), com o kit que ela pede; null: não há o que tocar.
  // time(compasso, tempo): em que tempo da música isso soa.
  function filmed(id = chosen) {
    const doc = open(id);
    if (!doc?.bars.some((bar) => bar.hits.length)) return null;
    kit.setHeavy?.(doc.heavy || false, used(doc));
    const song = songOf(doc.song);
    // uma batida é curta: volta até dar um vídeo; a bateria escrita à parte vai até o fim da música
    const bars = Array.from({ length: song ? 1 : Math.ceil(16 / doc.bars.length) }, () => doc.bars).flat();
    if (song?.items?.length) for (const b of pulse(song).bars.slice(bars.length)) bars.push({ beats: b.length, hits: [] });
    const { notes, total, warp } = sequence(null, { ...doc, bars });
    let from = 0;
    const starts = bars.map((bar) => { from += bar.beats; return from - bar.beats; });
    return { title: doc.title, meter: doc.meter, sections: doc.sections ?? [], bars, notes, total, song: song?.id ?? null, voice: doc.mine ? `bat:${doc.mine.id}` : id.split(':').slice(2).join(':'), bpm: id === chosen && shown ? bpmNow() : doc.bpm, time: (bar, at) => warp(starts[bar] + at) };
  }

  function companions(song, warp = (at) => at) {
    let voices = (song.voices ?? []).filter((v) => !isDrums(v.sound) && !v.id.startsWith('bat:'));
    if (!voices.length && song.items?.length) voices = [{ id: 'melodia', name: 'Melodia', group: 'Sax', sound: 'sax', notes: timeline(song.items) }];
    return voices.map((v) => ({ ...v, notes: v.notes.map((n) => ({ ...n, start: warp(n.start), beats: warp(n.start + (n.beats ?? 0)) - warp(n.start) })) }));
  }

  // at(t): a música já vem tocando noutra tela; em que tempo dela está a hora t do áudio
  async function play({ only = null, from = null, at = null, incoming = null } = {}) {
    stop();
    const heldFrom = only == null ? heldAt() : null;
    held = null;
    const token = playing = { only, band: !!at, incoming, warp: null };       // vindo de outra tela, a banda de lá ainda toca
    buttons();
    const song = only == null ? songOf(shown.song) : null;
    const { notes, total, warp } = sequence(only);
    token.warp = warp;
    const voices = song ? companions(song, warp) : [];
    const picked = song ? pickedOf(song, voices) : [];
    if (!picked.length) voices.length = 0;
    const [ready] = await Promise.all([kit.ready(), loadBand(voices.filter((v) => picked.includes(v.id)).map((v) => v.sound)).catch(() => { voices.length = 0; })]);
    if (playing !== token) return;
    if (!ready) { stop(); show({ hint: 'O som da bateria não carregou. Recarregue a página.' }); return; }
    const { ctx } = studio();
    const when = ctx.currentTime + (at ? 0.12 : 0.2);
    const start = at ? Math.max(0, at(when)) : from ?? heldFrom ?? (only == null ? warp(shown.bars.slice(0, cursor.bar).reduce((sum, b) => sum + b.beats, 0)) : 0);
    token.band = voices.length > 0;
    if (at && !token.band) stopBand(when);
    kit.playPattern({ name: chosen, notes, total, bpm: bpmNow(), when, from: start, once: !!song, onEnd: () => stop() });
    if (token.band) {
      setMix(mixOf(song.id));
      setActive(picked);
      startBand(voices, { from: start, beat: 60 / bpmNow(), when, key: (song.key ?? 0) - 3, resume: at != null || from != null || heldFrom != null });
    }
    follow();
  }

  // mudou o andamento ou as notas com a música andando
  function restart(tempo) {
    const at = kit.position();
    if (playing.band) { play({ from: at ?? 0 }); return; }
    if (tempo) kit.setTempo(bpmNow());
    else kit.update(sequence(playing.only));
  }

  // ---------------------------------------------------------------- os outros instrumentos
  const voiceId = () => (shown.mine ? `bat:${shown.mine.id}` : shown.blank ? null : chosen.split(':').slice(2).join(':'));
  // As vozes que podem acompanhar esta bateria, para o quadro "Ouvir junto".
  function band() {
    const song = songOf(shown?.song);
    if (!song) return null;
    const voices = companions(song);
    return { song: song.id, voices, picked: pickedOf(song, voices), mixes: [], mine: ownOn() ? voiceId() : null };
  }
  function bandLabel() {
    const company = band();
    show({ band: company?.voices.length ? { picked: company.picked.length, total: company.voices.length } : null });
  }
  // Mudou quem acompanha: vale na hora, sem parar a música.
  async function bandChanged() {
    bandLabel();
    const now = band();
    if (!playing || playing.only != null || !now) return;
    if (!isPlaying()) { reband(); return; }
    setActive(now.picked);
    await loadBand(now.voices.filter((v) => now.picked.includes(v.id)).map((v) => v.sound)).catch(() => {});
  }

  // Outra banda por baixo da mesma batida, que não para.
  async function reband() {
    const token = playing, song = songOf(shown.song), voices = companions(song, token.warp), picked = pickedOf(song, voices);
    await loadBand(voices.filter((v) => picked.includes(v.id)).map((v) => v.sound)).catch(() => {});
    if (playing !== token || kit.position() == null) return;
    const { ctx } = studio(), when = ctx.currentTime + 0.12;
    token.band = true;
    setMix(mixOf(song.id));
    setActive(picked);
    startBand(voices, { from: kit.timeAt(when), beat: 60 / bpmNow(), when, key: (song.key ?? 0) - 3, resume: true });
  }
  // Mudou a versão do sax.
  function versionChanged() { bandLabel(); if (playing?.warp && playing.only == null && kit.position() != null) reband(); }

  // A música da folha e o ponto em que se está; null: nenhuma.
  function place() {
    if (!songOf(shown?.song)) return null;
    let spot = playing && playing.only == null ? kit.position() : null;
    spot ??= heldAt();
    if (spot == null) { sequence(null); spot = played.findLast((p) => p.bar < cursor.bar || (p.bar === cursor.bar && p.at <= cursor.at + 1e-4))?.t ?? 0; }
    return { song: shown.song, spot, bpm: bpmNow() };
  }
  // Trocando de tela com a música tocando, ou ainda para entrar: { at(t), bpm, heard }, e quem recebe é que a encerra.
  function handOver() {
    const live = kit.position() != null;
    if (!playing || playing.only != null || !songOf(shown.song) || (!live && !playing.incoming)) return null;
    const { incoming } = playing, { picked, mine } = band(), bpm = bpmNow();
    playing = null;
    cancelAnimationFrame(frame);
    buttons();
    return { at: live ? kit.timeAt : incoming.at, bpm, heard: [...picked, ...mine ? [mine] : []] };
  }
  // a bateria desta música: a que já estava na tela, ou a primeira dela
  function drumsOf(id) {
    const now = open(chosen);
    if (now?.song === id) return chosen;
    const song = songOf(id);
    const mine = song && !drumVoices(song).length && own.find((o) => o.song === id);
    return mine ? `mine:${mine.id}` : `song:${id}:${song ? drumVoices(song)[0]?.id ?? '' : ''}`;
  }

  function follow() {
    cancelAnimationFrame(frame);
    const tick = () => {
      if (!playing) return;
      const at = kit.position();
      if (at != null) {
        const now = played.findLast((p) => p.t <= at + 1e-4);
        if (now) mark(now.bar, now.at, true);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    if (!playing) return;
    const { band } = playing;
    playing = null;
    cancelAnimationFrame(frame);
    kit.stopPattern();
    rest(drums.sheet);
    if (band) stopBand();
    buttons();
    if (shown) mark(cursor.bar, cursor.at);
  }

  function buttons() {
    show({ playing: !playing ? null : playing.only == null ? 'all' : 'bar' });
  }

  // ---------------------------------------------------------------- ligações
  function pads() {
    const written = shown ? used().letters : new Set();
    show({ pen: shown?.mine ? pen : null, pads: [...PIECES].reverse().map((p) => p.piece).filter((piece) => kit.letters.has(piece) || written.has(piece)) });
  }
  const press = (p) => (shown.mine ? toggle(p.piece) : kit.hit(p.piece));

  const heldAt = () => (held?.cursor === cursor && held.id === chosen ? held.at : null);
  // pausa: a marca fica na batida em que parou. Escrevendo a sua, o cursor é o da escrita e não sai do lugar.
  function holdHere() {
    const at = kit.position(), spot = at == null || shown.mine ? null : played.findLast((p) => p.t <= at + 1e-4);
    if (spot) { cursor = { bar: spot.bar, at: Math.floor(spot.at / figure + 1e-6) * figure }; held = { at, cursor, id: chosen }; }
    stop();
  }
  const flip = () => (playing && playing.only == null ? holdHere() : play());
  Object.assign(drums.act, {
    choose,
    fresh: () => create(`Minha bateria ${own.length + 1}`, '4/4', 100, Array(4).fill('rw')),
    copy: () => create(`${shown.title} (cópia)`, shown.meter, shown.bpm, shown.bars.map(writeBar), shown.sections, shown.mine ? '' : shown.song, shown.heavy),
    remove() {
      if (!confirm(`Apagar “${shown.mine.title}”?`)) return;
      own = own.filter((o) => o !== shown.mine);
      keep();
      choose('groove:rock');
    },
    rename(title) { if (!shown.mine) return; shown.mine.title = shown.title = title.trim() || shown.mine.title; keep(); panel(); },
    meter(meter) {
      if (!silent() && !confirm('Mudar o compasso pode cortar o fim de cada um. Continuar?')) return;
      stop();
      const beats = beatsIn(meter);
      shown.mine.meter = shown.meter = meter;
      change((list) => { for (const bar of list) Object.assign(bar, { beats, hits: bar.hits.filter((h) => h.at < beats) }); });
      past.delete(chosen);             // o desfazer guardado é do compasso antigo
      cursor = { bar: 0, at: 0 };
      panel();
      draw();
    },
    link(song) { shown.mine.song = shown.song = song; keep(); panel(); onLink(shown.mine.id, song); },
    undo: () => step(past, future),
    redo: () => step(future, past),
    bar: (what) => bars[what](),
    expand,
    toggle: flip,
    loop: () => (playing?.only != null ? stop() : play({ only: cursor.bar })),
    tempo(bpm) { tempoShown(bpm); if (shown.mine) { shown.mine.bpm = shown.bpm = bpm; keep(); } },
    tempoSet() { if (playing) restart(true); },
    figure(id) { figure = id; cursor.at = Math.floor(cursor.at / figure) * figure; show({ figure }); draw(); },
    force(id) { force = id; show({ force }); draw(); },
    press: (piece) => press(PIECES.find((p) => p.piece === piece)),
    // clique na pauta: leva o cursor; editando, também põe ou tira o toque
    touch(event) {
      const spot = under(event);
      if (!spot) return;
      cursor = { bar: spot.bar, at: spot.at };
      mark(spot.bar, spot.at);
      if (shown.mine) { toggle(spot.piece); hover(event); }
      else if (playing && playing.only == null) play();
    },
    hover,
  });

  // true: a tecla era da bateria
  function key(event) {
    const control = event.ctrlKey || event.metaKey;
    const code = event.code;
    if (control) {
      const run = { KeyZ: () => step(past, future), KeyY: () => step(future, past), KeyC: bars.copy, KeyV: bars.paste, KeyD: bars.again }[code];
      if (!shown.mine || !run) return false;
      run();
      return true;
    }
    if (event.altKey) return false;
    if (code === 'KeyP' && !shown.mine) { if (!event.repeat) expand(); return true; }
    const digit = /^(?:Digit|Numpad)([0-9])$/.exec(code)?.[1];
    if (digit) { if (!event.repeat) press(PIECES.find((p) => p.key === Number(digit))); return true; }
    if (code === 'Space') { if (!event.repeat) flip(); return true; }
    if (code === 'ArrowRight' || code === 'ArrowLeft') { move(code === 'ArrowRight' ? 1 : -1); return true; }
    if ((code === 'Delete' || code === 'Backspace') && shown.mine) {
      change((list) => { list[cursor.bar].hits = list[cursor.bar].hits.filter((h) => !near(h.at, cursor.at)); });
      return true;
    }
    return false;
  }

  return {
    key,
    // on: a música da outra tela, { song, spot, bpm } e, tocando, at(t)
    enter(on = null) {
      // a mesma música em todas as telas, tocando ou parada (sem bateria escrita, a folha dela fica em branco)
      choose(on ? drumsOf(on.song) : chosen ?? 'groove:rock');
      if (!on || !shown || shown.song !== on.song) { if (on?.at) stopBand(); return; }
      tempoShown(on.bpm);
      if (on.at) { play({ at: on.at, incoming: on }); return; }
      const { total } = sequence(null);
      const spot = Math.max(0, Math.min(on.spot, total));
      const stop = played.findLast((p) => p.t <= spot + 1e-3);
      cursor = stop ? { bar: stop.bar, at: Math.floor(stop.at / figure + 1e-6) * figure } : { bar: 0, at: 0 };
      mark(cursor.bar, cursor.at, true);
      if (stop || shown.bars.length) held = { at: spot, cursor, id: chosen };
    },
    place, versionChanged,
    handOver,
    filmed,
    get chosen() { return chosen; },
    band,
    bandChanged,
    // o kit em cena mudou: outros botões; mudou o jeito do pé: outras notas
    pads,
    again() { if (playing) restart(false); },
    stop,
    tempo: tempoShown,
    leave() {
      stop();
    },
    // as músicas da pasta chegam depois: refaz a lista
    refresh() { if (shown) panel(); },
    // baterias escritas pela pessoa que tocam com esta música, como vozes do "Ouvir junto"
    voicesFor(songId) {
      return own.filter((o) => o.song === songId).map((o) => ({
        id: `bat:${o.id}`, name: o.title, group: 'Base', sound: 'bateria',
        notes: notesOf(o.measures.map((m) => readBar(m, o.meter))).notes,
      }));
    },
  };
}
