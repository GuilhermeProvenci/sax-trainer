// Quadro "Adicionar partitura": buscar na internet, escrever do zero ou abrir um arquivo.
import { searchCatalog, searchSession } from '../music/library.ts';
import { INSTRUMENTS } from './sheet-parts.ts';
import { ALTO_TRANSPOSITION } from '../core/notes.ts';
import { $, byId } from '../core/dom.ts';

const make = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
const METERS = ['4/4', '3/4', '2/4', '6/8', '9/8', '12/8', '2/2', '5/4'];
const MAJOR = ['Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#'];
const MINOR = ['Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'G#', 'D#'];

export class AddScore {
  turn: number;
  el: HTMLElement;
  timer: number;
  now: any;
  noteName: any;
  opener: Element;
  wait: AbortController;
  onPick: any;

  // noteName(altura): Dó ou C; onPick(item): escolheu um resultado; onNew(dados): partitura
  // em branco; onFile(alone): abrir arquivo; onCopy(): editar uma cópia da que está aberta
  constructor({ noteName, onPick, onNew, onFile, onCopy }) {
    Object.assign(this, { noteName, onPick });
    this.turn = 0;
    this.el = $('add');
    $('add-close').addEventListener('click', () => this.close());
    this.el.addEventListener('click', (event) => { if (event.target === this.el) this.close(); });
    this.el.addEventListener('keydown', (event) => {
      event.stopPropagation();       // aqui as letras escrevem, não tocam o sax
      if (event.code === 'Escape') this.close();
    });
    $('add-tabs').addEventListener('click', ({ target }) => { if ((target as HTMLElement).dataset.tab) this.tab((target as HTMLElement).dataset.tab); });
    $('find').addEventListener('input', () => { clearTimeout(this.timer); this.timer = setTimeout(() => this.search(), 280); });
    $('find-form').addEventListener('submit', (event) => { event.preventDefault(); clearTimeout(this.timer); this.search(); });
    $('find-ideas').addEventListener('click', ({ target }) => { if ((target as HTMLElement).tagName === 'BUTTON') { $('find').value = (target as HTMLElement).textContent; this.search(); } });
    for (const id of ['new-instrument', 'file-instrument']) byId(id).append(...INSTRUMENTS.map((i) => new Option(i.name, i.id)));
    $('new-meter').append(...METERS.map((m) => new Option(m, m)));
    $('add-new').addEventListener('submit', (event) => {
      event.preventDefault();
      const [key, mode] = $('new-key').value.split(' ');
      this.close();
      onNew({ title: $('new-title').value.trim() || 'Minha partitura', instrument: $('new-instrument').value, key: Number(key), mode, meter: $('new-meter').value, bpm: Math.max(30, Math.min(300, Math.round(Number($('new-bpm').value)) || 100)), bars: Math.max(1, Math.min(200, Math.round(Number($('new-bars').value)) || 8)) });
    });
    $('new-copy').addEventListener('click', () => { this.close(); onCopy(); });
    $('song-open').addEventListener('click', () => { this.close(); onFile(INSTRUMENTS.find((i) => i.id === $('file-instrument').value)?.shift ?? ALTO_TRANSPOSITION); });
  }

  open(current, tab = this.now ?? 'find') {
    const chosen = $('new-key').value || '0 maior';
    const group = (label, list, mode) => make('optgroup', { label }, ...list.map((t, i) => new Option(`${this.noteName(`${t}4`)} ${mode}`, `${i - 6} ${mode}`)));
    $('new-key').replaceChildren(group('Maiores', MAJOR, 'maior'), group('Menores', MINOR, 'menor'));
    $('new-key').value = chosen;
    $('new-copy').hidden = !current;
    $('new-copy').textContent = `Ou editar uma cópia de “${current}”`;
    this.opener = document.activeElement;
    this.el.hidden = false;
    this.tab(tab);
  }

  close() {
    this.el.hidden = true;
    this.turn++;
    this.wait?.abort();
    this.opener?.focus?.({ preventScroll: true });
  }

  tab(name) {
    this.now = name;
    for (const button of $('add-tabs').children) button.setAttribute('aria-selected', String(button.dataset.tab === name));
    for (const id of ['find', 'new', 'file']) byId(`add-${id}`).hidden = id !== name;
    $({ find: 'find', new: 'new-title', file: 'song-open' }[name]).focus();
  }

  async search() {
    const query = $('find').value.trim();
    const turn = ++this.turn;
    this.wait?.abort();
    this.wait = new AbortController();
    $('find-ideas').hidden = !!query;
    if (query.length < 2) { $('find-list').replaceChildren(); $('find-status').textContent = ''; return; }
    $('find-status').textContent = 'Procurando…';
    const lost = [];
    const found = { shelf: [], session: [] };
    const show = (done) => {
      if (turn !== this.turn) return;
      const list = [...found.shelf, ...found.session];
      $('find-list').replaceChildren(...list.map((item) => this.row(item)));
      $('find-status').textContent = [
        !done && !list.length ? 'Procurando…' : list.length ? `${list.length} ${list.length > 1 ? 'partituras' : 'partitura'}${done ? '' : ', e ainda procurando'}.` : 'Nada com esse nome nos acervos abertos. Músicas recentes têm direitos autorais e não aparecem aqui: escreva do zero ou abra um arquivo seu.',
        ...lost,
      ].join(' ');
    };
    await Promise.all([
      searchCatalog(query).then((list) => { found.shelf = list; show(false); }, () => { lost.push('O catálogo não carregou.'); }),
      searchSession(query, this.wait.signal).then((list) => { found.session = list; }, () => { lost.push('O TheSession não respondeu.'); }),
    ]);
    show(true);
  }

  row(item) {
    const button = make('button', { type: 'button' }, make('span', { textContent: item.title }), make('small', { textContent: item.about }), make('small', { textContent: `${item.by[0].toUpperCase()}${item.by.slice(1)}, acervo ${item.shelf}` }));
    button.addEventListener('click', async () => {
      const turn = ++this.turn;
      $('find-status').textContent = `Baixando “${item.title}”…`;
      try {
        await this.onPick(item, () => turn === this.turn);
        if (turn === this.turn) this.close();
      } catch (error) { if (turn === this.turn) $('find-status').textContent = error.message; }
    });
    return button;
  }
}
