// Afinador.
export function TunerPage() {
  return (
    <section id="tuner-page" aria-label="Afinador">
      <div id="tuner-side">
        <button id="tuner-stop" hidden>Desligar o microfone</button>
        <div className="field" id="tuner-reference">
          <span>Lá de referência</span>
          <div><button id="tuner-a-less" aria-label="Baixar o Lá de referência">−</button><output id="tuner-a" /><button id="tuner-a-more" aria-label="Subir o Lá de referência">+</button></div>
        </div>
        <button id="tuner-tone" disabled title="Toca a nota afinada, para comparar de ouvido">Ouvir a nota certa</button>
        <button id="tuner-guided" title="Nove notas guiadas: o site aprende como o seu sax soa">Medir meu sax</button>
      </div>
      <div id="tuner-main">
        <div id="tuner-stand">
          <svg id="tuner-dial" className="off quiet" viewBox="0 0 640 322" aria-hidden="true" />
          <button id="tuner-start" className="primary">Ligar o microfone</button>
        </div>
        <p id="tuner-verdict" />
        <p id="tuner-hint" role="status" />
      </div>
      <dl id="tuner-facts" hidden>
        <dt>No piano</dt><dd id="tuner-common" /><dd id="tuner-hertz" />
      </dl>
      <div id="tuner-line">
        <svg viewBox="0 0 1000 80" preserveAspectRatio="none" aria-hidden="true"><rect id="tuner-trace-zone" width={1000} /><path className="middle" d="M0 40H1000" /><path id="tuner-trace" /></svg>
        <p><span>Últimos 8 segundos</span><span id="tuner-steady" /></p>
      </div>
      <div id="tuner-notes">
        <div className="tuner-notes-head"><h2>Suas notas</h2><p id="tuner-advice" /><button id="tuner-free" hidden>Soltar a nota</button><button id="tuner-clear" className="quiet" hidden>Limpar</button></div>
        <div id="tuner-map" role="group" aria-label="Fixar o afinador numa nota" />
      </div>
    </section>
  );
}
