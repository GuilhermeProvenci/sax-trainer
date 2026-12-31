// A mesa de escrever partituras.
import { setBpm } from '../app/band-controls.ts';
import { dropSong } from '../app/buttons.ts';
import { redoEdit, undoEdit } from '../app/correct.ts';
import { listDraft, listenDesk, practiceDesk } from '../app/desk.ts';
import { closeIdeas, drawIdeas, ideasAbout, nextIdeas, openIdeas, takeIdea } from '../app/ideas-panel.ts';
import { setKey, setMeter } from '../app/leaf-tools.ts';
import { filmPicked } from '../app/make-video.ts';
import { openSong } from '../app/modes.ts';
import { adder, copyToEdit } from '../app/my-copies.ts';
import { pasteHere, picked, pickMore, usePicked } from '../app/passage.ts';
import { base, fixable, name, playable, plural } from '../app/screen.ts';
import { useSite } from '../app/site.ts';
import { state } from '../app/state.ts';
import { mine } from '../app/storage.ts';
import { accidentals } from '../app/transpose.ts';
import { cutBar, newBar } from '../app/write-notes.ts';
import { KINDS } from '../music/ideas.ts';
import { TONES, toneOf } from '../music/tone.ts';
import { partOf } from '../score/sheet-parts.ts';
import { Choices, type Choice } from '../ui/choices.tsx';
import { NumberField, Options } from '../ui/fields.tsx';
import { Shelf } from '../ui/shelf.tsx';
import { EditTools, useEdited } from './EditTools.tsx';

export function Desk() {
  return (
    <>
      <DeskShelf />
      <DeskTools />
      <Say />
      <Tray />
    </>
  );
}

function Say() {
  const { text, kind } = useSite(() => (state.desk ? state.message : { text: '', kind: state.message.kind }));
  return <p id="desk-say" role="status" className={kind}>{text}</p>;
}

const METERS = ['4/4', '3/4', '2/4', '6/8', '9/8', '12/8', '2/2', '5/4'];
// A partitura aberta, quando é da pessoa: o que se muda nela inteira.
function aboutMine() {
  const s = base();
  if (!state.desk || !mine.includes(s)) return null;
  return {
    listed: !s.draft, fixed: !fixable() || !!partOf(s).data.order, meter: s.meter, bpm: s.bpm ?? 100,
    keys: TONES.map((n) => { const { tonic, mode: kind, key } = toneOf(s, n); return { id: String(n), name: tonic ? `${name(`${tonic}4`)} ${kind}` : accidentals(key) }; }),
    meters: [...new Set([s.meter, ...METERS])].map((m) => ({ id: m, name: m })),
  };
}
function DeskShelf() {
  const { chosen, items, about } = useSite(() => ({
    chosen: base().id,
    items: [...mine].reverse().map((s) => {
      const bars = (s.items.at(-1)?.bar ?? -1) + 1;
      return { id: s.id, title: s.title, about: bars ? `${plural(bars, 'compasso', 'compassos')}, ${s.meter}${s.draft ? '' : ', em Músicas'}` : 'Só a página' };
    }),
    about: aboutMine(),
  }));
  return (
    <aside id="shelf" aria-label="Suas partituras">
      <div id="shelf-start">
        <button data-start="new" className="primary" onClick={() => adder.open(null, 'new')}>Escrever do zero</button>
        <button data-start="find" onClick={() => adder.open(null, 'find')}>Buscar na internet</button>
        <button data-start="file" onClick={() => adder.open(null, 'file')}>Abrir arquivo</button>
      </div>
      <div id="shelf-list" role="group" aria-label="Escolher partitura"><Shelf groups={[{ items }]} chosen={chosen} onPick={openSong} empty="O que você escrever ou trazer fica guardado aqui, neste navegador." /></div>
      <div id="shelf-about" hidden={!about}>
        <label className="switch"><span>Guardar em Músicas</span><input type="checkbox" role="switch" id="desk-listed" checked={!!about?.listed} onChange={(event) => listDraft(event.currentTarget.checked)} /></label>
        <label>Tom<select id="desk-key" value="0" disabled={!about || about.fixed} onChange={(event) => setKey(Number(event.currentTarget.value))}><Options list={about?.keys ?? []} /></select></label>
        <label>Compasso<select id="desk-meter" value={about?.meter} disabled={!about || about.fixed} onChange={(event) => setMeter(event.currentTarget.value)}><Options list={about?.meters ?? []} /></select></label>
        <label>Semínimas por minuto<NumberField id="desk-bpm" min={30} max={300} value={about?.bpm ?? ''} onCommit={setBpm} /></label>
        <button id="desk-remove" className="quiet" onClick={dropSong}>Apagar esta partitura</button>
      </div>
    </aside>
  );
}

