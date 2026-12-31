// A partitura original na tela: páginas inteiras quando expandida, linhas lado a
// lado na faixa de baixo. Um clique diz que nota está ali.
import { noteAt } from './sheet-reader.ts';
import { glide } from '../core/glide.ts';

const STRIP = 176;             // altura da faixa, igual à das outras músicas

export class SheetView {
  el: any;
  pages: any;
  pick: { page: number; letter: string; octave: number; accidental: any; plain: any; source: string; x: any; y: number; space: any; step: number; };
  ratio: number;

  constructor(el, onPick) {
    this.el = el;
    this.pages = null;
    this.pick = null;           // última nota clicada
    this.ratio = 0;
    el.addEventListener('click', (event) => {
      const part = event.target.closest?.('.sheet-part');
      if (!part || !this.pages) return;
      const box = part.getBoundingClientRect();
      const page = this.pages[part.dataset.page];
      const scale = Number(part.dataset.w) / box.width;
      const found = noteAt(page, page.read, Number(part.dataset.x) + (event.clientX - box.left) * scale, Number(part.dataset.y) + (event.clientY - box.top) * scale);
      if (!found) return;
      this.pick = { ...found, page: Number(part.dataset.page) };
      this.mark();
      onPick(this.pick);
    });
    el.addEventListener('scroll', () => { if (this.pages) this.ratio = el.scrollTop / Math.max(1, el.scrollHeight); }, { passive: true });
  }

  message(text) {
    this.pages = null;
    this.el.classList.remove('fill', 'page');
    const p = document.createElement('p');
    p.className = 'sheet-message';
    p.textContent = text;
    this.el.replaceChildren(p);
  }

  render(pages, { expanded, title }) {
    this.pages = pages;
    this.el.classList.remove('fill');
    this.el.classList.toggle('page', expanded);
    const sheet = document.createElement('div');
    sheet.className = expanded ? 'sheet' : 'sheet-strip';
    const part = (page, i, x, y, w, h) => {
      const div = document.createElement('div');
      div.className = 'sheet-part';
      Object.assign(div.dataset, { page: i, x, y, w, h });
      const image = document.createElement('img');
      image.src = page.url;
      image.alt = `${title}, página ${i + 1}`;
      image.draggable = false;
      div.style.aspectRatio = `${w} / ${h}`;
      image.style.cssText = `width:${(page.w / w) * 100}%;left:${(-x / w) * 100}%;top:${(-y / h) * 100}%`;
      div.append(image);
      sheet.append(div);
    };
    pages.forEach((page, i) => {
      if (expanded) { part(page, i, 0, 0, page.w, page.h); return; }
      for (const s of page.read.staves) {
        const y = Math.max(0, Math.round(s.top - s.space * 5));
        const x = Math.max(0, Math.round(s.left - s.space));
        part(page, i, x, y, page.w - x, Math.min(page.h - y, Math.round(s.space * 13)));
      }
    });
    this.el.style.setProperty('--strip', `${STRIP}px`);
    this.el.replaceChildren(sheet);
    this.el.scrollLeft = 0;
    this.mark();
    this.settle();
  }

  // Acompanha a música: marca a nota da vez e rola até ela.
  follow(place, playing = false) {
    if (!this.pages) return;
    this.pick = place ? { ...place, space: this.pages[place.page].read.staves[0].space } : null;
    this.mark();
    const pin = this.el.querySelector('.sheet-pin');
    if (!pin) return;
    const box = pin.getBoundingClientRect();
    const view = this.el.getBoundingClientRect();
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (this.el.classList.contains('page')) {
      // tocando, desce antes de chegar ao pé da tela, um pouco de cada vez
      const low = playing ? view.top + view.height * 0.46 : view.bottom - 90;
      if (box.top < view.top + 60 || box.bottom > low) glide(this.el, this.el.scrollTop + box.top - view.top - view.height * 0.25, playing ? null : 450);
    } else if (box.left < view.left + 40 || box.right > view.left + view.width * 0.7) {
      this.el.scrollTo({ left: this.el.scrollLeft + box.left - view.left - view.width * 0.3, behavior });
    }
  }

  clear() { this.pages = null; this.pick = null; this.ratio = 0; }

  // Marca a nota escolhida em cima da página.
  mark() {
    this.el.querySelector('.sheet-pin')?.remove();
    const { pick } = this;
    if (!pick) return;
    const part = [...this.el.querySelectorAll('.sheet-part')].find(({ dataset: d }) => Number(d.page) === pick.page
      && pick.y >= Number(d.y) && pick.y <= Number(d.y) + Number(d.h));
    if (!part) return;
    const { x, y, w, h } = part.dataset;
    const pin = document.createElement('span');
    pin.className = 'sheet-pin';
    pin.style.cssText = `left:${((pick.x - x) / w) * 100}%;top:${((pick.y - y) / h) * 100}%;width:${((pick.space * 2.3) / w) * 100}%`;
    part.append(pin);
  }

  // Depois de mudar de largura: volta ao mesmo trecho, com a nota escolhida à vista.
  settle() {
    const { el } = this;
    if (!this.pages || !el.classList.contains('page')) return;
    el.scrollTop = this.ratio * el.scrollHeight;
    const pin = el.querySelector('.sheet-pin')?.getBoundingClientRect();
    const view = el.getBoundingClientRect();
    if (pin && (pin.top < view.top + 40 || pin.bottom > view.bottom - 40)) el.scrollTop += pin.top - view.top - view.height * 0.35;
  }
}
