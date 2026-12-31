// Abrir um arquivo: MusicXML, ou as páginas de um PDF.
import { $ } from '../core/dom.ts';
import { readFile } from '../music/musicxml.ts';
import { formatPages, isPdf, loadPages, openPdf, openSheet, parsePages, savePages, toBlob } from '../score/sheet-file.ts';
import { INSTRUMENTS, compose, findPart, newPart, pagesKey, voicesOf } from '../score/sheet-parts.ts';
import { toDesk } from './desk.ts';
import { expand, renderSongs, setMode } from './modes.ts';
import { addScore, keepScores } from './my-scores.ts';
import { LOOSE } from './original-sheet.ts';
import { base, say } from './screen.ts';
import { state } from './state.ts';
import { mine, prefs, setPref } from './storage.ts';

// Escolher, num PDF com a banda inteira, as páginas da parte que interessa.
let pdf = null;
let chosen = new Set();
let source = null;            // o arquivo aberto, para guardar com a partitura
let receiver = null;           // partitura que recebe a parte; null: partitura nova

export function closePages() {
  pdf?.close();
  pdf = null;
  $('pages').hidden = true;
  $('pages-grid').replaceChildren();
}

function markPages(write = true) {
  [...$('pages-grid').children].forEach((button, i) => button.setAttribute('aria-pressed', String(chosen.has(i))));
  if (write) $('pages-list').value = formatPages(chosen);
  $('pages-open').disabled = !chosen.size;
}

async function choosePages(file, into = null) {
  say('Abrindo o PDF…');
  pdf = await openPdf(file);
  say();
  source = file;
  receiver = into;
  const mineNow = pdf;
  $('pages-title').textContent = into ? `Outra parte de “${into.title}”` : 'Que páginas são a sua parte?';
  $('pages-name-row').hidden = !!into;
  $('pages-open').textContent = into ? 'Adicionar' : 'Abrir';
  $('pages-instrument').value = into ? INSTRUMENTS.find((i) => !into.sheets.some((p) => p.instrument === i.id)).id : 'alto';
  chosen = new Set(into ? [] : pdf.count <= 4 ? Array.from({ length: pdf.count }, (_, i) => i) : [0]);
  $('pages-name').value = file.name.replace(/\.pdf$/i, '').replace(/^[0-9a-f]{10,}[_-]/i, '').replace(/[_\s]+/g, ' ').trim().slice(0, 60);
  $('pages-status').textContent = `${pdf.count} páginas. Clique nas ${into ? 'dessa' : 'da sua'} parte ou escreva os números, como 1-3.`;
  $('pages').hidden = false;
  const watch = new IntersectionObserver((entries) => entries.forEach(async ({ isIntersecting, target }) => {
    if (!isIntersecting) return;
    watch.unobserve(target);
    const small = await mineNow.draw(Number(target.dataset.i), 460).catch(() => null);
    if (small && pdf === mineNow) target.prepend(small);
  }), { root: $('pages-grid'), rootMargin: '300px' });
  $('pages-grid').replaceChildren(...Array.from({ length: pdf.count }, (_, i) => {
    const button = document.createElement('button');
    const number = document.createElement('span');
    button.dataset.i = i;
    button.setAttribute('aria-label', `Página ${i + 1}`);
    number.textContent = i + 1;
    button.append(number);
    button.addEventListener('click', () => { if (!chosen.delete(i)) chosen.add(i); markPages(); });
    watch.observe(button);
    return button;
  }));
  markPages();
  $('pages-list').focus();
  $('pages-list').select();
  if (into || pdf.count <= 4) return;
  // PDF com texto: acha sozinho as páginas do sax alto, se a pessoa ainda não mexeu
  const before = formatPages(chosen);
  const found = findPart(await mineNow.heads().catch(() => []));
  if (!found || pdf !== mineNow || formatPages(chosen) !== before) return;
  chosen = new Set(found.pages);
  markPages();
  $('pages-grid').children[found.pages[0]].scrollIntoView({ block: 'nearest' });
  $('pages-status').textContent = `Pelo texto do PDF, o sax alto está ${found.pages.length > 1 ? 'nas páginas' : 'na página'} ${formatPages(chosen)}. Confira nas miniaturas.`;
}

export function setupOpenFile() {
  $('song-add').addEventListener('click', async () => {
    state.adding = base();
    // o PDF fica guardado com a partitura; se não coube, a pessoa mostra de novo onde está
    const [file] = await loadPages(`${state.adding.id}:pdf`).catch(() => null) ?? [];
    if (!file) { say('Escolha o PDF de novo.'); $('song-file').click(); return; }
    const into = state.adding;
    state.adding = null;
    try { await choosePages(file, into); } catch (error) { say(error.message, 'bad'); }
  });
  $('song-file').addEventListener('change', async (event) => {
    const [file] = (event.target as HTMLInputElement).files;
    const into = state.adding;
    (event.target as HTMLInputElement).value = '';
    state.adding = null;
    if (!file) return;
    try {
      if (await isPdf(file)) { await choosePages(file, into); return; }
      if (into) { say('Este arquivo não é um PDF.', 'bad'); return; }
      addScore(`minha-${Date.now()}`, await readFile(file), file.name.replace(/\.\w+$/, ''), undefined, { alone: state.fileAlone });
      toDesk();
    } catch (error) { say(error.message, 'bad'); }
  });
  $('pages-instrument').append(...INSTRUMENTS.map((i) => new Option(i.name, i.id)));

  $('pages-list').addEventListener('input', (event) => {
    chosen = new Set(parsePages((event.target as HTMLInputElement).value, pdf.count) ?? []);
    markPages(false);
  });
  $('pages-cancel').addEventListener('click', closePages);
  $('pages-open').addEventListener('click', async () => {
    const list = [...chosen].sort((a, b) => a - b);
    const from = pdf;
    const file = source;
    const into = receiver;
    const id = into?.id ?? `minha-${Date.now()}`;
    const s = into ?? { id, kind: 'sheet', title: $('pages-name').value.trim() || 'Partitura', by: 'partitura sua', sheets: [], items: [] };
    const part = newPart(s, $('pages-instrument').value, list.length);
    const key = pagesKey(s, part);
    $('pages-open').disabled = true;
    try {
      const blobs = [];
      for (const [k, i] of list.entries()) {
        $('pages-status').textContent = `Preparando a página ${k + 1} de ${list.length}…`;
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
        renderSongs();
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
      renderSongs();
      setMode('songs');
      expand(true);
      say(kept ? 'Lendo as notas para poder tocar. Enquanto isso, dê um duplo clique numa nota para ver no sax.' : LOOSE);
    } catch (error) {
      $('pages-status').textContent = error.message;
      $('pages-open').disabled = false;
    }
  });
}
