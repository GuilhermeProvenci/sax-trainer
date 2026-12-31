// A ficha de uma peça do sax.
import { useLayoutEffect, useRef } from 'react';
import { LETTERS } from '../app/keyboard.ts';
import { closeMechanism, glowKind, pieceSound, showWorking, stepMechanism, takeApart } from '../app/mechanisms-mode.ts';
import { useSite } from '../app/site.ts';
import { state } from '../app/state.ts';
import { prefs } from '../app/storage.ts';
import { PIECES } from '../sax/mechanisms.ts';
import { PieceCups, PieceKinds, kindsOf } from '../sax/piece-views.tsx';
import { Tick } from '../ui/fields.tsx';

export function PieceCard() {
  const { piece, sound } = useSite(() => ({ piece: state.piece, sound: prefs.mechanismSound }));
  const card = useRef<HTMLElement>(null), m = piece?.m;
  useLayoutEffect(() => { if (m && card.current) card.current.scrollTop = 0; }, [m]);
  return (
    <article id="piece" aria-labelledby="piece-name" hidden={!piece} ref={card}>
      <header><h2 id="piece-name">{m?.name}</h2><button id="piece-close" title="Voltar ao sax aberto (Esc)" onClick={closeMechanism}>Fechar</button></header>
      <p id="piece-what">{m?.what}</p>
      <div id="piece-now" hidden={!m?.demo}>
        <p><strong id="piece-note">{piece?.note}</strong> <span id="piece-step">{piece?.step}</span></p>
        <ul id="piece-cups" aria-label="Furos desta peça"><PieceCups list={piece?.cups ?? []} /></ul>
      </div>
      <div className="pair">
        <button id="piece-apart" aria-pressed={piece?.phase === 'apart'} hidden={!!m?.fixed} onClick={takeApart}>Desmontar</button>
        <button id="piece-work" className="primary" aria-pressed={piece?.phase === 'work'} hidden={!!m?.fixed && !m.demo} onClick={() => void showWorking(m)}>{m && !m.demo ? 'Montar' : 'Ver funcionando'}</button>
      </div>
      <Tick id="piece-sound" row="piece-sound-row" hide={!m?.demo} on={sound} onToggle={pieceSound}>Tocar as notas</Tick>
      <p id="piece-how">{m?.how}</p>
      <ul id="piece-kinds" aria-label="Do que é feita"><PieceKinds list={m ? kindsOf(m).map((id) => ({ id, ...(PIECES as Record<string, { name: string; about: string }>)[id]! })) : []} onKind={glowKind} /></ul>
      <p id="piece-finger">{[m?.finger && `${m.finger}.`, m?.key && `No computador, tecla ${LETTERS[m.key]}.`].filter(Boolean).join(' ')}</p>
      <div className="pair">
        <button id="piece-prev" onClick={() => stepMechanism(-1)}>Anterior</button>
        <button id="piece-next" onClick={() => stepMechanism(1)}>Próxima</button>
      </div>
    </article>
  );
}
