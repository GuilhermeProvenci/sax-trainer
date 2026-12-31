import { createElement, type FunctionComponent } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import { $ } from '../core/dom.ts';
import type { PageElements } from '../core/page-elements.ts';

// Desenha um componente num lugar do index.html, dito pelo id ou pelo elemento. Chamar de novo só muda o que ficou diferente:
// a rolagem e o foco continuam onde estavam. O lugar passa a ser do componente: ninguém mais
// põe nem tira nada dele à mão.
const roots = new WeakMap<HTMLElement, Root>();
export function renderInto<Props extends object>(place: keyof PageElements | HTMLElement, view: (props: Props) => ReturnType<FunctionComponent>, props: NoInfer<Props>): void {
  const el: HTMLElement = typeof place === 'string' ? $(place) : place;
  let root = roots.get(el);
  if (!root) { root = createRoot(el); roots.set(el, root); }
  flushSync(() => root.render(createElement(view as FunctionComponent<Props>, props)));
}

// Traz a escolhida para dentro da parte visível da lista, sem rolar a página.
export function keepInView(list: HTMLElement, chosen: Element | null | undefined, above: number): void {
  if (!chosen) return;
  const view = list.getBoundingClientRect(), box = chosen.getBoundingClientRect();
  if (box.top < view.top) list.scrollTop += box.top - view.top - above;
  else if (box.bottom > view.bottom - 24) list.scrollTop += box.bottom - view.bottom + 40;
}
