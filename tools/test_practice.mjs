// node tools/test_practice.mjs — músicas com compassos completos, digitações
// alternativas que abrem o furo certo, sorteio e regras do treino.
import { FINGERINGS, KEYS, ALTERNATES } from '../src/sax/fingering.ts';
import { openHoles } from '../src/sax/sax-linkage.ts';
import { staffStep, soundingPitch, noteName } from '../src/core/notes.ts';
import { SONGS } from '../src/music/songs.ts';
import { NOTES, NOTE_BY_PITCH, LEVELS, noteFor, identify, isMatch, isSlip, record, weight, isMastered, drawRound } from '../src/music/practice.ts';

let bad = 0;
const check = (ok, text) => { if (!ok) { bad++; console.log('FALHA', text); } };

for (const song of SONGS) {
  const [top, bottom] = song.meter.split('/').map(Number);
  const full = (top * 4) / bottom;
  let now = full;             // o compasso pode mudar no meio
  const bars = [];
  song.items.forEach((item, i) => {
    check(!item.tied || song.items[i - 1].pitch === item.pitch, `${song.title}: ligadura entre notas diferentes no compasso ${item.bar + 1}`);
    bars[item.bar] = (bars[item.bar] ?? 0) + item.beats;
    check(!item.pitch || noteFor(item.pitch), `${song.title}: sem digitação para ${item.pitch}`);
  });
  bars.forEach((beats, i) => {
    const change = song.changes?.[i]?.meter?.split('/').map(Number);
    if (change) now = (change[0] * 4) / change[1];
    const expected = song.pickup && i === 0 ? [song.pickup] : i === bars.length - 1 ? [full, full - (song.pickup ?? 0)] : [now];
    check(expected.some((e) => Math.abs(e - beats) < 1e-6), `${song.title}: compasso ${i + 1} tem ${beats} tempos`);
  });
}

const FIRST = { 'Low F♯ (F♯4)': 'ALT_FS', 'F♯5': 'ALT_FS', 'B♭4': 'A', 'B♭5': 'A', C5: 'SIDE_C_CUP', C6: 'SIDE_C_CUP', 'High E (E6)': 'PALM_F', 'High F (F6)': 'PALM_F' };
const seen = new Set();
for (const [label, list] of [...Object.entries(FINGERINGS).map(([l, keys]) => [l, [{ keys }]]), ...Object.entries(ALTERNATES)]) {
  for (const { keys, name } of list) {
    check(label in FINGERINGS && keys.every((k) => KEYS[k]), `digitação inválida: ${label}`);
    const sig = [...keys].sort().join('|');
    check(!seen.has(sig), `digitação repetida: ${label}`);
    seen.add(sig);
    check(identify(new Set(keys))?.note.label === label, `não reconhece ${label} ${name ?? ''}`);
    if (name) check(openHoles(new Set(keys))[0] === FIRST[label], `${label} ${name}: abriu ${openHoles(new Set(keys))[0]}`);
  }
}

check(noteFor('D#5') === NOTE_BY_PITCH.get('Eb5') && noteFor('Cb5') === NOTE_BY_PITCH.get('B4'), 'grafias da mesma nota');
const g = NOTE_BY_PITCH.get('G4');
check(isMatch(g, new Set(g.keys)) && !isMatch(g, new Set(['L1'])), 'acerto');
check(isSlip(g, 'R1') && !isSlip(g, 'L2') && !isSlip(NOTE_BY_PITCH.get('Bb4'), 'BIS'), 'escorregão');
check(['E4', 'F5', 'Bb3', 'F#6'].map(staffStep).join() === '0,8,-3,15', 'posição na pauta');
check(soundingPitch('C5') === 'Eb4' && soundingPitch('A4') === 'C4' && noteName('Bb4') === 'Si♭', 'transposição');

const stats = {};
for (let i = 0; i < 3; i++) record(stats, 'G4', { clean: true, ms: 900 });
check(isMastered(stats, 'G4') && weight(stats, 'G4') === 1, 'dominada');
record(stats, 'G4', { clean: false, ms: 900 });
check(!isMastered(stats, 'G4') && weight(stats, 'G4') === 5, 'volta a treinar');
for (const level of LEVELS) {
  check(level.notes.length >= 5 && level.notes.every((n) => n.keys.length), `nível ${level.name}`);
  const round = drawRound(level.notes, stats);
  check(round.length === 10 && round.every((n, i) => n !== round[i - 1]), `sorteio ${level.name}`);
}
console.log(`${SONGS.length} músicas, ${NOTES.length} notas, ${LEVELS.length} níveis (${LEVELS.map((l) => l.notes.length).join('/')}), ${bad} falha(s)`);
process.exit(bad ? 1 : 0);
