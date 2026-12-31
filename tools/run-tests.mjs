// Roda todos os tools/test_*.mjs, quatro por vez, e mostra a saída só dos que falham. npm test [parte do nome]
import { execFile } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url)), only = process.argv[2] ?? '';
const queue = readdirSync(here).filter((name) => /^test_.*\.mjs$/.test(name) && name.includes(only));
const all = queue.length, failed = [];
const run = (name) => new Promise((done) => execFile(process.execPath, [here + name], { timeout: 120000, maxBuffer: 1 << 24 }, (error, out, err) => {
  if (error) failed.push(`--- ${name}\n${(out + err).trim().split('\n').slice(-15).join('\n')}`);
  done();
}));
const worker = async () => { while (queue.length) await run(queue.shift()); };
await Promise.all([worker(), worker(), worker(), worker()]);
console.log([...failed, `${all - failed.length} de ${all} testes passam`].join('\n'));
process.exit(failed.length || !all ? 1 : 0);
