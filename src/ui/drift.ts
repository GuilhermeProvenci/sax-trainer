// A partitura recolhida desliza devagar para o lado enquanto toca, atrás do marcador.
// Se ele chega perto da borda mesmo assim, quem chama dá o salto de sempre e avisa com hold().
const HOME = 0.35;                 // onde o marcador descansa, em parte da largura
const LAG = 1.8;                   // segundos que a folha leva para ir atrás dele: maior, mais lenta
const WAIT = 450;                  // depois de um salto ou da mão da pessoa, espera um pouco (ms)

interface Drift { to: number; at: number; last: number; frame: number; until: number }
const moving = new WeakMap<HTMLElement, Drift>();

// A folha ganha os ouvidos uma vez: rolar com a mão trava o acompanhamento por 1,5 s.
function attach(el: HTMLElement): Drift {
  let d = moving.get(el);
  if (!d) {
    d = { to: 0, at: el.scrollLeft, last: 0, frame: 0, until: 0 };
    moving.set(el, d);
    for (const type of ['wheel', 'pointerdown', 'touchmove']) el.addEventListener(type, () => hold(el, 1500), { passive: true });
  }
  return d;
}
export function watch(el: HTMLElement | null): void { if (el) attach(el); }

// left: onde está o marcador, na mesma medida de getBoundingClientRect
export function drift(el: HTMLElement, left: number): void {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const d = attach(el);
  const view = el.getBoundingClientRect();
  d.to = el.scrollLeft + left - view.left - view.width * HOME;
  if (d.frame) return;
  d.last = performance.now();
  d.at = el.scrollLeft;
  const step = (now: number) => {
    const past = Math.min(0.1, Math.max(0, now - d.last) / 1000);
    d.last = now;
    d.frame = 0;
    if (now < d.until) { d.at = el.scrollLeft; d.frame = requestAnimationFrame(step); return; }
    if (Math.abs(el.scrollLeft - d.at) > 2) d.at = el.scrollLeft;      // alguém mexeu na folha: segue de onde ela ficou
    const left = d.to - d.at;
    if (left < 0.5) return;                                            // só anda para a frente
    d.at += left * (1 - Math.exp(-past / LAG));
    el.scrollLeft = d.at;
    d.frame = requestAnimationFrame(step);
  };
  d.frame = requestAnimationFrame(step);
}
export function hold(el: HTMLElement, ms = WAIT): void { attach(el).until = performance.now() + ms; }
// A pessoa está com a mão na folha (scrollou ou clicou): o acompanhamento fica travado até este instante.
export function holding(el: HTMLElement): boolean { const d = moving.get(el); return !!d && d.until > performance.now(); }
// Parou de tocar: a folha para também.
export function rest(el: HTMLElement | null): void { const d = el && moving.get(el); if (d) { cancelAnimationFrame(d.frame); d.frame = 0; } }
