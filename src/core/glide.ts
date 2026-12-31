// Rolagem que os olhos conseguem acompanhar: começa e termina devagar. Se a pessoa mexe na
// rolagem no meio do caminho, ela manda.
const running = new WeakMap();
const LINE = 1500;            // ms para passar de uma linha à outra
const FAR = 650;              // voltar ao começo de um trecho não pode atrasar a leitura

const ease = (t) => t * t * t * (t * (6 * t - 15) + 10);
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function stopGlide(el) {
  const now = running.get(el);
  if (!now) return;
  cancelAnimationFrame(now.frame);
  running.delete(el);
}

// Leva a rolagem do elemento até `top`. Já indo para lá, não recomeça.
export function glide(el, top, ms = null) {
  const goal = Math.round(Math.max(0, Math.min(top, el.scrollHeight - el.clientHeight)));
  if (Math.abs((running.get(el)?.goal ?? el.scrollTop) - goal) < 3) return;
  stopGlide(el);
  if (calm()) { el.scrollTop = goal; return; }
  if (!el.dataset.glides) {
    el.dataset.glides = 'yes';
    for (const type of ['wheel', 'pointerdown', 'touchstart']) el.addEventListener(type, () => stopGlide(el), { passive: true });
  }
  const from = el.scrollTop;
  const time = ms ?? (goal < from || goal - from > el.clientHeight * 0.8 ? FAR : LINE);
  const start = performance.now();
  const move = { goal, frame: 0 };
  const step = () => {
    const part = Math.min(1, (performance.now() - start) / time);
    el.scrollTop = from + (goal - from) * ease(part);
    if (part < 1) move.frame = requestAnimationFrame(step);
    else running.delete(el);
  };
  running.set(el, move);
  move.frame = requestAnimationFrame(step);
}
