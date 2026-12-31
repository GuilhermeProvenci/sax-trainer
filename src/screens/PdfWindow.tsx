// Escolher as páginas de um PDF.
import { useEffect, useRef } from 'react';
import { closePages, pageImage, pickPage, takePages, typePages, usePdf } from '../app/open-file.ts';
import { PdfPages } from '../score/score-views.tsx';
import { INSTRUMENTS } from '../score/sheet-parts.ts';
import { Options } from '../ui/fields.tsx';

export function PdfWindow() {
  const pdf = usePdf(), { into } = pdf;
  const list = useRef<HTMLInputElement>(null), grid = useRef<HTMLDivElement>(null);
  useEffect(() => { if (pdf.open) { list.current?.focus(); list.current?.select(); } }, [pdf.open, pdf.file]);
  useEffect(() => { if (pdf.found != null) grid.current?.children[pdf.found]?.scrollIntoView({ block: 'nearest' }); }, [pdf.found, pdf.file]);
  return (
    <section id="pages" role="dialog" aria-modal="true" aria-labelledby="pages-title" hidden={!pdf.open}>
      <div className="pages-head">
        <h2 id="pages-title">{into != null ? `Outra parte de “${into}”` : 'Que páginas são a sua parte?'}</h2>
        <label>Instrumento <select id="pages-instrument" value={pdf.instrument} onChange={(event) => usePdf.setState({ instrument: event.currentTarget.value })}><Options list={INSTRUMENTS} /></select></label>
        <label>Páginas <input id="pages-list" inputMode="numeric" autoComplete="off" placeholder="1-3" ref={list} value={pdf.list} onChange={(event) => typePages(event.currentTarget.value)} /></label>
        <label className="grow" id="pages-name-row" hidden={into != null}>Nome <input id="pages-name" autoComplete="off" value={pdf.name} onChange={(event) => usePdf.setState({ name: event.currentTarget.value })} /></label>
        <button id="pages-open" className="primary" disabled={pdf.busy || !pdf.chosen.size} onClick={() => void takePages()}>{into != null ? 'Adicionar' : 'Abrir'}</button>
        <button id="pages-cancel" onClick={closePages}>Cancelar</button>
      </div>
      <p id="pages-status" className="small" role="status">{pdf.status}</p>
      <div id="pages-grid" ref={grid}><PdfPages file={pdf.file} count={pdf.count} chosen={pdf.chosen} draw={pageImage} onPick={pickPage} /></div>
    </section>
  );
}
