// Ver em grupo.
import { ALTO_TRANSPOSITION } from '../core/notes.ts';
import { arrange, forAlto, rekey } from '../music/arrangement.ts';
import { parseMusicXML } from '../music/musicxml.ts';
import { bandChanged, voicesNow } from './listen.ts';
import { redraw } from './modes.ts';
import { base, isSheet, playable } from './screen.ts';
import { state } from './state.ts';
import { opened, prefs, setPref } from './storage.ts';

// As outras partes que têm pauta: [{ id, name, group, shift, read }], read como o músico dela lê.
const drawn = new Map();
function stavesOf(s) {
  if (s.staves) return s.staves;
  if (s.sheets) return s.sheets.filter((p) => p.data).map((p) => ({ id: p.id, name: p.name, group: p.group, shift: p.shift, get read() { return arrange(p.data); } }));
  const xml = opened.get(s.id);
  if (!xml || !(s.parts?.length > 1)) return [];
  if (!drawn.has(xml)) drawn.set(xml, s.parts.map(({ id, name: label }) => { const read = parseMusicXML(xml, id, s.alone); return { id, name: label, group: '', shift: ALTO_TRANSPOSITION, read }; }));
  return drawn.get(xml);
}
const matesOf = (s) => {
  const mine = stavesOf(s).find((p) => p.id === s.part);
  // primeiro quem é do mesmo naipe
  return stavesOf(s).filter((p) => p.id !== s.part).sort((a, b) => Number(b.group === mine?.group) - Number(a.group === mine?.group));
};
const MOST = 5;               // pautas além da principal que ainda se leem
const groupIds = () => {
  const ids = prefs.group[base().id] ?? [];
  const all = matesOf(base());
  const chosen = all.filter((p) => ids.includes(p.id));
  // passou a ler a parte de um deles: o lugar fica com outro, e o grupo não diminui
  if (ids.includes(base().part)) chosen.push(...all.filter((p) => !ids.includes(p.id)).slice(0, 1));
  return chosen.slice(0, MOST);
};
export function groupStaves() {
  const semitones = prefs.tones[base().id] ?? 0;
  return groupIds().map((p) => {
    const { items, key, changes } = prefs.groupAlto ? rekey(forAlto(p.read, p.shift), semitones) : rekey(p.read, semitones);
    return { label: p.name, items, key, changes };
  });
}

const SIZES = ['Só a minha', 'Dueto', 'Trio', 'Quarteto', 'Quinteto', 'Sexteto'];
export const canGroup = () => state.mode === 'songs' && playable() && !isSheet() && !state.editing && matesOf(base()).length > 0;
// O que a janela e o botão mostram; null: esta música não tem com quem.
export function grouped() {
  if (!canGroup()) return null;
  const all = matesOf(base()), now = groupIds(), ids = new Set(now.map((p) => p.id));
  return {
    size: now.length,
    name: now.length ? `${SIZES[now.length]} na tela` : 'Ver em grupo',
    sizes: SIZES.slice(0, Math.min(all.length, MOST) + 1).map((label, id) => ({ id, label })),
    list: all.map((p) => ({ id: p.id, label: p.name, on: ids.has(p.id), disabled: now.length >= MOST && !ids.has(p.id) })),
  };
}
export const setGroupSize = (n: number) => setGroup(matesOf(base()).slice(0, n).map((p) => p.id));
export function putInGroup(id: string, on: boolean) { const now = groupIds().map((x) => x.id); setGroup(on ? [...now, id] : now.filter((x) => x !== id)); }
function setGroup(ids) {
  setPref('group', { ...prefs.group, [base().id]: ids });
  if (prefs.groupHear) hearGroup();
  redraw();
}
function hearGroup() {
  const ids = groupIds().map((p) => p.id);
  setPref('band', { ...prefs.band, [base().id]: voicesNow().filter((v) => ids.includes(v.id)).map((v) => v.id) });
  bandChanged();
}
// Mudou a música ou a tela: a janela fecha se já não há grupo para ver.
export function checkGroup() { if (state.grouping && !canGroup()) state.grouping = null; }
export function setGroupAlto(on: boolean) { setPref('groupAlto', on); redraw(); }
export function setGroupHear(on: boolean) { setPref('groupHear', on); if (on) hearGroup(); }
