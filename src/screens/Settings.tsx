// Ajustes: os do instrumento que está na tela.
import { memo, useEffect, useRef, useState } from 'react';
import { useEar } from '../app/ear-store.ts';
import { release } from '../app/keys.ts';
import { forgetTuning, startMeasuring } from '../app/measure-tuning.ts';
import { chooseMicrophone, unfoldMicrophone } from '../app/microphone.ts';
import { redraw } from '../app/modes.ts';
import { micDelay } from '../app/play-in-time.ts';
import { toggleEar } from '../app/sax-ear.ts';
import { bendOf, pickBend, resetBend } from '../app/bends.ts';
import { choosePedalPreset, flipPedal, guitarChoice, guitarPedals, guitarSound, movePedal, openSettings, pickGuitar, resetPedals, setGuitarTone, setNames, setPedalParam, setPitch } from '../app/settings.ts';
import { draw } from '../app/screen.ts';
import { useSite } from '../app/site.ts';
import { KNOBS, factorySound, moveBody, resetProgress, setSound, trySound } from '../app/sound-settings.ts';
import { state } from '../app/state.ts';
import { prefs, setPref } from '../app/storage.ts';
import { FLAVORS } from '../audio/flavors.ts';
import { PEDALS, PEDAL_PRESETS, pedalWords } from '../audio/guitar-pedals.ts';
import { TONES as AMPS } from '../audio/guitar-tones.ts';
import { assetUrl } from '../core/assets.ts';
import { placed } from '../core/places.ts';
import { FINISHES, SIZES } from '../drums/drum-layout.ts';
import { FOOT_MODES } from '../drums/drum-motion.ts';
import { useKit } from '../drums/drum-plugin.ts';
import { KitCounts, KitPieces, KitPresets } from '../drums/kit-views.tsx';
import { MODELS } from '../guitar/guitar-models.ts';
import { Choices, pictured, type Choice } from '../ui/choices.tsx';
import { NumberField, Options, Tick } from '../ui/fields.tsx';
import { Ranges, Slider } from '../ui/range.tsx';

const TITLES: Record<string, string> = { drums: 'Ajustes da bateria', guitar: 'Ajustes da guitarra' };
const listed = (names: Record<string, string | { name: string }>) => Object.entries(names).map(([id, it]) => ({ id, name: typeof it === 'string' ? it : it.name }));

export function Settings() {
  const { open, mode } = useSite(() => ({ open: state.settings, mode: state.mode }));
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (open) close.current?.focus({ preventScroll: true }); }, [open]);
  return (
    <aside id="settings" aria-label="Ajustes" hidden={!open}>
      <div className="settings-head"><h2 id="settings-title">{TITLES[mode] ?? 'Ajustes do sax'}</h2><button id="settings-close" className="quiet" ref={close} onClick={() => openSettings(false)}>Fechar</button></div>
      <DrumSettings hidden={mode !== 'drums'} />
      <GuitarSettings hidden={mode !== 'guitar'} />
      <div id="settings-sax" hidden={mode === 'drums' || mode === 'guitar'}>
        <SaxSound />
        <ScoreSettings />
        <PlaySettings />
        <Microphone />
        <Arms />
        <Workshop />
      </div>
      <Credits />
    </aside>
  );
}

