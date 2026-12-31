import { CUP_NAMES } from './mechanisms.ts';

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

// que pedaços cada conjunto do modelo tem
const LEVERS = ['GS_TOUCH', 'FRONT_F', 'HIGH_FS_TOUCH'];
const ROLLERS = ['LOW_CS_TOUCH', 'LOW_B', 'LOW_BB', 'LOW_EB', 'LOW_C'];
const PEARLS = [...LEVERS, 'B', 'BIS', 'A', 'G', 'F', 'E', 'D', 'ALT_FS'];
const isCup = (id: string) => id in CUP_NAMES;

// Os pedaços de uma peça: os que ela diz, ou os que o nome dos conjuntos dela conta.
export function kindsOf({ parts, kinds }: { parts: string[]; kinds?: string[] }): string[] {
  if (kinds) return kinds;
  if (!parts.some((id) => isCup(id) || PEARLS.includes(id) || ROLLERS.includes(id))) return [];
  return [
    parts.some((id) => PEARLS.includes(id)) && 'touch',
    parts.some((id) => ROLLERS.includes(id)) && 'roller',
    'arm',
    ...(parts.some(isCup) ? ['cup', 'pad', 'resonator'] : []),
  ].filter((id) => typeof id === 'string');
}
