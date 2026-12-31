// Tela da Bateria: o que tocar (batidas prontas, a bateria das músicas e as da pessoa),
// a pauta por peça e a escrita. O som e o kit 3D ficam em drums.js.
import { GROOVES, DRUM_BPM, drumNotes } from '../music/grooves.ts';
import { withFootHat } from './drum-motion.ts';
import { STEP, LOUD, PIECES, readBar, writeBar, barsOf, notesOf } from './drum-score.ts';
import { systemMarkup, headMarkup, pieceAt, xOf, timeAt } from './drum-staff.ts';
import { beatsIn } from '../music/writing.ts';
import { pulse, tempoMap, timeline, isDrums } from '../music/arrangement.ts';
import { loadBand, startBand, stopBand, setActive, setMix, isPlaying } from '../audio/band.ts';
import { studio } from '../audio/audio.ts';
import { $, byId } from '../core/dom.ts';

const STORE = 'sax-trainer.drums.v1';
const NAMES = { rock: 'Rock', metal: 'Metal, com dois bumbos', jazz: 'Jazz', pop: 'Pop' };
const near = (a, b) => Math.abs(a - b) < 1e-4;
const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// songs(): [{ id, title, meter, changes, items, bpm, tempos, voices, part }]
// footHat(): se o pé esquerdo marca o tempo no chimbal onde ele está livre (drum-motion.js)
// pickedOf(song, voices): os ids das vozes que acompanham; mixOf(id): o volume de cada uma
export function createDrumDesk({ kit, songs, mixOf, pickedOf, onLink, footHat = () => 'nao' }) {
  let own = [];
  try { own = JSON.parse(localStorage.getItem(STORE)) ?? []; } catch { /* começa vazio */ }
  const keep = () => { try { localStorage.setItem(STORE, JSON.stringify(own)); return true; } catch { return false; } };

  let chosen = 'groove:rock';
  let shown = null;            // { id, title, meter, bpm, bars, sections, song, mine }
  let cursor = { bar: 0, at: 0 };
  let figure = 0.5;            // passo do cursor e da grade
  let force = 'normal';
  let pen = 'h';               // a última peça usada: decide entre chimbal fechado e aberto
  const per = 2;               // compassos por linha
  let wide = false;            // tocando uma batida pronta: a partitura ocupa a tela
  // como no sax: quem só toca vê o kit grande e a pauta numa faixa embaixo; quem escreve, a mesa
  function view() {
    const app = document.getElementById('app');
    const playingOnly = !!shown && !shown.mine;
    app.classList.toggle('drum-view', playingOnly && !wide);
    app.classList.toggle('drum-wide', playingOnly && wide);
    $('drum-expand').hidden = !playingOnly;
    $('drum-expand').textContent = wide ? 'Recolher partitura' : 'Expandir partitura';
  }
  function expand() {
    wide = !wide;
    view();
    mark(cursor.bar, cursor.at, true);
    if (!playing) for (const rect of $('drum-sheet-score').querySelectorAll('.drum-cursor')) rect.setAttribute('hidden', '');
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
  function shelf() {
    const group = (label, rows) => (rows.length ? [Object.assign(document.createElement('h2'), { textContent: label }), ...rows.map(([id, title, about]) => {
      const button = document.createElement('button');
      const small = document.createElement('small');
      small.textContent = about;
      button.append(title, small);
      button.setAttribute('aria-pressed', String(id === chosen));
      button.addEventListener('click', () => choose(id));
      return button;
    })] : []);
    const bars = (n) => `${n} compasso${n === 1 ? '' : 's'}`;
    $('drum-list').replaceChildren(
      ...group('Minhas baterias', own.map((o) => [`mine:${o.id}`, o.title, `${bars(o.measures.length)}, ${o.meter}`])),
      ...group('Das músicas', songs().flatMap((s) => drumVoices(s).map((v) => [`song:${s.id}:${v.id}`, s.title, drumVoices(s).length > 1 ? v.name : `${s.meter ?? '4/4'}, ${Math.round(s.bpm ?? 100)} bpm`]))),
      ...group('Batidas prontas', Object.keys(GROOVES).map((k) => [`groove:${k}`, NAMES[k], `${bars(GROOVES[k].measures.length)}, ${GROOVES[k].meter}`])),
    );
  }

  function panel() {
    shelf();
    const mine = shown.mine;
    view();
    $('drum-about').hidden = !mine;
    for (const id of ['drum-tools', 'drum-tray']) byId(id).classList.toggle('fixed', !mine);
    $('drums-copy').textContent = mine ? 'Duplicar' : 'Editar uma cópia';
    bandLabel();
    $('drums-name').value = shown.title;
    $('drums-name').readOnly = !mine;
    $('drums-by').textContent = mine ? (songOf(mine.song) ? `Bateria sua, toca com “${songOf(mine.song).title}”` : 'Bateria sua') : shown.blank ? 'Esta música não tem bateria escrita' : shown.song ? 'Bateria da música' : 'Batida pronta';
    if (mine) {
      $('drums-meter').value = mine.meter;
      $('drums-song').replaceChildren(new Option('Nenhuma música', ''), ...songs().map((s) => new Option(s.title, s.id)));
      $('drums-song').value = songOf(mine.song) ? mine.song : '';
    }
    $('drums-video').disabled = !shown.bars.some((bar) => bar.hits.length);
    $('drums-hint').textContent = mine
      ? 'Clique na pauta: a altura diz a peça. Teclas 0 a 9 escrevem no cursor, as setas andam.'
      : shown.blank ? 'Toque junto nas peças, ou escreva a bateria dela em “Editar uma cópia”.' : 'Toque nas peças para ouvir. Para mudar a batida, edite uma cópia.';
  }

  function tempoShown(bpm) {
    $('drums-tempo').value = bpm;
    $('drums-bpm').textContent = String(Math.round(bpm));
    $('drums-mark').textContent = `♩ = ${Math.round(bpm)}`;
  }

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
    shown = open(id) ?? open('groove:rock');
    chosen = shown.id;
    // o kit do automático ganha as peças que esta partitura pede
    kit.setHeavy?.(shown.heavy || false, used());
    cursor = { bar: 0, at: 0 };
    panel();
    pads();
    tempoShown(shown.bpm);
    draw();
    $('drum-sheet').scrollTop = 0;
    $('drum-sheet').scrollLeft = 0;
  }

  // ---------------------------------------------------------------- pauta
  const rowOf = (bar) => $('drum-sheet-score').children[Math.floor(bar / per)];

  function draw() {
    const sheet = $('drum-sheet');
    const top = sheet.scrollTop;
    $('drum-sheet-score').innerHTML = Array.from({ length: Math.ceil(shown.bars.length / per) }, (_, row) =>
      systemMarkup(shown.bars.slice(row * per, (row + 1) * per), { row, per, first: row * per, meter: shown.meter, sections: shown.sections })).join('');
    if (shown.mine) for (const svg of $('drum-sheet-score').children) svg.classList.add('writable');
    sheet.scrollTop = top;
    if (shown.mine || playing) mark(cursor.bar, cursor.at);
    $('drum-paste').disabled = !copied;
    $('drum-undo').disabled = !past.get(chosen)?.length;
    $('drum-redo').disabled = !future.get(chosen)?.length;
  }

  // Põe o marcador no compasso e tempo dados, e rola até lá.
  function mark(bar, at, follow = false) {
    for (const rect of $('drum-sheet-score').querySelectorAll('.drum-cursor')) rect.setAttribute('hidden', '');
    const row = rowOf(bar);
    if (!row || !shown.bars[bar]) return;
    const rect = row.querySelector('.drum-cursor');
    rect.removeAttribute('hidden');
    rect.setAttribute('x', xOf(Math.floor(bar / per), per, bar % per, at, shown.bars[bar].beats) - 10);
    if (!follow) return;
    const sheet = $('drum-sheet');
    const seen = sheet.getBoundingClientRect(), now = row.getBoundingClientRect();
    if (now.top < seen.top || now.bottom > seen.bottom) sheet.scrollTop += now.top - seen.top - 8;
    // na faixa as linhas ficam lado a lado: acompanha o compasso para o lado
    const spot = rect.getBoundingClientRect();
    if (spot.left < seen.left + 40 || spot.right > seen.right - seen.width * 0.25) sheet.scrollLeft += spot.left - seen.left - seen.width * 0.2;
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
    for (const g of $('drum-sheet-score').querySelectorAll('.drum-ghost')) g.innerHTML = '';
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
    $('drums-video').disabled = !shown.bars.some((bar) => bar.hits.length);
    if (!keep()) $('drums-hint').textContent = 'Não coube no navegador: a bateria some ao fechar a página.';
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
    for (const b of $('drums-pads').children) b.setAttribute('aria-pressed', String(b.dataset.piece === piece));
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
  const bpmNow = () => Number($('drums-tempo').value);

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
  async function play({ only = null, from = null, at = null } = {}) {
    stop();
    const token = playing = { only, band: !!at };       // vindo de outra tela, a banda de lá ainda toca
    buttons();
    const song = only == null ? songOf(shown.song) : null;
    const { notes, total, warp } = sequence(only);
    const voices = song ? companions(song, warp) : [];
    const picked = song ? pickedOf(song, voices) : [];
    if (!picked.length) voices.length = 0;
    const [ready] = await Promise.all([kit.ready(), loadBand(voices.filter((v) => picked.includes(v.id)).map((v) => v.sound)).catch(() => { voices.length = 0; })]);
    if (playing !== token) return;
    if (!ready) { stop(); $('drums-hint').textContent = 'O som da bateria não carregou. Recarregue a página.'; return; }
    const { ctx } = studio();
    const when = ctx.currentTime + (at ? 0.12 : 0.2);
    const start = at ? Math.max(0, at(when)) : from ?? (only == null ? warp(shown.bars.slice(0, cursor.bar).reduce((sum, b) => sum + b.beats, 0)) : 0);
    token.band = voices.length > 0;
    if (at && !token.band) stopBand(when);
    kit.playPattern({ name: chosen, notes, total, bpm: bpmNow(), when, from: start, once: !!song, onEnd: () => stop() });
    if (token.band) {
      setMix(mixOf(song.id));
      setActive(picked);
      startBand(voices, { from: start, beat: 60 / bpmNow(), when, key: (song.key ?? 0) - 3, resume: at != null || from != null });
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
  // As vozes que podem acompanhar esta bateria, para o quadro "Ouvir junto".
  function band() {
    const song = songOf(shown?.song);
    if (!song) return null;
    const voices = companions(song);
    return { song: song.id, voices, picked: pickedOf(song, voices), mixes: [] };
  }
  function bandLabel() {
    const now = band();
    $('drums-mix').hidden = !now?.voices.length;
    if (now) $('drums-mix').textContent = `Ouvir junto (${now.picked.length} de ${now.voices.length})`;
    $('drums-mix').classList.toggle('has-band', !!now?.picked.length);
  }
  // Mudou quem acompanha: vale na hora, sem parar a música.
  async function bandChanged() {
    bandLabel();
    const now = band();
    if (!playing || playing.only != null || !now) return;
    if (!isPlaying()) { play({ from: kit.position() ?? 0 }); return; }
    setActive(now.picked);
    await loadBand(now.voices.filter((v) => now.picked.includes(v.id)).map((v) => v.sound)).catch(() => {});
  }

  // Trocando de tela com a música tocando: { song, at(t), bpm }, e quem recebe é que a encerra.
  function handOver() {
    if (!playing || playing.only != null || !songOf(shown.song) || kit.position() == null) return null;
    const { song } = shown, bpm = bpmNow(), drums = shown.mine ? `bat:${shown.mine.id}` : chosen.split(':').slice(2).join(':');
    playing = null;
    cancelAnimationFrame(frame);
    buttons();
    return { song, at: kit.timeAt, bpm, drums };
  }
  // a bateria desta música: a que já estava na tela, ou a primeira dela
  function drumsOf(id) {
    const now = open(chosen);
    if (now?.song === id) return chosen;
    const song = songOf(id);
    return `song:${id}:${song ? drumVoices(song)[0]?.id ?? '' : ''}`;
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
    if (band) stopBand();
    buttons();
    if (shown) mark(cursor.bar, cursor.at);
  }

  function buttons() {
    $('drums-play').textContent = playing && playing.only == null ? 'Parar' : 'Tocar';
    $('drum-loop').setAttribute('aria-pressed', String(playing?.only != null));
  }

  // ---------------------------------------------------------------- ligações
  // o desenho de cada peça, para os botões de madrepérola
  const ICONS = {
    p: '<path d="M4 9l22 4M15 11v15" fill="none" stroke-width="2.4"/><path d="M9 26h12" stroke-width="2"/>',
    r: '<ellipse cx="15" cy="11" rx="12" ry="4" fill="none" stroke-width="2.2"/><circle cx="15" cy="10" r="2"/><path d="M15 15v11M9 26h12" stroke-width="2"/>',
    a: '<path d="M4 9q11-6 22 0M4 16q11 6 22 0M15 19v8M9 27h12" fill="none" stroke-width="2.2"/>',
    h: '<path d="M4 13q11-6 22 0q-11 6-22 0zM15 17v10M9 27h12" fill="none" stroke-width="2.2"/>',
    s: '<ellipse cx="15" cy="12" rx="7" ry="2.6" fill="none" stroke-width="2"/><path d="M15 15v11M10 26h10M15 3v4M6 5l3 3M24 5l-3 3" stroke-width="2"/>',
    m: '<ellipse cx="15" cy="8" rx="11" ry="4" fill="none" stroke-width="2"/><path d="M4 8v13q11 7 22 0V8" fill="none" stroke-width="2"/>',
    k: '<path d="M4 20q11-8 22 0M10 15q5-9 10 0M15 19v9" fill="none" stroke-width="2"/><circle cx="15" cy="5" r="3"/>',
    x: '<path d="M3 17q12-10 24 0M15 14v14M5 4l4 5M25 4l-4 5M15 2v6" fill="none" stroke-width="2.4"/>',
    t: '<ellipse cx="15" cy="10" rx="9" ry="3.5" fill="none" stroke-width="2"/><path d="M6 10v9q9 6 18 0v-9" fill="none" stroke-width="2"/>',
    c: '<ellipse cx="15" cy="13" rx="12" ry="4" fill="none" stroke-width="2"/><path d="M3 13v6q12 8 24 0v-6M9 16v7M21 16v7" fill="none" stroke-width="2"/>',
    g: '<ellipse cx="15" cy="7" rx="9" ry="3" fill="none" stroke-width="2"/><path d="M6 7v15q9 5 18 0V7M8 22l-2 6M22 22l2 6" fill="none" stroke-width="2"/>',
    f: '<path d="M4 9q11-6 22 0q-11 6-22 0zM15 13v7M6 28l15-7 3 3-15 5z" fill="none" stroke-width="2.2"/>',
    y: '<path d="M4 8l5 5h12l5-5M15 13v13M9 26h12" fill="none" stroke-width="2.4"/>',
    l: '<path d="M4 13l22-4M15 11v15" fill="none" stroke-width="2.4"/><path d="M9 26h12" stroke-width="2"/>',
    j: '<ellipse cx="15" cy="11" rx="7" ry="2.8" fill="none" stroke-width="2"/><path d="M8 11v8q7 5 14 0v-8" fill="none" stroke-width="2"/>',
    e: '<ellipse cx="15" cy="7" rx="12" ry="4.2" fill="none" stroke-width="2"/><path d="M3 7v16q12 7 24 0V7" fill="none" stroke-width="2"/>',
    v: '<ellipse cx="15" cy="7" rx="11" ry="3.6" fill="none" stroke-width="2"/><path d="M4 7v15q11 6 22 0V7M6 23l-2 5M24 23l2 5" fill="none" stroke-width="2"/>',
    b: '<circle cx="15" cy="15" r="11.5" fill="none" stroke-width="2.4"/><circle cx="15" cy="15" r="4"/>',
  };
  function pads() {
    const written = shown ? used().letters : new Set();
    $('drums-pads').replaceChildren(...[...PIECES].reverse().filter((p) => kit.letters.has(p.piece) || written.has(p.piece)).map((p) => {
      const button = document.createElement('button');
      button.dataset.piece = p.piece;
      button.setAttribute('aria-pressed', String(!!shown?.mine && p.piece === pen));
      button.innerHTML = `<i><svg viewBox="0 0 30 30" aria-hidden="true">${ICONS[p.piece]}</svg></i>${p.short ?? p.label}`;
      button.title = p.key ? `${p.label} (tecla ${p.key})` : p.label;
      button.addEventListener('click', () => { press(p); button.blur(); });
      return button;
    }));
  }
  const press = (p) => (shown.mine ? toggle(p.piece) : kit.hit(p.piece));

  $('drum-expand').addEventListener('click', expand);
  $('drums-play').addEventListener('click', () => (playing && playing.only == null ? stop() : play()));
  $('drums-tempo').addEventListener('input', () => {
    const bpm = bpmNow();
    tempoShown(bpm);
    if (shown.mine) { shown.mine.bpm = shown.bpm = bpm; keep(); }
  });
  $('drums-tempo').addEventListener('change', () => { if (playing) restart(true); });
  $('drums-new').addEventListener('click', () => create(`Minha bateria ${own.length + 1}`, '4/4', 100, Array(4).fill('rw')));
  $('drums-copy').addEventListener('click', () => create(`${shown.title} (cópia)`, shown.meter, shown.bpm, shown.bars.map(writeBar), shown.sections, shown.mine ? '' : shown.song, shown.heavy));
  $('drums-delete').addEventListener('click', () => {
    if (!confirm(`Apagar “${shown.mine.title}”?`)) return;
    own = own.filter((o) => o !== shown.mine);
    keep();
    choose('groove:rock');
  });
  $('drums-name').addEventListener('change', ({ target }) => {
    shown.mine.title = shown.title = (target as HTMLInputElement).value.trim() || shown.mine.title;
    keep();
    panel();
  });
  $('drums-meter').addEventListener('change', ({ target }) => {
    const empty = shown.bars.every((b) => !b.hits.length);
    if (!empty && !confirm('Mudar o compasso pode cortar o fim de cada um. Continuar?')) { (target as HTMLInputElement).value = shown.meter; return; }
    stop();
    const beats = beatsIn((target as HTMLInputElement).value);
    shown.mine.meter = shown.meter = (target as HTMLInputElement).value;
    change((list) => { for (const bar of list) Object.assign(bar, { beats, hits: bar.hits.filter((h) => h.at < beats) }); });
    past.delete(chosen);             // o desfazer guardado é do compasso antigo
    cursor = { bar: 0, at: 0 };
    draw();
  });
  $('drums-song').addEventListener('change', ({ target }) => {
    shown.mine.song = shown.song = (target as HTMLInputElement).value;
    keep();
    panel();
    onLink(shown.mine.id, (target as HTMLInputElement).value);
  });
  for (const [id, set] of [['drum-figure', (v) => { figure = Number(v); cursor.at = Math.floor(cursor.at / figure) * figure; }], ['drum-force', (v) => { force = v; }]]) {
    byId(id).addEventListener('click', ({ target }) => {
      const button = (target as HTMLElement).closest('button');
      if (!button) return;
      set(button.dataset.value);
      for (const b of byId(id).querySelectorAll('button')) b.setAttribute('aria-pressed', String(b === button));
      draw();
    });
  }
  $('drum-undo').addEventListener('click', () => step(past, future));
  $('drum-redo').addEventListener('click', () => step(future, past));
  for (const [name, run] of Object.entries(bars)) byId(`drum-${name}`).addEventListener('click', run);
  $('drum-loop').addEventListener('click', () => (playing?.only != null ? stop() : play({ only: cursor.bar })));

  // clique na pauta: leva o cursor; editando, também põe ou tira o toque
  $('drum-sheet-score').addEventListener('click', (event) => {
    const spot = under(event);
    if (!spot) return;
    cursor = { bar: spot.bar, at: spot.at };
    mark(spot.bar, spot.at);
    if (shown.mine) { toggle(spot.piece); hover(event); }
    else if (playing && playing.only == null) play();
  });
  $('drum-sheet-score').addEventListener('pointermove', hover);
  $('drum-sheet-score').addEventListener('pointerleave', () => hover(null));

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
    if (code === 'Space') { if (!event.repeat) $('drums-play').click(); return true; }
    if (code === 'ArrowRight' || code === 'ArrowLeft') { move(code === 'ArrowRight' ? 1 : -1); return true; }
    if ((code === 'Delete' || code === 'Backspace') && shown.mine) {
      change((list) => { list[cursor.bar].hits = list[cursor.bar].hits.filter((h) => !near(h.at, cursor.at)); });
      return true;
    }
    return false;
  }

  // as figuras
  {
    const note = (flags) => `<svg viewBox="0 0 18 30" aria-hidden="true"><ellipse cx="7" cy="24" rx="5" ry="3.6" transform="rotate(-20 7 24)"/><path d="M11.6 22.5V3" fill="none" stroke-width="1.6"/>${Array.from({ length: flags }, (_, i) => `<path d="M11.6 ${3 + i * 5}c1 4 5 4 4.6 9" fill="none" stroke-width="1.8"/>`).join('')}</svg>`;
    $('drum-figure').replaceChildren(...[[1, 0, 'Semínima'], [0.5, 1, 'Colcheia'], [0.25, 2, 'Semicolcheia']].map(([value, flags, label]) => {
      const button = document.createElement('button');
      button.dataset.value = value;
      button.title = label;
      button.setAttribute('aria-label', label);
      button.setAttribute('aria-pressed', String(value === figure));
      button.innerHTML = note(flags);
      return button;
    }));
  }

  return {
    key,
    // on: a música que vinha tocando no sax, { song, at(t), bpm }
    enter(on = null) {
      choose(on ? drumsOf(on.song) : chosen);
      if (!on) return;
      tempoShown(on.bpm);
      play({ at: on.at });
    },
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
      document.getElementById('app').classList.remove('drum-view', 'drum-wide');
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
