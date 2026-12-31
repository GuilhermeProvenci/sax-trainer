// Só para os testes: desenha um componente num elemento da página, dito pelo id. Chamar de novo muda o que ficou diferente.
import { createElement, type FunctionComponent } from 'react';
import { flushSync } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';

const roots = new Map<string, Root>();
export function renderInto(id: string, view: FunctionComponent<any>, props: object): void {
  if (!roots.has(id)) roots.set(id, createRoot(document.getElementById(id)!));
  flushSync(() => roots.get(id)!.render(createElement(view, props)));
}
