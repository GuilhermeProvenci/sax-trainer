// Gerar vídeo.
export function VideoRoom() {
  return (
    <section id="video" role="dialog" aria-modal="true" aria-labelledby="video-title" data-state="idle" hidden>
      <header><h2 id="video-title" /><button id="video-close">Fechar</button></header>
      <div id="video-screen"><canvas id="video-canvas" width={1920} height={1080} /><video id="video-result" controls playsInline /></div>
      <div id="video-foot">
        <div id="video-track"><i id="video-bar" /></div>
        <p><span id="video-time" /><span id="video-say" role="status" /></p>
        <div id="video-go"><button id="video-again">Mudar e gravar de novo</button><a id="video-save" className="primary">Baixar</a><button id="video-preview">Ver prévia</button><button id="video-record">Gravar vídeo</button></div>
      </div>
      <div id="video-options">
        <section id="video-cast-row"><h3>Quem toca</h3><div id="video-casts" className="choices three" /></section>
        <section>
          <h3>O que aparece</h3><div id="video-layouts" className="choices" />
          <label id="video-every-row" className="line"><span>Trocar a cada</span><select id="video-every"><option value="2">2 compassos</option><option value="4">4 compassos</option><option value="8">8 compassos</option></select></label>
          <label id="video-staff-row" className="line"><span>Partitura</span><select id="video-staff"><option value="sax">Do sax</option><option value="drums">Da bateria</option></select></label>
          <label id="video-names-row" className="check"><input type="checkbox" id="video-names" /> Nome das notas na partitura</label>
        </section>
        <section>
          <h3>Formato</h3><div id="video-formats" className="choices three" />
          <label className="line"><span>Nitidez</span><select id="video-height"><option value="1080">1080p</option><option value="720">720p, mais leve</option></select></label>
        </section>
        <section id="video-camera-row"><h3>Câmera</h3><div id="video-cameras" className="choices" /></section>
        <section>
          <h3>Trecho</h3><div className="line"><span>Compassos</span><input type="number" id="video-from" min={1} aria-label="Do compasso" /><span>ao</span><input type="number" id="video-to" min={1} aria-label="Até o compasso" /><button id="video-whole">Todos</button></div>
          <p className="small">O som é o que você deixou no site: estilo, andamento, kit da bateria e quem toca em Ouvir junto. A gravação leva o tempo da música.</p>
        </section>
      </div>
    </section>
  );
}
