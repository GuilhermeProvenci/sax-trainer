// Mesa da Guitarra: as partes de guitarra das músicas, as melodias que não têm guitarra e os acordes.
// Aqui se escolhe e se manda tocar. O que aparece vai para guitar-store.ts, e a tela é src/screens/GuitarScreen.tsx;
// a cena 3D fica em guitar3d.ts e o som em band.ts.
import { arrangeFrets, chordShapes, fingerings, CHORDS, STANDARD } from './fretboard.ts';
import { layout, systemMarkup, chordMarkup, chordTag, soundingKey, spell } from './guitar-staff.ts';
import { lastBefore } from './guitar-motion.ts';
import { pulse, tempoMap, timeline, isDrums } from '../music/arrangement.ts';
import { loadBand, startBand, stopBand, setActive, setMix, isPlaying, pluck, hush } from '../audio/band.ts';
import { studio, unlockAudio } from '../audio/audio.ts';
import { noteName } from '../core/notes.ts';
import { flushSync } from 'react-dom';
import { guitar as page, useGuitar, type GuitarScreenState } from './guitar-store.ts';

const CHORD = 'acordes', OWN = 'guitarra:propria';
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// a tela já mudou quando isto volta: quem chama pode rolar a folha ou acender uma nota
const show = (next: Partial<GuitarScreenState>) => flushSync(() => useGuitar.setState(next));
const now = () => useGuitar.getState();
const isAcoustic = (v) => /viol[aã]o|doze cordas/i.test(v.name ?? '');
const isGuitar = (v) => /^guitarra/.test(v.sound ?? '');

