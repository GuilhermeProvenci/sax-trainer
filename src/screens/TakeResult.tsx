// Como saiu a música tocada no tempo.
import { discountDelay, performAgain, trainWorst } from '../app/play-in-time.ts';
import { useSite } from '../app/site.ts';
import { state } from '../app/state.ts';
import { Tally } from '../audio/tuner-views.tsx';

interface Result { title: string; about: string; kinds: { kind: string; sign: string; words: string }[]; offsets: number[]; delay: number; advice: string; worst: { words: string } | null }

// Onde uma nota cai no desenho: até um quarto de segundo para cada lado.
const x = (ms: number) => 170 + Math.max(-1, Math.min(1, ms / 250)) * 160;

export function TakeResult() {
  const result = useSite(() => state.result as Result | null);
  return (
    <section id="take" aria-labelledby="take-title" hidden={!result}>
      <header><h2 id="take-title">{result?.title}</h2><button id="take-close" title="Fechar (Esc)" onClick={() => { state.result = null; }}>Fechar</button></header>
      <p id="take-about">{result?.about}</p>
      <ul id="take-kinds" aria-label="Como saiu cada nota"><Tally list={result?.kinds ?? []} /></ul>
      <figure id="take-spread" hidden={!result?.offsets.length}>
        <svg viewBox="0 0 340 58" aria-hidden="true">
          <rect className="zone" x={x(-90)} width={x(90) - x(-90)} height="58" /><path className="middle" d="M170 0V58" />
          {result?.offsets.map((ms, k) => <circle key={k} cx={x(ms).toFixed(1)} cy={12 + ((k * 13) % 35)} r="4" />)}
        </svg>
        <figcaption><span>Adiantada</span><span>No tempo</span><span>Atrasada</span></figcaption>
      </figure>
      <p id="take-advice">{result?.advice}</p>
      <button id="take-delay" hidden={!result?.delay} onClick={discountDelay}>{result?.delay ? `Descontar ${Math.abs(result.delay)} ms daqui para a frente` : ''}</button>
      <div className="pair">
        <button id="take-train" title="Repete só este trecho, mais devagar" hidden={!result?.worst} onClick={trainWorst}>{result?.worst?.words}</button>
        <button id="take-again" className="primary" onClick={() => void performAgain()}>Tocar de novo</button>
      </div>
    </section>
  );
}
