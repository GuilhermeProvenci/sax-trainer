// Dinâmica escrita: p, mf, f, crescendo e diminuindo. Na partitura guardada fica por
// compasso, com a posição em semínimas: { 7: '<@0', 8: 'mf@0 >@4.5', 9: 'p@0' }.
// '<' e '>' valem até o próximo nível escrito. Sem DOM.
const LEVEL = { pp: 0.2, p: 0.29, mp: 0.41, mf: 0.56, f: 0.78, ff: 1 };      // força do sopro
const FIRST = LEVEL.mf;
export const isHairpin = (mark) => mark === '<' || mark === '>';

export function readDynamics(text) {
  return text.trim().split(/\s+/).map((token) => {
    const [, mark, at] = /^(pp|p|mp|mf|f|ff|<|>)@(\d+(?:\.\d+)?)$/.exec(token) ?? [];
    if (!mark) throw new Error(`Dinâmica inválida: ${token}`);
    return { mark, at: Number(at) };
  });
}

// Tabela por compasso escrito -> lista no caminho tocado: [{ mark, at, bar, start }]
export function placeDynamics(table, numbers, items) {
  if (!table) return undefined;
  const starts = [];
  items.reduce((time, item) => { starts[item.bar] ??= time; return time + item.beats; }, 0);
  return numbers.flatMap((n, bar) => (table[n] ? readDynamics(table[n]).map((d) => ({ ...d, bar, start: starts[bar] + d.at })) : []));
}

// -> [[tempo, força], …]; duas no mesmo tempo são uma mudança súbita
// depth: quanto se exagera o contraste; 0 toca tudo igual, 1 é o escrito
export function forceCurve(dynamics, depth = 1) {
  const points = [];
  let now = null;
  let open = false;
  for (const { mark, start } of dynamics) {
    if (isHairpin(mark)) { now ??= FIRST; points.push([start, now]); open = true; continue; }
    if (!open && now != null) points.push([start, now]);
    now = LEVEL[mark];
    points.push([start, now]);
    open = false;
  }
  return depth === 1 ? points : points.map(([t, v]) => [t, FIRST * (v / FIRST) ** depth]);
}

// Força num tempo. before: a de quem está chegando ali, não a de quem começa ali.
export function forceAt(points, time, before = false) {
  const k = points.findIndex(([t]) => (before ? t >= time - 1e-6 : t > time + 1e-6));
  if (k < 0) return points.at(-1)?.[1] ?? FIRST;
  if (!k) return points[0][1];
  const [[t0, a], [t1, b]] = [points[k - 1], points[k]];
  return t1 - t0 < 1e-6 ? b : a * (b / a) ** ((time - t0) / (t1 - t0));      // o ouvido conta em proporção
}

// O que muda durante a nota: [[tempos desde o começo, força], …], ou null se ela sai reta.
export function swellOf(points, start, beats) {
  const end = start + beats;
  const inside = new Map(points.filter(([t]) => t > start + 1e-6 && t < end - 1e-6).map(([t, v]) => [t - start, v]));
  const all = [...inside, [beats, forceAt(points, end, true)]];
  const first = forceAt(points, start);
  return all.some(([, v]) => Math.abs(v / first - 1) > 0.02) ? all : null;
}
