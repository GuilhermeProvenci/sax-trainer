// Gerar vídeo. Quem filma e grava é src/video/video-room.ts.
import { video } from '../app/make-video.ts';
import { film, useVideo, type VideoCard } from '../video/video-room.ts';
import { Choices, cardFace } from '../ui/choices.tsx';
import { NumberField } from '../ui/fields.tsx';

const Cards = ({ list, chosen, mark, icons }: { list: VideoCard[]; chosen: string; mark: string; icons?: boolean }) => (
  <Choices mark="value" chosen={chosen} onPick={(id) => video.choose({ [mark]: id })} options={list.map(({ id, name, about, hidden, disabled }) => ({ id, label: cardFace(name, about, icons ? `is-${id}` : undefined), hidden, disabled }))} />
);

export function VideoRoom() {
  const now = useVideo(), { state } = now;
  return (
    <section id="video" role="dialog" aria-modal="true" aria-labelledby="video-title" data-state={state === 'closed' ? 'idle' : state} className={now.ready ? 'ready' : ''} hidden={state === 'closed'}>
      <header><h2 id="video-title">{now.title}</h2><button id="video-close" onClick={() => video.close()}>Fechar</button></header>
      <div id="video-screen">
        <canvas id="video-canvas" width={1920} height={1080} ref={(el) => { film.canvas = el; }} />
        <video id="video-result" controls playsInline src={now.ready?.url} />
      </div>
      <div id="video-foot">
        <div id="video-track"><i id="video-bar" ref={(el) => { film.bar = el; }} /></div>
        <p><span id="video-time">{now.time}</span><span id="video-say" role="status" className={now.say.kind}>{now.say.text}</span></p>
        <div id="video-go">
          <button id="video-again" onClick={() => video.discard()}>Mudar e gravar de novo</button>
          <a id="video-save" className="primary" href={now.ready?.url} download={now.ready?.name}>{now.ready?.label ?? 'Baixar'}</a>
          <button id="video-preview" disabled={state === 'record'} onClick={() => video.flipPreview()}>{state === 'preview' ? 'Parar' : 'Ver prévia'}</button>
          <button id="video-record" ref={(el) => { film.record = el; }} disabled={!now.canRecord} onClick={() => video.flipRecord()}>{state === 'record' ? 'Parar e guardar' : 'Gravar vídeo'}</button>
        </div>
      </div>
      <div id="video-options" inert={state === 'record'}>
        <section id="video-cast-row" hidden={!now.chooseCast}><h3>Quem toca</h3><div id="video-casts" className="choices three"><Cards list={now.casts} chosen={now.cast} mark="cast" /></div></section>
        <section>
          <h3>O que aparece</h3><div id="video-layouts" className="choices"><Cards icons list={now.layouts} chosen={now.layout} mark="layout" /></div>
          <label id="video-every-row" className="line" hidden={now.layout !== 'turns'}><span>Trocar a cada</span><select id="video-every" value={now.every} onChange={(event) => video.choose({ every: Number(event.currentTarget.value) })}><option value="2">2 compassos</option><option value="4">4 compassos</option><option value="8">8 compassos</option></select></label>
          <label id="video-staff-row" className="line" hidden={now.layout === 'sax' || now.cast !== 'duo'}><span>Partitura</span><select id="video-staff" value={now.staff} onChange={(event) => video.choose({ staff: event.currentTarget.value })}><option value="sax">Do sax</option><option value="drums">Da bateria</option></select></label>
          <label id="video-names-row" className="check" hidden={now.layout === 'sax' || now.staff === 'drums'}><input type="checkbox" id="video-names" checked={now.names} onChange={(event) => video.choose({ names: event.currentTarget.checked })} /> Nome das notas na partitura</label>
        </section>
        <section>
          <h3>Formato</h3><div id="video-formats" className="choices three"><Cards icons list={now.formats} chosen={now.format} mark="format" /></div>
          <label className="line"><span>Nitidez</span><select id="video-height" value={now.height} onChange={(event) => video.choose({ height: Number(event.currentTarget.value) })}><option value="1080">1080p</option><option value="720">720p, mais leve</option></select></label>
        </section>
        <section id="video-camera-row" hidden={now.layout === 'score'}><h3>Câmera</h3><div id="video-cameras" className="choices"><Cards list={now.cameras} chosen={now.camera} mark={CAMERA_OF[now.cast] ?? 'camera'} /></div></section>
        <section>
          <h3>Trecho</h3>
          <div className="line">
            <span>Compassos</span><NumberField id="video-from" min={1} max={now.count} inputMode={undefined} aria-label="Do compasso" value={now.from} onCommit={(n) => video.cutTo(n, now.to)} />
            <span>ao</span><NumberField id="video-to" min={1} max={now.count} inputMode={undefined} aria-label="Até o compasso" value={now.to} onCommit={(n) => video.cutTo(now.from, n)} />
            <button id="video-whole" onClick={() => video.whole()}>Todos</button>
          </div>
          <p className="small">O som é o que você deixou no site: estilo, andamento, kit da bateria e quem toca em Ouvir junto. A gravação leva o tempo da música.</p>
        </section>
      </div>
    </section>
  );
}
const CAMERA_OF: Record<string, string> = { sax: 'camera', drums: 'kitCamera', guitar: 'guitarCamera', duo: 'duoCamera' };
