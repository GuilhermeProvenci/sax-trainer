// A barra da partitura em tela cheia.
export function ScoreBar() {
  return (
    <>
      <button id="score-expand" aria-keyshortcuts="P">Expandir partitura</button>
      <div id="score-bar" hidden>
        <p><strong id="bar-note" /> <span id="bar-status" /></p>
        <div id="bar-sign" role="group" aria-label="Acidente da nota" hidden>
          <button data-sign="♭" aria-pressed="false">♭</button><button data-sign="♮" aria-pressed="false">♮</button><button data-sign="♯" aria-pressed="false">♯</button>
        </div>
        <div id="edit" role="group" aria-label="Corrigir a nota escolhida" hidden>
          <span id="edit-bar" role="status" />
          <button data-edit="step" data-value="1" title="Subir uma nota (seta para cima)">Subir</button>
          <button data-edit="step" data-value="-1" title="Descer uma nota (seta para baixo)">Descer</button>
          <select id="edit-value" aria-label="Figura" title="Figura (teclas 7 a 2, da semibreve à fusa)" />
          <button data-edit="dot" aria-pressed="false" title="Ponto de aumento (tecla ponto)">Ponto</button>
          <button data-edit="triplet" aria-pressed="false" title="Três notas no tempo de duas">Tercina</button>
          <button data-edit="tie" aria-pressed="false" title="Ligar à nota igual que vem depois">Ligadura</button>
          <button data-edit="rest" title="Trocar entre nota e pausa">Virar pausa</button>
          <button data-edit="insert" title="Repetir a nota logo depois (Insert)">Inserir</button>
          <button data-edit="remove" title="Apagar (Delete)">Apagar</button>
          <button id="edit-undo" title="Desfazer (Ctrl Z)">Desfazer</button>
          <button id="edit-next">Próximo a conferir</button>
          <div id="write" role="group" aria-label="Escrever notas novas">
            <button id="write-on" aria-pressed="false" title="Cada nota escolhida entra logo depois da marcada">Escrever</button>
            <div id="pen" role="group" aria-label="Figura da próxima nota" />
            <div id="pen-notes" role="group" aria-label="Escrever nota" />
            <button id="pen-rest" title="Escrever pausa (tecla 0)">Pausa</button>
            <button id="pen-up" title="Uma oitava acima (Shift e seta para cima)">Oitava acima</button>
            <button id="pen-down" title="Uma oitava abaixo (Shift e seta para baixo)">Oitava abaixo</button>
            <select id="edit-mark" aria-label="Dinâmica a partir desta nota" title="Dinâmica a partir desta nota"><option value="">Dinâmica</option><option value="pp">pp, muito baixo</option><option value="p">p, baixo</option><option value="mp">mp</option><option value="mf">mf</option><option value="f">f, forte</option><option value="ff">ff, muito forte</option><option value="<">Crescendo</option><option value=">">Diminuindo</option><option value="none">Tirar a dinâmica daqui</option></select>
            <button id="bar-add" title="Um compasso vazio depois deste">Novo compasso</button>
            <button id="bar-cut" title="Apagar este compasso inteiro">Tirar compasso</button>
          </div>
        </div>
        <div className="twin">
          <label id="bar-part-row" hidden><span>Parte</span><select id="bar-part" /></label>
          <label id="bar-tone-row" title="Muda a música toda, com quem toca junto. O nome é o do tom escrito para o sax alto" hidden><span>Tom</span><select id="bar-tone" /></label>
        </div>
        <label className="range"><span>Andamento <output id="bar-tempo-value" /></span><input type="range" id="bar-tempo" min={50} max={130} step={5} /></label>
        <button id="bar-time" aria-pressed="false" title="A música anda sozinha e o site marca na partitura o que saiu no tempo">No tempo</button>
        <button id="bar-play" className="primary">Tocar</button>
        <button id="bar-listen">Ouvir</button>
        <button id="bar-band" aria-expanded="false" aria-controls="band" hidden>Ouvir junto</button>
        <button id="bar-group" aria-expanded="false" aria-controls="group" title="Ver a pauta de mais de um músico ao mesmo tempo" hidden>Ver em grupo</button>
        <button id="bar-loop" aria-pressed="false" title="Tocar ou ouvir um pedaço em laço">Repetir trecho</button>
        <button id="bar-faster" aria-pressed="false" title="Ouvir cada volta 5% mais rápido, até o andamento da música" hidden>Acelerar</button>
        <button id="bar-original" aria-pressed="false" title="Trocar entre a pauta do site e a página da sua partitura" hidden>Página original</button>
        <button id="bar-edit" aria-pressed="false" title="Consertar o que o site leu errado na página" hidden>Corrigir notas</button>
        <button id="bar-ear" aria-pressed="false" title="Reconhecer pelo microfone as notas que você toca no sax">Ouvir meu sax</button>
        <button id="bar-peek" aria-pressed="false" aria-keyshortcuts="O" title="Mostrar o sax com a digitação da nota (tecla O)">Ver no sax</button>
        <button id="bar-close" title="Voltar à tela normal (Esc)">Fechar</button>
      </div>
    </>
  );
}
