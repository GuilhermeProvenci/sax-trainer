// Partitura original.
import { siteUrl } from '../core/assets.ts';
import { $ } from '../core/dom.ts';
import { ALTO_TRANSPOSITION } from '../core/notes.ts';
import { arrange, ensemble, forAlto, timeline } from '../music/arrangement.ts';
import { noteFor } from '../music/practice.ts';
import { SONGS } from '../music/songs.ts';
import { closeSheet, openSheet, readSong } from '../score/sheet-file.ts';
import { adopt, compose, pagesKey, partOf, voicesOf } from '../score/sheet-parts.ts';
import { pitchOf } from '../score/sheet-reader.ts';
import { offerSigns, pickOnScore, presentNote } from './explore.ts';
import { bandLabels } from './listen.ts';
import { quit, renderSongs, setMode } from './modes.ts';
import { keepScores, rewritten } from './my-scores.ts';
import { score, sheet } from './parts.ts';
import { barStatus, base, isSheet, name, playable, plural, say, song, title } from './screen.ts';
import { state } from './state.ts';
import { local, mine, prefs, setPref } from './storage.ts';
import { respell } from './write-notes.ts';

const ORIGIN = { note: '', bar: 'O acidente vem de antes, no mesmo compasso.', key: 'Vem da armadura.' };

export function pickOnSheet(found) {
  if (playable()) {
    const near = (p) => p && p.page === found.page && Math.hypot(p.x - found.x, p.y - found.y) < found.space * 1.1;
    const same = song().items.flatMap((item, i) => (near(item.place) ? [i] : []));
    // nota de trecho repetido: a passagem mais perto de onde se está
    const i = same.sort((a, b) => Math.abs(a - score.current) - Math.abs(b - score.current))[0];
    if (i != null) { pickOnScore(i); return; }
    // na página de outro instrumento, o que está impresso não é o que o alto toca
    if (song().shift % 12 !== ALTO_TRANSPOSITION) return;
  }
  offerSigns(found.accidental);
  const pitch = pitchOf(found);
  const next = noteFor(pitch);
  if (!next) {
    quit();
    title(name(pitch));
    say(`${name(pitch)} nesta altura fica fora da extensão do sax.`);
    return;
  }
  presentNote(next, undefined, pitch);
  say(found.source === 'key' && found.accidental === '♮' ? '' : ORIGIN[found.source] ?? '');
}

const FOLDER = siteUrl('../minhas-partituras/');
const loadFiles = (files) => Promise.all(files.map(async (name) => {
  const response = await fetch(new URL(name, FOLDER).href);
  if (!response.ok) throw new Error(`Não achei ${name} na pasta minhas-partituras.`);
  return response.blob();
}));

// Páginas que a pessoa já deixou na pasta dela: entram na lista, sem abrir nada sozinhas.
export async function findLocal() {
  const response = await fetch(new URL('lista.json', FOLDER).href).catch(() => null);
  if (!response?.ok) return;
  const list = await response.json().catch(() => []);
  const read = async ({ parts, ...s }) => {
    // uma parte só, ou a banda: cada uma com suas páginas e notas
    const rows = await Promise.all((parts ?? [{ ...s, id: 'unica', name: s.title }]).map(async (p) => {
      const data = p.notes && await fetch(new URL(p.notes, FOLDER).href).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const row = { shift: ALTO_TRANSPOSITION, sound: 'sax', group: 'Outros', ...p };
      if (!data) return row;
      if (p.band) return { ...row, notes: ensemble(data, row.shift), tuning: data.tuning, made: !!data.made };
      const read = arrange(data);
      // compassos só de cifra: a página fica como é, mas na banda o instrumento toca algo
      const played = data.fill ? arrange({ ...data, measures: data.measures.map((bar, i) => data.fill[i + 1] ?? bar) }) : read;
      return { ...row, read, notes: timeline(played.items, row.shift), made: !!data.fill };
    }));
    const voices = rows.filter((r) => Array.isArray(r.notes)).map(({ id, name, group, sound, pan, notes, made, level, tuning }) => ({ id, name, group, sound, pan, notes, made, level, tuning }));
    const sheets = rows.filter((r) => !r.band);      // guitarra, piano e bateria só acompanham
    // a parte escolhida, escrita para o sax alto
    const choose = (id) => {
      const row = sheets.find((r) => r.id === id) ?? sheets.find((r) => r.first) ?? sheets[0];
      // um nível não toca por cima do outro; quem lê a segunda voz ouve a melodia do nível que abre
      const melody = row.level ? row : sheets.find((r) => r.level && r.first);
      const heard = voices.filter((v) => !v.level || v.id === melody?.id).map((v) => (v.level && v.id !== row.id ? { ...v, name: 'Melodia' } : v));
      const staves = sheets.filter((r) => r.read && (!r.level || r === melody)).map((r) => ({ id: r.id, name: r.level && r !== row ? 'Melodia' : r.name, shift: r.shift, group: r.group, read: r.read }));
      return {
        by: s.by ?? 'partitura sua', items: [], ...(row.read && forAlto(row.read, row.shift)), id: s.id, title: s.title,
        kind: row.files ? 'sheet' : 'score',      // sem página escaneada, vale a pauta do site
        files: row.files, pages: row.files?.length ?? 0, sheet: `${s.id}:${row.id}`, shift: row.shift, part: row.id, parts: sheets.map(({ id: key, name: label }) => ({ id: key, name: label })),
        voices: heard.length > 1 ? heard : [], levels: !!row.level, mixes: s.mixes, staves, choose,
      };
    };
    return choose(prefs.parts[s.id]);
  };
  // uma música com defeito fica de fora sozinha, sem esconder as outras
  const done = await Promise.allSettled(list.map(read));
  for (const [i, r] of done.entries()) if (r.status === 'rejected') console.warn(`Partitura ${list[i].id}:`, r.reason);
  local.push(...done.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])));
  if (!local.length) return;
  // antes o site abria sozinho na primeira da pasta e a deixava escolhida: desfaz, uma vez só
  if (prefs.seen) {
    if (prefs.song === prefs.seen.split(':')[0]) setPref('song', SONGS[0].id);
    setPref('seen', undefined);
  }
  renderSongs();
  state.drumDesk?.refresh();
  state.guitarDesk?.refresh();
  if (state.mode === 'songs') setMode('songs');
}

