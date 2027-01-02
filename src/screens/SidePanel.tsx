// A coluna da esquerda: a nota, o exercício, a lista de músicas.
import { useEffect, useRef, useState } from 'react';
import { openSongBand, setBpm } from '../app/band-controls.ts';
import { dropPart, dropSong, listenSong, playScale, playSong, reveal, showOriginal, tempoRest, restartSong, halfTime, originalTempo } from '../app/buttons.ts';
import { openDesk } from '../app/desk.ts';
import { useEar } from '../app/ear-store.ts';
import { presentNote } from '../app/explore.ts';
import { evaluate } from '../app/keys.ts';
import { bandChanged } from '../app/listen.ts';
import { openSongVideo } from '../app/make-video.ts';
import { nextToMeasure, startMeasuring } from '../app/measure-tuning.ts';
import { openMechanism, spreadParts } from '../app/mechanisms-mode.ts';
import { openSong, quit, setMode } from '../app/modes.ts';
import { choosePart } from '../app/my-scores.ts';
import { addPart, openFile } from '../app/open-file.ts';
import { start } from '../app/practice-run.ts';
import { alternates, base, level, playable, song } from '../app/screen.ts';
import { bandButton, footTempo, listenWord, partsShown } from '../app/song-view.ts';
import { useSite } from '../app/site.ts';
import { state } from '../app/state.ts';
import { local, mine, prefs, setPref } from '../app/storage.ts';
import { chooseTone, tones } from '../app/transpose.ts';
import { LETTERS } from '../app/keyboard.ts';
import { Lines, MeasuredNotes } from '../audio/tuner-views.tsx';
import { placed } from '../core/places.ts';
import { LEVELS, NOTES, isMastered } from '../music/practice.ts';
import { SONGS } from '../music/songs.ts';
import { GROUPS } from '../sax/mechanisms.ts';
import { Choices } from '../ui/choices.tsx';
import { NumberField, Options, RichSelect, Tick } from '../ui/fields.tsx';
import { Slider } from '../ui/range.tsx';
import { keepInView } from '../ui/keep-in-view.ts';
import { Shelf } from '../ui/shelf.tsx';

export function SidePanel() {
  return (
    <section id="panel" aria-label="Nota e exercício">
      <Heading />
      <EarGauge />
      <Measure />
      <Explore />
      <Practice />
      <Songs />
      <Mechanisms />
      <Run />
      <Message />
    </section>
  );
}

function Heading() {
  const { heading, detail } = useSite(() => ({ heading: state.heading, detail: state.detail }));
  return <>
    <p id="note-name" aria-live="polite" className={heading.prompt ? 'prompt' : ''}>{heading.text}</p>
    <p id="note-detail">{detail}</p>
  </>;
}
function Message() {
  const { text, kind } = useSite(() => state.message);
  return <p id="status" role="status" className={kind}>{text}</p>;
}

// A afinação do que o microfone ouve.
function EarGauge() {
  const on = useSite(() => !!state.ear);
  const { idle, good, left, text } = useEar();
  return (
    <div id="tuner" hidden={!on} className={idle ? 'idle' : good ? 'good' : ''}>
      <div className="gauge"><i style={left == null ? undefined : { left: `${left}%` }} /></div>
      <span id="tuner-text">{text}</span>
    </div>
  );
}

// Medir a afinação do sax: nove notas guiadas e o resultado.
function Measure() {
  const shown = useSite(() => state.measure);
  const hold = useEar((s) => s.hold);
  return (
    <div id="measure" hidden={!shown}>
      <div id="measure-live" hidden={!!shown && !shown.live}>
        <p id="measure-count">{shown?.count}</p>
        <progress id="measure-hold" max={1} value={hold} aria-label="Quanto falta segurar" />
        <div className="pair">
          <button id="measure-skip" onClick={nextToMeasure}>Pular nota</button>
          <button id="measure-cancel" onClick={quit}>Cancelar</button>
        </div>
      </div>
      <div id="measure-result" hidden={!shown || shown.live}>
        <ul id="measure-notes" aria-label="Afinação de cada nota, em cents"><MeasuredNotes list={shown?.notes ?? []} /></ul>
        <p className="small">O traço do meio é a nota afinada. Cem cents são meio tom.</p>
        <div id="measure-advice"><Lines list={shown?.advice ?? []} /></div>
        <div className="pair">
          <button id="measure-again" onClick={() => void startMeasuring()}>Medir de novo</button>
          <button id="measure-done" className="primary" onClick={quit}>Pronto</button>
        </div>
      </div>
    </div>
  );
}

