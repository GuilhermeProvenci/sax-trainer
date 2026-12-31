// Peças da página.
import { noteOff, setInstrument } from '../audio/audio.ts';
import { BandPanel } from '../audio/band-panel.ts';
import { setMix } from '../audio/band.ts';
import { $ } from '../core/dom.ts';
import { FingeringChart } from '../sax/fingering-chart.ts';
import { MechanismPanel } from '../sax/mechanism-panel.ts';
import { PIECES, mechanismOf } from '../sax/mechanisms.ts';
import { createStage } from '../sax/stage.ts';
import { Score } from '../score/score.ts';
import { SheetView } from '../score/sheet-view.ts';
import { drumPart } from './band-controls.ts';
import { pickOnScore } from './explore.ts';
import { LETTERS } from './keyboard.ts';
import { toggleKey } from './keys.ts';
import { bandChanged } from './listen.ts';
import { closeMechanism, openMechanism, showWorking } from './mechanisms-mode.ts';
import { quit } from './modes.ts';
import { pickOnSheet } from './original-sheet.ts';
import { song } from './screen.ts';
import { state } from './state.ts';
import { prefs, setPref } from './storage.ts';

export const app = $('app');
export const stage = createStage({
  viewport: $('viewport'),
  onLoading: (bytes) => {
    // o som gravado só começa a baixar depois do sax, para não atrasar a tela
    if (bytes == null) { $('loading').remove(); setInstrument(prefs.instrument); }
    else $('loading').textContent = `Carregando o sax: ${(bytes / 1e6).toFixed(1).replace('.', ',')} MB`;
  },
  onError: (text) => { $('loading').textContent = text; },
  onHands: (text) => { $('hands-state').textContent = text; },
  onPart: (id) => { const found = mechanismOf(id); if (found && found !== mechanisms.current) openMechanism(found); },
  nameOf: (id) => PIECES[id]?.name ?? mechanismOf(id)?.name,
});
export const chart = new FingeringChart($('chart'), { letters: LETTERS, onToggle: toggleKey });
export const score = new Score($('score'), pickOnScore);
export const sheet = new SheetView($('score'), pickOnSheet);
export const panel = new BandPanel($('band'), {
  // na Bateria o quadro é o da música que está na mesa de lá
  onPick: (ids) => {
    if (state.mode === 'guitar') { setPref('guitarBand', { ...prefs.guitarBand, [state.guitarDesk.band().song]: ids }); state.guitarDesk.bandChanged(); return; }
    if (state.mode === 'drums') { setPref('drumBand', { ...prefs.drumBand, [state.drumDesk.band().song]: ids }); state.drumDesk.bandChanged(); return; }
    setPref('band', { ...prefs.band, [song().id]: ids });
    bandChanged();
  },
  onOwn: (on) => { if (state.mode === 'guitar') { setPref('guitarOwn', on); state.guitarDesk.bandChanged(); return; } if (state.mode === 'drums') { setPref('drumOwn', on); drumPart(); return; } setPref('own', on); bandChanged(); },
  onMix: (id, times) => { const s = state.mode === 'guitar' ? state.guitarDesk.band().song : state.mode === 'drums' ? state.drumDesk.band().song : song().id; setPref('mix', { ...prefs.mix, [s]: { ...prefs.mix[s], [id]: times } }); setMix(prefs.mix[s]); drumPart(); },
});

export const mechanisms = new MechanismPanel({
  letters: LETTERS,
  sound: prefs.mechanismSound,
  onPick: openMechanism,
  onSpread: (value) => { closeMechanism(); stage.parts.spread(value); },
  onApart: () => { quit(); stage.parts.focus(mechanisms.current, true); mechanisms.phase('apart'); },
  onWork: () => showWorking(mechanisms.current),
  onSound: (on) => { setPref('mechanismSound', on); if (!on) noteOff(); },
  onKind: (kind) => stage.parts.glow(kind),
  onClose: closeMechanism,
});
