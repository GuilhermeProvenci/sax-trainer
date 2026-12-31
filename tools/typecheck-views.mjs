// A regra cheia do TypeScript nas telas e nos componentes (.tsx, src/ui e src/store). Eles importam código que veio de
// JavaScript e ainda não a segue: dele, aqui, não se cobra nada. Quem cobra o básico de todos é o tsc comum.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const { stdout, stderr } = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.ui.json', '--noEmit', '--pretty', 'false'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
const lines = stdout.split('\n').filter((line) => /error TS\d+/.test(line)), ours = lines.filter((line) => /^src\/(ui|store)\/|^[^(]+\.tsx\(/.test(line));
if (stderr.trim() || ours.length || (stdout.trim() && !lines.length)) { console.error(ours.join('\n') || stdout + stderr); process.exit(1); }
console.log('telas e componentes: regra cheia, sem erros');
