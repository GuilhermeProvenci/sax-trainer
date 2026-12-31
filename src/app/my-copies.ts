// Partitura escrita aqui: em branco, ou cópia de outra para mexer à vontade.
import { fetchScore } from '../music/library.ts';
import { readFile } from '../music/musicxml.ts';
import { emptyBar, toData } from '../music/writing.ts';
import { places } from '../core/places.ts';
import { Adder } from '../score/add-score.ts';
import { compose, newPart } from '../score/sheet-parts.ts';
import { openDesk, toDesk } from './desk.ts';
import { voicesNow } from './listen.ts';
import { setMode } from './modes.ts';
import { addScore, keepScores } from './my-scores.ts';
import { LOOSE } from './original-sheet.ts';
import { say, song } from './screen.ts';
import { state } from './state.ts';
import { mine, prefs, setPref } from './storage.ts';

function makeScore({ title: label, by, data, instrument = 'alto', extra, mixes }: { title: string; by: string; data: any; instrument?: string; extra?: any[]; mixes?: any[] }, news?: string) {
  // draft: só na tela Partitura, até a pessoa escolher guardar em Músicas
  const s = { id: `minha-${Date.now()}`, kind: 'made', title: label, by, items: [], sheets: [], extra, mixes, draft: true };
  s.sheets.push({ ...newPart(s, instrument), data, edited: true });
  mine.push(compose(s));
  const kept = keepScores();
  setPref('song', s.id);
  setMode('songs');
  if (news) say(kept ? news : LOOSE);
  return s;
}

function writeNew({ title: label, instrument, key, mode: kind, meter, bpm, bars }) {
  makeScore({ title: label, by: 'escrita por você', instrument, data: { meter, bpm, mode: kind, keys: { 1: key }, meters: {}, marks: {}, dynamics: {}, doubts: [], measures: Array.from({ length: bars }, () => emptyBar(meter)) } });
  if (!state.desk) openDesk();
}

export function copyToEdit() {
  const s = song();
  const picked = prefs.band[s.id] ?? [];
  const copy = makeScore({ title: `${s.title} (minha versão)`, by: s.by, data: toData(s), extra: voicesNow().filter((v) => v.id !== s.part), mixes: s.mixes });
  setPref('band', { ...prefs.band, [copy.id]: picked });
  openDesk();
  say('Esta é uma cópia sua: a original continua na lista.');
}

export const adder = new Adder({
  onNew: writeNew,
  onCopy: copyToEdit,
  onFile: (alone) => { state.adding = null; state.fileAlone = alone; places.file.click(); },
  async onPick(item, still) {
    const { data, file } = await fetchScore(item);
    if (!still()) return;
    const by = `${item.by}, ${item.shelf}`;
    if (data) makeScore({ title: item.title, by, data, instrument: 'do' }, 'Já está escrita para o sax alto. Mude o que quiser.');
    else { addScore(`minha-${Date.now()}`, await readFile(file), item.title, undefined, { alone: item.alone, by, title: item.title }); toDesk(); }
  },
});
