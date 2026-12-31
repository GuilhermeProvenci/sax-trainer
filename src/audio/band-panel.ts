// Quadro "Ouvir junto": escolher as vozes que acompanham, por naipe, e o volume de cada uma.
import { Choices } from '../ui/choices.tsx';
import { renderInto } from '../ui/render-into.ts';
import { BandList, type BandListProps, type BandVoice } from './band-views.tsx';

export interface BandMix { name: string; voices: string[] }
interface Shown {
  voices: BandVoice[];
  part?: string;
  picked: Iterable<string>;
  own: boolean;
  mixes?: BandMix[];
  mix?: Record<string, number>;
  self?: BandListProps['who'];
}
interface Listeners {
  onPick: (ids: string[]) => void;                 // mudou a escolha
  onOwn: (on: boolean) => void;                    // a parte da pessoa soa ou não
  onMix: (id: string, times: number) => void;      // volume de uma voz
}

export class BandPanel {
  el: HTMLElement;
  on: Listeners;
  opener: HTMLElement | null = null;
  picked = new Set<string>();
  shown: Shown | null = null;

  constructor(el: HTMLElement, on: Listeners) {
    this.el = el;
    this.on = on;
    document.addEventListener('pointerdown', (event) => {
      if (this.open && !el.contains(event.target as Node) && !this.opener?.contains(event.target as Node)) this.toggle(this.opener, false);
    });
  }

  get open() { return !this.el.hidden; }

  // self: como chamar a parte da pessoa: { label, hint, mix: id do volume dela, se tiver }
  render(shown: Shown) {
    this.shown = shown;
    this.picked = new Set(shown.picked);
    this.draw();
  }

  draw() {
    const { voices, part, own, mixes = [], mix = {}, self: who = {} } = this.shown, { picked } = this;
    renderInto(this.el.querySelector<HTMLElement>('.mixes'), Choices, {
      onPick: (name) => { this.picked = new Set(mixes[name].voices); this.changed(); },
      options: mixes.map(({ name, voices: ids }, id) => ({ id, label: name, on: ids.length === picked.size && ids.every((v) => picked.has(v)) })),
    });
    renderInto(this.el.querySelector<HTMLElement>('.band-list'), BandList, {
      voices, part, own, mix, who, picked,
      onOwn: (on) => { this.shown.own = on; this.draw(); this.on.onOwn(on); },
      onPick: (ids, on) => this.pick(ids, on),
      onMix: (id, times) => { this.shown.mix = { ...this.shown.mix, [id]: times }; this.draw(); this.on.onMix(id, times); },
    });
  }

  pick(ids: string[], on: boolean) {
    for (const id of ids) if (on) this.picked.add(id); else this.picked.delete(id);
    this.changed();
  }
  changed() { this.draw(); this.on.onPick([...this.picked]); }
  all(on: boolean) { this.pick(this.shown.voices.filter((v) => v.id !== this.shown.part).map((v) => v.id), on); }

  // Abre junto do botão que chamou, sem sair da tela.
  toggle(opener: HTMLElement | null, open = !this.open) {
    this.opener?.setAttribute('aria-expanded', 'false');
    this.opener = opener;
    this.el.hidden = !open;
    opener?.setAttribute('aria-expanded', String(open));
    if (!open) return;
    const box = opener.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = this.el;
    const below = box.bottom + 8 + h < window.innerHeight;
    const left = below ? box.left : box.right + 14;
    this.el.style.left = `${Math.max(8, Math.min(left, window.innerWidth - w - 8))}px`;
    this.el.style.top = `${Math.max(8, below ? box.bottom + 8 : Math.min(box.bottom - h, window.innerHeight - h - 8))}px`;
    this.el.querySelector('input')?.focus({ preventScroll: true });
  }
}
