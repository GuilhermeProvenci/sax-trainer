// Ver em grupo.
import { useRef } from 'react';
import { grouped, putInGroup, setGroupAlto, setGroupHear, setGroupSize } from '../app/group-view.ts';
import { useSite } from '../app/site.ts';
import { state } from '../app/state.ts';
import { prefs } from '../app/storage.ts';
import { Checks } from '../ui/checks.tsx';
import { Choices } from '../ui/choices.tsx';
import { Tick } from '../ui/fields.tsx';
import { useFloat } from '../ui/float.ts';

export function GroupWindow() {
  const { opener, group, alto, hear } = useSite(() => ({ opener: state.grouping as HTMLElement | null, group: state.grouping ? grouped() : null, alto: prefs.groupAlto, hear: prefs.groupHear }));
  const box = useRef<HTMLElement>(null);
  useFloat(box, opener, () => { state.grouping = null; }, (button, w) => ({ left: Math.max(8, Math.min(button.left, window.innerWidth - w - 8)), top: button.bottom + 8 }), 'button');
  return (
    <section id="group" className="float" role="dialog" aria-labelledby="group-title" hidden={!opener} ref={box}>
      <h2 id="group-title">Ver em grupo</h2>
      <div className="mixes" id="group-sizes" role="group" aria-label="Tamanho do grupo"><Choices options={group?.sizes ?? []} chosen={group?.size} onPick={setGroupSize} /></div>
      <div id="group-list"><Checks list={group?.list ?? []} onChange={putInGroup} /></div>
      <Tick id="group-alto" on={alto} onToggle={setGroupAlto}>Escrever todas para sax alto</Tick>
      <Tick id="group-hear" on={hear} onToggle={setGroupHear}>Ouvir junto quem está na tela</Tick>
    </section>
  );
}