const SIZE_LIST = listed(SIZES), FOOT_LIST = listed(FOOT_MODES);
const FINISH_LIST = Object.entries(FINISHES).map(([id, [label, color]]) => ({ id, hint: label, spoken: label, style: { '--shell': `#${(color as number).toString(16).padStart(6, '0')}` } }) as Choice<string>);
function DrumSettings({ hidden }: { hidden: boolean }) {
  const kit = useKit((s) => s.page);
  return (
    <div id="settings-drums" hidden={hidden}>
      <details open>
        <summary>Kits prontos</summary>
        <div id="kit-changed" hidden={!kit?.changed}><p>Você mudou este kit.</p><button id="kit-save" onClick={() => kit?.act.keep()}>Salvar como meu</button><button id="kit-undo" className="quiet" onClick={() => kit?.act.undo()}>Desfazer</button></div>
        <div id="kit-presets">{kit && <KitPresets groups={kit.presets} chosen={kit.chosen} onPick={kit.act.choose} />}</div>
        <button id="kit-delete" className="quiet" hidden={!kit?.own} onClick={() => kit?.act.remove()}>Apagar este kit</button>
      </details>
      <details open>
        <summary>Montagem</summary>
        <div className="group">
          <div id="kit-counts">{kit && <KitCounts list={kit.counts} />}</div>
          <label className="select wide"><span>Tamanho</span><select id="kit-size" value={kit?.size} onChange={(event) => kit?.act.size(event.currentTarget.value)}><Options list={SIZE_LIST} /></select></label>
          <div><span className="field-name">Acabamento</span><div id="kit-finish" role="group" aria-label="Acabamento"><Choices options={FINISH_LIST} chosen={kit?.finish} onPick={(id) => kit?.act.finish(id)} /></div></div>
        </div>
      </details>
      <details open>
        <summary>Jeito de tocar</summary>
        <label className="select wide"><span>Chimbal com o pé esquerdo</span><select id="kit-foot" value={kit?.foot} onChange={(event) => kit?.act.foot(event.currentTarget.value)}><Options list={FOOT_LIST} /></select></label>
        <p className="small">O pé só marca quando está livre: some onde a música já usa o chimbal. Com dois bumbos, ele ajuda nas batidas rápidas.</p>
      </details>
      <details>
        <summary>Som de cada peça</summary>
        <div id="kit-pieces">{kit && <KitPieces list={kit.pieces} />}</div>
      </details>
      <details>
        <summary>Som do kit inteiro</summary>
        <div id="kit-fx">{kit && <Ranges list={kit.fx} />}</div>
      </details>
    </div>
  );
}

const AMP_LIST = listed(AMPS);
const GUITAR_LIST: Choice<string>[] = [{ id: 'auto', label: 'Combinar com a música' }, ...Object.entries(MODELS).map(([id, { name }]) => ({ id, label: pictured(assetUrl(`guitarras/${id}.webp`), name) }))];
type Dial = 'drive' | 'bright' | 'echo';
const DIALS: { id: Dial; label: string; min: number; max: number; step: number; words: (n: number) => string }[] = [
  { id: 'drive', label: 'Distorção', min: -100, max: 100, step: 10, words: (n) => (n ? `${n > 0 ? 'mais' : 'menos'} ${Math.abs(n)}` : 'a dele') },
  { id: 'bright', label: 'Brilho', min: -10, max: 10, step: 1, words: (n) => (n ? `${n > 0 ? 'mais claro' : 'mais escuro'} ${Math.abs(n)}` : 'neutro') },
  { id: 'echo', label: 'Eco', min: 0, max: 100, step: 5, words: (n) => (n ? `${n}%` : 'nenhum') },
];
function PedalBoard() {
  const pedals = useSite(() => guitarPedals());
  return (
    <div className="group">
      <label className="select wide">
        <span>Combinação pronta</span>
        <select id="pedal-preset" defaultValue="" onChange={(event) => { choosePedalPreset(event.currentTarget.value); event.currentTarget.value = ''; }}><option value="">Escolher uma combinação…</option><Options list={PEDAL_PRESETS} /></select>
      </label>
      <p className="small">Os pedais ficam antes do amplificador, na ordem em que aparecem. Ligue um para ouvir e ajuste os botões; tudo fica guardado no navegador.</p>
      <div id="pedal-list">
        {pedals.order.map((id, at) => {
          const def = PEDALS[id], on = pedals.on.includes(id), values = pedals.params[id] ?? {};
          return (
            <div key={id} className="pedal" data-on={on || undefined}>
              <div className="pedal-head">
                <Tick id={`pedal-${id}`} on={on} onToggle={() => flipPedal(id)}>{def.name}</Tick>
                <span className="pedal-move">
                  <button type="button" id={`pedal-${id}-up`} disabled={at === 0} title="Tocar antes deste pedal" aria-label={`${def.name}: mover para antes`} onClick={() => movePedal(id, -1)}>↑</button>
                  <button type="button" id={`pedal-${id}-down`} disabled={at === pedals.order.length - 1} title="Tocar depois deste pedal" aria-label={`${def.name}: mover para depois`} onClick={() => movePedal(id, 1)}>↓</button>
                </span>
              </div>
              {on ? (
                <div className="pedal-params">
                  {Object.entries(def.params).map(([key, param]) => (
                    <label key={key} className="range">
                      <span>{param.label} <output id={`pedal-${id}-${key}-value`}>{pedalWords(param, values[key] ?? param.value)}</output></span>
                      <Slider id={`pedal-${id}-${key}`} min={param.min} max={param.max} step={param.step} value={values[key] ?? param.value} onSlide={(value) => setPedalParam(id, key, value)} />
                    </label>
                  ))}
                </div>
              ) : <p className="small pedal-about">{def.about}</p>}
            </div>
          );
        })}
      </div>
      <button id="pedal-reset" className="quiet" onClick={resetPedals}>Voltar aos pedais de fábrica</button>
    </div>
  );
}

