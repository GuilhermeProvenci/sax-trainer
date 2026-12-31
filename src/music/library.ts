// Procurar partituras em acervos abertos. O catálogo dos três primeiros vem com o site
// (tools/build_catalog.mjs); o TheSession responde na hora. Nada da pessoa vai junto do
// pedido, só as palavras procuradas.
import { parseABC } from './abc.ts';
import { assetUrl } from '../core/assets.ts';

const RAW = 'https://raw.githubusercontent.com';
const link = (path) => path.split('/').map(encodeURIComponent).join('/');
const words = (text) => text.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
const plain = (text) => words(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’'`]/g, '');
const flip = (name) => words(name).replace(/^([^,]+), (.+)$/, '$2 $1');

const SHELVES = {
  ewld: (path) => {
    const [by, title, file] = path.split('/');
    return { title: words(title), by: words(by).replace(/-/g, ', ').replace(/[[\]]/g, ''), about: 'Melodia', shelf: 'OpenEWLD', alone: 0, url: `${RAW}/00sapo/OpenEWLD/master/dataset/${link(`${by}/${title}/${file ?? `${title}.mxl`}`)}`, page: 'https://github.com/00sapo/OpenEWLD' };
  },
  lieder: (path) => {
    const [by, , title] = path.split('/');
    return { title: words(title.replace(/^\d+_/, '')), by: flip(by), about: 'Voz e piano', shelf: 'OpenScore Lieder', alone: 0, url: `${RAW}/OpenScore/Lieder/main/scores/${link(path)}.mxl`, page: 'https://github.com/OpenScore/Lieder' };
  },
  piano: ([title, file]) => ({ title: words(title), by: 'autor não informado', about: 'Piano', shelf: 'MuseTrainer', alone: 0, url: `https://musetrainer.github.io/library/scores/${file}`, page: 'https://musetrainer.github.io/library' }),
};

let shelves = null;
async function catalog() {
  shelves ??= fetch(assetUrl('acervo.json')).then(async (response) => {
    if (!response.ok) throw new Error(String(response.status));
    const rows = await response.json();
    return Object.entries(SHELVES).flatMap(([id, read]) => rows[id].map(read)).map((item) => ({ ...item, key: plain(`${item.title} ${item.by}`), name: plain(item.title) }));
  }).catch((error) => { shelves = null; throw error; });
  return shelves;
}

// Todas as palavras têm de aparecer; título que começa com a busca vem primeiro.
export async function searchCatalog(query, limit = 40) {
  const wanted = plain(query);
  const each = wanted.split(' ').filter(Boolean);
  if (!each.length) return [];
  const rank = ({ name }) => (name === wanted ? 0 : name.startsWith(wanted) ? 1 : name.includes(wanted) ? 2 : 3);
  return (await catalog()).filter(({ key }) => each.every((w) => key.includes(w))).sort((a, b) => rank(a) - rank(b) || a.title.length - b.title.length).slice(0, limit);
}

// ritmo da dança -> compasso, semínimas por minuto e nome
const DANCES = {
  jig: ['6/8', 150, 'Jiga'], reel: ['4/4', 160, 'Reel'], 'slip jig': ['9/8', 150, 'Slip jig'], hornpipe: ['4/4', 140, 'Hornpipe'], polka: ['2/4', 110, 'Polca'],
  slide: ['12/8', 160, 'Slide'], waltz: ['3/4', 120, 'Valsa'], barndance: ['4/4', 140, 'Barndance'], strathspey: ['4/4', 110, 'Strathspey'], 'three-two': ['3/2', 160, 'Three-two'], mazurka: ['3/4', 130, 'Mazurca'], march: ['4/4', 110, 'Marcha'],
};

export async function searchSession(query, signal) {
  const response = await fetch(`https://thesession.org/tunes/search?q=${encodeURIComponent(query)}&format=json&perpage=15`, { signal });
  if (!response.ok) throw new Error(String(response.status));
  const { tunes = [] } = await response.json();
  return tunes.map((t) => ({ title: words(t.name), by: 'tradicional', about: DANCES[t.type]?.[2] ?? 'Melodia', shelf: 'TheSession', session: Number(t.id), type: t.type, page: `https://thesession.org/tunes/${Number(t.id)}` }));
}

// -> { xml } (arquivo MusicXML, ainda fechado) ou { data } (compassos prontos, em dó)
export async function fetchScore(item) {
  let response;
  try {
    response = await fetch(item.session ? `https://thesession.org/tunes/${item.session}?format=json` : item.url);
  } catch (error) { throw new Error('Não consegui baixar. Confira a internet e tente de novo.', { cause: error }); }
  if (!response.ok) throw new Error(`O acervo não entregou esta partitura (${response.status}).`);
  if (!item.session) return { file: await response.blob() };
  const { settings = [] } = await response.json();
  const [meter, bpm] = DANCES[item.type] ?? ['4/4', 110];
  for (const { abc, key } of settings) {
    try {
      const read = parseABC(`M:${meter}\nK:${key}\n${abc}`);
      return { data: { meter: read.meter, bpm, keys: { 1: read.key }, meters: {}, doubts: [], marks: {}, measures: read.measures } };
    } catch { /* esta versão tem algo fora do comum: tenta a seguinte */ }
  }
  throw new Error('Não consegui ler as notas desta música.');
}
