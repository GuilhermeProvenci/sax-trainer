// Tiny static server for the Sax project. Serves E:\Sax so that
// /sax-trainer/ (the game) and /alto-saxophone-*/ (the model) are both reachable.
// usage: node serve.mjs [port]
import http from 'node:http';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

const ROOT = resolve(process.argv[3] ?? 'E:/Sax');
const PORT = Number(process.argv[2] ?? 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.gltf': 'model/gltf+json',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ktx2': 'image/ktx2',
  '.obj': 'text/plain',
  '.mtl': 'text/plain',
  '.css': 'text/css',
  '.flac': 'audio/flac',
};

http.createServer(async (req, res) => {
  try {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    // The only write: finger rest positions marked in the page ("Salvar no projeto").
    if (req.method === 'POST' && urlPath === '/sax-trainer/api/finger-rest') {
      let body = '';
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 65536) { res.writeHead(413); res.end('grande demais'); return; }
      }
      const data = JSON.parse(body);
      if (typeof data?.points !== 'object') { res.writeHead(400); res.end('sem points'); return; }
      await writeFile(join(ROOT, 'sax-trainer', 'assets', 'finger-rest.json'), JSON.stringify(data, null, 2));
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('ok');
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
    // No index.html at the root: send straight to the game.
    if (urlPath === '/') { res.writeHead(302, { location: '/sax-trainer/' }); res.end(); return; }
    let filePath = normalize(join(ROOT, urlPath));
    if (!filePath.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
    let info = await stat(filePath).catch(() => null);
    if (info?.isDirectory()) {
      if (!urlPath.endsWith('/')) {
        res.writeHead(301, { location: urlPath + '/' });
        res.end();
        return;
      }
      filePath = join(filePath, 'index.html');
      info = await stat(filePath).catch(() => null);
    }
    if (!info) { res.writeHead(404); res.end('not found'); return; }
    const data = await readFile(filePath);
    res.writeHead(200, { 'content-type': MIME[extname(filePath).toLowerCase()] ?? 'application/octet-stream' });
    res.end(data);
  } catch (e) {
    res.writeHead(500); res.end(String(e));
  }
}).listen(PORT, '127.0.0.1', () => console.log(`serving ${ROOT} on http://127.0.0.1:${PORT}`));
