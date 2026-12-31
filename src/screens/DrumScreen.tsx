// Bateria.
export function DrumScreen() {
  return (
    <>
      <aside id="drum-shelf" aria-label="Baterias">
        <div id="drum-start">
          <button id="drums-new" className="primary">Escrever do zero</button>
          <button id="drums-copy">Editar uma cópia</button>
        </div>
        <div id="drum-list" role="group" aria-label="Escolher bateria" />
        <div id="drum-about" hidden>
          <label>Compasso<select id="drums-meter"><option>4/4</option><option>3/4</option><option>2/4</option><option>6/8</option><option>12/8</option></select></label>
          <label>Toca com<select id="drums-song" /></label>
          <button id="drums-delete" className="quiet">Apagar esta bateria</button>
        </div>
      </aside>
      <div id="drum-tools" role="toolbar" aria-label="Escrever bateria">
        <button id="drum-undo" title="Desfazer (Ctrl Z)">Desfazer</button>
        <button id="drum-redo" title="Refazer (Ctrl Y)">Refazer</button>
        <button id="drum-copy" title="Copiar o compasso (Ctrl C)">Copiar</button>
        <button id="drum-paste" title="Colar no compasso (Ctrl V)">Colar</button>
        <button id="drum-again" title="Repetir o compasso logo depois (Ctrl D)">Repetir</button>
        <button id="drum-add">Novo compasso</button>
        <button id="drum-clear">Limpar</button>
        <button id="drum-cut">Tirar compasso</button>
      </div>
      <section id="drum-sheet" aria-label="Partitura de bateria">
        <div className="leaf">
          <div className="leaf-head">
            <input name="title" id="drums-name" maxLength={80} autoComplete="off" aria-label="Nome da bateria" />
            <p id="drums-by" />
            <p id="drums-mark" />
          </div>
          <div id="drum-sheet-score" />
        </div>
      </section>
      <button id="drum-expand" aria-keyshortcuts="P">Expandir partitura</button>
      <div id="drum-views" role="group" aria-label="De onde ver a bateria" />
      <p id="drum-say" role="status" />
      <div id="drum-tray">
        <div id="drum-write">
          <div id="drums-pads" role="group" aria-label="Peças do kit" />
          <div className="drum-pen">
            <div id="drum-figure" role="group" aria-label="Figura" />
            <div id="drum-force" role="group" aria-label="Força do toque"><button data-value="fraco" aria-pressed="false">Fraco</button><button data-value="normal" aria-pressed="true">Normal</button><button data-value="acento" aria-pressed="false">Acento</button></div>
            <p id="drums-hint" />
          </div>
        </div>
        <div id="drum-play">
          <button id="drums-play" className="primary">Tocar</button>
          <button id="drum-loop" aria-pressed="false">Ouvir o compasso</button>
          <label className="range"><span>Andamento <output id="drums-bpm" /></span><input type="range" id="drums-tempo" min={40} max={220} step={1} /></label>
          <button id="drums-mix" aria-expanded="false" aria-controls="band" title="Escolher os outros instrumentos e o volume de cada um" hidden>Ouvir junto</button>
          <button id="drums-video" title="Fazer um vídeo da bateria, sozinha ou com o sax">Gerar vídeo</button>
        </div>
      </div>
    </>
  );
}
