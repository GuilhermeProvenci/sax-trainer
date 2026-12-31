// Ouvir junto.
export function BandWindow() {
  return (
    <section id="band" role="dialog" aria-labelledby="band-title" hidden>
      <div className="band-head">
        <h2 id="band-title">Ouvir junto</h2>
        <button id="band-all">Todas</button>
        <button id="band-none">Nenhuma</button>
      </div>
      <div className="mixes" role="group" aria-label="Formações prontas" />
      <div className="band-list" />
      <label className="range"><span>Volume das outras vozes</span><input type="range" id="band-volume" min={0} max={100} /></label>
      <p id="band-status" className="small" role="status" />
    </section>
  );
}
