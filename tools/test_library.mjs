// node tools/test_library.mjs — lê de verdade músicas do TheSession (precisa de internet)
import { searchSession, fetchScore } from '../src/music/library.ts';
import { newPart, compose } from '../src/score/sheet-parts.ts';
let bad = 0;
const names = ['greensleeves', 'drowsy maggie', 'the butterfly', 'kesh jig', 'ashokan farewell', 'morrisons'];
await Promise.all(names.map(async (name) => {
  try {
    const [found] = await searchSession(name);
    const { data } = await fetchScore(found);
    const s = { id: 'x', kind: 'made', items: [], sheets: [] };
    s.sheets.push({ ...newPart(s, 'do'), data });
    compose(s);
    const full = data.meter.split('/').reduce((a, b) => (a * 4) / b);
    const size = {};
    for (const i of s.items) size[i.bar] = (size[i.bar] ?? 0) + i.beats;
    const odd = Object.values(size).filter((n) => Math.abs(n - full) > 1e-3).length;
    console.log(found.title, data.meter, `tom ${s.key}`, `${data.measures.length} compassos, ${odd} incompletos`, s.items.slice(0, 6).map((i) => i.pitch).join(' '));
    if (odd > data.measures.length / 4) bad++;
  } catch (error) { bad++; console.log('FALHA', name, error.message); }
}));
console.log(`acervo: ${bad} falha(s)`);
process.exit(bad ? 1 : 0);
