// O modo Mecanismos na página: a lista das peças e o cartão da escolhida.
// Quem mexe no sax e toca as notas é o main.js, pelos avisos on*.
import { GROUPS, PIECES, CUP_NAMES } from './mechanisms.ts';
import { solveLinkage, CUPS } from './sax-linkage.ts';
import { identify, noteFor } from '../music/practice.ts';
import { $ } from '../core/dom.ts';

const make = (tag, text, className) => {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (className) el.className = className;
  return el;
};
// que pedaços cada conjunto do modelo tem
const LEVERS = ['GS_TOUCH', 'FRONT_F', 'HIGH_FS_TOUCH'];
const ROLLERS = ['LOW_CS_TOUCH', 'LOW_B', 'LOW_BB', 'LOW_EB', 'LOW_C'];
const PEARLS = [...LEVERS, 'B', 'BIS', 'A', 'G', 'F', 'E', 'D', 'ALT_FS'];
const isCup = (id) => id in CUP_NAMES;

function kindsOf({ parts, kinds }) {
  if (kinds) return kinds;
  if (!parts.some((id) => isCup(id) || PEARLS.includes(id) || ROLLERS.includes(id))) return [];
  return [
    parts.some((id) => PEARLS.includes(id)) && 'touch',
    parts.some((id) => ROLLERS.includes(id)) && 'roller',
    'arm',
    ...(parts.some(isCup) ? ['cup', 'pad', 'resonator'] : []),
  ].filter(Boolean);
}

export class MechanismPanel {
  current: any;
  on: { [x: string]: any; };
  letters: any;
  buttons: Map<any, any>;
  cups: { id: string; open: boolean; }[];

  constructor({ letters, sound, ...on }) {
    this.current = null;
    this.on = on;
    this.letters = letters;
    this.buttons = new Map();
    $('mech-list').replaceChildren(...GROUPS.flatMap(({ name, items }) => [
      make('h2', name),
      ...items.map((m) => {
        const button = make('button');
        button.append(make('span', m.name));
        if (m.key) button.append(make('small', `tecla ${letters[m.key]}`));
        button.setAttribute('aria-pressed', 'false');
        button.addEventListener('click', () => on.onPick(m));
        this.buttons.set(m.id, button);
        return button;
      }),
    ]));
    const all = GROUPS.flatMap((g) => g.items.map((m) => m.id));
    const step = (way) => this.buttons.get(all[(all.indexOf(this.current.id) + way + all.length) % all.length]).click();
    $('piece-prev').addEventListener('click', () => step(-1));
    $('piece-next').addEventListener('click', () => step(1));
    $('piece-close').addEventListener('click', on.onClose);
    $('piece-apart').addEventListener('click', on.onApart);
    $('piece-work').addEventListener('click', on.onWork);
    $('piece-sound').checked = sound;
    $('piece-sound').addEventListener('change', (event) => on.onSound((event.target as HTMLInputElement).checked));
    $('spread').addEventListener('input', (event) => on.onSpread((event.target as HTMLInputElement).value / 100));
  }

  open(m) {
    this.current = m;
    this._mark();
    $('piece').hidden = false;
    $('piece').scrollTop = 0;
    $('piece-name').textContent = m.name;
    $('piece-what').textContent = m.what;
    $('piece-how').textContent = m.how;
    const letter = m.key && `No computador, tecla ${this.letters[m.key]}.`;
    $('piece-finger').textContent = [m.finger && `${m.finger}.`, letter].filter(Boolean).join(' ');
    $('piece-now').hidden = $('piece-sound-row').hidden = !m.demo;
    $('piece-apart').hidden = !!m.fixed;
    $('piece-work').hidden = !!m.fixed && !m.demo;
    $('piece-work').textContent = m.demo ? 'Ver funcionando' : 'Montar';

    this.cups = CUPS.filter(({ id }) => m.parts.includes(id) || m.also.includes(id));
    $('piece-cups').replaceChildren(...this.cups.map(({ id }) => {
      const row = make('li');
      row.dataset.cup = id;
      row.append(make('i'), make('span', CUP_NAMES[id]), make('b'));
      return row;
    }));
    $('piece-kinds').replaceChildren(...kindsOf(m).map((kind) => {
      const row = make('li');
      row.append(make('strong', PIECES[kind].name), make('span', PIECES[kind].about));
      row.addEventListener('pointerenter', () => this.on.onKind(kind));
      row.addEventListener('pointerleave', () => this.on.onKind(null));
      return row;
    }));
  }

  close() {
    this.current = null;
    this._mark();
    $('piece').hidden = true;
  }

  _mark() {
    for (const [id, button] of this.buttons) button.setAttribute('aria-pressed', String(id === this.current?.id));
    if (!this.current) return;
    // traz para dentro da lista visível, sem rolar a página
    const list = $('mech-list');
    const view = list.getBoundingClientRect();
    const box = this.buttons.get(this.current.id).getBoundingClientRect();
    if (box.top < view.top) list.scrollTop += box.top - view.top - 34;
    else if (box.bottom > view.bottom - 24) list.scrollTop += box.bottom - view.bottom + 40;
  }

  // 'apart': desmontada; 'work': funcionando sozinha; 'home': no lugar, parada
  phase(phase) {
    $('piece-apart').setAttribute('aria-pressed', String(phase === 'apart'));
    $('piece-work').setAttribute('aria-pressed', String(phase === 'work'));
  }

  // Nota e furos com estas teclas; step: passo da demonstração, com a legenda dele.
  show(keys, nameOf, step = null) {
    if (!this.current?.demo) return;
    const note = step?.[2] ? noteFor(step[2]) : keys.size || step ? identify(keys)?.note : null;
    $('piece-note').textContent = note ? nameOf(note.pitch) : '';
    $('piece-step').textContent = step ? step[1] : keys.size ? '' : 'Em repouso.';
    const state = solveLinkage(keys);
    for (const row of $('piece-cups').children) {
      const { open } = CUPS.find((c) => c.id === row.dataset.cup);
      const isOpen = open ? state[row.dataset.cup] < 0.5 : state[row.dataset.cup] > 0.5;
      row.classList.toggle('shut', !isOpen);
      row.lastChild.textContent = isOpen ? 'aberto' : 'fechado';
    }
  }
}
