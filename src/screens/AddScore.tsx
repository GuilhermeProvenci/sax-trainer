// Adicionar partitura.
export function AddScore() {
  return (
    <section id="add" role="dialog" aria-modal="true" aria-labelledby="add-title" hidden>
      <div id="add-card">
        <header><h2 id="add-title">Adicionar partitura</h2><button id="add-close" title="Fechar (Esc)">Fechar</button></header>
        <div id="add-tabs" role="tablist">
          <button role="tab" data-tab="find">Buscar na internet</button><button role="tab" data-tab="new">Escrever do zero</button><button role="tab" data-tab="file">Abrir arquivo</button>
        </div>
        <div id="add-find">
          <form id="find-form" role="search"><input type="search" id="find" placeholder="Nome da música ou do autor" aria-label="Nome da música ou do autor" autoComplete="off" spellCheck={false} /></form>
          <p id="find-ideas">Por exemplo: <button type="button">Summertime</button> <button type="button">Danny Boy</button> <button type="button">Ave Maria</button> <button type="button">Greensleeves</button></p>
          <p id="find-status" className="small" role="status" />
          <div id="find-list" />
          <p className="small">Acervos abertos: <a href="https://github.com/00sapo/OpenEWLD" target="_blank" rel="noopener">OpenEWLD</a>, <a href="https://github.com/OpenScore/Lieder" target="_blank" rel="noopener">OpenScore Lieder</a>, <a href="https://musetrainer.github.io/library" target="_blank" rel="noopener">MuseTrainer</a> e <a href="https://thesession.org" target="_blank" rel="noopener">TheSession</a>. O site passa a música para o sax alto sozinho.</p>
        </div>
        <form id="add-new" hidden>
          <label className="wide">Nome<input id="new-title" autoComplete="off" maxLength={80} placeholder="Minha partitura" /></label>
          <label>Escrita para<select id="new-instrument" /></label>
          <label>Tom escrito<select id="new-key" /></label>
          <label>Compasso<select id="new-meter" /></label>
          <label>Semínimas por minuto<input type="number" id="new-bpm" min={30} max={300} defaultValue={100} inputMode="numeric" /></label>
          <label>Compassos para começar<input type="number" id="new-bars" min={1} max={200} defaultValue={8} inputMode="numeric" /></label>
          <button className="primary">Criar</button>
          <button type="button" id="new-copy" className="quiet wide" />
        </form>
        <div id="add-file" hidden>
          <p>PDF: o site lê as notas da página. Funciona melhor com partitura impressa, de uma pauta só. Depois você escolhe as páginas e o instrumento delas.</p>
          <p>MusicXML (.mxl ou .musicxml, que o MuseScore exporta) é exato e traz as outras partes junto.</p>
          <label>Se o MusicXML não disser o instrumento, ele está escrito para<select id="file-instrument" /></label>
          <button id="song-open" className="primary">Escolher arquivo</button>
          <p className="small">O arquivo não sai deste navegador.</p>
        </div>
      </div>
    </section>
  );
}
