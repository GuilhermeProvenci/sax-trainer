import { cp, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import { basename, extname, join, normalize, sep } from 'node:path';
import preact from '@preact/preset-vite';
import { defineConfig, type Plugin } from 'vite';

const here = fileURLToPath(new URL('.', import.meta.url));
const OLD = new Set(['bateria.glb']);          // fica só no disco: o site não usa

// As partituras da pessoa moram ao lado do site, em ../minhas-partituras. Só este computador as vê:
// nada daqui entra na versão publicada.
function onlyHere(): Plugin {
  const scores = join(here, '..', 'minhas-partituras');
  const TYPES: Record<string, string> = { '.json': 'application/json', '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg' };
  const answer = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    if (req.method === 'GET' && path.startsWith('/minhas-partituras/')) {
      const file = normalize(join(scores, path.slice('/minhas-partituras/'.length)));
      const data = file.startsWith(scores + sep) ? await readFile(file).catch(() => null) : null;
      res.statusCode = data ? 200 : 404;
      res.setHeader('content-type', TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream');
      res.end(data ?? 'not found');
      return;
    }
    // A única escrita: o descanso dos dedos marcado na página ("Salvar no projeto").
    if (req.method === 'POST' && path.endsWith('/api/finger-rest')) {
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 65536) { res.statusCode = 413; res.end('grande demais'); return; }
      }
      let data: { points?: unknown } | null = null;
      try { data = JSON.parse(body); } catch { /* responde 400 */ }
      if (!data?.points || typeof data.points !== 'object') { res.statusCode = 400; res.end('sem points'); return; }
      await writeFile(join(here, 'assets', 'finger-rest.json'), JSON.stringify(data, null, 2));
      res.end('ok');
      return;
    }
    next();
  };
  return {
    name: 'so-neste-computador',
    apply: 'serve',
    configureServer(server) { server.middlewares.use(answer); },
    configurePreviewServer(server) { server.middlewares.use(answer); },
  };
}

// Modelos e sons são buscados pelo endereço, na hora em que são precisos: vão inteiros para a versão pronta.
function wholeAssets(): Plugin {
  return {
    name: 'assets-inteiros',
    apply: 'build',
    async closeBundle() {
      const from = join(here, 'assets');
      if (existsSync(from)) await cp(from, join(here, 'dist', 'assets'), { recursive: true, filter: (path) => !OLD.has(basename(path)) });
    },
  };
}

export default defineConfig(({ command }) => ({
  // relativo na versão pronta: serve em qualquer pasta do GitHub Pages
  base: command === 'serve' ? '/sax-trainer/' : './',
  plugins: [preact(), onlyHere(), wholeAssets()],
  worker: { format: 'es' },
  // a mesma porta de sempre: ajustes e partituras da pessoa ficam guardados por endereço
  server: { host: '127.0.0.1', port: 4173, strictPort: true, watch: { ignored: ['**/assets/**', '**/tools/**'] } },
  // o minificador de CSS ainda não conhece ::picker(select):popover-open
  build: { cssMinify: false, assetsDir: 'app', target: 'es2023', chunkSizeWarningLimit: 1500 },
}));
