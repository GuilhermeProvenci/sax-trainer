// Uma nota do mapa do afinador: a bolinha sobe ou desce no trilho (--off, no CSS) conforme ela costuma soar.
export const mapCell = (name: string) => <><span className="track"><i /></span><span>{name}</span></>;

export interface MeasuredNote { id: string; name: string; cents: number; words: string }

// O que se mediu do sax: cada nota, onde caiu e por quanto.
export const MeasuredNotes = ({ list }: { list: readonly MeasuredNote[] }) => <>
  {list.map(({ id, name, cents, words }) => (
    <li key={id} className={Math.abs(cents) <= 12 ? 'fine' : undefined}>
      <span>{name}</span>
      <div className="gauge"><i style={{ left: `${50 + Math.max(-46, Math.min(46, cents * 0.58))}%` }} /></div>
      <span className="cents">{words}</span>
    </li>
  ))}
</>;

export const Lines = ({ list }: { list: readonly string[] }) => <>{list.map((text) => <p key={text}>{text}</p>)}</>;

// O placar de tocar no tempo: o sinal, quantas e o que aconteceu com elas.
export const Tally = ({ list }: { list: readonly { kind: string; sign: string; words: string }[] }) => <>
  {list.map(({ kind, sign, words }) => <li key={kind} className={kind}><b>{sign}</b>{words}</li>)}
</>;
