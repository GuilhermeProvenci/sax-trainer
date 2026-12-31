// Partituras da pessoa.
import { ALTO_TRANSPOSITION } from '../core/notes.ts';
import { parseMusicXML } from '../music/musicxml.ts';
import { finish as finishSong } from '../music/songs.ts';
import { loadPages, savePages } from '../score/sheet-file.ts';
import { compose } from '../score/sheet-parts.ts';
import { setCurrent } from './explore.ts';
import { muteSax } from './heard.ts';
import { flowing, setMode } from './modes.ts';
import { score } from './parts.ts';
import { base, plural, say, song, songOf } from './screen.ts';
import { refresh } from './site.ts';
import { state } from './state.ts';
import { local, mine, opened, prefs, setPref } from './storage.ts';

export function keepScores() {
  refresh();                 // quem guarda acabou de mudar alguma coisa nelas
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
  refresh();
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

// Guarda a outra parte da música: as da pasta trazem todas prontas; as da pessoa se remontam.
function turnTo(s, id) {
  if (s.choose) {
    setPref('parts', { ...prefs.parts, [s.id]: id });
    local[local.indexOf(s)] = s.choose(id);
  } else {
    s.part = id;
    compose(s);
    keepScores();
  }
}
// Na Bateria e na Guitarra: outra versão do sax, com a música andando ou não.
export function chooseVersion(id: string) {
  turnTo(songOf(state.deskSong), id);
  muteSax(state.deskSong, false);          // quem escolhe uma versão quer ouvi-la
  refresh();
  (state.mode === 'drums' ? state.drumDesk : state.guitarDesk).versionChanged();
}
// Troca a parte na tela sem sair do compasso em que se está. Ouvindo, a música não para.
export function choosePart(id) {
  const old = base(), on = state.loop?.song === old.id ? null : flowing();
  const bar = old.items[score.current]?.bar;
  if (old.choose) {
    turnTo(old, id);
    setMode('songs', { on });
    if (!song().levels) say(rewritten(song()));
  } else if (old.sheets) {
    turnTo(old, id);
    setMode('songs', { on });
    say(old.auto ? rewritten(old) : 'Lendo as notas desta parte.');
  } else addScore(old.id, opened.get(old.id), old.title, id, { alone: old.alone, by: old.by, title: old.title });
  if (on) return;
  const i = bar == null ? -1 : song().items.findIndex((item) => item.bar >= bar && item.pitch && !item.tied);
  if (i >= 0) setCurrent(i);
}