// scene: guitar3d.ts; songs(): as músicas, no tom escolhido; tuneOf(id): quantos semitons ela foi mudada
// companionsOf(id): baterias escritas pela pessoa; pickedOf(song, voices), mixOf(id): quem acompanha e o volume
// tone(): 'musica' ou o timbre escolhido; own(): se a guitarra soa; style(): Dó Ré Mi ou C D E
// partOf(id), onPart(id, voz): a guitarra que se usou por último em cada música; onLeft(song, voz, quem soa): a que saiu da tela
export function createGuitarDesk({ scene, songs, tuneOf, companionsOf, pickedOf, mixOf, tone, own, style, partOf, onPart, onLeft, onStart, onOpen, onView, onBand }) {
  let chosen = null, shown = null;       // shown: { id, title, by, song, voice, sound, notes, bars, part, sheet, bpm }
  let held = null;                       // pausada: { at, cursor, id }, o ponto exato em que ficou
  let cursor = 0;                        // evento em que se está
  let resting = null;          // a pausa em que o marcador está: { at, x, row } (guitar-staff.ts, Stop)
  let playing = null, frame = 0, touch = 0, turn = 0;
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
    const v = kind === 'song' ? guitars(song).find((x) => x.id === (voice ?? partOf(key))) ?? guitars(song)[0] : null;
    if (kind === 'song' && !v) return null;
    id = v ? `song:${key}:${v.id}` : id;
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
  // a guitarra desta música: a que se usou por último nela, a primeira, ou a melodia
  function guitarOf(id) {
    if (shown?.song === id) return chosen;
    const song = songOf(id);
    return guitars(song).length ? `song:${id}` : song?.items?.length ? `tune:${id}` : CHORD;
  }

  // ---------------------------------------------------------------- estante e folha
  // cada música aparece uma vez; qual das guitarras dela tocar se escolhe na bandeja
  function makeup(voices) {
    if (voices.length === 1) return voices[0].name;
    const acoustic = voices.filter(isAcoustic).length, electric = voices.length - acoustic;
    return [electric && plural(electric, 'guitarra', 'guitarras'), acoustic && plural(acoustic, 'violão', 'violões')].filter(Boolean).join(' e ');
  }
  function shelf() {
    const all = songs();
    return {
      chosen: shown?.voice ? `song:${shown.song}` : chosen,
      groups: [
        { name: 'Estudo', items: [{ id: CHORD, title: 'Acordes', about: 'Ver a mão e ouvir cada um' }] },
        { name: 'Das músicas', items: all.filter((s) => guitars(s).length).map((s) => ({ id: `song:${s.id}`, title: s.title, about: makeup(guitars(s)) })) },
        { name: 'Melodias na guitarra', items: all.filter((s) => s.items?.length && !guitars(s).length).map((s) => ({ id: `tune:${s.id}`, title: s.title, about: `${s.meter ?? '4/4'}, ${Math.round(s.bpm ?? 100)} bpm` })) },
      ],
    };
  }
  const tuned = (tuning) => {
    const names = tuning.map((m) => noteName(spell(m, 1), style())).join(' ');
    const drop = tuning.every((m, i) => m === STANDARD[i] - (i ? 0 : 2)) ? ', a 6ª corda um tom abaixo' : tuning.every((m, i) => m === STANDARD[i]) ? ', a comum' : '';
    return `Afinação, da mais grave: ${names}${drop}.`;
  };
  // a folha da parte aberta, com o que muda junto dela
  function draw(more: Partial<GuitarScreenState> = {}) {
    const { sheet } = shown, parts = shown.voice ? guitars(songOf(shown.song)) : [];
    const systems = shown.chords ? [] : Array.from({ length: Math.ceil(sheet.bars.length / sheet.per) }, (_, row) => systemMarkup(sheet, row, { style: style(), sections: shown.sections }));
    show({
      ...shelf(),
      page: { id: shown.id, title: shown.title, by: shown.chords ? '' : shown.by, chords: !!shown.chords, systems },
      parts: parts.map((v) => ({ id: v.id, name: v.name })),
      part: shown.voice ?? null,
      chord: shown.chords ? chordPage() : now().chord,
      hint: shown.chords ? 'Clique nas cordas para dedilhar. Setas para os lados trocam o acorde; para cima e para baixo, a palhetada.' : `${tuned(shown.tuning)} Clique numa nota para ver a mão.`,
      band: bandCount(),
      ...more,
    });
  }
  const mark = (i, follow = false) => { resting = null; page.sheet?.mark(i, follow); };
  // em que tempo está o marcador: na nota do cursor ou, depois dela, numa pausa
  const spotAt = () => resting?.at ?? shown.part?.events[cursor]?.start ?? 0;

  function choose(id) {
    stop();
    held = null;
    shown = open(id) ?? open(CHORD);
    chosen = shown.id;
    if (shown.voice) onPart(shown.song, shown.voice);
    onOpen?.(shown);
    cursor = shown.chords ? 0 : Math.max(0, shown.part.events.findIndex((e) => e.played.length));
    draw({ tempo: shown.bpm ?? 100 });
    page.sheet?.top();
    if (shown.chords) strum(false); else { mark(cursor); touchEvent(cursor, false); }
  }
  // Outra guitarra da mesma música, no mesmo ponto; com a música andando, ela não para.
  function switchPart(voice) {
    const next = open(`song:${shown.song}:${voice}`);
    if (!next || next === shown) return;
    onPart(next.song, voice);
    onLeft(next.song, shown.voice);        // a que saiu da tela continua na banda
    swap(next);
  }
  // Mudou a versão do sax: quem acompanha é outro e, na melodia, a folha também.
  function versionChanged() { const next = open(chosen); if (next) swap(next); }
  function swap(next) {
    const spot = spotAt();
    if (next !== shown) {
      shown = next;
      chosen = next.id;
      onOpen?.(next);
      cursor = Math.max(0, next.part.events.findIndex((e) => e.played.length && e.start >= spot - 1e-4));
      draw();
      mark(cursor, true);
    } else show({ band: bandCount() });
    if (playing?.when == null) { if (playing) play({ only: playing.only, at: playing.incoming?.at ?? null, incoming: playing.incoming }); else touchEvent(cursor, false); return; }
    if (playing.only != null && !next.bars[playing.only]) { stop(); return; }
    playing.times = next.sheet.stops.map((s) => playing.warp(s.at));     // até a nova entrar, a folha já segue por ela
    again();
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
  const say = (hint) => show({ hint });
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
  function strum(aloud = true, down = true) {
    const { grip, notes, map } = shapes()[chord.shape];
    holding = grip;
    sound(grip, aloud ? notes.map((n) => ({ string: n.string, fret: map.get(n.string), finger: 0, note: { midi: n.midi } })) : [], { down, ring: 3.2 });
  }
  function chordPage() {
    const list = shapes(), names = CHORDS[chord.kind].steps.map((s) => noteName(spell(60 + chord.root + s, 0), style()));
    chord.shape = Math.min(chord.shape, list.length - 1);
    return {
      ...chord,
      name: chordTag(chord.root, chord.kind, style()),
      about: `${noteName(spell(60 + chord.root, 0), style())} ${CHORDS[chord.kind].name}`,
      notes: names.join(', '),
      roots: Array.from({ length: 12 }, (_, id) => ({ id, label: noteName(spell(60 + id, 0), style()) })),
      kinds: ['', 'm', '7', 'm7', 'maj7', 'sus4', 'sus2', 'dim', '5'].map((id) => ({ id, label: CHORDS[id].name.replace(/^com /, ''), hint: chordTag(chord.root, id, style()) })),
      shapes: list.map((s) => ({ drawing: chordMarkup(s.frets, s.grip.fingers), label: s.frets.includes(0) ? 'Com cordas soltas' : `Casa ${Math.min(...s.frets.filter(Boolean))}` })),
    };
  }
  function setChord(next) { Object.assign(chord, next); show({ chord: chordPage() }); strum(); }
  const nextChord = (by) => setChord({ root: (chord.root + by + 12) % 12, shape: 0 });

  // ---------------------------------------------------------------- tocar
  const bpmNow = () => now().tempo;
  const ownId = () => shown.voice ?? OWN;

  function companions(song) {
    return [...(song.voices ?? []).filter((v) => v.id !== shown.voice && (shown.voice || v.id !== song.part)), ...companionsOf(song.id)];
  }
  const warped = (notes, warp) => notes.map((n) => ({ ...n, start: warp(n.start), beats: warp(n.start + (n.beats ?? 0)) - warp(n.start) }));

  // um compasso repetido: os mesmos gestos, uma volta atrás da outra
  function lapsOf(bar, laps) {
    const a = bar.start, b = a + bar.beats, long = bar.beats, inside = (t) => t >= a - 1e-6 && t < b - 1e-6;
    const cut = (n, k) => ({ ...n, start: n.start - a + k * long, beats: Math.min(n.beats, b - n.start) });
    const list = shown.part.events.filter((e) => inside(e.start) && e.played.length), used = [...new Set<number>(list.map((e) => e.grip))];
    const events = [], grips = [];
    for (let k = 0; k < laps; k++) for (const g of used) {
      const mine = list.filter((e) => e.grip === g).map((e) => ({ ...e, start: e.start - a + k * long, grip: grips.length, notes: e.notes.map((n) => cut(n, k)), played: e.played.map((p) => ({ ...p, note: cut(p.note, k) })) }));
      events.push(...mine);
      grips.push({ ...shown.part.grips[g], start: mine[0].start, end: Math.min(shown.part.grips[g].end, b) - a + k * long, events: mine });
    }
    return { part: { ...shown.part, events, grips }, notes: Array.from({ length: laps }, (_, k) => shown.notes.filter((n) => inside(n.start)).map((n) => cut(n, k))).flat() };
  }

  // at(t): a música já vem tocando; em que tempo dela está a hora t do áudio
  // keep: ela vem tocando aqui mesmo, e o que soa só sai quando o novo entrar
  async function play({ only = null, from = null, at = null, keep = false, incoming = null }: { only?: number | null; from?: number | null; at?: ((t: number) => number) | null; keep?: boolean; incoming?: any } = {}) {
    if (!keep) stop();
    touch++;
    const mine = ++turn, token: any = { only, incoming };
    if (!keep) playing = token;
    const alive = () => mine === turn && !!playing;
    const doc = shown, song = songOf(doc.song), beat = 60 / bpmNow(), sound = soundOf();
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
      if (alive()) { stop(); say('O som não carregou. Confira a internet e tente de novo.'); }
      return;
    }
    if (!alive()) return;
    const start0 = bar ? 0 : from ?? heldAt() ?? warp(spotAt()), at_ = (t) => warp(t) * beat;
    // as primeiras posições da mão ficam prontas antes de a música sair
    if (!at) {
      scene.play({ part: laps.part, at: at_, seconds: start0 * beat - 0.05, when: studio().ctx.currentTime });
      scene.stop();
      await scene.warm();
      if (!alive()) return;
    }
    const { ctx } = studio(), when = ctx.currentTime + (at ? 0.12 : 0.25), start = at ? Math.max(0, at(when)) : start0;
    onStart(at ? when : 0);
    hush();
    playing = token;
    Object.assign(token, { when, start, beat, warp, part: laps.part, times: doc.sheet.stops.map((s) => warp(s.at)), bar, total: warp(doc.bars.at(-1).start + doc.bars.at(-1).beats) });
    scene.play({ part: laps.part, at: at_, seconds: start * beat, when });
    setMix(mixOf(doc.song));
    setActive([...own() || bar ? [ownId()] : [], ...picked]);
    startBand(voices, { from: start, beat, when, key: (song.key ?? 0) - 3, resume: at != null || from != null || (!bar && heldAt() != null) });
    held = null;
    follow();
  }
  const timeAt = (t) => playing.start + (t - playing.when) / playing.beat;
  const position = () => { if (playing?.when == null) return null; const { ctx } = studio(); return timeAt(ctx.currentTime - (ctx.outputLatency || 0)); };

  // O marcador passa para a próxima nota ou pausa. Na pausa, o cursor continua na última nota: a mão fica ali.
  function walk(stop) {
    if (stop.e != null) { cursor = stop.e; mark(cursor, true); return; }
    const before = shown.part.events.findLastIndex((e) => e.played.length && e.start < stop.at + 1e-4);
    if (before >= 0) cursor = before;
    mark(stop, true);
    resting = stop;
  }

  function follow() {
    cancelAnimationFrame(frame);
    let last = -1;
    const tick = () => {
      if (!playing) return;
      const at = position(), { bar, start, times } = playing;
      // repetindo um compasso, o tempo é o de dentro dele
      const now = at == null ? null : Math.max(start, at), k = now == null ? -1 : lastBefore(times, (bar ? bar.start + (now % bar.beats) : now) + 0.01, (t) => t);
      if (k !== last && k >= 0) { last = k; walk(shown.sheet.stops[k]); }
      if (playing.only == null && at > playing.total + 1) { cursor = 0; stop(); mark(0, true); return; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }
  function stop() {
    if (!playing) return;
    const sounding = playing.when != null;
    playing = null;
    turn++;
    cancelAnimationFrame(frame);
    scene.stop();
    if (sounding) stopBand();
    buttons();
  }
  const buttons = () => show({ playing: !playing ? null : playing.only == null ? 'song' : 'bar' });
  const barNow = () => { return Math.max(0, lastBefore(shown.bars, spotAt() + 1e-4, (b) => b.start)); };
  // mudou o andamento ou o timbre com a música andando: segue do mesmo lugar
  function again() {
    if (playing?.when == null) return;
    const { only, start, when, beat } = playing;
    play({ only, at: (t) => start + (t - when) / beat, keep: true });
  }

  // ---------------------------------------------------------------- os outros instrumentos
  function band() {
    const song = shown?.song && songOf(shown.song);
    if (!song) return null;
    const voices = companions(song);
    return { song: song.id, voices, picked: pickedOf(song, voices), own: ownId(), mine: own() ? shown.voice : null };
  }
  function bandCount() {
    const all = band();
    return all && { picked: all.picked.length, total: all.voices.length };
  }
  async function bandChanged() {
    show({ band: bandCount() });
    const all = band();
    if (playing?.when == null || playing.only != null || !all || !isPlaying()) return;
    setActive([...own() ? [ownId()] : [], ...all.picked]);
    await loadBand(all.voices.filter((v) => all.picked.includes(v.id)).map((v) => v.sound)).catch(() => {});
  }
  // A música da folha e o ponto em que se está; null: nenhuma.
  const place = () => (shown?.song ? { song: shown.song, spot: position() != null && playing.only == null ? Math.max(0, position()) : heldAt() ?? tempoMap(songOf(shown.song))(spotAt()), bpm: bpmNow() } : null);
  // Trocando de tela com a música tocando, ou ainda para entrar; quem recebe é que a encerra.
  function handOver() {
    if (!playing || playing.only != null || (playing.when == null && !playing.incoming)) return null;
    const { start, when, beat, incoming } = playing, { picked, mine } = band();
    playing = null;
    turn++;
    cancelAnimationFrame(frame);
    scene.stop();
    buttons();
    return { ...when == null ? { at: incoming.at, bpm: incoming.bpm } : { at: (t) => start + (t - when) / beat, bpm: 60 / beat }, heard: [...picked, ...mine ? [mine] : []] };
  }

  // ---------------------------------------------------------------- ligações
  function expand() { show({ wide: !now().wide }); if (resting) walk(resting); else mark(cursor, true); }
  const heldAt = () => (held?.id === shown.id && held.cursor === cursor && held.rest === resting ? held.at : null);
  // pausa: a mão fica na nota e a marca não sai do lugar
  function hold() {
    const at = playing.when == null ? null : Math.max(playing.start, position());
    stop();
    if (at == null) return;
    held = { at, cursor, id: shown.id, rest: resting };
    if (!resting) touchEvent(cursor, false);
    buttons();
  }
  const toggle = () => { if (playing && playing.only == null) hold(); else play(); };
  Object.assign(page.act, {
    choose, switchPart, expand, toggle,
    loop: () => (playing?.only != null ? stop() : play({ only: barNow() })),
    tempo: (tempo) => show({ tempo }),
    tempoSet: again,
    touch: (i) => go(i),
    strum: (down) => strum(true, down),
    root: (root) => setChord({ root, shape: 0 }),
    kind: (kind) => setChord({ kind, shape: 0 }),
    shape: (shape) => setChord({ shape }),
    view: onView,
    band: onBand,
  });
  const go = (i) => {
    cursor = i;
    mark(i, true);
    holding = shown.part.grips[shown.part.events[i].grip];
    if (playing && playing.only == null) play({ from: tempoMap(songOf(shown.song))(shown.part.events[i].start) }); else { stop(); touchEvent(i); }
  };
  function step(by) {
    const { events } = shown.part;
    // da pausa, voltar é ir para a nota antes dela
    for (let i = cursor + (resting && by < 0 && events[cursor].start < resting.at ? 0 : by); i >= 0 && i < events.length; i += by) if (events[i].played.length) { go(i); return; }
  }

  // true: a tecla era da guitarra
  function key(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || !shown) return false;
    const { code, repeat } = event, side = { ArrowRight: 1, ArrowLeft: -1 }[code];
    if (shown.chords) {
      if (side) { nextChord(side); return true; }
      if (['ArrowDown', 'ArrowUp', 'Space'].includes(code)) { if (!repeat) strum(true, code !== 'ArrowUp'); return true; }
      return false;
    }
    if (side) { step(side); return true; }
    if (code === 'Space') { if (!repeat) toggle(); return true; }
    if (code === 'KeyP') { if (!repeat) expand(); return true; }
    return false;
  }

  return {
    key, band, bandChanged, handOver, stop, again,
    // on: a música da outra tela, { song, spot, bpm } e, tocando, at(t); song: a que está aberta nas Músicas
    enter(on, song) {
      choose(on ? guitarOf(on.song) : chosen ?? guitarOf(song));
      if (!on || !shown || shown.song !== on.song) { if (on?.at) stopBand(); return; }
      show({ tempo: on.bpm });
      if (on.at) { play({ at: on.at, incoming: on }); return; }
      const warp = tempoMap(songOf(on.song));
      const last = shown.bars.at(-1), total = last ? warp(last.start + last.beats) : 0;
      const spot = Math.max(0, Math.min(on.spot, total));
      // fica no mesmo compasso e tempo: o marcador vai para a parada ou nota daquele compasso, nunca para o próximo
      const bar = shown.bars.findLastIndex((b) => warp(b.start) <= spot + 1e-3);
      const bounds = bar >= 0 && shown.bars[bar];
      const inside = bounds ? shown.sheet.stops.filter((s) => { const t = warp(s.at); return t >= warp(bounds.start) - 1e-3 && (bar === shown.bars.length - 1 || t < warp(shown.bars[bar + 1].start) - 1e-3); }) : [];
      const stop = inside.findLast((s) => warp(s.at) <= spot + 1e-3) ?? inside[0];
      if (stop) walk(stop);
      else {
        const i = shown.part.events.findLastIndex((e) => e.played.length && warp(e.start) <= spot + 1e-3);
        cursor = i >= 0 ? i : 0;
        if (shown.part.events[cursor]) mark(cursor, true);
      }
      touchEvent(cursor, false);
      if (shown.part.events[cursor]) held = { at: spot, cursor, id: shown.id, rest: resting };
    },
    place, versionChanged,
    leave() { stop(); hush(); touch++; show({ wide: false }); },
    refresh() { if (!shown) return; const fresh = open(chosen); if (fresh && fresh !== shown && !playing) choose(chosen); else show(shelf()); },
    // Ouvir o timbre: um acorde com a mão onde ela estiver servindo de exemplo.
    sample() {
      if (playing || !shown) return;
      if (shown.chords) { strum(); return; }
      const s = chordShapes(9, 'm')[0], frets = new Map(s.frets.flatMap((f, i) => (f == null ? [] : [[i, f]])));
      holding = { ...fingerings(frets)[0], frets };
      sound(holding, s.notes.map((n) => ({ string: n.string, fret: frets.get(n.string), finger: 0, note: { midi: n.midi } })), { ring: 3 });
    },
    get chosen() { return chosen; },
    debug: () => ({ chosen, cursor, resting: resting?.at ?? null, playing: !!playing, at: playing ? position() : null }),
  };
}