function DeskTools() {
  const { hidden, some, clip } = useSite(() => ({ hidden: !mine.includes(base()) || !fixable(), some: picked()?.count, clip: !!state.clip }));
  const edited = useEdited();
  return (
    <div id="desk-tools" role="toolbar" aria-label="Partitura" hidden={hidden}>
      <button id="desk-undo" title="Desfazer (Ctrl Z)" disabled={!!edited && !edited.undo} onClick={undoEdit}>Desfazer</button>
      <button id="desk-redo" title="Refazer (Ctrl Y)" disabled={!!edited && !edited.redo} onClick={redoEdit}>Refazer</button>
      <button id="desk-pick" title="Ou arraste o mouse por cima das notas" onClick={pickMore}>{some ? 'Marcar mais um' : 'Marcar compasso'}</button>
      <button id="desk-paste" title="Colar a partir da nota marcada (Ctrl V)" hidden={!clip} onClick={pasteHere}>Colar</button>
      <button id="desk-bar-add" title="Um compasso vazio depois deste" onClick={newBar}>Novo compasso</button>
      <button id="desk-bar-cut" title="Apagar este compasso inteiro" onClick={cutBar}>Tirar compasso</button>
      <button id="desk-ideas" title="Três ideias que combinam com a música, para este compasso ou para os marcados" onClick={openIdeas}>{some && some > 1 ? `Gerar ${some} compassos` : 'Gerar compasso'}</button>
    </div>
  );
}

function Tray() {
  const { desk, own, copy, tools, some, listening } = useSite(() => {
    const own = mine.includes(base());
    return { desk: state.desk, own, copy: own && !fixable() && playable(), tools: own && fixable(), some: !!picked(), listening: state.listening };
  });
  return (
    <div id="tray" hidden={desk && !own}>
      <p id="tray-copy" hidden={!copy}>Esta veio pronta de um arquivo. <button id="desk-copy" onClick={copyToEdit}>Editar uma cópia</button></p>
      <div id="tray-tools" hidden={desk && !tools}>{desk && <EditTools withSigns />}</div>
      <Picked />
      <Ideas />
      <div id="tray-play">
        <button id="desk-listen" className="primary" onClick={listenDesk}>{listening ? (some ? 'Parar' : 'Pausar') : some ? 'Ouvir trecho' : 'Ouvir'}</button>
        <button id="desk-practice" onClick={practiceDesk}>{some ? 'Praticar trecho' : 'Praticar'}</button>
        <button id="desk-video" onClick={filmPicked}>Gerar vídeo</button>
      </div>
    </div>
  );
}

// O que se faz com o trecho marcado.
const MORE = [['octave-up', 'Oitava acima'], ['octave-down', 'Oitava abaixo'], ['half-up', 'Meio tom acima'], ['half-down', 'Meio tom abaixo'], ['mirror', 'Espelhar: o que sobe desce'], ['backwards', 'De trás para a frente']];
function Picked() {
  const { now, idea } = useSite(() => ({ now: picked(), idea: !!state.idea }));
  const tool = (id: string, title: string, words: string) => <button data-pick={id} title={title} onClick={() => usePicked(id)}>{words}</button>;
  return (
    <div id="pick" role="group" aria-label="Trecho marcado" hidden={!now || idea}>
      <span id="pick-about" role="status">{now?.about}</span>
      {tool('copy', 'Ctrl C', 'Copiar')}
      {tool('cut', 'Ctrl X', 'Recortar')}
      {tool('duplicate', 'Repetir logo depois (Ctrl D)', 'Repetir')}
      {tool('up', 'Uma nota acima na escala (seta para cima)', 'Subir')}
      {tool('down', 'Uma nota abaixo na escala (seta para baixo)', 'Descer')}
      <select id="pick-more" aria-label="Mudar o trecho" value="" onChange={(event) => { if (event.currentTarget.value) usePicked(event.currentTarget.value); event.currentTarget.blur(); }}>
        <option value="">Transformar</option>
        {MORE.map(([id, words]) => <option key={id} value={id}>{words}</option>)}
      </select>
      {tool('clear', 'Trocar por pausas (Delete)', 'Apagar notas')}
      {tool('remove', 'Tirar estes compassos da música', now?.count === 1 ? 'Tirar compasso' : 'Tirar compassos')}
      {tool('none', 'Esc', 'Desmarcar')}
    </div>
  );
}

// Três ideias para um compasso, ou para os marcados.
const IDEA_KINDS = KINDS.map(([id, label]) => ({ id: id!, label }));
function Ideas() {
  const now = useSite(() => state.idea && { ...ideasAbout(), kind: state.idea.kind as string, cards: state.idea.cards as Choice<number>[], used: state.idea.used as number });
  return (
    <div id="ideas" role="group" aria-label="Gerar compasso" hidden={!now}>
      <div id="ideas-head">
        <strong id="ideas-about">{now?.about}</strong>
        <div id="ideas-kinds" role="group" aria-label="Que tipo de ideia"><Choices mark="kind" options={IDEA_KINDS} chosen={now?.kind} onPick={(kind) => drawIdeas({ kind })} /></div>
        <button id="ideas-more" onClick={() => drawIdeas()}>Outras ideias</button>
        <button id="ideas-next" onClick={nextIdeas}>{now?.next ?? 'Próximo compasso'}</button>
        <button id="ideas-close" className="quiet" onClick={closeIdeas}>Pronto</button>
      </div>
      <div id="ideas-list"><Choices options={now?.cards ?? []} chosen={now?.used} onPick={takeIdea} /></div>
    </div>
  );
}
