// Ajustes.
export function Settings() {
  return (
    <aside id="settings" aria-label="Ajustes" hidden>
      <div className="settings-head"><h2 id="settings-title">Ajustes do sax</h2><button id="settings-close" className="quiet">Fechar</button></div>
      <div id="settings-drums" hidden>
        <details open>
          <summary>Kits prontos</summary>
          <div id="kit-changed" hidden><p>Você mudou este kit.</p><button id="kit-save">Salvar como meu</button><button id="kit-undo" className="quiet">Desfazer</button></div>
          <div id="kit-presets" />
          <button id="kit-delete" className="quiet" hidden>Apagar este kit</button>
        </details>
        <details open>
          <summary>Montagem</summary>
          <div className="group">
            <div id="kit-counts" />
            <label className="select wide"><span>Tamanho</span><select id="kit-size" /></label>
            <div><span className="field-name">Acabamento</span><div id="kit-finish" role="group" aria-label="Acabamento" /></div>
          </div>
        </details>
        <details open>
          <summary>Jeito de tocar</summary>
          <label className="select wide"><span>Chimbal com o pé esquerdo</span><select id="kit-foot" /></label>
          <p className="small">O pé só marca quando está livre: some onde a música já usa o chimbal. Com dois bumbos, ele ajuda nas batidas rápidas.</p>
        </details>
        <details>
          <summary>Som de cada peça</summary>
          <div id="kit-pieces" />
        </details>
        <details>
          <summary>Som do kit inteiro</summary>
          <div id="kit-fx" />
        </details>
      </div>
      <div id="settings-guitar" hidden>
        <details open>
          <summary>Modelo da guitarra</summary>
          <div className="group">
            <div id="guitar-models" role="group" aria-label="Modelo da guitarra" />
            <p className="small" id="guitar-model-hint" aria-live="polite" />
          </div>
        </details>
        <details open>
          <summary>Timbre da guitarra</summary>
          <div className="group">
            <label className="select wide"><span>Amplificador</span><select id="guitar-tone" /></label>
            <p className="small" id="guitar-tone-hint" />
            <label className="range"><span>Distorção <output id="guitar-drive-value" /></span><input type="range" id="guitar-drive" min={-100} max={100} step={10} /></label>
            <label className="range"><span>Brilho <output id="guitar-bright-value" /></span><input type="range" id="guitar-bright" min={-10} max={10} step={1} /></label>
            <label className="range"><span>Eco <output id="guitar-echo-value" /></span><input type="range" id="guitar-echo" min={0} max={100} step={5} /></label>
            <button id="guitar-try">Ouvir uma amostra</button>
          </div>
        </details>
      </div>
      <div id="settings-sax">
        <details open>
          <summary>Som do sax</summary>
          <div className="group">
            <button id="sound-try">Ouvir uma amostra</button>
            <label className="select wide"><span>Estilo</span><select id="flavor" /></label>
            <label className="select wide">
              <span>Gravação</span>
              <select id="instrument"><option value="recorded">Sax alto, toque cheio</option><option value="soft">Sax alto, toque suave</option><option value="synth">Sintetizado</option></select>
            </label>
            <label className="select wide">
              <span>Vibrato</span>
              <select id="vibrato"><option value="nenhum">Sem vibrato</option><option value="natural">Natural, conforme o estilo</option><option value="expressivo">Expressivo, de balada</option></select>
            </label>
            <label className="range knob"><span>Brilho</span><output id="bright-value" /><input type="range" id="bright" min={-6} max={6} step={1} title="Boquilha mais fechada e escura, ou mais aberta e brilhante" /></label>
            <label className="range knob"><span>Ruído das chaves</span><output id="keys-value" /><input type="range" id="keys" min={0} max={100} step={5} /></label>
            <label className="select wide">
              <span>Ambiente</span>
              <select id="room"><option value="seco">Sem eco</option><option value="quarto">Quarto</option><option value="sala">Sala</option><option value="palco">Palco</option><option value="igreja">Igreja</option></select>
            </label>
            <label className="range knob"><span>Eco</span><output id="echo-value" /><input type="range" id="echo" min={0} max={200} step={10} /></label>
            <label className="range knob"><span>Volume</span><output id="volume-value" /><input type="range" id="volume" min={0} max={100} /></label>
            <label className="select wide">
              <span>Altura do som</span>
              <select id="pitch"><option value="alto">Como o sax alto soa (Mi♭)</option><option value="written">Como está escrito</option></select>
            </label>
            <button id="sound-reset" className="quiet">Voltar ao som de fábrica</button>
          </div>
        </details>
        <details>
          <summary>Partitura</summary>
          <div className="group">
            <label className="select wide">
              <span>Nomes das notas</span>
              <select id="names"><option value="solfege">Dó, Ré, Mi</option><option value="letters">C, D, E</option></select>
            </label>
            <label className="check"><input type="checkbox" id="score-names" /> Escrever o nome embaixo de cada nota</label>
            <label className="select wide">
              <span>Tamanho em tela cheia</span>
              <select id="score-size"><option value="small">Pequena, mais compassos por linha</option><option value="normal">Normal</option><option value="big">Grande</option></select>
            </label>
          </div>
        </details>
        <details>
          <summary>Ao tocar</summary>
          <div className="group">
            <label className="select wide">
              <span>Dinâmica escrita (p, f, crescendo)</span>
              <select id="depth"><option value="0">Tocar tudo na mesma força</option><option value="1">Como está escrita</option><option value="1.45">Bem marcada</option></select>
            </label>
            <label className="check"><input type="checkbox" id="count-in" /> Contar um compasso antes de ouvir</label>
            <label className="check"><input type="checkbox" id="latch" /> Um toque prende a tecla, outro solta</label>
            <p className="small">Ligue se o teclado do computador não aceita muitas teclas ao mesmo tempo. O Si♭ grave usa oito.</p>
            <button id="reset-progress">Apagar meu progresso</button>
          </div>
        </details>
        <details id="mic-settings">
          <summary>Microfone e afinação</summary>
          <label className="select wide"><span>Microfone</span><select id="mic"><option value="">O padrão do computador</option></select></label>
          <div id="mic-level" role="img" aria-label="Volume que chega do microfone"><i /></div>
          <p id="mic-state" className="small" role="status" />
          <button id="mic-test">Testar o microfone</button>
          <label className="number"><span>Atraso do microfone, em ms</span><input type="number" id="mic-delay" min={-100} max={400} step={5} inputMode="numeric" /></label>
          <p className="small">Só importa ao tocar no tempo: se tudo aparece atrasado mesmo você tocando certo, aumente.</p>
          <h3>Afinação do meu sax</h3>
          <p id="tuning-state" className="small" />
          <button id="tuning-measure" className="primary">Medir meu sax</button>
          <button id="tuning-forget" className="quiet" hidden>Apagar a medição</button>
        </details>
        <details>
          <summary>Mãos e braços</summary>
          <p id="hands-state" className="small">Carregando os braços.</p>
          <div id="arm-sliders" />
          <button id="arm-copy">Copiar valores</button>
          <p className="small">Com os ajustes abertos: <kbd>H</kbd> mostra os alvos dos dedos, <kbd>G</kbd> gira a mão esquerda e <kbd>Shift G</kbd> a direita.</p>
        </details>
        <details>
          <summary>Marcas dos dedos no sax</summary>
          <div id="finger-picker" />
        </details>
        <details>
          <summary>Mecanismo</summary>
          <p id="mechanism-state" className="small" />
          <button id="sax-mechanism-demo" disabled>Carregando mecanismo</button>
        </details>
        <details>
          <summary>Mapear peças</summary>
          <div id="mapper" />
        </details>
      </div>
      <details>
        <summary>Créditos</summary>
        <p className="small">Sax em 3D: feito a partir de <a href="https://sketchfab.com/3d-models/alto-saxophone-05fdf0f392af413189afb260821fcc22" target="_blank" rel="noopener">Alto Saxophone</a>, de Tesseract, licença <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, com chaves, furos e materiais refeitos.</p>
        <p className="small">Guitarras em 3D: feitas para o site no Blender. O contorno da clássica e as medidas do braço vêm de <a href="https://sketchfab.com/3d-models/guitar-gibson-8cb0c8768aab4208aad79cc992ea4807" target="_blank" rel="noopener">Guitar_Gibson</a>, de Radzik, licença <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.</p>
        <p className="small">Mãos e braços: modelo gerado no Meshy, ajustado para este site.</p>
        <p className="small">Sons: Weresax, baixo e guitarra da Karoryfer Samples, baterias Virtuosity Drums, Big Rusty Drums e Swirly Drums (Karoryfer), metais VSCO 2 Community Edition e piano VCSL, todos CC0. Bateria de metal: <a href="https://github.com/sfzinstruments/WilkinsonAudio.NakedDrums" target="_blank" rel="noopener">Naked Drums</a>, da Wilkinson Audio, <a href="https://creativecommons.org/licenses/by/4.0/deed.pt-br" target="_blank" rel="noopener">CC BY 4.0</a>, aqui mixada, equalizada e cortada. Bateria de dois bumbos e bateria de estúdio: <a href="https://drumgizmo.org/wiki/doku.php?id=kits:muldjordkit" target="_blank" rel="noopener">MuldjordKit</a> e <a href="https://drumgizmo.org/wiki/doku.php?id=kits:drskit" target="_blank" rel="noopener">DRSKit</a>, do DrumGizmo, <a href="https://creativecommons.org/licenses/by/4.0/deed.pt-br" target="_blank" rel="noopener">CC BY 4.0</a>, aqui mixadas, equalizadas e cortadas.</p>
        <p className="small">Músicas difíceis: obras em domínio público, adaptadas do <a href="https://www.mutopiaproject.org" target="_blank" rel="noopener">Mutopia Project</a> (Hajo Dezelski, Samuel Rummel, Jacob Shapiro, Chris Sawer e Magnus Lewis-Smith) e do Flutetunes. As adaptações seguem a <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>.</p>
      </details>
    </aside>
  );
}
