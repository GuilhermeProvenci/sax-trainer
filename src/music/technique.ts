// Articulação, ornamentos e efeitos. Na partitura vão no fim da nota: "D5q:st", "E5h~:tr,ac".
//   st staccato   tn tenuto   ac acento   mc marcato   sl começa ligadura   el termina ligadura
//   tr trinado    mo mordente   gr grupeto   ap apojatura   gl glissando   tm trêmulo
//   sf sforzando  fe fermata    rt "rit."    at "a tempo"   vb vibrato forte
// perform() transforma as notas escritas no que se ouve. Fermata e ritardando mudam o
// andamento: vão em data.tempos, aqui é só o desenho.

const STEPS = [0, 2, 4, 5, 7, 9, 11];
const SHORT = 0.125;          // fusa: o passo dos ornamentos

// A nota vizinha na escala da armadura (quintas, do tom que soa).
export function neighbor(midi, way, key = 0) {
  const root = ((key * 7) % 12 + 12) % 12;
  for (let m = midi + way; ; m += way) if (STEPS.includes(((m - root) % 12 + 12) % 12)) return m;
}

// notes: [{ start, beats, midi, loud?, marks?, swell? }] -> o mesmo, já com os ornamentos abertos
export function perform(notes, key = 0) {
  if (!notes.some((n) => n.marks)) return notes;
  let inside = false;         // dentro de uma ligadura
  return notes.flatMap((note, i) => {
    const has = (m) => note.marks?.includes(m);
    if (has('sl')) inside = true;
    if (has('el')) inside = false;
    const slur = inside;
    let { beats, loud = 1, swell } = note;
    if (has('ac')) loud *= 1.3;
    if (has('mc')) { loud *= 1.42; beats *= 0.7; }
    if (has('st')) beats *= 0.45;
    if (has('sf')) { loud *= 1.6; swell = [[Math.min(0.35, beats), 0.55], [beats, 0.7]]; }
    const base = { ...note, beats, loud, swell, slur, full: has('tn') || has('vb'), ...(has('vb') && { fx: ['vf'] }) };

    // pedaços seguidos: ligados entre si, o último segue o que a nota faria
    const pieces = (list) => {
      let at = note.start;
      return list.map(([midi, length], k) => {
        const piece = { ...base, midi, start: at, beats: length, swell: undefined, slur: k < list.length - 1 || slur };
        at += length;
        return piece;
      });
    };
    const main = note.midi;
    const up = neighbor(main, 1, key);
    const down = neighbor(main, -1, key);
    const unit = Math.min(SHORT, beats / 6);

    if (has('tr') || has('tm')) {
      // nota longa: primeiro ela soa parada, depois o ornamento entra, mais calmo
      const still = beats >= 1.5 ? beats * 0.5 : 0;
      const rest = beats - still;
      const count = Math.max(3, Math.round(rest / (still ? 1 / 6 : unit)) | 1);
      const moving = Array.from({ length: count }, (_, k) => [has('tr') && k % 2 ? up : main, rest / count]);
      return pieces(still ? [[main, still], ...moving] : moving);
    }
    if (has('mo')) return pieces([[main, unit], [up, unit], [main, beats - 2 * unit]]);
    if (has('gr')) return pieces([[up, unit], [main, unit], [down, unit], [main, beats - 3 * unit]]);
    if (has('ap')) {
      const grace = Math.min(0.25, beats / 2);
      return pieces([[up, grace], [main, beats - grace]]);
    }
    const next = notes[i + 1];
    if (has('gl') && next && Math.abs(next.midi - main) > 1) {
      const way = Math.sign(next.midi - main);
      const steps = Math.abs(next.midi - main) - 1;
      const slide = Math.min(beats / 2, steps * SHORT);
      return pieces([[main, beats - slide], ...Array.from({ length: steps }, (_, k) => [main + way * (k + 1), slide / steps])]);
    }
    return [base];
  });
}
