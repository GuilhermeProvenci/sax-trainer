// Como saiu a música tocada no tempo.
export function TakeResult() {
  return (
    <section id="take" aria-labelledby="take-title" hidden>
      <header><h2 id="take-title" /><button id="take-close" title="Fechar (Esc)">Fechar</button></header>
      <p id="take-about" />
      <ul id="take-kinds" aria-label="Como saiu cada nota" />
      <figure id="take-spread">
        <svg viewBox="0 0 340 58" aria-hidden="true" />
        <figcaption><span>Adiantada</span><span>No tempo</span><span>Atrasada</span></figcaption>
      </figure>
      <p id="take-advice" />
      <button id="take-delay" hidden />
      <div className="pair">
        <button id="take-train" hidden />
        <button id="take-again" className="primary">Tocar de novo</button>
      </div>
    </section>
  );
}