function Explore() {
  const { options, listening, mastered } = useSite(() => ({
    options: alternates().map(({ name, on }, id) => ({ id, label: name, on })),
    listening: state.listening,
    mastered: NOTES.filter((n) => isMastered(state.stats, n.pitch)).length,
  }));
  return (
    <div className="mode explore">
      <div id="alternates"><Choices name={options.length ? 'Digitações' : ''} options={options} onPick={(i) => presentNote(state.note, alternates()[i].keys)} /></div>
      <button id="scale-play" className="primary" onClick={playScale}>{listening ? 'Parar' : 'Tocar todas as notas'}</button>
      <p id="mastery" className="small">{mastered ? `Você domina ${mastered} de ${NOTES.length} notas, marcadas com um ponto na pauta.` : ''}</p>
    </div>
  );
}

function Practice() {
  const { chosen, hide, again } = useSite(() => ({ chosen: level(), hide: prefs.hideNames, again: state.practiced }));
  return (
    <div className="mode practice">
      <label className="select wide"><span>Notas</span><select id="level" value={chosen.id} onChange={(event) => { setPref('level', event.currentTarget.value); setMode('practice'); }}><Options list={LEVELS} /></select></label>
      <p id="level-about" className="small">{chosen.about}</p>
      <Tick id="hide-names" on={hide} onToggle={(on) => setPref('hideNames', on)}>Esconder o nome da nota</Tick>
      <button id="practice-start" className="primary" onClick={() => start('practice')}>{again ? 'Praticar de novo' : 'Começar'}</button>
    </div>
  );
}

interface Song { id: string; title: string; kind?: string; items: unknown[]; pages?: number; range?: string; by: string; meter?: string; from?: string; hard?: boolean; draft?: boolean }
const row = (s: Song) => ({
  id: s.id,
  title: s.title,
  about: s.kind === 'sheet' && !s.items.length ? `${s.pages} ${s.pages === 1 ? 'página' : 'páginas'}` : `${s.range} notas`,
  hint: s.kind === 'sheet' ? 'Partitura original' : `${s.by[0].toUpperCase()}${s.by.slice(1)}, ${s.meter}${s.from ? `. Edição: ${s.from}` : ''}`,
});
function SongList() {
  const { groups, chosen, visit, own, add, dropOne } = useSite(() => {
    const now = song(), own = mine.includes(base());
    return {
      chosen: now.id,
      visit: state.mode === 'songs' ? state.visit : 0,
      groups: [
        { name: 'Para começar', items: SONGS.filter((s) => !s.hard).map(row) },
        { name: 'Mais difíceis', items: SONGS.filter((s) => s.hard).map(row) },
        { name: 'Suas partituras', items: [...local, ...mine.filter((s: Song) => !s.draft)].map(row) },
      ],
      own,
      add: own && !!now.sheets && now.kind === 'sheet' && !now.loose,
      dropOne: own && now.sheets?.length > 1,
    };
  });
  const scroll = useRef<HTMLDivElement>(null);
  // ao abrir a tela ou trocar de música, a escolhida aparece
  useEffect(() => { if (visit && scroll.current) keepInView(scroll.current, scroll.current.querySelector('#song-list [aria-pressed="true"]'), 30); }, [visit]);
  return (
    <div id="song-scroll" ref={scroll}>
      <div id="song-list" role="group" aria-label="Escolher música"><Shelf apart groups={groups} chosen={chosen} onPick={openSong} /></div>
      <button id="song-add" className="quiet" hidden={!add} onClick={() => void addPart()}>Adicionar outra parte do PDF</button>
      <button id="song-part-remove" className="quiet" hidden={!dropOne} onClick={dropPart}>Remover só esta parte</button>
      <button id="song-remove" className="quiet" hidden={!own} onClick={dropSong}>Remover esta partitura</button>
      <button id="song-new" title="Buscar na internet, escrever ou abrir um arquivo" onClick={() => openDesk({ invite: true })}>Adicionar partitura</button>
      <input type="file" id="song-file" accept=".pdf,.musicxml,.mxl,.xml" hidden ref={placed.file} onChange={(event) => { const [file] = event.currentTarget.files ?? []; event.currentTarget.value = ''; void openFile(file); }} />
    </div>
  );
}

