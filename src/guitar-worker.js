// Calcula as poses da mão esquerda fora da página, para a tela não engasgar. Vem uma fila, a mais urgente
// primeiro; cada pose pronta volta com a chave dela.
import { createNeck, solveGrip } from './guitar-grip.js';

let base = null;               // { hand, neck, body }
const GOOD = 9;
let queue = [];
let last = null, busy = false;

function next() {
  const job = queue.shift();
  busy = !!job;
  if (!job) return;
  self.postMessage({ key: job.key, ...solveAny(base, job.grip, last) });
  setTimeout(next, 0);         // deixa entrar uma fila nova entre uma pose e outra
}
// A partir da pose anterior é mais rápido; se não ficar boa, começa do zero.
export function solveAny({ hand, neck, body }, grip, near) {
  let found = near && solveGrip(hand, neck, body, grip, near);
  if (!found || found.cost > GOOD) {
    const fresh = solveGrip(hand, neck, body, grip);
    if (!found || fresh.cost < found.cost) found = fresh;
  }
  last = found.cost < GOOD ? found.x : null;
  return found;
}
if (typeof self !== 'undefined' && typeof self.postMessage === 'function') self.onmessage = ({ data }) => {
  if (data.hand) base = { hand: data.hand, neck: createNeck(data.neck), body: data.body };
  if (data.queue) { queue = data.queue; if (!busy && base) next(); }
};
