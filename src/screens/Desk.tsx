// A mesa de escrever partituras.
export function Desk() {
  return (
    <>
      <aside id="shelf" aria-label="Suas partituras">
        <div id="shelf-start">
          <button data-start="new" className="primary">Escrever do zero</button>
          <button data-start="find">Buscar na internet</button>
          <button data-start="file">Abrir arquivo</button>
        </div>
        <div id="shelf-list" role="group" aria-label="Escolher partitura" />
        <div id="shelf-about" hidden>
          <label className="switch"><span>Guardar em Músicas</span><input type="checkbox" role="switch" id="desk-listed" /></label>
          <label>Tom<select id="desk-key" /></label>
          <label>Compasso<select id="desk-meter" /></label>
          <label>Semínimas por minuto<input type="number" id="desk-bpm" min={30} max={300} inputMode="numeric" /></label>
          <button id="desk-remove" className="quiet">Apagar esta partitura</button>
        </div>
      </aside>
      <div id="desk-tools" role="toolbar" aria-label="Partitura">
        <button id="desk-undo" title="Desfazer (Ctrl Z)">Desfazer</button>
        <button id="desk-redo" title="Refazer (Ctrl Y)">Refazer</button>
        <button id="desk-pick" title="Ou arraste o mouse por cima das notas">Marcar compasso</button>
        <button id="desk-paste" title="Colar a partir da nota marcada (Ctrl V)" hidden>Colar</button>
        <button id="desk-bar-add" title="Um compasso vazio depois deste">Novo compasso</button>
        <button id="desk-bar-cut" title="Apagar este compasso inteiro">Tirar compasso</button>
        <button id="desk-ideas" title="Três ideias que combinam com a música, para este compasso ou para os marcados">Gerar compasso</button>
      </div>
      <p id="desk-say" role="status" />
      <div id="tray">
        <p id="tray-copy" hidden>Esta veio pronta de um arquivo. <button id="desk-copy">Editar uma cópia</button></p>
        <div id="tray-tools" />
        <div id="pick" role="group" aria-label="Trecho marcado" hidden>
          <span id="pick-about" role="status" />
          <button data-pick="copy" title="Ctrl C">Copiar</button>
          <button data-pick="cut" title="Ctrl X">Recortar</button>
          <button data-pick="duplicate" title="Repetir logo depois (Ctrl D)">Repetir</button>
          <button data-pick="up" title="Uma nota acima na escala (seta para cima)">Subir</button>
          <button data-pick="down" title="Uma nota abaixo na escala (seta para baixo)">Descer</button>
          <select id="pick-more" aria-label="Mudar o trecho"><option value="">Transformar</option><option value="octave-up">Oitava acima</option><option value="octave-down">Oitava abaixo</option><option value="half-up">Meio tom acima</option><option value="half-down">Meio tom abaixo</option><option value="mirror">Espelhar: o que sobe desce</option><option value="backwards">De trás para a frente</option></select>
          <button data-pick="clear" title="Trocar por pausas (Delete)">Apagar notas</button>
          <button data-pick="remove" title="Tirar estes compassos da música">Tirar compassos</button>
          <button data-pick="none" title="Esc">Desmarcar</button>
        </div>
        <div id="ideas" role="group" aria-label="Gerar compasso" hidden>
          <div id="ideas-head"><strong id="ideas-about" /><div id="ideas-kinds" role="group" aria-label="Que tipo de ideia" /><button id="ideas-more">Outras ideias</button><button id="ideas-next">Próximo compasso</button><button id="ideas-close" className="quiet">Pronto</button></div>
          <div id="ideas-list" />
        </div>
        <div id="tray-play"><button id="desk-listen" className="primary">Ouvir</button><button id="desk-practice">Praticar</button><button id="desk-video">Gerar vídeo</button></div>
      </div>
    </>
  );
}
