// Corrigir e escrever notas. É a mesma ferramenta na partitura expandida e na mesa: muda de lugar, não de função.
import { useSite } from '../app/site.ts';
import { state } from '../app/state.ts';
import { change, nextToCheck, undoEdit } from '../app/correct.ts';
import { pickSign } from '../app/original-sheet.ts';
import { name } from '../app/screen.ts';
import { cutBar, markDynamic, newBar, setPen, setWriting, write } from '../app/write-notes.ts';
import { FIGURES } from '../score/sheet-edit.ts';
import { Choices } from '../ui/choices.tsx';
import { Keys } from '../ui/keys.tsx';

interface Edited { bar: string; odd: boolean; value: string; dot: boolean; triplet: boolean; tie: boolean; pitched: boolean; mark: string; undo: boolean; redo: boolean; left: number }
export const useEdited = () => useSite(() => state.edit as Edited | null);

export function Signs() {
  const sign = useSite(() => state.sign);
  return (
    <div id="bar-sign" role="group" aria-label="Acidente da nota" hidden={!sign}>
      {['♭', '♮', '♯'].map((s) => <button key={s} data-sign={s} aria-pressed={s === sign} onClick={() => pickSign(s)}>{s}</button>)}
    </div>
  );
}

export function EditTools({ withSigns }: { withSigns?: boolean }) {
  const on = useSite(() => state.editing), now = useEdited();
  const still = !!now && !now.pitched;           // numa pausa não há o que subir nem ligar
  return (
    <div id="edit" role="group" aria-label="Corrigir a nota escolhida" hidden={!on}>
      <span id="edit-bar" role="status" className={now?.odd ? 'odd' : ''}>{now?.bar}</span>
      <button data-edit="step" data-value="1" title="Subir uma nota (seta para cima)" disabled={still} onClick={() => change('step', 1)}>Subir</button>
      <button data-edit="step" data-value="-1" title="Descer uma nota (seta para baixo)" disabled={still} onClick={() => change('step', -1)}>Descer</button>
      <select id="edit-value" aria-label="Figura" title="Figura (teclas 7 a 2, da semibreve à fusa)" value={now?.value ?? 'w'} onChange={(event) => { change('value', event.currentTarget.value); event.currentTarget.blur(); }}>{FIGURES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
      <button data-edit="dot" aria-pressed={!!now?.dot} title="Ponto de aumento (tecla ponto)" onClick={() => change('dot')}>Ponto</button>
      <button data-edit="triplet" aria-pressed={!!now?.triplet} title="Três notas no tempo de duas" onClick={() => change('triplet')}>Tercina</button>
      <button data-edit="tie" aria-pressed={!!now?.tie} title="Ligar à nota igual que vem depois" disabled={still} onClick={() => change('tie')}>Ligadura</button>
      <button data-edit="rest" title="Trocar entre nota e pausa" onClick={() => change('rest')}>{still ? 'Virar nota' : 'Virar pausa'}</button>
      <button data-edit="insert" title="Repetir a nota logo depois (Insert)" onClick={() => change('insert')}>Inserir</button>
      <button data-edit="remove" title="Apagar (Delete)" onClick={() => change('remove')}>Apagar</button>
      <button id="edit-undo" title="Desfazer (Ctrl Z)" disabled={!!now && !now.undo} onClick={undoEdit}>Desfazer</button>
      <button id="edit-next" hidden={!!now && !now.left} onClick={nextToCheck}>{now ? `Próximo a conferir (${now.left})` : 'Próximo a conferir'}</button>
      <Write still={still} mark={now?.mark} />
      {withSigns && <Signs />}
    </div>
  );
}

const DYNAMICS = [['pp', 'pp, muito baixo'], ['p', 'p, baixo'], ['mp', 'mp'], ['mf', 'mf'], ['f', 'f, forte'], ['ff', 'ff, muito forte'], ['<', 'Crescendo'], ['>', 'Diminuindo'], ['none', 'Tirar a dinâmica daqui']];
const KEY_OF: Record<string, number> = { w: 7, h: 6, q: 5, e: 4, s: 3, t: 2 };
const FLAGS: Record<string, number> = { e: 1, s: 2, t: 3 };
const glyph = (value: string) => {
  const open = value === 'w' || value === 'h';
  return `<svg viewBox="0 0 18 30" aria-hidden="true"><ellipse cx="7" cy="24" rx="5" ry="3.6" transform="rotate(-20 7 24)" fill="${open ? 'none' : 'currentColor'}" stroke-width="1.8"/>${value === 'w' ? '' : '<path d="M11.6 22.5V3" fill="none" stroke-width="1.6"/>'}${Array.from({ length: FLAGS[value] ?? 0 }, (_, i) => `<path d="M11.6 ${3 + i * 5}c1 4 5 4 4.6 9" fill="none" stroke-width="1.8"/>`).join('')}</svg>`;
};
const PENS = FIGURES.map(([id, label]) => ({ id: id!, drawing: glyph(id!), spoken: label, hint: `${label} (tecla ${KEY_OF[id!]})` }));

// Escrever: cada nota escolhida entra logo depois da marcada.
function Write({ still, mark }: { still: boolean; mark?: string }) {
  const { on, pen, letters } = useSite(() => ({ on: state.writing, pen: state.pen, letters: 'CDEFGAB'.split('').map((id) => ({ id, label: name(`${id}4`), hint: `Tecla ${id}` })) }));
  return (
    <div id="write" role="group" aria-label="Escrever notas novas" className={on ? 'writing' : ''}>
      <button id="write-on" aria-pressed={on} title="Cada nota escolhida entra logo depois da marcada" onClick={() => setWriting(!on)}>Escrever</button>
      <div id="pen" role="group" aria-label="Figura da próxima nota">
        <Choices mark="pen" onPick={setPen} options={[...PENS.map((p) => ({ ...p, on: p.id === pen.value })), { id: '.', on: pen.dot, label: 'Ponto', hint: 'Ponto de aumento (tecla ponto)' }]} />
      </div>
      <div id="pen-notes" role="group" aria-label="Escrever nota"><Keys keys={letters} onPick={write} /></div>
      <button id="pen-rest" title="Escrever pausa (tecla 0)" onClick={() => write(null)}>Pausa</button>
      <button id="pen-up" title="Uma oitava acima (Shift e seta para cima)" disabled={still} onClick={() => change('step', 7)}>Oitava acima</button>
      <button id="pen-down" title="Uma oitava abaixo (Shift e seta para baixo)" disabled={still} onClick={() => change('step', -7)}>Oitava abaixo</button>
      <select id="edit-mark" aria-label="Dinâmica a partir desta nota" title="Dinâmica a partir desta nota" value="" onChange={(event) => { markDynamic(event.currentTarget.value); event.currentTarget.blur(); }}>
        <option value="">{mark || 'Dinâmica'}</option>
        {DYNAMICS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
      <button id="bar-add" title="Um compasso vazio depois deste" onClick={newBar}>Novo compasso</button>
      <button id="bar-cut" title="Apagar este compasso inteiro" onClick={cutBar}>Tirar compasso</button>
    </div>
  );
}
