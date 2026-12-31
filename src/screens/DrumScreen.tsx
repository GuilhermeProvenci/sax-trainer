// Bateria: a estante, a folha, de onde ver e a bandeja. O estado fica em src/drums/drum-store.ts.
import { memo } from 'react';
import { openDrumBand } from '../app/band-controls.ts';
import { drumView } from '../app/settings.ts';
import { openDrumVideo } from '../app/make-video.ts';
import { useSite } from '../app/site.ts';
import { state } from '../app/state.ts';
import { DRUM_ICONS } from '../drums/drum-icons.ts';
import { PIECES } from '../drums/drum-score.ts';
import { drums, useDrums } from '../drums/drum-store.ts';
import { Choices } from '../ui/choices.tsx';
import { Field, Options } from '../ui/fields.tsx';
import { Slider } from '../ui/range.tsx';
import { Shelf } from '../ui/shelf.tsx';
import { VersionPick } from './VersionPick.tsx';
import { useAppClass } from './app-class.ts';

export function DrumScreen() {
  const wide = useDrums((s) => s.wide), fixed = useDrums((s) => !!s.page && !s.page.mine);
  // como no sax: quem só toca vê o kit grande e a pauta numa faixa embaixo; quem escreve, a mesa
  const playing = useSite(() => state.mode === 'drums') && fixed;
  useAppClass('drum-view', playing && !wide);
  useAppClass('drum-wide', playing && wide);
  return (
    <>
      <DrumShelf />
      <Tools fixed={fixed} />
      <Sheet />
      <button id="drum-expand" aria-keyshortcuts="P" hidden={!fixed} onClick={() => drums.act.expand?.()}>{wide ? 'Recolher partitura' : 'Expandir partitura'}</button>
      <Views />
      <Say />
      <Tray fixed={fixed} />
    </>
  );
}

const METERS = ['4/4', '3/4', '2/4', '6/8', '12/8'].map((id) => ({ id, name: id }));
const ALONE = { id: '', name: 'Nenhuma música' };
function DrumShelf() {
  const groups = useDrums((s) => s.groups), chosen = useDrums((s) => s.chosen), songs = useDrums((s) => s.songs), mine = useDrums((s) => s.page?.mine);
  return (
    <aside id="drum-shelf" aria-label="Baterias">
      <div id="drum-start">
        <button id="drums-new" className="primary" onClick={() => drums.act.fresh?.()}>Escrever do zero</button>
        <button id="drums-copy" onClick={() => drums.act.copy?.()}>{mine ? 'Duplicar' : 'Editar uma cópia'}</button>
      </div>
      <div id="drum-list" role="group" aria-label="Escolher bateria"><Shelf groups={groups} chosen={chosen} onPick={(id) => drums.act.choose?.(id)} /></div>
      <div id="drum-about" hidden={!mine}>
        <label>Compasso<select id="drums-meter" value={mine?.meter ?? '4/4'} onChange={(event) => drums.act.meter?.(event.currentTarget.value)}><Options list={METERS} /></select></label>
        <label>Toca com<select id="drums-song" value={mine?.song ?? ''} onChange={(event) => drums.act.link?.(event.currentTarget.value)}><Options list={[ALONE, ...songs]} /></select></label>
        <button id="drums-delete" className="quiet" onClick={() => drums.act.remove?.()}>Apagar esta bateria</button>
      </div>
    </aside>
  );
}

function Tools({ fixed }: { fixed: boolean }) {
  const paste = useDrums((s) => s.canPaste), undo = useDrums((s) => s.canUndo), redo = useDrums((s) => s.canRedo);
  const { act } = drums;
  return (
    <div id="drum-tools" className={fixed ? 'fixed' : ''} role="toolbar" aria-label="Escrever bateria">
      <button id="drum-undo" title="Desfazer (Ctrl Z)" disabled={!undo} onClick={() => act.undo?.()}>Desfazer</button>
      <button id="drum-redo" title="Refazer (Ctrl Y)" disabled={!redo} onClick={() => act.redo?.()}>Refazer</button>
      <button id="drum-copy" title="Copiar o compasso (Ctrl C)" onClick={() => act.bar?.('copy')}>Copiar</button>
      <button id="drum-paste" title="Colar no compasso (Ctrl V)" disabled={!paste} onClick={() => act.bar?.('paste')}>Colar</button>
      <button id="drum-again" title="Repetir o compasso logo depois (Ctrl D)" onClick={() => act.bar?.('again')}>Repetir</button>
      <button id="drum-add" onClick={() => act.bar?.('add')}>Novo compasso</button>
      <button id="drum-clear" onClick={() => act.bar?.('clear')}>Limpar</button>
      <button id="drum-cut" onClick={() => act.bar?.('cut')}>Tirar compasso</button>
    </div>
  );
}