function GuitarSettings({ hidden }: { hidden: boolean }) {
  const { chosen, match, amp, clean, plugged, dials, song, bend, ownBend } = useSite(() => {
    const { amp, tone, now } = guitarSound();
    return { ...guitarChoice(), amp, plugged: !!tone.amp, clean: ['limpo', 'jazz', 'cristal'].includes(tone.amp), dials: now as Record<Dial, number>, song: state.deskSong, bend: Math.round(bendOf(state.deskSong) * 1000), ownBend: prefs.bends?.[state.deskSong] != null };
  });
  const models = MODELS as Record<string, { name: string; hint: string }>;
  const again = () => state.guitarDesk?.again();
  return (
    <div id="settings-guitar" hidden={hidden}>
      <details open>
        <summary>Modelo da guitarra</summary>
        <div className="group">
          <div id="guitar-models" role="group" aria-label="Modelo da guitarra"><Choices mark="model" options={GUITAR_LIST} chosen={chosen} onPick={pickGuitar} /></div>
          <p className="small" id="guitar-model-hint" aria-live="polite">{chosen === 'auto' ? `Muda com a música. Nesta parte: ${models[match]!.name.toLowerCase()}.` : `${models[chosen]!.hint}.`}</p>
        </div>
      </details>
      <details open>
        <summary>Timbre da guitarra</summary>
        <div className="group">
          <label className="select wide"><span>Amplificador</span><select id="guitar-tone" value={amp} onChange={(event) => { setGuitarTone({ amp: event.currentTarget.value }); again(); }}><Options list={AMP_LIST} /></select></label>
          <p className="small" id="guitar-tone-hint">{plugged ? 'Vale para tudo o que a guitarra desta tela toca.' : 'Cada música com o som da partitura dela: limpo no dedilhado, distorcido no peso. Escolha um amplificador para mudar.'}</p>
          {DIALS.map(({ id, label, words, ...size }) => (
            <label key={id} className="range"><span>{label} <output id={`guitar-${id}-value`}>{words(dials[id])}</output></span><Slider id={`guitar-${id}`} {...size} value={dials[id]} disabled={!plugged || (id === 'drive' && clean)} onSlide={(n) => setGuitarTone({ ...prefs.guitarTone, [id]: n })} onRest={again} /></label>
          ))}
          <button id="guitar-try" onClick={() => state.guitarDesk?.sample()}>Ouvir uma amostra</button>
        </div>
      </details>
      <details open>
        <summary>Pedais de efeito</summary>
        <PedalBoard />
      </details>
      <details open hidden={!song}>
        <summary>Bends nesta música</summary>
        <div className="group">
          <label className="range"><span>Tempo para subir <output id="guitar-bend-value">{`${bend} ms`}</output></span><Slider id="guitar-bend" min={20} max={400} step={10} value={bend} onSlide={pickBend} onRest={again} /></label>
          <p className="small">Menos é mais rápido. Vale só para esta música, em todas as telas.</p>
          <button id="guitar-bend-reset" hidden={!ownBend} onClick={() => { resetBend(); again(); }}>Voltar ao original</button>
        </div>
      </details>
    </div>
  );
}