function Songs() {
  const now = useSite(() => ({
    playable: playable() || state.mode !== 'songs',
    parts: partsShown(), tones: tones(), band: bandButton('song-band'),
    both: state.mode === 'songs' && song().kind === 'sheet' && playable(), original: prefs.original,
    tempo: prefs.tempo, foot: footTempo(), auto: state.mode === 'songs' && !!song().auto, bpm: song().bpm ?? '',
    guide: prefs.guide, inTime: prefs.inTime, metronome: prefs.metronome,
    taking: !!state.take, listen: listenWord(),
  }));
  return (
    <div className="mode songs">
      <SongList />
      <p id="sheet-hint" className="small" hidden={now.playable}>Expanda a partitura e dê um duplo clique numa nota para ver como ela se faz no sax.</p>
      <div className="twin">
        <label id="song-part-row" hidden={!now.parts}><span>{now.parts?.label ?? 'Parte'}</span><RichSelect id="song-part" options={now.parts?.options ?? NONE} onPick={choosePart} /></label>
        <label id="song-tone-row" title="Muda a música toda, com quem toca junto. O nome é o do tom escrito para o sax alto" hidden={!now.tones}><span>{now.tones?.label ?? 'Tom'}</span><RichSelect id="song-tone" options={now.tones?.options ?? NONE} onPick={(n) => chooseTone(Number(n))} /></label>
      </div>
      <div className="pair" id="song-extras">
        <button id="song-original" aria-pressed={now.original} hidden={!now.both} onClick={() => showOriginal(!now.original)}>Página original</button>
        <button id="song-band" {...now.band} onClick={(event) => openSongBand(event.currentTarget)} />
        <button id="song-video" onClick={openSongVideo}>Gerar vídeo</button>
      </div>
      <div id="song-controls">
        <label className="range"><span>Andamento <output id="tempo-value">{`${now.tempo}%`}</output></span><Slider id="tempo" min={Math.min(50, now.tempo)} max={Math.max(130, now.tempo)} step={5} value={now.tempo} title={now.foot} onSlide={(n) => setPref('tempo', n)} onRest={tempoRest} /></label>
        <div className="pair" id="tempo-quick">
          <button id="tempo-half" onClick={halfTime}>½ tempo</button>
          <button id="tempo-original" onClick={originalTempo}>Original</button>
        </div>
        <label className="number" id="song-bpm-row" hidden={!now.auto}><span>Semínimas por minuto</span><NumberField id="song-bpm" min={30} max={300} step={1} value={now.bpm} onCommit={setBpm} /></label>
        <Tick id="guide" on={now.guide} onToggle={(on) => setPref('guide', on)}>Mostrar as teclas da próxima nota</Tick>
        <Tick id="in-time" title="A música anda sozinha e o site marca na partitura o que saiu no tempo" on={now.inTime} onToggle={(on) => setPref('inTime', on)}>Tocar no tempo da música</Tick>
        <Tick id="metronome" on={now.metronome} onToggle={(on) => { setPref('metronome', on); void bandChanged(); }}>Metrônomo ao ouvir</Tick>
        <div className="pair">
          <button id="song-restart" onClick={restartSong}>Recomeçar</button>
          <button id="song-play" className="primary" onClick={playSong}>{now.taking ? 'Parar' : 'Tocar'}</button>
          <button id="song-listen" onClick={listenSong}>{now.listen}</button>
        </div>
      </div>
    </div>
  );
}
const NONE: never[] = [];

const ALL_PIECES = GROUPS.flatMap((g) => g.items);
const PIECE_GROUPS = GROUPS.map(({ name, items }) => ({ name, items: items.map((m) => ({ id: m.id, title: m.name, about: m.key && `tecla ${LETTERS[m.key]}` })) }));
function Mechanisms() {
  const chosen = useSite(() => state.piece?.m.id);
  const [spread, setSpread] = useState(100);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { if (chosen && list.current) keepInView(list.current, list.current.querySelector('[aria-pressed="true"]'), 34); }, [chosen]);
  return (
    <div className="mode mechanisms">
      <div id="mech-list" role="group" aria-label="Escolher mecanismo" ref={list}><Shelf apart groups={PIECE_GROUPS} chosen={chosen} onPick={(id) => void openMechanism(ALL_PIECES.find((m) => m.id === id))} /></div>
      <label className="range" id="mech-spread"><span>Separar as peças</span><Slider id="spread" min={0} max={100} value={spread} onSlide={(n) => { setSpread(n); spreadParts(n / 100); }} /></label>
    </div>
  );
}

function Run() {
  const { on, count, tongue } = useSite(() => ({ on: !!state.run, count: state.count, tongue: !!state.run?.tongue && !state.ear }));
  return (
    <div id="run" hidden={!on}>
      <p id="run-count">{count}</p>
      <div className="pair">
        <button id="reveal" onClick={reveal}>Ver as teclas</button>
        <button id="tongue" hidden={!tongue} onClick={() => evaluate(true)}>Repetir nota</button>
        <button onClick={quit}>Parar</button>
      </div>
    </div>
  );
}