// PDF aberto pela pessoa: além da página, as notas dela, lidas aqui mesmo.
const READER = 3;             // sobe quando o leitor melhora: as guardadas são lidas de novo
export const LOOSE = 'Não coube no navegador: vai sumir ao fechar a página.';
const learning = new Set();
export async function learn(s) {
  if (!s.sheets || !mine.includes(s)) return;
  for (const part of [partOf(s), ...s.sheets.filter((p) => p !== partOf(s))]) {
    const key = pagesKey(s, part);
    if (part.reader === READER || part.edited || learning.has(key)) continue;
    learning.add(key);
    let data = null;
    try { data = await readSong(key); } catch (error) { console.info('Leitura das notas:', error); continue; } finally { learning.delete(key); }
    if (!mine.includes(s) || !s.sheets.includes(part)) { closeSheet(key); continue; }     // removida enquanto lia
    part.reader = READER;
    if (data) { part.data = data; delete part.frozen; }
    const front = part === partOf(s);
    if (front) compose(s); else { s.voices = voicesOf(s); closeSheet(key); }
    const kept = !s.loose && keepScores();
    renderSongs();
    if (state.mode !== 'songs' || base() !== s) continue;
    if (data && front) setMode('songs'); else bandLabels();
    const news = data ? (front ? aboutReading(s) : aboutVoice(s, part)) : `Não consegui ler as notas ${s.sheets.length > 1 ? `da parte “${part.name}”` : 'desta partitura'} para tocar.${front ? ' Dê um duplo clique numa nota da página para ver no sax.' : ''}`;
    say(`${news}${kept ? '' : ` ${LOOSE}`}`);
  }
}

// Outra parte do mesmo PDF ficou pronta: diz se ela anda junto com a da tela.
function aboutVoice(s, part) {
  const length = (id) => { const last = s.voices.find((v) => v.id === id)?.notes.at(-1); return last ? last.start + last.beats : 0; };
  const [top, bottom] = (s.meter ?? '4/4').split('/').map(Number);
  const apart = Math.round(Math.abs(length(part.id) - length(s.part)) / ((top * 4) / bottom));
  return `${part.name}: notas lidas, já toca no “Ouvir junto”.${apart > 1 && length(s.part) ? ` Ela termina ${apart} compassos ${length(part.id) > length(s.part) ? 'depois' : 'antes'} da sua: se saírem do passo, a leitura de uma delas perdeu alguma coisa.` : ''}`;
}

function aboutReading({ doubts, moved, repeats, shift, octave }) {
  return [
    `Notas lidas da página automaticamente${repeats ? ', com as repetições' : ''}.`,
    doubts.length ? `${plural(doubts.length, 'compasso não fechou', 'compassos não fecharam')} a conta e ${doubts.length > 1 ? 'estão marcados' : 'está marcado'} “conferir”.` : '',
    rewritten({ shift, octave: shift === ALTO_TRANSPOSITION ? 0 : octave, moved }),
    'Na dúvida, veja a página original.',
  ].filter(Boolean).join(' ');
}

export async function showSheet() {
  const { title: label, files, sheet: id = song().id } = song();
  const still = () => isSheet() && (song().sheet ?? song().id) === id;
  sheet.message('Lendo a partitura…');
  try {
    const pages = await openSheet(id, files && await loadFiles(files));
    if (!still()) return;
    sheet.render(pages, { expanded: state.expanded, title: label });
    sheet.follow(song().items[score.current]?.place);
  } catch (error) { if (still()) sheet.message(error.message); }
}

// Pausa comprida: diz quanto falta, para não parecer que parou.
export function sayRest(items, i) {
  let beats = 0;
  for (let k = i; items[k] && !items[k].pitch; k++) beats += items[k].beats;
  const [top, bottom] = (song().meter ?? '4/4').split('/').map(Number);
  const bars = Math.round(beats / ((top * 4) / bottom));
  if (state.mode === 'songs' && bars > 1) { say(`Pausa de ${bars} compassos.`); barStatus(); }
}

export function setupOriginalSheet() {
  $('bar-sign').addEventListener('click', (event) => {
    const { sign } = (event.target as HTMLElement).dataset;
    if (!sign) return;
    if (playable() && song().auto && song() === base() && song().items[score.current]?.pitch) { respell(score.current, sign); return; }
    if (!sheet.pick) return;
    sheet.pick = { ...sheet.pick, accidental: sign, source: 'chosen' };
    pickOnSheet(sheet.pick);
  });
  for (const s of mine) {
    if (s.kind === 'sheet') compose(adopt(s, READER));
    else if (s.kind === 'made') compose(s);
  }
}