const FLAVOR_LIST = listed(FLAVORS);
const Knob = ({ id, label, value, ...size }: { id: string; label: string; value: number; min: number; max: number; step?: number; title?: string }) => (
  <label className="range knob"><span>{label}</span><output id={`${id}-value`}>{KNOBS[id]![0](value)}</output><Slider id={id} {...size} value={value} onSlide={(n) => setSound(id, n)} /></label>
);
function SaxSound() {
  const now = useSite(() => ({ flavor: prefs.flavor, instrument: prefs.instrument, vibrato: prefs.vibrato, bright: prefs.bright, keys: prefs.keys, room: prefs.room, echo: prefs.echo, volume: prefs.volume, pitch: prefs.pitch }));
  return (
    <details open>
      <summary>Som do sax</summary>
      <div className="group">
        <button id="sound-try" onClick={() => void trySound()}>Ouvir uma amostra</button>
        <label className="select wide"><span>Estilo</span><select id="flavor" value={now.flavor} onChange={(event) => setSound('flavor', event.currentTarget.value)}><Options list={FLAVOR_LIST} /></select></label>
        <label className="select wide">
          <span>Gravação</span>
          <select id="instrument" value={now.instrument} onChange={(event) => setSound('instrument', event.currentTarget.value)}><option value="recorded">Sax alto, toque cheio</option><option value="soft">Sax alto, toque suave</option><option value="synth">Sintetizado</option></select>
        </label>
        <label className="select wide">
          <span>Vibrato</span>
          <select id="vibrato" value={now.vibrato} onChange={(event) => setSound('vibrato', event.currentTarget.value)}><option value="nenhum">Sem vibrato</option><option value="natural">Natural, conforme o estilo</option><option value="expressivo">Expressivo, de balada</option></select>
        </label>
        <Knob id="bright" label="Brilho" value={now.bright} min={-6} max={6} step={1} title="Boquilha mais fechada e escura, ou mais aberta e brilhante" />
        <Knob id="keys" label="Ruído das chaves" value={now.keys} min={0} max={100} step={5} />
        <label className="select wide">
          <span>Ambiente</span>
          <select id="room" value={now.room} onChange={(event) => setSound('room', event.currentTarget.value)}><option value="seco">Sem eco</option><option value="quarto">Quarto</option><option value="sala">Sala</option><option value="palco">Palco</option><option value="igreja">Igreja</option></select>
        </label>
        <Knob id="echo" label="Eco" value={now.echo} min={0} max={200} step={10} />
        <Knob id="volume" label="Volume" value={now.volume} min={0} max={100} />
        <label className="select wide">
          <span>Altura do som</span>
          <select id="pitch" value={now.pitch} onChange={(event) => setPitch(event.currentTarget.value)}><option value="alto">Como o sax alto soa (Mi♭)</option><option value="written">Como está escrito</option></select>
        </label>
        <button id="sound-reset" className="quiet" onClick={factorySound}>Voltar ao som de fábrica</button>
      </div>
    </details>
  );
}

function ScoreSettings() {
  const now = useSite(() => ({ names: prefs.names, under: prefs.scoreNames, size: prefs.scoreSize }));
  return (
    <details>
      <summary>Partitura</summary>
      <div className="group">
        <label className="select wide">
          <span>Nomes das notas</span>
          <select id="names" value={now.names} onChange={(event) => setNames(event.currentTarget.value)}><option value="solfege">Dó, Ré, Mi</option><option value="letters">C, D, E</option></select>
        </label>
        <Tick id="score-names" on={now.under} onToggle={(on) => { setPref('scoreNames', on); redraw(); }}>Escrever o nome embaixo de cada nota</Tick>
        <label className="select wide">
          <span>Tamanho em tela cheia</span>
          <select id="score-size" value={now.size} onChange={(event) => { setPref('scoreSize', event.currentTarget.value); redraw(); }}><option value="small">Pequena, mais compassos por linha</option><option value="normal">Normal</option><option value="big">Grande</option></select>
        </label>
      </div>
    </details>
  );
}

