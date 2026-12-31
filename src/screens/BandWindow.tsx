// Ouvir junto: escolher as vozes que acompanham, por naipe, e o volume de cada uma.
import { useRef } from 'react';
import { bandVolume, closeBand, mixVoice, pickAll, pickBand, pickOwn, pickVoices } from '../app/band-controls.ts';
import { useSite } from '../app/site.ts';
import { state } from '../app/state.ts';
import { prefs } from '../app/storage.ts';
import { BandList, type BandListProps, type BandVoice } from '../audio/band-views.tsx';
import { Choices } from '../ui/choices.tsx';
import { useFloat } from '../ui/float.ts';
import { Slider } from '../ui/range.tsx';

interface Band { opener: HTMLElement; voices: BandVoice[]; part?: string; picked: ReadonlySet<string>; own: boolean; mixes: { name: string; voices: string[] }[]; mix: Record<string, number>; who: BandListProps['who'] }

export function BandWindow() {
  const { band, volume, note } = useSite(() => ({ band: state.band as Band | null, volume: prefs.bandVolume, note: state.bandNote }));
  const box = useRef<HTMLElement>(null);
  useFloat(box, band?.opener ?? null, closeBand, (button, w, h) => {
    const below = button.bottom + 8 + h < window.innerHeight;
    return {
      left: Math.max(8, Math.min(below ? button.left : button.right + 14, window.innerWidth - w - 8)),
      top: Math.max(8, below ? button.bottom + 8 : Math.min(button.bottom - h, window.innerHeight - h - 8)),
    };
  }, 'input');
  return (
    <section id="band" role="dialog" aria-labelledby="band-title" hidden={!band} ref={box}>
      <div className="band-head">
        <h2 id="band-title">Ouvir junto</h2>
        <button id="band-all" onClick={() => pickAll(true)}>Todas</button>
        <button id="band-none" onClick={() => pickAll(false)}>Nenhuma</button>
      </div>
      <div className="mixes" role="group" aria-label="Formações prontas">
        {band && <Choices onPick={(i) => pickBand(band.mixes[i]!.voices)} options={band.mixes.map(({ name, voices }, id) => ({ id, label: name, on: voices.length === band.picked.size && voices.every((v) => band.picked.has(v)) }))} />}
      </div>
      <div className="band-list">
        {band && <BandList voices={band.voices} part={band.part} own={band.own} mix={band.mix} who={band.who} picked={band.picked} onOwn={pickOwn} onPick={pickVoices} onMix={mixVoice} />}
      </div>
      <label className="range"><span>Volume das outras vozes</span><Slider id="band-volume" min={0} max={100} value={volume} onSlide={bandVolume} /></label>
      <p id="band-status" className="small" role="status">{note}</p>
    </section>
  );
}
