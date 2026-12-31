import { useEffect, useLayoutEffect, type RefObject } from 'react';

// Uma janelinha solta, aberta por um botão: fica junto dele e fecha com um toque fora dos dois.
// place diz onde pôr o canto dela, dado o botão e o tamanho.
export function useFloat(box: RefObject<HTMLElement | null>, opener: HTMLElement | null, close: () => void, place: (button: DOMRect, width: number, height: number) => { left: number; top: number }, focus: string): void {
  useLayoutEffect(() => {
    const el = box.current;
    if (!opener || !el) return;
    const { left, top } = place(opener.getBoundingClientRect(), el.offsetWidth, el.offsetHeight);
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
  }, [opener]);
  useEffect(() => {
    if (!opener) return undefined;
    const outside = ({ target }: PointerEvent) => { if (!box.current?.contains(target as Node) && !opener.contains(target as Node)) close(); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [opener]);
}
