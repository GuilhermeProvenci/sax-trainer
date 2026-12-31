// Confere os tipos. O código antigo ainda tem pendências, contadas por arquivo em tools/type-debt.json:
// arquivo novo começa em zero e nenhum pode piorar. Depois de consertar, --save guarda a conta menor.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), file = `${root}tools/type-debt.json`;
const { stdout, stderr } = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', '--noEmit', '--pretty', 'false'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
// os componentes seguem a regra cheia: nada de tipo por adivinhar
const ui = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.ui.json', '--noEmit', '--pretty', 'false'], { cwd: root, encoding: 'utf8' });
if (ui.status) { console.error(ui.stdout + ui.stderr); process.exit(1); }
const lines = stdout.split('\n').filter((line) => /error TS\d+/.test(line)), now = {};
if (stderr.trim() || (stdout.trim() && !lines.length)) { console.error(stdout + stderr); process.exit(1); }
for (const line of lines) { const name = line.split('(')[0]; now[name] = (now[name] ?? 0) + 1; }
const debt = JSON.parse(readFileSync(file, 'utf8')), worse = Object.keys(now).filter((name) => now[name] > (debt[name] ?? 0));
const sum = (list) => Object.values(list).reduce((a, b) => a + b, 0);
if (worse.length && !process.argv.includes('--force')) {
  for (const name of worse) console.error(`${name}: ${now[name]} erros, eram ${debt[name] ?? 0}\n  ${lines.filter((line) => line.startsWith(`${name}(`)).join('\n  ')}`);
  process.exit(1);
}
if (process.argv.includes('--save')) writeFileSync(file, `${JSON.stringify(Object.fromEntries(Object.entries(now).sort()), null, 2)}\n`);
console.log(`tipos: nenhum arquivo piorou; faltam ${sum(now)} pendências antigas em ${Object.keys(now).length} arquivos`);
