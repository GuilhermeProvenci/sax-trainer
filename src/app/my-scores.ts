// Partituras da pessoa.
import { ALTO_TRANSPOSITION } from '../core/notes.ts';
import { parseMusicXML } from '../music/musicxml.ts';
import { finish as finishSong } from '../music/songs.ts';
import { loadPages, savePages } from '../score/sheet-file.ts';
import { compose } from '../score/sheet-parts.ts';
import { setCurrent } from './explore.ts';
import { bandLabels } from './listen.ts';
import { renderSongs, setMode } from './modes.ts';
import { score } from './parts.ts';
import { base, plural, say, song } from './screen.ts';
import { state } from './state.ts';
import { local, mine, opened, prefs, setPref } from './storage.ts';

export function keepScores() {
  try { localStorage.setItem('sax-trainer.scores.v1', JSON.stringify({ list: mine.filter((s) => !s.loose).map(({ voices, ...s }) => s) })); return true; } catch { return false; }
}

// O arquivo inteiro fica guardado: sem ele não há troca de parte nem vozes juntas.
export async function reopenScores() {
  const list = mine.filter((s) => s.kind !== 'sheet' && !s.sheets && s.parts?.length > 1);
  await Promise.all(list.map(async (s) => {
    try {
      const [file] = await loadPages(s.id);
      const xml = await file.text();
      const { voices } = parseMusicXML(xml, s.part, s.alone);
      opened.set(s.id, xml);
      s.voices = voices;
    } catch { /* aberta antes de o arquivo ser guardado: segue com a parte que tem */ }
  }));
  if (list.includes(base())) { renderSongs(); bandLabels(); }
}

export function addScore(id, xml, fallback, part, { alone, by, title: named }: { alone?: number; by?: string; title?: string } = {}) {
  const read = parseMusicXML(xml, part, alone);
  const next = finishSong({ ...read, id, alone, title: named ?? read.title ?? fallback, by: by ?? read.by });
  const at = mine.findIndex((s) => s.id === id);
  next.draft = at < 0 ? state.desk || undefined : mine[at].draft;
  if (at < 0) mine.push(next); else mine[at] = next;
  if (!opened.has(id)) savePages(id, [new Blob([xml])]).catch(() => {});
  opened.set(id, xml);
  const kept = keepScores();
  setPref('song', id);
  renderSongs();
  setMode('songs');
  say([
    `${next.parts.length > 1 ? `${next.parts.find((p) => p.id === next.part).name}: ` : ''}${plural(next.items.at(-1).bar + 1, 'compasso', 'compassos')}.`,
    rewritten(next),
    next.skipped ? 'Os saltos D.S., D.C. e coda não são seguidos.' : '',
    kept ? '' : 'Não coube no navegador: vai sumir ao fechar a página.',
  ].filter(Boolean).join(' '));
}

// O que mudou ao passar a parte de outro instrumento para o sax alto.
export function rewritten({ shift, octave, moved }) {
  const other = shift !== ALTO_TRANSPOSITION ? `Reescrita para o sax alto${octave ? `, ${Math.abs(octave)} ${Math.abs(octave) > 1 ? 'oitavas' : 'oitava'} ${octave > 0 ? 'acima' : 'abaixo'}` : ''}.` : '';
  return [other, moved ? `${moved} ${moved > 1 ? 'notas mudaram' : 'nota mudou'} de oitava para caber no sax.` : ''].filter(Boolean).join(' ');
}

// Troca a parte na tela sem sair do compasso em que se está.
export function choosePart(id) {
  const old = base();
  const bar = old.items[score.current]?.bar;
  if (old.choose) {
    setPref('parts', { ...prefs.parts, [old.id]: id });
    local[local.indexOf(old)] = old.choose(id);
    renderSongs();
    setMode('songs');
    if (!song().levels) say(rewritten(song()));
  } else if (old.sheets) {
    old.part = id;
    compose(old);
    keepScores();
    renderSongs();
    setMode('songs');
    say(old.auto ? rewritten(old) : 'Lendo as notas desta parte.');
  } else addScore(old.id, opened.get(old.id), old.title, id, { alone: old.alone, by: old.by, title: old.title });
  const i = bar == null ? -1 : song().items.findIndex((item) => item.bar >= bar && item.pitch && !item.tied);
  if (i >= 0) setCurrent(i);
}