// As linhas já vêm em SVG; só refaz quando a pauta muda, e não a cada mudança da tela.
const Systems = memo(({ systems }: { systems: string[] }) => (
  <div
    id="drum-sheet-score"
    ref={(el) => { drums.score = el; }}
    onClick={(event) => drums.act.touch?.(event.nativeEvent)}
    onPointerMove={(event) => drums.act.hover?.(event.nativeEvent)}
    onPointerLeave={() => drums.act.hover?.(null)}
    dangerouslySetInnerHTML={{ __html: systems.join('') }}
  />
));
function Sheet() {
  const page = useDrums((s) => s.page), systems = useDrums((s) => s.systems), tempo = useDrums((s) => s.tempo);
  return (
    <section id="drum-sheet" aria-label="Partitura de bateria" ref={(el) => { drums.sheet = el; }}>
      <div className="leaf">
        <div className="leaf-head">
          <Field name="title" id="drums-name" maxLength={80} autoComplete="off" aria-label="Nome da bateria" readOnly={!!page && !page.mine} value={page?.title ?? ''} onCommit={(title) => drums.act.rename?.(title)} />
          <p id="drums-by">{page?.by}</p>
          <p id="drums-mark">{page && `♩ = ${Math.round(tempo)}`}</p>
        </div>
        <Systems systems={systems} />
      </div>
    </section>
  );
}

const VIEWS = [{ id: 'banco', label: 'Do banco' }, { id: 'frente', label: 'De frente' }, { id: 'pes', label: 'Os pedais' }];
function Views() {
  const view = useSite(() => state.drums?.view ?? 'banco');
  return <div id="drum-views" role="group" aria-label="De onde ver a bateria"><Choices mark="view" options={VIEWS} chosen={view} onPick={drumView} /></div>;
}
function Say() {
  const say = useDrums((s) => s.say);
  return <p id="drum-say" role="status">{say}</p>;
}

const FIGURES = ([[1, 0, 'Semínima'], [0.5, 1, 'Colcheia'], [0.25, 2, 'Semicolcheia']] as const).map(([id, flags, label]) => ({
  id: id as number,
  hint: label,
  spoken: label,
  drawing: `<svg viewBox="0 0 18 30" aria-hidden="true"><ellipse cx="7" cy="24" rx="5" ry="3.6" transform="rotate(-20 7 24)"/><path d="M11.6 22.5V3" fill="none" stroke-width="1.6"/>${Array.from({ length: flags }, (_, i) => `<path d="M11.6 ${3 + i * 5}c1 4 5 4 4.6 9" fill="none" stroke-width="1.8"/>`).join('')}</svg>`,
}));
const FORCES = [{ id: 'fraco', label: 'Fraco' }, { id: 'normal', label: 'Normal' }, { id: 'acento', label: 'Acento' }];

function Tray({ fixed }: { fixed: boolean }) {
  const { tempo, playing, hint, band, silent, page } = useDrums();
  const opened = useSite(() => state.band?.opener.id === 'drums-mix');
  const { act } = drums;
  return (
    <div id="drum-tray" className={fixed ? 'fixed' : ''}>
      <div id="drum-write">
        <div id="drums-pads" role="group" aria-label="Peças do kit"><Pads /></div>
        <div className="drum-pen">
          <Strokes />
          <p id="drums-hint">{hint}</p>
        </div>
      </div>
      <div id="drum-play">
        <button id="drums-play" className="primary" onClick={() => act.toggle?.()}>{playing === 'all' ? 'Pausar' : 'Tocar'}</button>
        <button id="drum-loop" aria-pressed={playing === 'bar'} onClick={() => act.loop?.()}>Ouvir o compasso</button>
        <VersionPick id="drums-version" />
        <label className="range"><span>Andamento <output id="drums-bpm">{page && Math.round(tempo)}</output></span><Slider id="drums-tempo" min={40} max={220} step={1} value={tempo} onSlide={(bpm) => act.tempo?.(bpm)} onRest={() => act.tempoSet?.()} /></label>
        <button id="drums-mix" aria-expanded={opened} aria-controls="band" title="Escolher os outros instrumentos e o volume de cada um" className={band?.picked ? 'has-band' : ''} hidden={!band} onClick={(event) => openDrumBand(event.currentTarget)}>{band ? `Ouvir junto (${band.picked} de ${band.total})` : 'Ouvir junto'}</button>
        <button id="drums-video" title="Fazer um vídeo da bateria, sozinha ou com o sax" disabled={silent} onClick={openDrumVideo}>Gerar vídeo</button>
      </div>
    </div>
  );
}

const ALL_PADS = new Map(PIECES.map((p) => [p.piece as string, {
  id: p.piece as string,
  drawing: `<i><svg viewBox="0 0 30 30" aria-hidden="true">${DRUM_ICONS[p.piece]}</svg></i>${p.short ?? p.label}`,
  hint: p.key ? `${p.label} (tecla ${p.key})` : p.label,
}]));
function Pads() {
  const pads = useDrums((s) => s.pads), pen = useDrums((s) => s.pen);
  return <Choices mark="piece" chosen={pen} options={pads.map((piece) => ALL_PADS.get(piece)!)} onPick={(piece, button) => { drums.act.press?.(piece); button.blur(); }} />;
}
function Strokes() {
  const figure = useDrums((s) => s.figure), force = useDrums((s) => s.force);
  return <>
    <div id="drum-figure" role="group" aria-label="Figura"><Choices mark="value" options={FIGURES} chosen={figure} onPick={(id) => drums.act.figure?.(id)} /></div>
    <div id="drum-force" role="group" aria-label="Força do toque"><Choices mark="value" options={FORCES} chosen={force} onPick={(id) => drums.act.force?.(id)} /></div>
  </>;
}
