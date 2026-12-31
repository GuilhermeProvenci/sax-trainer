// Traz a escolhida para dentro da parte visível da lista, sem rolar a página.
export function keepInView(list: HTMLElement, chosen: Element | null | undefined, above: number): void {
  if (!chosen) return;
  const view = list.getBoundingClientRect(), box = chosen.getBoundingClientRect();
  if (box.top < view.top) list.scrollTop += box.top - view.top - above;
  else if (box.bottom > view.bottom - 24) list.scrollTop += box.bottom - view.bottom + 40;
}
