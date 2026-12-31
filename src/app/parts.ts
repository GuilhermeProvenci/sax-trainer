// Peças da página que não são do React: o sax em 3D, o diagrama e a pauta. Entram na página já desenhada.
import { setInstrument } from '../audio/audio.ts';
import { places } from '../core/places.ts';
import { FingeringChart } from '../sax/fingering-chart.ts';
import { PIECES, mechanismOf } from '../sax/mechanisms.ts';
import { createStage } from '../sax/stage.ts';
import { Score } from '../score/score.ts';
import { SheetView } from '../score/sheet-view.ts';
import { pickOnScore } from './explore.ts';
import { LETTERS } from './keyboard.ts';
import { toggleKey } from './keys.ts';
import { openMechanism } from './mechanisms-mode.ts';
import { pickOnSheet } from './original-sheet.ts';
import { state } from './state.ts';
import { prefs } from './storage.ts';

export let stage: ReturnType<typeof createStage>;
export let chart: FingeringChart;
export let score: Score;
export let sheet: SheetView;

export function setupParts() {
  stage = createStage({
    viewport: places.viewport,
    onLoading: (bytes) => {
      // o som gravado só começa a baixar depois do sax, para não atrasar a tela
      if (bytes == null) { state.loading = null; setInstrument(prefs.instrument); }
      else state.loading = `Carregando o sax: ${(bytes / 1e6).toFixed(1).replace('.', ',')} MB`;
    },
    onError: (text) => { state.loading = text; },
    onHands: (text) => { state.handsText = text; },
    onPart: (id) => { const found = mechanismOf(id); if (found && found !== state.piece?.m) openMechanism(found); },
    nameOf: (id) => PIECES[id]?.name ?? mechanismOf(id)?.name,
  });
  chart = new FingeringChart(places.chart, { letters: LETTERS, onToggle: toggleKey });
  score = new Score(places.score, pickOnScore);
  sheet = new SheetView(places.score, pickOnSheet);
}
