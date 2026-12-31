// Partituras em PDF: mostra a página como ela é. O arquivo é desenhado aqui no
// navegador e as páginas escolhidas ficam guardadas nele (IndexedDB).
import { readPage, linkKeys } from './sheet-reader.ts';
import { songFromPages } from './sheet-song.ts';

const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
const WIDTH = 2550;            // largura em que cada página é desenhada e lida

let library = null;
async function pdfjs() {
  library ??= import(`${PDFJS}pdf.min.mjs`).then((lib) => {
    lib.GlobalWorkerOptions.workerSrc = `${PDFJS}pdf.worker.min.mjs`;
    return lib;
  });
  try { return await library; } catch (error) {
    library = null;
    throw new Error('Não consegui baixar o leitor de PDF. Confira a internet e tente de novo.', { cause: error });
  }
}

export async function isPdf(file) {
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  return new TextDecoder('latin1').decode(head).includes('%PDF');
}

// -> { count, draw(i, largura) -> canvas, close() }
export async function openPdf(file) {
  const lib = await pdfjs();
  let pdf;
  try { pdf = await lib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise; } catch (error) {
    throw new Error(error?.name === 'PasswordException' ? 'Este PDF tem senha.' : 'Não consegui abrir este PDF.', { cause: error });
  }
  let turn: Promise<any> = Promise.resolve();  // uma página por vez: escaneamentos são pesados
  const draw = async (i, width) => {
    const page = await pdf.getPage(i + 1);
    const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvasContext: canvas.getContext('2d', { alpha: false }), viewport }).promise;
    page.cleanup();
    return canvas;
  };
  // o que está escrito no alto de cada página, quando o PDF tem texto (o digitalizado não tem)
  const heads = () => Promise.all(Array.from({ length: Math.min(pdf.numPages, 150) }, async (_, i) => {
    const page = await pdf.getPage(i + 1);
    const { height } = page.getViewport({ scale: 1 });
    const { items } = await page.getTextContent();
    return items.filter((t) => t.str?.trim() && t.transform[5] > height * 0.8).map((t) => t.str).join(' ').slice(0, 300);
  }));
  return {
    count: pdf.numPages,
    heads,
    draw: (i, width = WIDTH) => { const next = turn.then(() => draw(i, width)); turn = next.catch(() => {}); return next; },
    close: () => pdf.destroy(),
  };
}

export const toBlob = (canvas) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('A página não pôde ser guardada.'))), 'image/png');
});

// ---------------------------------------------------------------- guardar
function store(mode, run) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('sax-trainer', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('pages');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const change = db.transaction('pages', mode);
      const request = run(change.objectStore('pages'));
      change.oncomplete = () => { db.close(); resolve(request.result); };
      change.onabort = change.onerror = () => { db.close(); reject(change.error); };
    };
  });
}
export const savePages = (id, blobs) => store('readwrite', (s) => s.put(blobs, id));
export const removePages = (id) => store('readwrite', (s) => s.delete(id));
export const loadPages = (id: string): Promise<any> => store('readonly', (s) => s.get(id));

// ---------------------------------------------------------------- abrir para tocar
const ready = new Map();        // id -> Promise<[{ url, ink, w, h, read }]>

let worker = null;
const asked = new Map();
const jobs = { page: readPage, song: songFromPages };
function away(job, input) {
  if (typeof Worker === 'undefined') return new Promise((resolve) => resolve(jobs[job](input)));
  if (!worker) {
    worker = new Worker(new URL('./sheet-worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const { resolve, reject } = asked.get(data.id);
      asked.delete(data.id);
      if (data.error) reject(new Error(data.error)); else resolve(data.result);
    };
    // sem worker (navegador antigo): lê aqui mesmo
    worker.onerror = () => {
      for (const { resolve, reject, again } of asked.values()) try { resolve(again()); } catch (error) { reject(error); }
      asked.clear();
    };
  }
  return new Promise((resolve, reject) => {
    const id = Math.random();
    asked.set(id, { resolve, reject, again: () => jobs[job](input) });
    worker.postMessage({ id, job, input });
  });
}

async function readBlob(blob) {
  const image = await createImageBitmap(blob);
  const { width: w, height: h } = image;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  image.close();
  const { data } = context.getImageData(0, 0, w, h);
  const ink = new Uint8Array(w * h);
  for (let i = 0; i < ink.length; i++) ink[i] = data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2] < 384 ? 1 : 0;
  const page = { ink, w, h };
  return { ...page, url: URL.createObjectURL(blob), read: await away('page', page) };
}

export function openSheet(id, blobs = null) {
  if (!ready.has(id)) {
    ready.set(id, (async () => {
      const list = blobs ?? await loadPages(id);
      if (!list?.length) throw new Error('As páginas desta partitura não estão mais neste navegador. Abra o PDF de novo.');
      const pages = [];
      for (const blob of list) {
        pages.push(await readBlob(blob));
        await new Promise((resolve) => setTimeout(resolve));  // deixa a tela respirar entre páginas
      }
      linkKeys(pages.flatMap((p) => p.read.staves));         // a armadura atravessa a virada de página
      return pages;
    })());
    ready.get(id).catch(() => ready.delete(id));
  }
  return ready.get(id);
}

// As notas das páginas, para tocar: dados de arrange(), ou null se não deu para ler.
export async function readSong(id) {
  const pages = await openSheet(id);
  return away('song', pages.map(({ ink, w, h, read }) => ({ ink, w, h, read })));
}

export async function closeSheet(id) {
  const pages = await ready.get(id)?.catch(() => null);
  ready.delete(id);
  pages?.forEach((p) => URL.revokeObjectURL(p.url));
}

// "1-3, 5" -> [0, 1, 2, 4]
export function parsePages(text, count) {
  const out = new Set<number>();
  for (const part of text.split(/[,;\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:[-–a](\d+))?$/);
    if (!m) return null;
    const from = Number(m[1]);
    const to = Number(m[2] ?? m[1]);
    if (from < 1 || to > count || to < from) return null;
    for (let i = from; i <= to; i++) out.add(i - 1);
  }
  return [...out].sort((a, b) => a - b);
}

export function formatPages(list) {
  const runs = [];
  for (const i of [...list].sort((a, b) => a - b)) {
    if (runs.length && runs.at(-1)[1] === i - 1) runs.at(-1)[1] = i; else runs.push([i, i]);
  }
  return runs.map(([a, b]) => (a === b ? `${a + 1}` : `${a + 1}-${b + 1}`)).join(', ');
}
