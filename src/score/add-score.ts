// Quadro "Adicionar partitura": buscar na internet, escrever do zero ou abrir um arquivo.
import { searchCatalog, searchSession } from '../music/library.ts';
import { create } from 'zustand';
import type { Found } from './score-views.tsx';

export const METERS = ['4/4', '3/4', '2/4', '6/8', '9/8', '12/8', '2/2', '5/4'];
export const MAJOR = ['Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#'];
export const MINOR = ['Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'G#', 'D#'];

export type AddTab = 'find' | 'new' | 'file';
export interface NewScore { title: string; instrument: string; key: number; mode: string; meter: string; bpm: number; bars: number }
export const useAdder = create(() => ({
  open: false,
  tab: 'find' as AddTab,
  current: null as string | null,      // a partitura aberta, que se pode copiar
  query: '',
  status: '',
  list: [] as Found[],
}));
const { setState: show, getState: now } = useAdder;

export class Adder {
  turn = 0;
  timer: ReturnType<typeof setTimeout>;
  wait: AbortController;
  opener: HTMLElement;
  found: any[] = [];
  onPick: any;
  onNew: (score: NewScore) => void;
  onFile: (alone: number) => void;
  onCopy: () => void;

  // onPick(item, still): escolheu um resultado; onNew(dados): partitura em branco; onFile(alone): abrir arquivo;
  // onCopy(): editar uma cópia da que está aberta
  constructor(does: Pick<Adder, 'onPick' | 'onNew' | 'onFile' | 'onCopy'>) { Object.assign(this, does); }

  open(current: string | null, tab: AddTab = now().tab) {
    this.opener = document.activeElement as HTMLElement;
    show({ open: true, current, tab });
  }

  close() {
    show({ open: false });
    this.turn++;
    this.wait?.abort();
    this.opener?.focus?.({ preventScroll: true });
  }

  // as escolhas fecham o quadro antes de agir
  fresh(score: NewScore) { this.close(); this.onNew(score); }
  copy() { this.close(); this.onCopy(); }
  file(alone: number) { this.close(); this.onFile(alone); }

  type(query: string) { show({ query }); clearTimeout(this.timer); this.timer = setTimeout(() => this.search(), 280); }
  submit(query = now().query) { show({ query }); clearTimeout(this.timer); void this.search(); }

  async search() {
    const query = now().query.trim();
    const turn = ++this.turn;
    this.wait?.abort();
    this.wait = new AbortController();
    if (query.length < 2) { this.list([]); show({ status: '' }); return; }
    show({ status: 'Procurando…' });
    const lost = [];
    const found = { shelf: [], session: [] };
    const tell = (done) => {
      if (turn !== this.turn) return;
      const list = [...found.shelf, ...found.session];
      this.list(list);
      show({ status: [
        !done && !list.length ? 'Procurando…' : list.length ? `${list.length} ${list.length > 1 ? 'partituras' : 'partitura'}${done ? '' : ', e ainda procurando'}.` : 'Nada com esse nome nos acervos abertos. Músicas recentes têm direitos autorais e não aparecem aqui: escreva do zero ou abra um arquivo seu.',
        ...lost,
      ].join(' ') });
    };
    await Promise.all([
      searchCatalog(query).then((list) => { found.shelf = list; tell(false); }, () => { lost.push('O catálogo não carregou.'); }),
      searchSession(query, this.wait.signal).then((list) => { found.session = list; }, () => { lost.push('O TheSession não respondeu.'); }),
    ]);
    tell(true);
  }

  list(items) {
    this.found = items;
    show({ list: items.map((item, i) => ({ id: String(i), title: item.title, about: item.about, source: `${item.by[0].toUpperCase()}${item.by.slice(1)}, acervo ${item.shelf}` })) });
  }

  async take(i: string) {
    const item = this.found[Number(i)];
    const turn = ++this.turn;
    show({ status: `Baixando “${item.title}”…` });
    try {
      await this.onPick(item, () => turn === this.turn);
      if (turn === this.turn) this.close();
    } catch (error) { if (turn === this.turn) show({ status: error.message }); }
  }
}
