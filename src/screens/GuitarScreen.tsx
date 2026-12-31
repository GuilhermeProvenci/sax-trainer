// Guitarra.
export function GuitarScreen() {
  return (
    <>
      <aside id="guitar-shelf" aria-label="Guitarra">
        <div id="guitar-list" role="group" aria-label="Escolher o que tocar na guitarra" />
      </aside>
      <section id="guitar-sheet" aria-label="Partitura e tablatura da guitarra">
        <div className="leaf">
          <div className="leaf-head"><h2 id="guitar-name" /><p id="guitar-by" /><p id="guitar-mark" /></div>
          <div id="guitar-score" />
        </div>
      </section>
      <button id="guitar-expand" aria-keyshortcuts="P">Expandir partitura</button>
      <div id="guitar-views" role="group" aria-label="De onde ver a guitarra" />
      <p id="guitar-say" role="status" />
      <div id="guitar-tray">
        <div id="guitar-chords" hidden>
          <div id="guitar-roots" role="group" aria-label="Nota do acorde" />
          <div id="guitar-kinds" role="group" aria-label="Tipo do acorde" />
          <div id="guitar-strums"><button id="guitar-down" className="primary" title="Seta para baixo">Palhetada para baixo</button><button id="guitar-up" title="Seta para cima">Palhetada para cima</button></div>
        </div>
        <p id="guitar-hint" aria-live="polite" />
        <div id="guitar-play">
          <button id="guitar-start" className="primary">Tocar</button>
          <button id="guitar-loop" aria-pressed="false">Ouvir o compasso</button>
          <label className="range"><span>Andamento <output id="guitar-bpm" /></span><input type="range" id="guitar-tempo" min={40} max={220} step={1} /></label>
          <button id="guitar-mix" aria-expanded="false" aria-controls="band" title="Escolher os outros instrumentos e o volume de cada um" hidden>Ouvir junto</button>
        </div>
      </div>
    </>
  );
}