function PlaySettings() {
  const now = useSite(() => ({ depth: prefs.depth, countIn: prefs.countIn, latch: prefs.latch }));
  return (
    <details>
      <summary>Ao tocar</summary>
      <div className="group">
        <label className="select wide">
          <span>Dinâmica escrita (p, f, crescendo)</span>
          <select id="depth" value={now.depth} onChange={(event) => { setPref('depth', Number(event.currentTarget.value)); redraw(); }}><option value="0">Tocar tudo na mesma força</option><option value="1">Como está escrita</option><option value="1.45">Bem marcada</option></select>
        </label>
        <Tick id="count-in" on={now.countIn} onToggle={(on) => setPref('countIn', on)}>Contar um compasso antes de ouvir</Tick>
        <Tick id="latch" on={now.latch} onToggle={(on) => { setPref('latch', on); release(); draw(); }}>Um toque prende a tecla, outro solta</Tick>
        <p className="small">Ligue se o teclado do computador não aceita muitas teclas ao mesmo tempo. O Si♭ grave usa oito.</p>
        <button id="reset-progress" onClick={resetProgress}>Apagar meu progresso</button>
      </div>
    </details>
  );
}

function Microphone() {
  const { mic, on, delay, date } = useSite(() => ({ mic: prefs.mic, on: !!state.ear, delay: prefs.micDelay, date: Object.keys(state.tuned.notes).length ? state.tuned.date : null }));
  const { level, low, clipped, about, microphones } = useEar();
  return (
    <details id="mic-settings" onToggle={(event) => unfoldMicrophone(event.currentTarget.open)}>
      <summary>Microfone e afinação</summary>
      <label className="select wide"><span>Microfone</span><select id="mic" value={microphones.some((m) => m.id === mic) ? mic : ''} onChange={(event) => void chooseMicrophone(event.currentTarget.value)}><option value="">O padrão do computador</option><Options list={microphones} /></select></label>
      <div id="mic-level" className={[low && 'low', clipped && 'clipped'].filter(Boolean).join(' ')} role="img" aria-label="Volume que chega do microfone"><i style={{ width: `${level}%` }} /></div>
      <p id="mic-state" className="small" role="status">{about}</p>
      <button id="mic-test" onClick={() => void toggleEar()}>{on ? 'Desligar o microfone' : 'Testar o microfone'}</button>
      <label className="number"><span>Atraso do microfone, em ms</span><NumberField id="mic-delay" min={-100} max={400} step={5} value={delay} onCommit={micDelay} /></label>
      <p className="small">Só importa ao tocar no tempo: se tudo aparece atrasado mesmo você tocando certo, aumente.</p>
      <h3>Afinação do meu sax</h3>
      <p id="tuning-state" className="small">{date ? `Medido em ${new Date(date).toLocaleDateString('pt-BR')}. O site usa esta medição para reconhecer as suas notas.` : 'Se o site mostra outra nota, meça: você segura nove notas e ele aprende como o seu sax soa. Toque alguns minutos antes, porque sax frio sai baixo.'}</p>
      <button id="tuning-measure" className="primary" onClick={() => void startMeasuring()}>{date ? 'Medir de novo' : 'Medir meu sax'}</button>
      <button id="tuning-forget" className="quiet" hidden={!date} onClick={forgetTuning}>Apagar a medição</button>
    </details>
  );
}

