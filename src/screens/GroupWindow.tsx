// Ver em grupo.
export function GroupWindow() {
  return (
    <section id="group" className="float" role="dialog" aria-labelledby="group-title" hidden>
      <h2 id="group-title">Ver em grupo</h2>
      <div className="mixes" id="group-sizes" role="group" aria-label="Tamanho do grupo" />
      <div id="group-list" />
      <label className="check"><input type="checkbox" id="group-alto" /> Escrever todas para sax alto</label>
      <label className="check"><input type="checkbox" id="group-hear" /> Ouvir junto quem está na tela</label>
    </section>
  );
}
