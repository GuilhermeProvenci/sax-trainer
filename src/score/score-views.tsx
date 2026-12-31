import { useEffect, useRef } from 'preact/hooks';

export interface Found { id: string; title: string; about: string; source: string }

// O que a busca de partituras achou.
export const FoundList = ({ list, onPick }: { list: readonly Found[]; onPick: (id: string) => void }) => <>
  {list.map(({ id, title, about, source }) => (
    <button key={id} type="button" onClick={() => onPick(id)}><span>{title}</span><small>{about}</small><small>{source}</small></button>
  ))}
</>;

interface PageProps { index: number; chosen: boolean; draw: (index: number) => Promise<HTMLCanvasElement | null>; onPick: (index: number) => void }

// Uma página do PDF. A miniatura só é desenhada quando a página chega perto da parte visível.
function PdfPage({ index, chosen, draw, onPick }: PageProps) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = button.current;
    if (!el) return undefined;
    let here = true;
    const watch = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      watch.disconnect();
      void draw(index).then((small) => { if (small && here) el.prepend(small); });
    }, { root: el.parentElement, rootMargin: '300px' });
    watch.observe(el);
    return () => { here = false; watch.disconnect(); };
  }, []);
  return <button ref={button} type="button" aria-label={`Página ${index + 1}`} aria-pressed={chosen ? 'true' : 'false'} onClick={() => onPick(index)}><span>{index + 1}</span></button>;
}

// file: muda a cada arquivo aberto, para nenhuma miniatura passar de um para o outro
export const PdfPages = ({ file, count, chosen, draw, onPick }: { file: number; count: number; chosen: ReadonlySet<number> } & Pick<PageProps, 'draw' | 'onPick'>) => <>
  {Array.from({ length: count }, (_, i) => <PdfPage key={`${file}:${i}`} index={i} chosen={chosen.has(i)} draw={draw} onPick={onPick} />)}
</>;
