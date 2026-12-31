// Os elementos fixos do index.html, com o tipo certo de cada um.
import type { PageElements } from './page-elements.ts';

export function $<Id extends keyof PageElements>(id: Id): PageElements[Id] {
  return document.getElementById(id) as unknown as PageElements[Id];
}

// Para os ids montados na hora (`${nome}-value`), que o compilador não tem como conferir.
export function byId<T extends HTMLElement = HTMLInputElement>(id: string): T {
  return document.getElementById(id) as T;
}
