// A barra da partitura em tela cheia.
import { openSongBand } from '../app/band-controls.ts';
import { flipInTime, listenSong, playSong, showOriginal, tempoRest } from '../app/buttons.ts';
import { editSong } from '../app/correct.ts';
import { grouped } from '../app/group-view.ts';
import { expand, setPeek } from '../app/modes.ts';
import { choosePart } from '../app/my-scores.ts';
import { barNumber, flipFaster, flipLoop } from '../app/repeat.ts';
import { toggleEar } from '../app/sax-ear.ts';
import { base, fixable, isSheet, playable, song } from '../app/screen.ts';
import { bandButton, footTempo, listenWord, partsShown } from '../app/song-view.ts';
import { useSite } from '../app/site.ts';
import { state } from '../app/state.ts';
import { prefs, setPref } from '../app/storage.ts';
import { chooseTone, tones } from '../app/transpose.ts';
import { RichSelect } from '../ui/fields.tsx';
import { Slider } from '../ui/range.tsx';
import { EditTools, Signs } from './EditTools.tsx';

export function ScoreBar() {
  const { open, desk } = useSite(() => ({ open: state.unfolded, desk: state.desk }));
  return (
    <>
      <button id="score-expand" aria-keyshortcuts="P" onClick={() => expand(true)}>Expandir partitura</button>
      <div id="score-bar" hidden={!open}>
        <Status />
        {!desk && <><Signs /><EditTools /></>}
        <Tools />
      </div>
    </>
  );
}

function Status() {
  const { note, status } = useSite(() => ({ note: state.heading.text, status: state.message.text || (state.run ? state.count : '') }));
  return <p><strong id="bar-note">{note}</strong> <span id="bar-status">{status}</span></p>;
}

function loopWords() {
  const loop = state.mode === 'songs' && state.loop?.song === song().id ? state.loop : null;
  if (!loop) return { on: false, words: state.marking ? 'Cancelar' : 'Repetir trecho' };
  const from = barNumber(loop.from), to = barNumber(loop.to);
  return { on: true, words: loop.from === loop.to ? `Repetindo o ${from}` : `Repetindo ${from} a ${to}` };
}

function Tools() {
  const now = useSite(() => ({
    parts: partsShown(), tones: tones(), band: bandButton('bar-band'), group: grouped(), grouping: !!state.grouping,
    tempo: prefs.tempo, foot: footTempo(), inTime: prefs.inTime, playing: !!(state.run || state.take), listen: listenWord(),
    loop: loopWords(), marking: !!state.marking, playable: playable(), faster: prefs.faster,
    both: state.mode === 'songs' && song().kind === 'sheet' && playable(), original: prefs.original,
    can: state.mode === 'songs' && playable() && !isSheet(), edit: !fixable() ? 'Editar uma cópia' : base().kind === 'made' ? 'Editar' : 'Corrigir notas', editing: state.editing,
    ear: !!state.ear, peek: state.peeked,
  }));
  return (
    <>
      <div className="twin">
        <label id="bar-part-row" hidden={!now.parts}><span>{now.parts?.label ?? 'Parte'}</span><RichSelect id="bar-part" options={now.parts?.options ?? NONE} onPick={choosePart} /></label>
        <label id="bar-tone-row" title="Muda a música toda, com quem toca junto. O nome é o do tom escrito para o sax alto" hidden={!now.tones}><span>{now.tones?.label ?? 'Tom'}</span><RichSelect id="bar-tone" options={now.tones?.options ?? NONE} onPick={(n) => chooseTone(Number(n))} /></label>
      </div>
      <label className="range"><span>Andamento <output id="bar-tempo-value">{`${now.tempo}%`}</output></span><Slider id="bar-tempo" min={Math.min(50, now.tempo)} max={Math.max(130, now.tempo)} step={5} value={now.tempo} title={now.foot} onSlide={(n) => setPref('tempo', n)} onRest={tempoRest} /></label>
      <button id="bar-time" aria-pressed={now.inTime} title="A música anda sozinha e o site marca na partitura o que saiu no tempo" onClick={flipInTime}>No tempo</button>
      <button id="bar-play" className="primary" onClick={playSong}>{now.playing ? 'Parar' : 'Tocar'}</button>
      <button id="bar-listen" onClick={listenSong}>{now.listen}</button>
      <button id="bar-band" {...now.band} onClick={(event) => openSongBand(event.currentTarget)} />
      <button id="bar-group" aria-expanded={now.grouping} aria-controls="group" className={now.group?.size ? 'has-band' : ''} title="Ver a pauta de mais de um músico ao mesmo tempo" hidden={!now.group} onClick={(event) => { state.grouping = state.grouping ? null : event.currentTarget; }}>{now.group?.name ?? 'Ver em grupo'}</button>
      <button id="bar-loop" aria-pressed={now.loop.on || now.marking} title="Tocar ou ouvir um pedaço em laço" hidden={!now.playable} onClick={flipLoop}>{now.loop.words}</button>
      <button id="bar-faster" aria-pressed={now.faster} title="Ouvir cada volta 5% mais rápido, até o andamento da música" hidden={!now.loop.on} onClick={flipFaster}>Acelerar</button>
      <button id="bar-original" aria-pressed={now.original} title="Trocar entre a pauta do site e a página da sua partitura" hidden={!now.both} onClick={() => showOriginal(!now.original)}>Página original</button>
      <button id="bar-edit" aria-pressed={now.editing} title="Consertar o que o site leu errado na página" hidden={!now.can} onClick={editSong}>{now.edit}</button>
      <button id="bar-ear" aria-pressed={now.ear} title="Reconhecer pelo microfone as notas que você toca no sax" onClick={() => void toggleEar()}>Ouvir meu sax</button>
      <button id="bar-peek" aria-pressed={now.peek} aria-keyshortcuts="O" title="Mostrar o sax com a digitação da nota (tecla O)" onClick={() => setPeek(!state.peek)}>Ver no sax</button>
      <button id="bar-close" title="Voltar à tela normal (Esc)" onClick={() => expand(false)}>Fechar</button>
    </>
  );
}
const NONE: never[] = [];
