// Guitarra: a estante, a folha, de onde ver e a bandeja. O estado fica em src/guitar/guitar-store.ts.
import { memo, useEffect, useImperativeHandle, useRef, type MouseEvent, type ReactNode } from 'react';
import { useSite } from '../app/site.ts';
import { state } from '../app/state.ts';
import { guitar, useGuitar, type GuitarPage, type SheetHandle } from '../guitar/guitar-store.ts';
import { Choices } from '../ui/choices.tsx';
import { drift, hold, holding, rest, watch } from '../ui/drift.ts';
import { Slider } from '../ui/range.tsx';
import { Shelf } from '../ui/shelf.tsx';
import { VersionPick } from './VersionPick.tsx';
import { useAppClass } from './app-class.ts';

const VIEWS = [{ id: 'frente', label: 'De frente' }, { id: 'olhos', label: 'De quem toca' }, { id: 'esquerda', label: 'Mão esquerda' }, { id: 'direita', label: 'Mão direita' }];

// As linhas já vêm em SVG; só refaz quando a folha muda, e não a cada mudança da tela.
const Systems = memo(({ systems }: { systems: string[] }) => <Score html={systems.join('')} />);
const Score = ({ html, children }: { html?: string; children?: ReactNode }) => (
  <div id="guitar-score" {...(html == null ? { children } : { dangerouslySetInnerHTML: { __html: html } })} />
);

function ChordCards() {
  const chord = useGuitar((s) => s.chord);
  if (!chord) return null;
  return (
    <Score>
      <div className="chord-title"><h2>{chord.name}</h2><p>{chord.about}</p><p>{chord.notes}</p></div>
      {chord.shapes.map(({ drawing, label }, i) => (
        <button key={`${chord.root}${chord.kind}${i}`} className="chord-card" aria-pressed={i === chord.shape} onClick={() => guitar.act.shape?.(i)}>
          <span className="chord-drawing" dangerouslySetInnerHTML={{ __html: drawing }} />{label}
        </button>
      ))}
    </Score>
  );
}

function Sheet({ page }: { page: GuitarPage | null }) {
  const tempo = useGuitar((s) => s.tempo), wide = useGuitar((s) => s.wide);
  const box = useRef<HTMLElement>(null), marked = useRef<SVGElement[]>([]), wait = useRef<SVGElement | null>(null);
  // A nota que soa muda dezenas de vezes por compasso: acende direto no desenho, sem refazer a folha.
  useImperativeHandle<SheetHandle | null, SheetHandle>((handle) => { guitar.sheet = handle; }, () => ({
    mark(spot, follow = false) {
      const sheet = box.current;
      if (!sheet) return;
      for (const g of marked.current) g.classList.remove('current');
      wait.current?.remove();
      if (typeof spot === 'number') marked.current = [...sheet.querySelectorAll<SVGElement>(`.note[data-i='${spot}']`)];
      else {
        const system = sheet.querySelectorAll<SVGSVGElement>('svg.system')[spot.row ?? 0];
        if (!system) return;
        const rect = wait.current = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        for (const [name, value] of Object.entries({ class: 'wait', x: (spot.x ?? 0) - 11, y: 18, width: 22, height: Number(system.getAttribute('viewBox')?.split(' ')[3]) - 24, rx: 7 })) rect.setAttribute(name, String(value));
        system.prepend(rect);
        marked.current = [rect];
      }
      for (const g of marked.current) g.classList.add('current');
      const [first] = marked.current;
      if (!follow || !first) return;
      const seen = sheet.getBoundingClientRect(), row = first.closest('svg')!.getBoundingClientRect(), place = first.getBoundingClientRect();
      if (holding(sheet)) return;
      if (useGuitar.getState().wide) { if (row.top < seen.top || row.bottom > seen.bottom) { hold(sheet); sheet.scrollTop += row.top - seen.top - 8; } } else { if (place.left < seen.left + 40 || place.right > seen.right - seen.width * 0.25) { hold(sheet); sheet.scrollLeft += place.left - seen.left - seen.width * 0.2; } else if (useGuitar.getState().playing) drift(sheet, place.left); }
    },
    top() { if (box.current) box.current.scrollTop = box.current.scrollLeft = 0; },
  }), []);
  const pick = (event: MouseEvent) => { const note = (event.target as Element).closest<SVGElement>('.note'); if (note) guitar.act.touch?.(Number(note.dataset.i)); };
  const playing = useGuitar((s) => s.playing);
  useEffect(() => { watch(box.current); }, []);
  useEffect(() => { if (!playing) rest(box.current); }, [playing]);
  return (
    <>
      <section id="guitar-sheet" ref={box} className={page?.chords ? 'chords' : undefined} aria-label="Partitura e tablatura da guitarra" onClick={page?.chords ? undefined : pick}>
        <div className="leaf">
          <div className="leaf-head"><h2 id="guitar-name">{page?.title}</h2><p id="guitar-by">{page?.by}</p><p id="guitar-mark">{page && !page.chords ? `♩ = ${Math.round(tempo)}` : ''}</p></div>
          {page?.chords ? <ChordCards /> : <Systems key="systems" systems={page?.systems ?? NONE} />}
        </div>
      </section>
      <button id="guitar-expand" aria-keyshortcuts="P" hidden={!!page?.chords} onClick={() => guitar.act.expand?.()}>{wide ? 'Recolher partitura' : 'Expandir partitura'}</button>
    </>
  );
}
const NONE: string[] = [];

