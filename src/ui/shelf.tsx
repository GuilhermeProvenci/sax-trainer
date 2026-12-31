import { Fragment } from 'react';

export interface ShelfItem {
  id: string;
  title: string;
  about?: string;
  hint?: string;                 // aparece ao parar o mouse
}
export interface ShelfGroup {
  name?: string;
  items: readonly ShelfItem[];
}
export interface ShelfProps {
  groups: readonly ShelfGroup[];
  chosen?: string | null;
  onPick: (id: string, button: HTMLButtonElement) => void;
  empty?: string;                // o que dizer quando não há nada
  apart?: boolean;               // nome e detalhe nas pontas da linha, em vez de um sobre o outro
}

// A estante: listas com título, nome e detalhe. É a mesma nas Músicas, na Partitura, na Bateria, na Guitarra e nos Mecanismos.
export function Shelf({ groups, chosen, onPick, empty, apart }: ShelfProps) {
  const full = groups.filter(({ items }) => items.length);
  if (!full.length) return empty ? <p>{empty}</p> : null;
  return <>{full.map(({ name, items }) => (
    <Fragment key={name ?? ''}>
      {name && <h2>{name}</h2>}
      {items.map(({ id, title, about, hint }) => (
        <button key={id} type="button" title={hint} aria-pressed={id === chosen ? 'true' : 'false'} onClick={(event) => onPick(id, event.currentTarget)}>
          {apart ? <span>{title}</span> : title}
          {about != null && <small>{about}</small>}
        </button>
      ))}
    </Fragment>
  ))}</>;
}
