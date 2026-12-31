// O modo Mecanismos na página: a lista das peças e o cartão da escolhida.
// Quem mexe no sax e toca as notas é app/mechanisms-mode.ts, pelos avisos on*.
import { GROUPS, PIECES, CUP_NAMES } from './mechanisms.ts';
import { solveLinkage, CUPS } from './sax-linkage.ts';
import { identify, noteFor } from '../music/practice.ts';
import { $ } from '../core/dom.ts';
import { Shelf } from '../ui/shelf.tsx';
import { keepInView, renderInto } from '../ui/render-into.ts';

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
  list: () => void;
  cups: { id: string; open: boolean; }[];

  constructor({ letters, sound, ...on }) {
    this.current = null;
    this.on = on;
    this.letters = letters;
    const all = GROUPS.flatMap((g) => g.items);
    this.list = () => renderInto('mech-list', Shelf, {
      apart: true,
      chosen: this.current?.id,
      onPick: (id) => on.onPick(all.find((m) => m.id === id)),
      groups: GROUPS.map(({ name, items }) => ({ name, items: items.map((m) => ({ id: m.id, title: m.name, about: m.key && `tecla ${letters[m.key]}` })) })),
    });
    this.list();
    const step = (way) => on.onPick(all[(all.indexOf(this.current) + way + all.length) % all.length]);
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
    this.list();
    if (this.current) keepInView($('mech-list'), $('mech-list').querySelector('[aria-pressed="true"]'), 34);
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
