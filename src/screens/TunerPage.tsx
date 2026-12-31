// Afinador.
import { useMemo } from 'react';
import { fullName, startMeasuring } from '../app/measure-tuning.ts';
import { toggleEar } from '../app/sax-ear.ts';
import { name } from '../app/screen.ts';
import { useSite } from '../app/site.ts';
import { tunerPage } from '../app/tuner-mode.ts';
import { CENTRE, FINE, RADIUS, arc, at, clamp, point, useTuner } from '../audio/tuner-page.ts';
import { mapCell } from '../audio/tuner-views.tsx';
import { NOTES } from '../music/practice.ts';
import { Choices, type Choice } from '../ui/choices.tsx';

export function TunerPage() {
  const now = useTuner();
  const { brush } = tunerPage;
  const zone = (FINE / now.range) * 36;
  return (
    <section id="tuner-page" aria-label="Afinador">
      <div id="tuner-side">
        <button id="tuner-stop" hidden={!now.listening} onClick={() => void toggleEar()}>Desligar o microfone</button>
        <div className="field" id="tuner-reference">
          <span>Lá de referência</span>
          <div>
            <button id="tuner-a-less" aria-label="Baixar o Lá de referência" onClick={() => tunerPage.tuneTo(-1)}>−</button>
            <output id="tuner-a">{`${now.reference} Hz`}</output>
            <button id="tuner-a-more" aria-label="Subir o Lá de referência" onClick={() => tunerPage.tuneTo(1)}>+</button>
          </div>
        </div>
        <button id="tuner-tone" disabled={now.toneOff} title="Toca a nota afinada, para comparar de ouvido" onClick={() => tunerPage.tone()}>Ouvir a nota certa</button>
        <button id="tuner-guided" title="Nove notas guiadas: o site aprende como o seu sax soa" onClick={() => void startMeasuring()}>Medir meu sax</button>
      </div>
      <div id="tuner-main">
        <div id="tuner-stand">
          <Dial />
          <button id="tuner-start" className="primary" hidden={now.listening} onClick={() => void toggleEar()}>Ligar o microfone</button>
        </div>
        <p id="tuner-verdict">{now.verdict}</p>
        <p id="tuner-hint" role="status" className={now.hint.kind}>{now.hint.text}</p>
      </div>
      <dl id="tuner-facts" hidden={!now.facts}>
        <dt>No piano</dt><dd id="tuner-common">{now.common}</dd><dd id="tuner-hertz">{now.hertz}</dd>
      </dl>
      <div id="tuner-line">
        <svg viewBox="0 0 1000 80" preserveAspectRatio="none" aria-hidden="true">
          <rect id="tuner-trace-zone" width={1000} y={40 - zone} height={zone * 2} /><path className="middle" d="M0 40H1000" /><path id="tuner-trace" ref={(el) => { brush.trace = el; }} />
        </svg>
        <p><span>Últimos 8 segundos</span><span id="tuner-steady">{now.steady}</span></p>
      </div>
      <div id="tuner-notes">
        <div className="tuner-notes-head">
          <h2>Suas notas</h2>
          <p id="tuner-advice">{now.advice}</p>
          <button id="tuner-free" hidden={now.pinned == null} onClick={() => tunerPage.pin(null)}>Soltar a nota</button>
          <button id="tuner-clear" className="quiet" hidden={!now.taken} onClick={() => tunerPage.clear()}>Limpar</button>
        </div>
        <div id="tuner-map" role="group" aria-label="Fixar o afinador numa nota"><NoteMap /></div>
      </div>
    </section>
  );
}

// O trilho em arco, com a pérola de rubi. O tunerPage a empurra a cada quadro.
function Dial() {
  const { listening, quiet, fine, range, name: note, place, low, high } = useTuner();
  const { brush } = tunerPage;
  return (
    <svg id="tuner-dial" className={[!listening && 'off', quiet && 'quiet', fine && 'fine'].filter(Boolean).join(' ')} viewBox="0 0 640 322" aria-hidden="true">
      <defs><radialGradient id="tuner-ruby" cx=".36" cy=".3" r=".75"><stop offset="0" stopColor="#ff9db1" /><stop offset=".38" stopColor="#e0244f" /><stop offset="1" stopColor="#7d0724" /></radialGradient></defs>
      <Ticks range={range} />
      <path className="rail" d={arc(-1, 1)} /><path className="groove" d={arc(-1, 1)} />
      <path id="tuner-zone" className="zone" d={arc(-FINE / range, FINE / range)} /><path id="tuner-gap" className="gap" ref={(el) => { brush.gap = el; }} />
      <circle className="cup" cx={CENTRE.x} cy={CENTRE.y - RADIUS} r="22" />
      <g id="tuner-pearl" ref={(el) => { brush.pearl = el; }}><circle className="rim" r="15.5" /><circle r="12.5" fill="url(#tuner-ruby)" /></g>
      <text id="tuner-low" className="side" x={point(-1)[0]!.toFixed(0)} y="308">{low}</text>
      <text id="tuner-high" className="side" x={point(1)[0]!.toFixed(0)} y="308">{high}</text>
      <text id="tuner-name" x={CENTRE.x} y="246">{note}</text>
      <text id="tuner-place" x={CENTRE.x} y="288">{place}</text>
    </svg>
  );
}

const MARKS = Array.from({ length: 21 }, (_, i) => i - 10);
const Ticks = ({ range }: { range: number }) => (
  <g id="tuner-ticks">
    {MARKS.flatMap((i) => {
      const long = i % 5 === 0, [x, y] = point(i / 10, RADIUS + 49) as [number, number];
      return [
        <path key={i} d={`M${at(i / 10, RADIUS + 21)}L${at(i / 10, RADIUS + (long ? 35 : 28))}`} className={long ? 'long' : undefined} />,
        long && i ? <text key={`t${i}`} x={x.toFixed(1)} y={(y + 4).toFixed(1)}>{`${i > 0 ? '+' : '−'}${Math.abs(i * (range / 10))}`}</text> : null,
      ];
    })}
  </g>
);

// Cada nota já tocada mostra onde costuma soar.
function NoteMap() {
  const known = useTuner((s) => s.known), wide = useTuner((s) => s.wide), pinned = useTuner((s) => s.pinned);
  const names = useSite(() => NOTES.map((n) => ({ midi: n.midi, short: name(n.pitch), full: fullName(n) })));
  const options = useMemo(() => names.map(({ midi, short, full }): Choice<number> => {
    const cents = known[midi], heard = cents != null;
    return {
      id: midi,
      label: mapCell(short),
      className: heard ? `known${Math.abs(cents) <= 12 ? ' fine' : ''}` : undefined,
      style: { '--off': clamp((cents ?? 0) / (wide ? 100 : 60)) } as Choice<number>['style'],
      spoken: heard ? `${full}, ${Math.abs(cents)} cents ${cents < 0 ? 'baixa' : 'alta'}` : full,
      hint: heard ? `${full}: ${cents > 0 ? '+' : cents < 0 ? '−' : ''}${Math.abs(cents)} cents` : `Fixar em ${full}`,
    };
  }), [names, known, wide]);
  return <Choices mark="midi" chosen={pinned} options={options} onPick={(midi) => tunerPage.pin(midi === pinned ? null : midi)} />;
}
