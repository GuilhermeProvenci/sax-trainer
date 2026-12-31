// A ficha de uma peça do sax.
export function PieceCard() {
  return (
    <article id="piece" aria-labelledby="piece-name" hidden>
      <header><h2 id="piece-name" /><button id="piece-close" title="Voltar ao sax aberto (Esc)">Fechar</button></header>
      <p id="piece-what" />
      <div id="piece-now">
        <p><strong id="piece-note" /> <span id="piece-step" /></p>
        <ul id="piece-cups" aria-label="Furos desta peça" />
      </div>
      <div className="pair">
        <button id="piece-apart" aria-pressed="false">Desmontar</button>
        <button id="piece-work" className="primary">Ver funcionando</button>
      </div>
      <label className="check" id="piece-sound-row"><input type="checkbox" id="piece-sound" /> Tocar as notas</label>
      <p id="piece-how" />
      <ul id="piece-kinds" aria-label="Do que é feita" />
      <p id="piece-finger" />
      <div className="pair">
        <button id="piece-prev">Anterior</button>
        <button id="piece-next">Próxima</button>
      </div>
    </article>
  );
}
