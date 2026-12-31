// O cartão de uma peça do sax, no modo Mecanismos.

export interface PieceCup { id: string; name: string; open?: boolean }

// Os furos que ela abre e fecha. Sem open, ainda não se sabe.
export const PieceCups = ({ list }: { list: readonly PieceCup[] }) => <>
  {list.map(({ id, name, open }) => (
    <li key={id} data-cup={id} className={open === false ? 'shut' : undefined}><i /><span>{name}</span><b>{open == null ? '' : open ? 'aberto' : 'fechado'}</b></li>
  ))}
</>;

export interface PieceKind { id: string; name: string; about: string }

// Do que é feita: com o mouse em cima, o pedaço acende no sax.
export const PieceKinds = ({ list, onKind }: { list: readonly PieceKind[]; onKind: (id: string | null) => void }) => <>
  {list.map(({ id, name, about }) => (
    <li key={id} onPointerEnter={() => onKind(id)} onPointerLeave={() => onKind(null)}><strong>{name}</strong><span>{about}</span></li>
  ))}
</>;
