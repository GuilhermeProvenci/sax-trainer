import { h, render, type FunctionComponent } from 'preact';
import { $ } from '../core/dom.ts';
import type { PageElements } from '../core/page-elements.ts';

// Desenha um componente num lugar do index.html, dito pelo id ou pelo elemento. Chamar de novo só muda o que ficou diferente:
// a rolagem e o foco continuam onde estavam. O lugar passa a ser do componente: ninguém mais
// põe nem tira nada dele à mão.
export function renderInto<Props extends object>(place: keyof PageElements | HTMLElement, view: (props: Props) => ReturnType<FunctionComponent>, props: NoInfer<Props>): void {
  render(h(view as FunctionComponent<Props>, props), typeof place === 'string' ? $(place) : place);
}

// Traz a escolhida para dentro da parte visível da lista, sem rolar a página.
export function keepInView(list: HTMLElement, chosen: Element | null | undefined, above: number): void {
  if (!chosen) return;
  const view = list.getBoundingClientRect(), box = chosen.getBoundingClientRect();
  if (box.top < view.top) list.scrollTop += box.top - view.top - above;
  else if (box.bottom > view.bottom - 24) list.scrollTop += box.bottom - view.bottom + 40;
}
