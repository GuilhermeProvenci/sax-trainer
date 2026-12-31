export interface BandVoice { id: string; name: string; group: string; made?: boolean }
interface Sound { picked: ReadonlySet<string>; mix: Readonly<Record<string, number>>; onPick: (ids: string[], on: boolean) => void; onMix: (id: string, times: number) => void }
export interface BandListProps extends Sound {
  voices: readonly BandVoice[];
  part?: string;                 // a parte da pessoa, que não entra na lista das outras
  own: boolean;
  who: { label?: string; hint?: string; mix?: string };
  onOwn: (on: boolean) => void;
}

const and = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names.at(-1)} tocam` : `${names[0]} toca`);

function Volume({ id, name, mix, onMix }: { id: string; name: string } & Pick<Sound, 'mix' | 'onMix'>) {
  const about = `Volume: ${name}`;
  return <input type="range" min={0} max={200} step={10} value={Math.round((mix[id] ?? 1) * 100)} title={about} aria-label={about} onChange={(event) => onMix(id, Number(event.currentTarget.value) / 100)} />;
}

// Uma voz, ou o naipe inteiro: fica no meio-termo quando só algumas tocam.
function VoicePick({ ids, name, section, picked, onPick }: { ids: string[]; name: string; section?: boolean } & Pick<Sound, 'picked' | 'onPick'>) {
  const on = ids.filter((id) => picked.has(id)).length;
  return <label className={section ? 'check section' : 'check'}><input type="checkbox" checked={on === ids.length} ref={(el) => { if (el) el.indeterminate = on > 0 && on < ids.length; }} onChange={(event) => onPick(ids, event.currentTarget.checked)} />{name}</label>;
}

// Quem toca junto: a parte da pessoa em cima, os outros por naipe, cada um com o seu volume.
export function BandList({ voices, part, own, who, onOwn, picked, mix, onPick, onMix }: BandListProps) {
  const others = voices.filter((v) => v.id !== part), made = others.filter((v) => v.made).map((v) => v.name.toLowerCase());
  return <>
    <div className="voice">
      <label className="check own"><input type="checkbox" checked={own} onChange={(event) => onOwn(event.currentTarget.checked)} />{who.label ?? `Sua parte, ${voices.find((v) => v.id === part)?.name ?? ''}`}</label>
      {who.mix && <Volume id={who.mix} name={who.label ?? ''} mix={mix} onMix={onMix} />}
    </div>
    <p className="small">{who.hint ?? 'Desmarque para tocar no seu sax com a banda acompanhando.'}</p>
    <div className="voices">
      {[...new Set(others.map((v) => v.group))].map((group) => {
        const inside = others.filter((v) => v.group === group);
        return (
          <div key={group} role="group" aria-label={group}>
            {inside.length > 1 && <VoicePick section ids={inside.map((v) => v.id)} name={group} picked={picked} onPick={onPick} />}
            {inside.map((v) => <div key={v.id} className="voice"><VoicePick ids={[v.id]} name={v.name} picked={picked} onPick={onPick} /><Volume id={v.id} name={v.name} mix={mix} onMix={onMix} /></div>)}
          </div>
        );
      })}
    </div>
    {made.length > 0 && <p className="small">{`Onde a partitura deixa livre (só barras ou cifras), o que ${and(made)} foi inventado aqui.`}</p>}
  </>;
}