// A música aparece uma vez na estante; qual das guitarras dela está na tela se escolhe aqui, com ela tocando ou não.
function Parts() {
  const parts = useGuitar((s) => s.parts), part = useGuitar((s) => s.part);
  if (parts.length < 2) return null;
  return (
    <div id="guitar-parts" role="group" aria-label="Qual guitarra tocar">
      <span>Guitarra na tela</span>
      <div><Choices mark="part" chosen={part} onPick={(id) => guitar.act.switchPart?.(id)} options={parts.map(({ id, name }) => ({ id, label: name }))} /></div>
    </div>
  );
}

function Views() {
  const view = useGuitar((s) => s.view);
  return <div id="guitar-views" role="group" aria-label="De onde ver a guitarra"><Choices mark="view" options={VIEWS} chosen={view} onPick={(id) => guitar.act.view?.(id)} /></div>;
}

function ChordTray() {
  const chord = useGuitar((s) => s.chord), shown = useGuitar((s) => !!s.page?.chords);
  return (
    <div id="guitar-chords" hidden={!shown}>
      <div id="guitar-roots" role="group" aria-label="Nota do acorde">{chord && <Choices chosen={chord.root} options={chord.roots} onPick={(id, button) => { guitar.act.root?.(id); button.blur(); }} />}</div>
      <div id="guitar-kinds" role="group" aria-label="Tipo do acorde">{chord && <Choices chosen={chord.kind} options={chord.kinds} onPick={(id, button) => { guitar.act.kind?.(id); button.blur(); }} />}</div>
      <div id="guitar-strums"><button id="guitar-down" className="primary" title="Seta para baixo" onClick={() => guitar.act.strum?.(true)}>Palhetada para baixo</button><button id="guitar-up" title="Seta para cima" onClick={() => guitar.act.strum?.(false)}>Palhetada para cima</button></div>
    </div>
  );
}

function PlayControls() {
  const mixing = useSite(() => state.band?.opener.id === 'guitar-mix');
  const playing = useGuitar((s) => s.playing), tempo = useGuitar((s) => s.tempo), band = useGuitar((s) => s.band), chords = useGuitar((s) => !!s.page?.chords);
  return (
    <div id="guitar-play" hidden={chords}>
      <button id="guitar-start" className="primary" onClick={() => guitar.act.toggle?.()}>{playing === 'song' ? 'Pausar' : 'Tocar'}</button>
      <button id="guitar-loop" aria-pressed={playing === 'bar'} onClick={() => guitar.act.loop?.()}>Ouvir o compasso</button>
      <VersionPick id="guitar-version" />
      <label className="range"><span>Andamento <output id="guitar-bpm">{Math.round(tempo)}</output></span><Slider id="guitar-tempo" min={40} max={220} step={1} value={tempo} onSlide={(bpm) => guitar.act.tempo?.(bpm)} onRest={() => guitar.act.tempoSet?.()} /></label>
      <button id="guitar-mix" className={band?.picked ? 'has-band' : undefined} aria-expanded={mixing} aria-controls="band" title="Escolher os outros instrumentos e o volume de cada um" hidden={!band?.total} onClick={(event) => guitar.act.band?.(event.currentTarget)}>{band ? `Ouvir junto (${band.picked} de ${band.total})` : 'Ouvir junto'}</button>
    </div>
  );
}

export function GuitarScreen() {
  const groups = useGuitar((s) => s.groups), chosen = useGuitar((s) => s.chosen), page = useGuitar((s) => s.page);
  const hint = useGuitar((s) => s.hint), say = useGuitar((s) => s.say), wide = useGuitar((s) => s.wide);
  useAppClass('guitar-wide', wide && !page?.chords);
  return (
    <>
      <aside id="guitar-shelf" aria-label="Guitarra">
        <div id="guitar-list" role="group" aria-label="Escolher o que tocar na guitarra">
          <Shelf groups={groups} chosen={chosen} onPick={(id, button) => { guitar.act.choose?.(id); button.blur(); }} />
        </div>
      </aside>
      <Sheet page={page} />
      <Views />
      <p id="guitar-say" role="status">{say}</p>
      <div id="guitar-tray">
        <Parts />
        <ChordTray />
        <p id="guitar-hint" aria-live="polite">{hint}</p>
        <PlayControls />
      </div>
    </>
  );
}
