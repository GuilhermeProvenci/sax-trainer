// Escolher as páginas de um PDF.
export function PdfWindow() {
  return (
    <section id="pages" role="dialog" aria-modal="true" aria-labelledby="pages-title" hidden>
      <div className="pages-head">
        <h2 id="pages-title">Que páginas são a sua parte?</h2>
        <label>Instrumento <select id="pages-instrument" /></label>
        <label>Páginas <input id="pages-list" inputMode="numeric" autoComplete="off" placeholder="1-3" /></label>
        <label className="grow" id="pages-name-row">Nome <input id="pages-name" autoComplete="off" /></label>
        <button id="pages-open" className="primary">Abrir</button>
        <button id="pages-cancel">Cancelar</button>
      </div>
      <p id="pages-status" className="small" role="status" />
      <div id="pages-grid" />
    </section>
  );
}
