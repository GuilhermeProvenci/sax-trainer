// Leitura automática de uma página impressa, contra as notas do MIDI da mesma edição.
// Cavallini, Capricho nº 1, Mutopia Project (domínio público). dados/: página em 1 bit, gzip.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { readPage, linkKeys } from '../src/score/sheet-reader.ts';
import { songFromPages } from '../src/score/sheet-song.ts';
import { arrange } from '../src/music/arrangement.ts';
import { pitchToMidi } from '../src/core/notes.ts';

const W = 2550;
const bits = gunzipSync(readFileSync(new URL('./dados/cavallini-1.gz', import.meta.url)));
const want = JSON.parse(readFileSync(new URL('./dados/cavallini-1.json', import.meta.url), 'utf8'));
const h = Math.floor((bits.length * 8) / W);
const ink = new Uint8Array(W * h);
for (let i = 0; i < ink.length; i++) ink[i] = (bits[i >> 3] >> (7 - (i & 7))) & 1;
const page = { ink, w: W, h };
page.read = structuredClone(readPage(page));        // como volta do worker
linkKeys(page.read.staves);
const data = structuredClone(songFromPages(structuredClone([page])));

let bad = 0;
const ok = (good, text) => { if (!good) bad++; console.log(`${good ? 'ok   ' : 'FALHA'} ${text}`); };
ok(data?.meter === '2/4', `compasso ${data?.meter}`);
ok(data?.measures.length === 152, `${data?.measures.length} de 152 compassos`);
const got = arrange(data).items.filter((i) => i.pitch && !i.tied);
const right = got.filter((n, i) => pitchToMidi(n.pitch) === want[i]).length;
ok(got.length === want.length, `${got.length} de ${want.length} notas`);
ok(right === want.length, `${right} na altura certa`);
ok(data.doubts.length <= 1, `compassos em dúvida: ${data.doubts.join(', ') || 'nenhum'}`);
ok(got.every((n) => n.place), 'toda nota sabe onde está na página');
const blank = { ink: new Uint8Array(W * 1000), w: W, h: 1000, read: { staves: [], slope: 0, w: W } };
ok(songFromPages([blank]) === null, 'página sem música não vira música');
console.log(`leitura: ${bad} falha(s)`);
process.exit(bad ? 1 : 0);
