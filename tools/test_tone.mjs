// node tools/test_tone.mjs — mudar o tom: altura, armadura, grafia, extensão do sax,
// vozes que tocam junto e o nome de cada tom, em todas as músicas do site.
import { TONES, toneOf, inTone, modeOf } from '../src/music/tone.ts';
import { noteFor } from '../src/music/practice.ts';
import { pitchToMidi } from '../src/core/notes.ts';
import { SONGS } from '../src/music/songs.ts';

let bad = 0;
const check = (ok, text) => { if (!ok) { bad++; console.log('FALHA', text); } };
const by = (id) => SONGS.find((s) => s.id === id);
const tone = (id, n) => { const { tonic, mode, key } = toneOf(by(id), n); return `${tonic} ${mode} ${key}`; };
for (const [got, want] of [[tone('ode', 0), 'G maior 1'], [tone('ode', 1), 'Ab maior -4'], [tone('ode', -2), 'F maior -1'], [tone('greensleeves', 0), 'A menor 0'], [tone('greensleeves', 2), 'B menor 2'], [tone('preludio', 0), 'F maior -1']]) check(got === want, `${got}, esperado ${want}`);
check(modeOf({ key: 0, items: [{ pitch: 'D5' }] }) === null, 'tom incerto não ganha nome');

for (const song of SONGS) {
  const before = JSON.stringify([song.items, song.changes, song.voices?.[1]?.notes[0]]);
  for (const n of TONES) {
    const t = inTone(song, n);
    const label = `${song.title}, ${n}`;
    check(t.items.length === song.items.length && t.id === song.id, `${label}: notas a mais ou a menos`);
    check(Math.abs(t.key) <= 6 && Object.values(t.changes ?? {}).every((c) => c.key == null || Math.abs(c.key) <= 6), `${label}: armadura longa demais`);
    // a armadura tem de andar o mesmo tanto que as notas
    check((((t.key - (song.key ?? 0)) * 7 - n) % 12 + 12) % 12 === 0, `${label}: armadura errada`);
    check(toneOf(song, n).key === t.key, `${label}: nome e pauta discordam`);
    t.items.forEach((item, i) => {
      const old = song.items[i];
      check(item.beats === old.beats && item.tied === old.tied, `${label}: ritmo mudou`);
      if (!old.pitch) return;
      check(noteFor(item.pitch) && (pitchToMidi(item.pitch) - pitchToMidi(old.pitch) - n) % 12 === 0, `${label}: nota ${i} errada, ${old.pitch} -> ${item.pitch}`);
      if (item.tied) check(item.pitch === t.items[i - 1].pitch, `${label}: ligadura ${i} desfeita`);
    });
    song.voices?.forEach((v, k) => v.notes.forEach((x, i) => check(t.voices[k].notes[i].midi === x.midi + n && t.voices[k].notes[i].start === x.start, `${label}: acompanhamento`)));
  }
  check(JSON.stringify([song.items, song.changes, song.voices?.[1]?.notes[0]]) === before, `${song.title}: a original mudou`);
}
console.log(`tom: ${SONGS.length} músicas em ${TONES.length} tons, ${bad} falha(s)`);
process.exit(bad ? 1 : 0);
