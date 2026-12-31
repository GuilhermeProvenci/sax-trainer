// node tools/test_linkage.mjs — cada digitação abre o furo da nota certa?
import { readFileSync } from 'node:fs';
import { FINGERINGS, KEYS } from '../src/sax/fingering.ts';
import { solveLinkage, openHoles } from '../src/sax/sax-linkage.ts';

// Primeiro furo aberto, de cima para baixo, em cada nota (C# solto = tudo aberto).
const FIRST = {
  'B♭3': undefined, B3: 'LOW_BB', C4: 'LOW_B', 'C♯4': 'LOW_CS_CUP', D4: 'LOW_C', 'E♭4': 'LOW_EB', E4: 'D', F4: 'E',
  'F♯4': 'F', G4: 'FS', 'G♯4': 'GS_CUP', A4: 'G', 'B♭4': 'SIDE_BB_CUP', B4: 'BIS', C5: 'B', 'C♯5': 'C_SMALL',
  D5: 'LOW_C', 'E♭5': 'LOW_EB', E5: 'D', F5: 'E', 'F♯5': 'F', G5: 'FS', 'G♯5': 'GS_CUP', A5: 'G', 'B♭5': 'SIDE_BB_CUP',
  B5: 'BIS', C6: 'B', 'C♯6': 'C_SMALL', D6: 'PALM_D', 'E♭6': 'PALM_EB', E6: 'SIDE_E', F6: 'PALM_F', 'F♯6': 'HIGH_FS_CUP',
};
let bad = 0;
const check = (ok, text) => { if (!ok) { bad++; console.log('FALHA', text); } };
let n = 0;
for (const [name, keys] of Object.entries(FINGERINGS)) {
  const pitch = name.match(/\((.+)\)/)?.[1] ?? name;
  const first = openHoles(new Set(keys))[0];
  check(pitch in FIRST, `sem expectativa: ${name}`);
  check(first === FIRST[pitch], `${name}: abriu ${first}, esperado ${FIRST[pitch]}`);
  for (const k of keys) check(KEYS[k], `${name}: tecla inexistente ${k}`);
  const s = solveLinkage(new Set(keys));
  const low = /^[A-G][♯♭]?5$/.test(pitch) && !/^(A|B)/.test(pitch) && keys.includes('OCT');
  if (keys.includes('OCT')) check(s.OCT_BODY === (low ? 1 : 0) && s.OCT_NECK === (low ? 0 : 1), `${name}: ouvido de oitava errado`);
  n++;
}
const hole = (keys, id) => openHoles(new Set(keys)).includes(id);
check(openHoles(new Set(['L1', 'BIS']))[0] === 'SIDE_BB_CUP' || openHoles(new Set(['L1', 'BIS']))[0] === 'A', 'B♭ de bis');
check(openHoles(new Set(['L1', 'R1']))[0] === 'A', 'B♭ "1 e 1"');
check(hole(['LPB'], 'GS_CUP') && !hole(['LPB', 'R1'], 'GS_CUP'), 'G♯ articulado');
check(!hole(['LPC', 'LPB'], 'LOW_CS_CUP'), 'C♯ grave preso pelo B');
check(hole(['FRONT_F'], 'PALM_F'), 'F frontal abre o F de palma');

// O GLB e as regras falam dos mesmos conjuntos?
const b = readFileSync(new URL('../assets/sax-mechanism.glb', import.meta.url));
const g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
const inGlb = new Set(g.nodes.filter((o) => o.extras?.axis).map((o) => o.extras.assembly));
const inRules = new Set(Object.keys(solveLinkage(new Set())));
for (const id of inGlb) check(inRules.has(id), `sem regra: ${id}`);
for (const id of inRules) check(inGlb.has(id), `sem peça: ${id}`);
const parts = JSON.parse(readFileSync(new URL('../assets/key-parts.json', import.meta.url)));
const names = new Set(g.nodes.map((o) => o.extras?.sourceName));
for (const k of Object.keys(KEYS)) check(parts[k]?.length && parts[k].every((p) => names.has(p)), `key-parts: ${k}`);
console.log(`${n} digitações, ${inGlb.size} conjuntos, ${bad} falha(s)`);
process.exit(bad ? 1 : 0);
