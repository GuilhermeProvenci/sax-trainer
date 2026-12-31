// Ver em grupo.
import { $ } from '../core/dom.ts';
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
  if (s.sheets) return s.sheets.filter((p) => p.data).map((p) => ({ id: p.id, name: p.name, group: p.group, shift: p.shift, read: arrange(p.data) }));
  const xml = opened.get(s.id);
  if (!xml || !(s.parts?.length > 1)) return [];
  if (!drawn.has(xml)) drawn.set(xml, s.parts.map(({ id, name: label }) => { const read = parseMusicXML(xml, id, s.alone); return { id, name: label, group: '', shift: ALTO_TRANSPOSITION, read }; }));
  return drawn.get(xml);
}
const matesOf = (s) => {
  const mine = stavesOf(s).find((p) => p.id === s.part);
  // primeiro quem é do mesmo naipe
  return stavesOf(s).filter((p) => p.id !== s.part).sort((a, b) => (b.group === mine?.group) - (a.group === mine?.group));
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
function drawGroup() {
  const all = matesOf(base());
  const now = groupIds();
  $('group-sizes').replaceChildren(...SIZES.slice(0, Math.min(all.length, MOST) + 1).map((label, n) => {
    const button = document.createElement('button');
    button.textContent = label;
    button.setAttribute('aria-pressed', String(now.length === n));
    button.addEventListener('click', () => setGroup(all.slice(0, n).map((p) => p.id)));
    return button;
  }));
  $('group-list').replaceChildren(...all.map((p) => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    label.className = 'check';
    Object.assign(input, { type: 'checkbox', checked: now.includes(p), disabled: now.length >= MOST && !now.includes(p) });
    input.addEventListener('change', () => setGroup(input.checked ? [...now.map((x) => x.id), p.id] : now.filter((x) => x !== p).map((x) => x.id)));
    label.append(input, p.name);
    return label;
  }));
  $('group-alto').checked = prefs.groupAlto;
  $('group-hear').checked = prefs.groupHear;
}
function setGroup(ids) {
  setPref('group', { ...prefs.group, [base().id]: ids });
  if (prefs.groupHear) hearGroup();
  drawGroup();
  groupLabel();
  redraw();
}
function hearGroup() {
  const ids = groupIds().map((p) => p.id);
  setPref('band', { ...prefs.band, [base().id]: voicesNow().filter((v) => ids.includes(v.id)).map((v) => v.id) });
  bandChanged();
}
export function groupLabel() {
  const show = state.mode === 'songs' && playable() && !isSheet() && !state.editing && matesOf(base()).length > 0;
  $('bar-group').hidden = !show;
  const n = show ? groupIds().length : 0;
  $('bar-group').textContent = n ? `${SIZES[n]} na tela` : 'Ver em grupo';
  $('bar-group').classList.toggle('has-band', n > 0);
  if (!show) openGroup(false);
}
export function openGroup(on) {
  $('group').hidden = !on;
  $('bar-group').setAttribute('aria-expanded', String(on));
  if (!on) return;
  drawGroup();
  const box = $('bar-group').getBoundingClientRect();
  $('group').style.left = `${Math.max(8, Math.min(box.left, window.innerWidth - $('group').offsetWidth - 8))}px`;
  $('group').style.top = `${box.bottom + 8}px`;
  $('group').querySelector('button').focus({ preventScroll: true });
}

export function setupGroupView() {
  $('bar-group').addEventListener('click', () => openGroup($('group').hidden));
  document.addEventListener('pointerdown', ({ target }) => { if (!$('group').hidden && !$('group').contains(target) && !$('bar-group').contains(target)) openGroup(false); });
  $('group-alto').addEventListener('change', ({ target }) => { setPref('groupAlto', (target as HTMLInputElement).checked); redraw(); });
  $('group-hear').addEventListener('change', ({ target }) => { setPref('groupHear', (target as HTMLInputElement).checked); if ((target as HTMLInputElement).checked) hearGroup(); });
}
