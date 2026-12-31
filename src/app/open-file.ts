// Abrir um arquivo: MusicXML, ou as páginas de um PDF.
import { create } from 'zustand';
import { places } from '../core/places.ts';
import { readFile } from '../music/musicxml.ts';
import { formatPages, isPdf, loadPages, openPdf, openSheet, parsePages, savePages, toBlob } from '../score/sheet-file.ts';
import { INSTRUMENTS, compose, findPart, newPart, pagesKey, voicesOf } from '../score/sheet-parts.ts';
import { toDesk } from './desk.ts';
import { expand, setMode } from './modes.ts';
import { addScore, keepScores } from './my-scores.ts';
import { LOOSE } from './original-sheet.ts';
import { base, say } from './screen.ts';
import { state } from './state.ts';
import { mine, prefs, setPref } from './storage.ts';

// Escolher, num PDF com a banda inteira, as páginas da parte que interessa.
// A janela das páginas.
export const usePdf = create(() => ({
  open: false,
  file: 0,                       // muda a cada arquivo aberto
  into: null as string | null,   // o nome da partitura que recebe a parte
  count: 0,
  chosen: new Set<number>() as ReadonlySet<number>,
  list: '',                      // as mesmas páginas, como a pessoa escreve: 1-3
  name: '',
  instrument: 'alto',
  status: '',
  busy: false,
  found: null as number | null,  // a página achada pelo texto, para trazê-la à vista
}));
const { setState: show, getState: now } = usePdf;
let pdf = null;
let source = null;            // o arquivo aberto, para guardar com a partitura
let receiver = null;           // partitura que recebe a parte; null: partitura nova

export function closePages() {
  pdf?.close();
  pdf = null;
  show({ open: false, count: 0 });
}
export const pageImage = (i: number): Promise<HTMLCanvasElement | null> => pdf.draw(i, 460).catch(() => null);
const choose = (chosen: Set<number>) => show({ chosen, list: formatPages(chosen) });
export function pickPage(i: number) { const next = new Set(now().chosen); if (!next.delete(i)) next.add(i); choose(next); }
export function typePages(list: string) { show({ list, chosen: new Set<number>(parsePages(list, pdf.count) ?? []) }); }

async function choosePages(file, into = null) {
  say('Abrindo o PDF…');
  pdf = await openPdf(file);
  say();
  source = file;
  receiver = into;
  const mineNow = pdf;
  const chosen = new Set(into ? [] : pdf.count <= 4 ? Array.from({ length: pdf.count }, (_, i) => i) : [0]);
  show({
    open: true, file: now().file + 1, into: into?.title ?? null, count: pdf.count, chosen, list: formatPages(chosen), busy: false,
    instrument: into ? INSTRUMENTS.find((i) => !into.sheets.some((p) => p.instrument === i.id)).id : 'alto',
    name: file.name.replace(/\.pdf$/i, '').replace(/^[0-9a-f]{10,}[_-]/i, '').replace(/[_\s]+/g, ' ').trim().slice(0, 60),
    found: null,
    status: `${pdf.count} páginas. Clique nas ${into ? 'dessa' : 'da sua'} parte ou escreva os números, como 1-3.`,
  });
  if (into || pdf.count <= 4) return;
  // PDF com texto: acha sozinho as páginas do sax alto, se a pessoa ainda não mexeu
  const before = formatPages(now().chosen);
  const found = findPart(await mineNow.heads().catch(() => []));
  if (!found || pdf !== mineNow || formatPages(now().chosen) !== before) return;
  const pages = new Set<number>(found.pages);
  choose(pages);
  show({ status: `Pelo texto do PDF, o sax alto está ${found.pages.length > 1 ? 'nas páginas' : 'na página'} ${formatPages(pages)}. Confira nas miniaturas.`, found: found.pages[0] });
}

// Outra parte do mesmo PDF.
export async function addPart() {
  state.adding = base();
  // o PDF fica guardado com a partitura; se não coube, a pessoa mostra de novo onde está
  const [file] = await loadPages(`${state.adding.id}:pdf`).catch(() => null) ?? [];
  if (!file) { say('Escolha o PDF de novo.'); places.file.click(); return; }
  const into = state.adding;
  state.adding = null;
  try { await choosePages(file, into); } catch (error) { say(error.message, 'bad'); }
}

export async function openFile(file: File | undefined) {
  const into = state.adding;
  state.adding = null;
  if (!file) return;
  try {
    if (await isPdf(file)) { await choosePages(file, into); return; }
    if (into) { say('Este arquivo não é um PDF.', 'bad'); return; }
    addScore(`minha-${Date.now()}`, await readFile(file), file.name.replace(/\.\w+$/, ''), undefined, { alone: state.fileAlone });
    toDesk();
  } catch (error) { say(error.message, 'bad'); }
}

export async function takePages() {
  const { chosen, instrument, name } = now();
  const list = [...chosen].sort((a, b) => a - b);
  const from = pdf;
  const file = source;
  const into = receiver;
  const id = into?.id ?? `minha-${Date.now()}`;
  const s = into ?? { id, kind: 'sheet', title: name.trim() || 'Partitura', by: 'partitura sua', sheets: [], items: [] };
  const part = newPart(s, instrument, list.length);
  const key = pagesKey(s, part);
  show({ busy: true });
  try {
    const blobs = [];
    for (const [k, i] of list.entries()) {
      show({ status: `Preparando a página ${k + 1} de ${list.length}…` });
      blobs.push(await toBlob(await from.draw(i)));
      if (pdf !== from) return;            // cancelou no meio
    }
    let kept = true;
    try { await savePages(key, blobs); } catch { kept = false; }
    openSheet(key, blobs).catch(() => {});
    s.sheets.push(part);
    if (into) {
      s.voices = voicesOf(s);
      s.parts = s.sheets.map(({ id: k, name: label }) => ({ id: k, name: label }));
      setPref('band', { ...prefs.band, [id]: [...new Set([...prefs.band[id] ?? [], part.id])] });
      keepScores();
      closePages();
      setMode('songs');
      say(`${part.name} entrou. Lendo as notas para tocar junto.${kept ? '' : ' As páginas não couberam no navegador: ao reabrir, só as notas ficam.'}`);
      return;
    }
    savePages(`${id}:pdf`, [file]).catch(() => {});
    if (!kept) s.loose = true;
    mine.push(compose(s));
    if (kept) keepScores();
    closePages();
    setPref('song', id);
    state.desk = false;             // a página original se vê e se corrige em Músicas
    setMode('songs');
    expand(true);
    say(kept ? 'Lendo as notas para poder tocar. Enquanto isso, dê um duplo clique numa nota para ver no sax.' : LOOSE);
  } catch (error) {
    show({ status: error.message, busy: false });
  }
}
