import fs from 'node:fs';
const { arrange, timeline, ensemble } = await import('file:///E:/Sax/sax-trainer/src/arrangement.js');
const { midiToPitch, pitchToMidi } = await import('file:///E:/Sax/sax-trainer/src/notes.js');
const src = fs.readFileSync(process.argv[2], 'utf8');
const names = [...src.slice(src.indexOf('const bars'), src.indexOf('// Lá maior de')).matchAll(/'([A-G][#b]?[^\s'.]*(?: [A-G][^\s'.]*)?)'\](?=[,\s])/g)].map((m) => m[1]);
if (names.length !== 40) throw new Error(`${names.length} compassos de acordes`);
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, KIND = { '': [0, 4, 7], m: [0, 3, 7], 6: [0, 4, 7, 9], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10] };
const pc = (n) => (PC[n[0]] + (n[1] === '#' ? 1 : 0) + 2) % 12;
const read = (name) => { const [, root, kind, low] = /^([A-G]#?)(m7|m|6|7)?(?:\/([A-G]#?))?$/.exec(name); return { root: pc(root), low: pc(low ?? root), tones: KIND[kind ?? ''].map((i) => (pc(root) + i) % 12), fifth: (pc(root) + 7) % 12 }; };
const chords = names.map((n) => { const [a, b] = n.split(' ').map(read); return [a, b ?? a]; });
const at = (c, from) => { let m = from; while (m % 12 !== c) m++; return m; };
const P = midiToPitch;
// baixo: tônica no 1, repique antes do 3 e passagem para o acorde seguinte
const bass = chords.map(([a, b], n) => {
  if (n === 39) return `${P(at(a.low, 28))}w.`;
  const next = chords[n + 1][0];
  const one = at(a.low, 28), three = at(b.low, 28), to = at(next.low, 28);
  if (n < 2) return `${P(one)}h. ${P(three)}h.`;
  const lead = to === three ? at(b.fifth, 28) : to > three ? to - 1 : to + 1;
  return `${P(one)}q. ${P(one)}q ${P(at(a.fifth, 28))}e ${P(three)}q. ${P(three)}q ${P(lead)}e`;
});
// violão: acorde curto no 2 e no 4, com o arpejo caindo dele
const strum = chords.map((pair, n) => {
  const up = pair.map((c) => { const out = []; for (let m = 52; out.length < 4; m++) if (c.tones.includes(m % 12)) out.push(P(m)); return out; });
  if (n === 39) return `${up[0].join('+')}w.`;
  if (n < 2) return up.map(([a, b, c, d]) => `${a}+${b}+${c}+${d}h.`).join(' ');
  return up.map(([a, b, c, d]) => `rq. ${b}+${c}+${d}q ${a}e`).join(' ');
});
// bateria: balada em 12/8. Entra leve no 2º verso; virada antes de cada parte
const drums = chords.map((_, i) => {
  const n = i + 1;
  if (n < 10 || n === 40) return 'rw.';
  if (n === 10) return 'rh. rq. ce ce te';
  if ([18, 26, 34].includes(n)) return 'h+be he he h+ce he he h+be he he ce te ge';
  if (n === 39) return 'h+bq. >h+cq. bh.';
  const crash = [11, 19, 27, 35].includes(n) ? 'p+be' : 'h+be';
  const full = n >= 19;
  return full ? `${crash} he he >h+ce he h+be h+be he he >h+ce he he` : `${crash} he he h+ce he he h+be he he h+ce he he`;
});
// metais: notas longas por baixo, da ponte em diante
const pads = [0, 1].map((k) => chords.map((pair, n) => {
  if (n < 18 || n > 38) return n === 39 ? `${P(at(pair[0].tones[k ? 2 : 0], k ? 54 : 47))}w.` : 'rw.';
  return pair.map((c) => `${P(at(c.tones[k ? 2 : 1], k ? 53 : 46))}h.`).join(' ');
}));
// segunda voz: a nota do acorde logo abaixo da melodia (terça ou sexta)
const media = JSON.parse(fs.readFileSync('E:/Sax/minhas-partituras/the-end-of-the-world/media.json', 'utf8'));
const { items } = arrange(media);
let clock = 0, carry = null;
const second = media.measures.map(() => []);
for (const [i, item] of items.entries()) {
  const inside = clock - item.bar * 6;
  const chord = chords[item.bar][inside < 3 ? 0 : 1];
  let head = 'r';
  if (item.pitch && item.bar >= 10 ) {
    const top = pitchToMidi(item.pitch) - 9;
    if (!(item.tied && carry)) { carry = null; for (let m = top - 3; m >= top - 9; m--) if (chord.tones.includes(m % 12)) { carry = m; break; } carry ??= top - 4; }
    head = P(carry);
  } else carry = null;
  const tie = head !== 'r' && items[i + 1]?.tied ? '~' : '';
  second[item.bar].push(`${head}${item.value}${item.dotted ? '.' : ''}${tie}`);
  clock += item.beats;
}
const dir = 'E:/Sax/minhas-partituras/the-end-of-the-world';
const parts = { baixo: bass, violao: strum, bateria: drums, 'metais-1': pads[1], 'metais-2': pads[0] };
// a segunda voz tem pauta própria, escrita para o alto (som + 9), em bemóis como a melodia
const FLAT = { 'G#': 'Ab', 'A#': 'Bb', 'C#': 'Db', 'D#': 'Eb', 'F#': 'Gb' };
const alto = (bar) => bar.replace(/([A-G]#?)(\d)/g, (p) => { const q = P(pitchToMidi(p) + 9); const name = q.slice(0, -1); return (FLAT[name] ?? name) + q.at(-1); });
fs.writeFileSync('E:/Sax/minhas-partituras/the-end-of-the-world/segunda-voz.json', JSON.stringify({ ...media, measures: second.map((b) => (b.every((x) => x[0] === 'r') ? 'rw.' : alto(b.join(' ')))) }, null, 1) + '\n');
for (const [name, measures] of Object.entries(parts)) {
  const data = { made: true, meter: '12/8', bpm: 102, order: '1-40', measures };
  measures.forEach((bar, n) => { for (const layer of bar.split(' & ')) { const last = ensemble({ measures: [layer.replace(/[^\s]+?(?=[whqes]\.*~?(\s|$))/g, 'C4')] }, 0); const sum = last.reduce((s, x) => s + x.beats, 0); if (Math.abs(sum - 6) > 1e-6) throw new Error(`${name} ${n + 1}: ${sum} ${bar}`); } });
  const notes = ensemble(data, 0).filter((x) => x.midi != null).map((x) => x.midi);
  console.log(name, notes.length ? `${Math.min(...notes)}-${Math.max(...notes)}` : 'bateria', measures[10]);
  fs.writeFileSync(`${dir}/${name}.json`, JSON.stringify(data, null, 1) + '\n');
}
const file = 'E:/Sax/minhas-partituras/lista.json';
const list = JSON.parse(fs.readFileSync(file, 'utf8'));
const song = list.find((s) => s.id === 'the-end-of-the-world');
const row = (id, name, group, sound) => ({ id, name, group, sound, shift: 0, band: true, notes: `the-end-of-the-world/${id}.json` });
song.parts = [...song.parts.filter((p) => !(p.id in parts) && p.id !== 'segunda-voz'), row('baixo', 'Baixo', 'Base', 'baixo'), row('violao', 'Violão', 'Base', 'guitarra'), row('bateria', 'Bateria', 'Base', 'bateria'),
  { id: 'segunda-voz', name: 'Segunda voz', group: 'Solo', sound: 'sax', shift: -9, notes: 'the-end-of-the-world/segunda-voz.json' }, row('metais-1', 'Trombone agudo', 'Sopros', 'trombone'), row('metais-2', 'Trombone grave', 'Sopros', 'trombone')];
song.parts.find((p) => p.id === 'piano').group = 'Base';
song.mixes = [{ name: 'Só piano', voices: ['piano'] }, { name: 'Violão e baixo', voices: ['violao', 'baixo'] }, { name: 'Trio', voices: ['piano', 'baixo', 'bateria'] }, { name: 'Dois saxes', voices: ['piano', 'baixo', 'segunda-voz'] }, { name: 'Banda toda', voices: ['piano', 'baixo', 'violao', 'bateria', 'segunda-voz', 'metais-1', 'metais-2'] }];
fs.writeFileSync(file, JSON.stringify(list, null, 1) + '\n');
