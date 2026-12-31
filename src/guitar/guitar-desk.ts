// Tela da Guitarra: as partes de guitarra das músicas, as melodias que não têm guitarra e os acordes.
// Aqui se escolhe, se lê e se manda tocar; a cena 3D fica em guitar3d.js e o som em band.js.
import { arrangeFrets, chordShapes, fingerings, CHORDS, STANDARD } from './fretboard.ts';
import { layout, systemMarkup, chordMarkup, chordTag, soundingKey, spell } from './guitar-staff.ts';
import { lastBefore } from './guitar-motion.ts';
import { pulse, tempoMap, timeline, isDrums } from '../music/arrangement.ts';
import { loadBand, startBand, stopBand, setActive, setMix, isPlaying, pluck, hush } from '../audio/band.ts';
import { studio, unlockAudio } from '../audio/audio.ts';
import { noteName } from '../core/notes.ts';
import { $ } from '../core/dom.ts';

const CHORD = 'acordes', OWN = 'guitarra:propria';
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const isGuitar = (v) => /^guitarra/.test(v.sound ?? '');

// scene: guitar3d.js; songs(): as músicas, no tom escolhido; tuneOf(id): quantos semitons ela foi mudada
// companionsOf(id): baterias escritas pela pessoa; pickedOf(song, voices), mixOf(id): quem acompanha e o volume
// sounds(): { id: 'musica' ou o timbre escolhido }; own(): se a guitarra soa; style(): Dó Ré Mi ou C D E
export function createGuitarDesk({ scene, songs, tuneOf, companionsOf, pickedOf, mixOf, tone, own, style, onStart, onOpen }) {
  let chosen = null, shown = null;       // shown: { id, title, by, song, voice, sound, notes, bars, part, sheet, bpm }
  let cursor = 0;                        // evento em que se está
  let wide = false, playing = null, frame = 0, marked = [], nodes = new Map(), touch = 0;
  const chord = { root: 9, kind: 'm', shape: 0 };
  const cache = new Map();

  const songOf = (id) => songs().find((s) => s.id === id);
  const guitars = (song) => (song?.voices ?? []).filter((v) => isGuitar(v) && v.notes.some((n) => n.midi != null));
  const soundOf = (doc = shown) => (tone() === 'musica' ? doc?.sound ?? 'guitarra-limpa' : 'guitarra-propria');

  // ---------------------------------------------------------------- a parte aberta
  function barsOf(song, notes) {
    let meter = song.meter ?? '4/4', key = song.key ?? 0;
    const bars = [];
    pulse(song).bars.forEach((b, i) => {
      meter = song.changes?.[i]?.meter ?? meter;
      key = song.changes?.[i]?.key ?? key;
      bars.push({ start: b.start, beats: b.length, meter, key: soundingKey(key), unit: b.beat === 1.5 ? 1.5 : 1 });
    });
    const last = Math.max(...notes.map((n) => n.start));
    while (bars.length && bars.at(-1).start + bars.at(-1).beats <= last + 1e-4) { const b = bars.at(-1), [top, bottom] = b.meter.split('/').map(Number); bars.push({ ...b, start: b.start + b.beats, beats: (top * 4) / bottom }); }
    return bars;
  }
  // a melodia sobe ou desce oitavas inteiras até morar bem no braço
  function melodyOf(song) {
    const notes = timeline(song.items), middle = notes.reduce((sum, n) => sum + n.midi, 0) / notes.length;
    let up = Math.round((62 - middle) / 12) * 12;
    while (Math.min(...notes.map((n) => n.midi)) + up < 40) up += 12;
    return notes.map((n) => ({ ...n, midi: n.midi + up }));
  }
  function open(id) {
    if (id === CHORD) return { id, title: 'Acordes', chords: true, sound: 'guitarra-limpa', tuning: STANDARD };
    const [kind, key, voice] = (id ?? '').split(':'), song = songOf(key);
    if (!song?.items?.length) return null;
    const v = kind === 'song' ? guitars(song).find((x) => x.id === voice) : null;
    if (kind === 'song' && !v) return null;
    const source = v?.notes ?? song.items, old = cache.get(id);
    if (old?.source === source) return old;
    const notes = v ? v.notes.filter((n) => n.midi != null) : melodyOf(song);
    if (!notes.length) return null;
    const bars = barsOf(song, notes), bpm = song.bpm ?? 100;
    // no tom mudado o guitarrista afina as cordas, e os dedos ficam onde estavam
    const tuning = v?.tuning ? v.tuning.map((m) => m + tuneOf(key)) : null;
    const part = arrangeFrets(notes, { tuning, beat: 60 / bpm });
    const doc = { id, source, song: key, voice: v?.id ?? null, title: song.title, by: v ? v.name : 'Melodia na guitarra', sound: v?.sound ?? 'guitarra-limpa', notes, bars, bpm, part, tuning: part.tuning, sheet: layout(part, bars),
      sections: Object.entries(song.marks ?? {}).map(([bar, label]) => ({ bar: Number(bar), label })) };
    cache.set(id, doc);
    return doc;
  }
  // a guitarra desta música: a que já estava na tela, a primeira dela, ou a melodia
  function guitarOf(id) {
    if (shown?.song === id) return chosen;
    const song = songOf(id), v = guitars(song)[0];
    return v ? `song:${id}:${v.id}` : song?.items?.length ? `tune:${id}` : CHORD;
  }

  // ---------------------------------------------------------------- estante e folha
  function shelf() {
    const button = (id, title, about) => {
      const el = document.createElement('button'), small = document.createElement('small');
      small.textContent = about;
      el.append(title, small);
      el.setAttribute('aria-pressed', String(id === chosen));
      el.addEventListener('click', () => { choose(id); el.blur(); });
      return el;
    };
    const group = (label, rows) => (rows.length ? [Object.assign(document.createElement('h2'), { textContent: label }), ...rows.map((r) => button(...r))] : []);
    const all = songs(), top = $('guitar-list').scrollTop;
    $('guitar-list').replaceChildren(
      ...group('Estudo', [[CHORD, 'Acordes', 'Ver a mão e ouvir cada um']]),
      ...group('Das músicas', all.flatMap((s) => guitars(s).map((v) => [`song:${s.id}:${v.id}`, s.title, v.name]))),
      ...group('Melodias na guitarra', all.filter((s) => s.items?.length && !guitars(s).length).map((s) => [`tune:${s.id}`, s.title, `${s.meter ?? '4/4'}, ${Math.round(s.bpm ?? 100)} bpm`])),
    );
    $('guitar-list').scrollTop = top;
  }
  function view() {
    const app = $('app');
    app.classList.toggle('guitar-wide', wide && !shown.chords);
    $('guitar-expand').hidden = !!shown.chords;
    $('guitar-expand').textContent = wide ? 'Recolher partitura' : 'Expandir partitura';
  }
  const tuned = (tuning) => {
    const names = tuning.map((m) => noteName(spell(m, 1), style())).join(' ');
    const drop = tuning.every((m, i) => m === STANDARD[i] - (i ? 0 : 2)) ? ', a 6ª corda um tom abaixo' : tuning.every((m, i) => m === STANDARD[i]) ? ', a comum' : '';
    return `Afinação, da mais grave: ${names}${drop}.`;
  };
  function panel() {
    shelf();
    view();
    $('guitar-sheet').classList.toggle('chords', !!shown.chords);
    $('guitar-chords').hidden = !shown.chords;
    $('guitar-play').hidden = !!shown.chords;
    $('guitar-name').textContent = shown.title;
    $('guitar-by').textContent = shown.chords ? '' : shown.by;
    $('guitar-hint').textContent = shown.chords ? 'Clique nas cordas para dedilhar. Setas para os lados trocam o acorde; para cima e para baixo, a palhetada.' : `${tuned(shown.tuning)} Clique numa nota para ver a mão.`;
    bandLabel();
  }
  function tempoShown(bpm) {
    $('guitar-tempo').value = bpm;
    $('guitar-bpm').textContent = String(Math.round(bpm));
    $('guitar-mark').textContent = shown?.chords ? '' : `♩ = ${Math.round(bpm)}`;
  }
  function draw() {
    const box = $('guitar-score');
    marked = [];
    nodes = new Map();
    if (shown.chords) { drawChords(); return; }
    const { sheet } = shown, options = { style: style(), sections: shown.sections };
    box.innerHTML = Array.from({ length: Math.ceil(sheet.bars.length / sheet.per) }, (_, row) => systemMarkup(sheet, row, options)).join('');
    for (const g of box.querySelectorAll('.note')) { const i = Number(g.dataset.i); if (nodes.has(i)) nodes.get(i).push(g); else nodes.set(i, [g]); }
  }
  // Marca o evento e, com follow, rola até ele.
  function mark(i, follow = false) {
    for (const g of marked) g.classList.remove('current');
    marked = nodes.get(i) ?? [];
    for (const g of marked) g.classList.add('current');
    if (!follow || !marked[0]) return;
    const sheet = $('guitar-sheet'), seen = sheet.getBoundingClientRect(), row = marked[0].closest('svg').getBoundingClientRect(), spot = marked[0].getBoundingClientRect();
    if (wide) { if (row.top < seen.top || row.bottom > seen.bottom) sheet.scrollTop += row.top - seen.top - 8; } else if (spot.left < seen.left + 40 || spot.right > seen.right - seen.width * 0.25) sheet.scrollLeft += spot.left - seen.left - seen.width * 0.2;
  }

  function choose(id) {
    stop();
    shown = open(id) ?? open(CHORD);
    chosen = shown.id;
    onOpen?.(shown);
    cursor = shown.chords ? 0 : Math.max(0, shown.part.events.findIndex((e) => e.played.length));
    panel();
    tempoShown(shown.bpm ?? 100);
    draw();
    $('guitar-sheet').scrollTop = $('guitar-sheet').scrollLeft = 0;
    if (shown.chords) { pearls(); show(false); } else { mark(cursor); touchEvent(cursor, false); }
  }

  // ---------------------------------------------------------------- toque avulso
  let ready = null;
  const audible = async (sound) => { unlockAudio().catch(() => {}); ready = sound; await loadBand([sound]); };
  // As cordas de `played` tocadas com a mão em `grip`; sem played, a mão só vai até lá.
  async function sound(grip, played = [], { down = true, ring = 2.6 } = {}) {
    const mine = ++touch, voice = soundOf();
    if (played.length && ready !== voice) { try { await audible(voice); } catch { say('O som da guitarra não carregou. Confira a internet e tente de novo.'); return; } }
    if (mine !== touch) return;
    const when = await scene.reach(grip, played, { down, ring });
    if (!played.length || mine !== touch || playing) return;
    const order = [...played].sort((a, b) => (down ? 1 : -1) * (a.string - b.string)), gap = 0.011, half = ((order.length - 1) * gap) / 2;
    pluck(voice, order.map((p, i) => ({ ...p.note, midi: p.note.midi, beats: ring, delay: i * gap - half })), when ?? studio().ctx.currentTime + 0.05);
  }
  const say = (text) => { $('guitar-hint').textContent = text; };
  function touchEvent(i, aloud = true) {
    const event = shown.part.events[i];
    if (!event?.played.length) return;
    const beat = 60 / bpmNow(), ring = Math.min(3, Math.max(0.5, Math.max(...event.played.map((p) => p.note.beats)) * beat));
    sound(shown.part.grips[event.grip], aloud ? event.played : [], { down: event.down, ring });
  }
  // corda clicada no 3D: se a mão já a segura ali, só toca; senão, um dedo vai até a casa
  let holding = null;
  function pluckAt({ string, fret }) {
    if (playing || !shown) return;
    const held = holding?.frets?.get(string);
    let grip = holding, at = fret;
    if (held != null && (!fret || fret === held)) at = held; else grip = { ...fingerings(new Map([[string, fret]]))[0], frets: new Map([[string, fret]]) };
    holding = grip;
    const midi = shown.tuning[string] + at, finger = grip.fingers.find((f) => f.strings.includes(string))?.finger ?? 0;
    say(`${noteName(spell(midi, 0), style())}: ${6 - string}ª corda, ${at ? `casa ${at}` : 'solta'}.`);
    sound(grip, [{ string, fret: at, finger, note: { midi } }]);
  }
  scene.onTouch(pluckAt);

  // ---------------------------------------------------------------- acordes
  const shapes = () => chordShapes(chord.root, chord.kind).map((s) => {
    const frets = new Map(s.frets.flatMap((f, i) => (f == null ? [] : [[i, f]])));
    return { ...s, map: frets, grip: { ...fingerings(frets)[0], frets } };
  });
  function show(aloud = true, down = true) {
    const { grip, notes, map } = shapes()[chord.shape];
    holding = grip;
    sound(grip, aloud ? notes.map((n) => ({ string: n.string, fret: map.get(n.string), finger: 0, note: { midi: n.midi } })) : [], { down, ring: 3.2 });
  }
  function drawChords() {
    const list = shapes(), names = CHORDS[chord.kind].steps.map((s) => noteName(spell(60 + chord.root + s, 0), style()));
    chord.shape = Math.min(chord.shape, list.length - 1);
    const title = Object.assign(document.createElement('div'), { className: 'chord-title' });
    title.append(Object.assign(document.createElement('h2'), { textContent: chordTag(chord.root, chord.kind, style()) }), Object.assign(document.createElement('p'), { textContent: `${noteName(spell(60 + chord.root, 0), style())} ${CHORDS[chord.kind].name}` }), Object.assign(document.createElement('p'), { textContent: names.join(', ') }));
    $('guitar-score').replaceChildren(title, ...list.map((s, i) => {
      const card = document.createElement('button'), low = Math.min(...s.frets.filter(Boolean));
      card.className = 'chord-card';
      card.innerHTML = chordMarkup(s.frets, s.grip.fingers);
      card.append(s.frets.includes(0) ? 'Com cordas soltas' : `Casa ${low}`);
      card.setAttribute('aria-pressed', String(i === chord.shape));
      card.addEventListener('click', () => { chord.shape = i; drawChords(); show(); });
      return card;
    }));
  }
  function pearls() {
    const row = (id, list, now, set) => $(id).replaceChildren(...list.map(([value, label, title]) => {
      const button = Object.assign(document.createElement('button'), { textContent: label, title });
      button.setAttribute('aria-pressed', String(String(value) === String(now)));
      button.addEventListener('click', () => { set(value); chord.shape = 0; pearls(); drawChords(); show(); button.blur(); });
      return button;
    }));
    row('guitar-roots', Array.from({ length: 12 }, (_, r) => [r, noteName(spell(60 + r, 0), style()), '']), chord.root, (r) => { chord.root = r; });
    row('guitar-kinds', ['', 'm', '7', 'm7', 'maj7', 'sus4', 'sus2', 'dim', '5'].map((k) => [k, CHORDS[k]]).map(([k, c]) => [k, c.name.replace(/^com /, ''), chordTag(chord.root, k, style())]), chord.kind, (k) => { chord.kind = k; });
  }
  const nextChord = (by) => { chord.root = (chord.root + by + 12) % 12; chord.shape = 0; pearls(); drawChords(); show(); };

  // ---------------------------------------------------------------- tocar
  const bpmNow = () => Number($('guitar-tempo').value);
  const ownId = () => shown.voice ?? OWN;

  function companions(song) {
    return [...(song.voices ?? []).filter((v) => v.id !== shown.voice && (shown.voice || v.id !== song.part)), ...companionsOf(song.id)];
  }
  const warped = (notes, warp) => notes.map((n) => ({ ...n, start: warp(n.start), beats: warp(n.start + (n.beats ?? 0)) - warp(n.start) }));

  // um compasso repetido: os mesmos gestos, uma volta atrás da outra
  function lapsOf(bar, laps) {
    const a = bar.start, b = a + bar.beats, long = bar.beats, inside = (t) => t >= a - 1e-6 && t < b - 1e-6;
    const cut = (n, k) => ({ ...n, start: n.start - a + k * long, beats: Math.min(n.beats, b - n.start) });
    const list = shown.part.events.filter((e) => inside(e.start) && e.played.length), used = [...new Set(list.map((e) => e.grip))];
    const events = [], grips = [];
    for (let k = 0; k < laps; k++) for (const g of used) {
      const mine = list.filter((e) => e.grip === g).map((e) => ({ ...e, start: e.start - a + k * long, grip: grips.length, notes: e.notes.map((n) => cut(n, k)), played: e.played.map((p) => ({ ...p, note: cut(p.note, k) })) }));
      events.push(...mine);
      grips.push({ ...shown.part.grips[g], start: mine[0].start, end: Math.min(shown.part.grips[g].end, b) - a + k * long, events: mine });
    }
    return { part: { ...shown.part, events, grips }, notes: Array.from({ length: laps }, (_, k) => shown.notes.filter((n) => inside(n.start)).map((n) => cut(n, k))).flat() };
  }

  // at(t): a música já vem tocando noutra tela; em que tempo dela está a hora t do áudio
  async function play({ only = null, from = null, at = null } = {}) {
    stop();
    touch++;
    const token = playing = { only }, doc = shown, song = songOf(doc.song), beat = 60 / bpmNow(), sound = soundOf();
    buttons();
    const bar = only == null ? null : doc.bars[only];
    const warp = bar ? (t) => t : tempoMap(song);
    const laps = bar ? lapsOf(bar, Math.min(200, Math.ceil(900 / (bar.beats * beat)))) : { part: doc.part, notes: doc.notes };
    const others = bar ? [] : companions(song), picked = bar ? [] : pickedOf(song, others);
    const voices = [{ id: ownId(), sound, pan: 0, notes: warped(laps.notes, warp) }, ...others.map((v) => ({ ...v, notes: warped(v.notes, warp) }))];
    unlockAudio().catch(() => {});
    const sounds = [sound, ...others.filter((v) => picked.includes(v.id)).map((v) => v.sound)];
    try { await Promise.all([scene.ready, loadBand(sounds)]); } catch (error) {
      console.warn('guitarra: som', error);
      if (playing === token) { stop(); say('O som não carregou. Confira a internet e tente de novo.'); }
      return;
    }
    if (playing !== token) return;
    const start0 = bar ? 0 : from ?? warp(doc.part.events[cursor]?.start ?? 0), at_ = (t) => warp(t) * beat;
    // as primeiras posições da mão ficam prontas antes de a música sair
    if (!at) {
      scene.play({ part: laps.part, at: at_, seconds: start0 * beat - 0.05, when: studio().ctx.currentTime });
      scene.stop();
      await scene.warm();
      if (playing !== token) return;
    }
    const { ctx } = studio(), when = ctx.currentTime + (at ? 0.12 : 0.25), start = at ? Math.max(0, at(when)) : start0;
    onStart(at ? when : 0);
    hush();
    Object.assign(token, { when, start, beat, warp, part: laps.part, times: laps.part.events.map((e) => warp(e.start)), long: bar?.beats, total: warp(doc.bars.at(-1).start + doc.bars.at(-1).beats),
      back: bar && laps.part.events.map((e) => doc.part.events.findIndex((o) => Math.abs(o.start - bar.start - (e.start % bar.beats)) < 1e-4)) });
    scene.play({ part: laps.part, at: at_, seconds: start * beat, when });
    setMix(mixOf(doc.song));
    setActive([...own() || bar ? [ownId()] : [], ...picked]);
    startBand(voices, { from: start, beat, when, key: (song.key ?? 0) - 3, resume: at != null || from != null });
    follow();
  }
  const timeAt = (t) => playing.start + (t - playing.when) / playing.beat;
  const position = () => { if (playing?.when == null) return null; const { ctx } = studio(); return timeAt(ctx.currentTime - (ctx.outputLatency || 0)); };

  function follow() {
    cancelAnimationFrame(frame);
    let last = -1;
    const tick = () => {
      if (!playing) return;
      const now = position(), k = lastBefore(playing.times, now + 0.01, (t) => t);
      if (k !== last && k >= 0) { last = k; cursor = playing.back ? playing.back[k] : k; mark(cursor, true); }
      if (playing.only == null && now > playing.total + 1) { cursor = 0; stop(); mark(0, true); return; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }
  function stop() {
    if (!playing) return;
    const sounding = playing.when != null;
    playing = null;
    cancelAnimationFrame(frame);
    scene.stop();
    if (sounding) stopBand();
    buttons();
  }
  function buttons() {
    $('guitar-start').textContent = playing && playing.only == null ? 'Parar' : 'Tocar';
    $('guitar-loop').setAttribute('aria-pressed', String(playing?.only != null));
  }
  const barNow = () => { const at = shown.part.events[cursor]?.start ?? 0; return Math.max(0, lastBefore(shown.bars, at + 1e-4, (b) => b.start)); };
  // mudou o andamento ou o timbre com a música andando: segue do mesmo lugar
  function again() { if (playing?.when == null) return; if (playing.only != null) play({ only: playing.only }); else play({ from: Math.max(0, position()) }); }

  // ---------------------------------------------------------------- os outros instrumentos
  function band() {
    const song = shown?.song && songOf(shown.song);
    if (!song) return null;
    const voices = companions(song);
    return { song: song.id, voices, picked: pickedOf(song, voices), own: ownId() };
  }
  function bandLabel() {
    const now = band();
    $('guitar-mix').hidden = !now?.voices.length;
    if (now) $('guitar-mix').textContent = `Ouvir junto (${now.picked.length} de ${now.voices.length})`;
    $('guitar-mix').classList.toggle('has-band', !!now?.picked.length);
  }
  async function bandChanged() {
    bandLabel();
    const now = band();
    if (playing?.when == null || playing.only != null || !now || !isPlaying()) return;
    setActive([...own() ? [ownId()] : [], ...now.picked]);
    await loadBand(now.voices.filter((v) => now.picked.includes(v.id)).map((v) => v.sound)).catch(() => {});
  }
  // Trocando de tela com a música tocando; quem recebe é que a encerra.
  function handOver() {
    if (playing?.when == null || playing.only != null) return null;
    const { start, when, beat } = playing, now = band();
    playing = null;
    cancelAnimationFrame(frame);
    scene.stop();
    buttons();
    return { song: shown.song, bpm: 60 / beat, at: (t) => start + (t - when) / beat, heard: [...now.picked, ...own() && shown.voice ? [shown.voice] : []], drums: now.voices.find((v) => isDrums(v.sound) && now.picked.includes(v.id))?.id };
  }

  // ---------------------------------------------------------------- ligações
  function expand() { wide = !wide; view(); mark(cursor, true); }
  $('guitar-expand').addEventListener('click', expand);
  $('guitar-start').addEventListener('click', () => (playing && playing.only == null ? stop() : play()));
  $('guitar-loop').addEventListener('click', () => (playing?.only != null ? stop() : play({ only: barNow() })));
  $('guitar-tempo').addEventListener('input', () => tempoShown(bpmNow()));
  $('guitar-tempo').addEventListener('change', again);
  $('guitar-down').addEventListener('click', () => show(true, true));
  $('guitar-up').addEventListener('click', () => show(true, false));
  const go = (i) => {
    cursor = i;
    mark(i, true);
    holding = shown.part.grips[shown.part.events[i].grip];
    if (playing && playing.only == null) play({ from: tempoMap(songOf(shown.song))(shown.part.events[i].start) }); else { stop(); touchEvent(i); }
  };
  $('guitar-score').addEventListener('click', (event) => { const g = (event.target as HTMLElement).closest('.note'); if (g && !shown.chords) go(Number(g.dataset.i)); });
  function step(by) {
    const { events } = shown.part;
    for (let i = cursor + by; i >= 0 && i < events.length; i += by) if (events[i].played.length) { go(i); return; }
  }

  // true: a tecla era da guitarra
  function key(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || !shown) return false;
    const { code, repeat } = event, side = { ArrowRight: 1, ArrowLeft: -1 }[code];
    if (shown.chords) {
      if (side) { nextChord(side); return true; }
      if (['ArrowDown', 'ArrowUp', 'Space'].includes(code)) { if (!repeat) show(true, code !== 'ArrowUp'); return true; }
      return false;
    }
    if (side) { step(side); return true; }
    if (code === 'Space') { if (!repeat) $('guitar-start').click(); return true; }
    if (code === 'KeyP') { if (!repeat) expand(); return true; }
    return false;
  }

  return {
    key, band, bandChanged, handOver, stop, again,
    // on: a música que vinha tocando noutra tela; song: a que estava aberta nas Músicas
    enter(on, song) {
      choose(on ? guitarOf(on.song) : chosen ?? guitarOf(song));
      if (!on || shown.chords) { if (on) stopBand(); return; }
      tempoShown(on.bpm);
      play({ at: on.at });
    },
    leave() { stop(); hush(); touch++; $('app').classList.remove('guitar-wide'); },
    refresh() { if (!shown) return; const now = open(chosen); if (now && now !== shown && !playing) choose(chosen); else shelf(); },
    // Ouvir o timbre: um acorde com a mão onde ela estiver servindo de exemplo.
    sample() {
      if (playing || !shown) return;
      if (shown.chords) { show(); return; }
      const s = chordShapes(9, 'm')[0], frets = new Map(s.frets.flatMap((f, i) => (f == null ? [] : [[i, f]])));
      holding = { ...fingerings(frets)[0], frets };
      sound(holding, s.notes.map((n) => ({ string: n.string, fret: frets.get(n.string), finger: 0, note: { midi: n.midi } })), { ring: 3 });
    },
    get chosen() { return chosen; },
    debug: () => ({ chosen, cursor, playing: !!playing, at: playing ? position() : null }),
  };
}
