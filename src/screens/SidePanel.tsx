// A coluna da esquerda: a nota, o exercício, a lista de músicas.
export function SidePanel() {
  return (
    <section id="panel" aria-label="Nota e exercício">
      <p id="note-name" aria-live="polite" />
      <p id="note-detail" />
      <div id="tuner" hidden>
        <div className="gauge"><i /></div>
        <span id="tuner-text">Toque uma nota no sax</span>
      </div>
      <div id="measure" hidden>
        <div id="measure-live">
          <p id="measure-count" />
          <progress id="measure-hold" max={1} value="0" aria-label="Quanto falta segurar" />
          <div className="pair">
            <button id="measure-skip">Pular nota</button>
            <button id="measure-cancel">Cancelar</button>
          </div>
        </div>
        <div id="measure-result" hidden>
          <ul id="measure-notes" aria-label="Afinação de cada nota, em cents" />
          <p className="small">O traço do meio é a nota afinada. Cem cents são meio tom.</p>
          <div id="measure-advice" />
          <div className="pair">
            <button id="measure-again">Medir de novo</button>
            <button id="measure-done" className="primary">Pronto</button>
          </div>
        </div>
      </div>
      <div className="mode explore">
        <div id="alternates" />
        <button id="scale-play" className="primary">Tocar todas as notas</button>
        <p id="mastery" className="small" />
      </div>
      <div className="mode practice">
        <label className="select wide"><span>Notas</span><select id="level" /></label>
        <p id="level-about" className="small" />
        <label className="check"><input type="checkbox" id="hide-names" /> Esconder o nome da nota</label>
        <button id="practice-start" className="primary">Começar</button>
      </div>
      <div className="mode songs">
        <div id="song-scroll">
          <div id="song-list" role="group" aria-label="Escolher música" />
          <button id="song-add" className="quiet" hidden>Adicionar outra parte do PDF</button>
          <button id="song-part-remove" className="quiet" hidden>Remover só esta parte</button>
          <button id="song-remove" className="quiet" hidden>Remover esta partitura</button>
          <button id="song-new" title="Buscar na internet, escrever ou abrir um arquivo">Adicionar partitura</button>
          <input type="file" id="song-file" accept=".pdf,.musicxml,.mxl,.xml" hidden />
        </div>
        <p id="sheet-hint" className="small" hidden>Expanda a partitura e dê um duplo clique numa nota para ver como ela se faz no sax.</p>
        <div className="twin">
          <label id="song-part-row" hidden><span>Parte</span><select id="song-part" /></label>
          <label id="song-tone-row" title="Muda a música toda, com quem toca junto. O nome é o do tom escrito para o sax alto" hidden><span>Tom</span><select id="song-tone" /></label>
        </div>
        <div className="pair" id="song-extras">
          <button id="song-original" aria-pressed="false" hidden>Página original</button>
          <button id="song-band" aria-expanded="false" aria-controls="band" hidden>Ouvir junto</button>
          <button id="song-video">Gerar vídeo</button>
        </div>
        <div id="song-controls">
          <label className="range"><span>Andamento <output id="tempo-value" /></span><input type="range" id="tempo" min={50} max={130} step={5} /></label>
          <label className="number" id="song-bpm-row" hidden><span>Semínimas por minuto</span><input type="number" id="song-bpm" min={30} max={300} step={1} inputMode="numeric" /></label>
          <label className="check"><input type="checkbox" id="guide" /> Mostrar as teclas da próxima nota</label>
          <label className="check" title="A música anda sozinha e o site marca na partitura o que saiu no tempo"><input type="checkbox" id="in-time" /> Tocar no tempo da música</label>
          <label className="check"><input type="checkbox" id="metronome" /> Metrônomo ao ouvir</label>
          <div className="pair">
            <button id="song-play" className="primary">Tocar</button>
            <button id="song-listen">Ouvir</button>
          </div>
        </div>
      </div>
      <div className="mode mechanisms">
        <div id="mech-list" role="group" aria-label="Escolher mecanismo" />
        <label className="range" id="mech-spread"><span>Separar as peças</span><input type="range" id="spread" min={0} max={100} defaultValue={100} /></label>
      </div>
      <div id="run" hidden>
        <p id="run-count" />
        <div className="pair">
          <button id="reveal">Ver as teclas</button>
          <button id="tongue" hidden>Repetir nota</button>
        </div>
      </div>
      <p id="status" role="status" />
    </section>
  );
}
