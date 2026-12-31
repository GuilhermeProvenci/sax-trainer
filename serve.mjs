// O comando de sempre abre o site: node serve.mjs [porta]. É o mesmo que npm run dev.
// O endereço continua http://127.0.0.1:4173/sax-trainer/: é nele que o navegador guarda as partituras e os ajustes.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
if (!existsSync(`${root}node_modules/vite`)) { console.error('Falta instalar: rode "npm install" nesta pasta e tente de novo.'); process.exit(1); }
const { createServer } = await import('vite');
const port = Number(process.argv[2]) || undefined;
const server = await createServer({ root, configFile: `${root}vite.config.ts`, server: port ? { port } : {} });
await server.listen();
server.printUrls();