const ARMS: [string, string, number, number][] = [
  ['dropL', 'Ombro esquerdo abaixo da boca', 0.05, 0.45],
  ['dropR', 'Ombro direito abaixo da boca', 0.05, 0.45],
  ['back', 'Ombros atrás da boca', -0.05, 0.25],
  ['halfWidth', 'Do pescoço a cada ombro', 0.1, 0.3],
  ['bodyShift', 'Corpo para a esquerda ou direita', -0.2, 0.2],
];
function Arms() {
  const { about, body } = useSite(() => ({ about: state.handsText, body: state.body as Record<string, number> | null }));
  const [copy, setCopy] = useState('Copiar valores');
  const copyAll = async () => {
    try { await navigator.clipboard.writeText(JSON.stringify(body)); setCopy('Valores copiados'); } catch { setCopy('O navegador não deixou copiar'); }
  };
  return (
    <details>
      <summary>Mãos e braços</summary>
      <p id="hands-state" className="small">{about}</p>
      <div id="arm-sliders">{body && <Ranges list={ARMS.map(([key, label, min, max]) => ({ label: `${label}:`, min, max, step: 0.005, value: body[key]!, words: `${Math.round(body[key]! * 100)} cm`, onSlide: (value) => moveBody(key, value) }))} />}</div>
      <button id="arm-copy" onClick={() => void copyAll()}>{copy}</button>
      <p className="small">Com os ajustes abertos: <kbd>H</kbd> mostra os alvos dos dedos, <kbd>G</kbd> gira a mão esquerda e <kbd>Shift G</kbd> a direita.</p>
    </details>
  );
}

// As ferramentas de montar o sax desenham sozinhas dentro destes lugares.
const Workshop = memo(() => <>
  <details>
    <summary>Marcas dos dedos no sax</summary>
    <div id="finger-picker" ref={placed.picker} />
  </details>
  <details>
    <summary>Mecanismo</summary>
    <p id="mechanism-state" className="small" ref={placed.mechanism} />
    <button id="sax-mechanism-demo" disabled ref={placed.demo}>Carregando mecanismo</button>
  </details>
  <details>
    <summary>Mapear peças</summary>
    <div id="mapper" ref={placed.mapper} />
  </details>
</>);

const Credits = memo(() => (
  <details>
    <summary>Créditos</summary>
    <p className="small">Sax em 3D: feito a partir de <a href="https://sketchfab.com/3d-models/alto-saxophone-05fdf0f392af413189afb260821fcc22" target="_blank" rel="noopener">Alto Saxophone</a>, de Tesseract, licença <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, com chaves, furos e materiais refeitos.</p>
    <p className="small">Guitarras em 3D: feitas para o site no Blender. O contorno da clássica e as medidas do braço vêm de <a href="https://sketchfab.com/3d-models/guitar-gibson-8cb0c8768aab4208aad79cc992ea4807" target="_blank" rel="noopener">Guitar_Gibson</a>, de Radzik, licença <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.</p>
    <p className="small">Mãos e braços: modelo gerado no Meshy, ajustado para este site.</p>
    <p className="small">Sons: Weresax, baixo e guitarra da Karoryfer Samples, baterias Virtuosity Drums, Big Rusty Drums e Swirly Drums (Karoryfer), metais VSCO 2 Community Edition e piano VCSL, todos CC0. Bateria de metal: <a href="https://github.com/sfzinstruments/WilkinsonAudio.NakedDrums" target="_blank" rel="noopener">Naked Drums</a>, da Wilkinson Audio, <a href="https://creativecommons.org/licenses/by/4.0/deed.pt-br" target="_blank" rel="noopener">CC BY 4.0</a>, aqui mixada, equalizada e cortada. Bateria de dois bumbos e bateria de estúdio: <a href="https://drumgizmo.org/wiki/doku.php?id=kits:muldjordkit" target="_blank" rel="noopener">MuldjordKit</a> e <a href="https://drumgizmo.org/wiki/doku.php?id=kits:drskit" target="_blank" rel="noopener">DRSKit</a>, do DrumGizmo, <a href="https://creativecommons.org/licenses/by/4.0/deed.pt-br" target="_blank" rel="noopener">CC BY 4.0</a>, aqui mixadas, equalizadas e cortadas.</p>
    <p className="small">Músicas difíceis: obras em domínio público, adaptadas do <a href="https://www.mutopiaproject.org" target="_blank" rel="noopener">Mutopia Project</a> (Hajo Dezelski, Samuel Rummel, Jacob Shapiro, Chris Sawer e Magnus Lewis-Smith) e do Flutetunes. As adaptações seguem a <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>.</p>
  </details>
));
