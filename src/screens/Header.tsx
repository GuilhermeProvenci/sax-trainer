// O nome do site, os modos e os botões do topo.
export function Header() {
  return (
    <header>
      <h1>Sax Trainer</h1>
      <nav id="modes" aria-label="Modo">
        <button data-mode="explore" aria-pressed="true">Explorar</button>
        <button data-mode="practice" aria-pressed="false">Praticar</button>
        <button data-mode="songs" aria-pressed="false">Músicas</button>
        <button data-mode="write" aria-pressed="false">Partitura</button>
        <button data-mode="mechanisms" aria-pressed="false">Mecanismos</button>
        <button data-mode="tuner" aria-pressed="false">Afinador</button>
        <button data-mode="drums" aria-pressed="false">Bateria</button>
        <button data-mode="guitar" aria-pressed="false">Guitarra</button>
      </nav>
      <div className="tools">
        <label className="select">
          <span>Vista</span>
          <select id="view">
            <option value="whole">Sax inteiro</option>
            <option value="left">Mão esquerda</option>
            <option value="right">Mão direita</option>
            <option value="thumbs">Polegares</option>
          </select>
        </label>
        <button id="ear" className="quiet" aria-pressed="false" title="Reconhecer pelo microfone as notas que você toca no sax">Ouvir meu sax</button>
        <button id="hands-toggle" className="quiet" aria-pressed="true" title="Clique para apagar os braços e deixar só as mãos">Mãos</button>
        <button id="labels-toggle" className="quiet" aria-pressed="true" title="Mostrar ou esconder o nome dos dedos que apertam a nota">Nomes dos dedos</button>
        <button id="settings-open" className="quiet" aria-expanded="false" aria-controls="settings">Ajustes</button>
      </div>
    </header>
  );
}
