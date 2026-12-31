// Quadro "Ouvir junto": quais vozes da partitura tocam com a sua.
const make = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

export class BandPanel {
  el: any;
  opener: any;
  picked: Set<any>;
  onPick: any;
  onOwn: any;

  // onMix(id, vezes): volume de uma voz; onPick(ids): mudou a escolha; onOwn(ligado): a parte da pessoa soa ou não
  constructor(el, { onPick, onOwn, onMix }) {
    this.el = el;
    this.opener = null;
    Object.assign(this, { onPick, onOwn });
    el.addEventListener('input', ({ target }) => { if (target.dataset.mix) onMix(target.dataset.mix, Number(target.value) / 100); });
    el.querySelector('.mixes').addEventListener('click', ({ target }) => {
      if (!target.dataset.mixes) return;
      this.picked = new Set(target.dataset.mixes.split(' '));
      this.mark();
      this.onPick([...this.picked]);
    });
    el.addEventListener('change', ({ target }) => {
      if (target.dataset.own) { this.onOwn(target.checked); return; }
      if (!target.dataset.voices) return;
      for (const id of target.dataset.voices.split(' ')) if (target.checked) this.picked.add(id); else this.picked.delete(id);
      this.mark();
      this.onPick([...this.picked]);
    });
    document.addEventListener('pointerdown', (event) => {
      if (this.open && !el.contains(event.target) && !this.opener?.contains(event.target)) this.toggle(this.opener, false);
    });
  }

  get open() { return !this.el.hidden; }

  // self: como chamar a parte da pessoa: { label, hint, mix: id do volume dela, se tiver }
  render({ voices, part, picked, own, mixes = [], mix = {}, self: who = {} }) {
    this.picked = new Set(picked);
    const check = (ids, label, className = '') => {
      const input = make('input', { type: 'checkbox' });
      input.dataset.voices = ids.join(' ');
      return make('label', { className: `check ${className}` }, input, label);
    };
    this.el.querySelector('.mixes').replaceChildren(...mixes.map(({ name, voices: ids }) => {
      const button = make('button', { textContent: name });
      button.dataset.mixes = ids.join(' ');
      return button;
    }));
    const volume = (id, name) => {
      const range = make('input', { type: 'range', min: 0, max: 200, step: 10, value: Math.round((mix[id] ?? 1) * 100), title: `Volume: ${name}` });
      range.dataset.mix = id;
      range.setAttribute('aria-label', `Volume: ${name}`);
      return range;
    };
    const row = (v) => make('div', { className: 'voice' }, check([v.id], v.name), volume(v.id, v.name));
    const mine = voices.find((v) => v.id === part);
    const self = make('input', { type: 'checkbox', checked: own });
    self.dataset.own = '1';
    const list = make('div', { className: 'voices' });
    for (const group of new Set(voices.map((v) => v.group))) {
      const inside = voices.filter((v) => v.group === group && v.id !== part);
      if (!inside.length) continue;
      const box = make('div', { role: 'group' });
      box.setAttribute('aria-label', group);
      if (inside.length > 1) box.append(check(inside.map((v) => v.id), group, 'section'));
      box.append(...inside.map(row));
      list.append(box);
    }
    this.el.querySelector('.band-list').replaceChildren(
      make('div', { className: 'voice' }, make('label', { className: 'check own' }, self, who.label ?? `Sua parte, ${mine?.name ?? ''}`), ...(who.mix ? [volume(who.mix, who.label)] : [])),
      make('p', { className: 'small', textContent: who.hint ?? 'Desmarque para tocar no seu sax com a banda acompanhando.' }),
      list,
    );
    const made = voices.filter((v) => v.made && v.id !== part).map((v) => v.name.toLowerCase());
    if (made.length) {
      list.after(make('p', { className: 'small', textContent: `Onde a partitura deixa livre (só barras ou cifras), o que ${made.length > 1 ? `${made.slice(0, -1).join(', ')} e ${made.at(-1)} tocam` : `${made[0]} toca`} foi inventado aqui.` }));
    }
    this.mark();
  }

  mark() {
    for (const input of this.el.querySelectorAll('[data-voices]')) {
      const ids = input.dataset.voices.split(' ');
      const on = ids.filter((id) => this.picked.has(id)).length;
      input.checked = on === ids.length;
      input.indeterminate = on > 0 && on < ids.length;
    }
    for (const button of this.el.querySelectorAll('[data-mixes]')) {
      const ids = button.dataset.mixes.split(' ');
      button.setAttribute('aria-pressed', String(ids.length === this.picked.size && ids.every((id) => this.picked.has(id))));
    }
  }

  all(on) {
    for (const input of this.el.querySelectorAll('[data-voices]')) {
      for (const id of input.dataset.voices.split(' ')) if (on) this.picked.add(id); else this.picked.delete(id);
    }
    this.mark();
    this.onPick([...this.picked]);
  }

  // Abre junto do botão que chamou, sem sair da tela.
  toggle(opener, open = !this.open) {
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
