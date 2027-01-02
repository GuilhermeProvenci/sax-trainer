// Guardado no navegador.
import { create } from 'zustand';
import { open } from './site.ts';

export function load(name: string, fallback) {
  try { return { ...fallback, ...JSON.parse(localStorage.getItem(name) ?? '{}') }; } catch { return { ...fallback }; }
}
export function save(name: string, value) { try { localStorage.setItem(name, JSON.stringify(value)); } catch { /* modo privado */ } }

export const usePrefs = create<Record<string, any>>(() => load('sax-trainer.settings.v1', {
  names: 'solfege', pitch: 'alto', instrument: 'recorded', volume: 70, latch: false, hands: 'on', labels: true, tempo: 100, guide: true, hideNames: false, level: 'first', song: 'ode', original: false, guitarPedals: null,
  parts: {}, tones: {}, band: {}, own: true, group: {}, groupAlto: false, groupHear: true, flavor: 'natural', mix: {}, vibrato: 'natural', bright: 0, air: 0, keys: 0, echo: 100, scoreNames: true, scoreSize: 'normal', depth: 1, countIn: false, bandVolume: 70, metronome: false, faster: false, video: {}, mechanismSound: true, room: 'palco', mic: '', a4: 440, inTime: false, micDelay: 0,
}));
export const prefs = open(usePrefs);
export function setPref(key: string, value) { prefs[key] = value; save('sax-trainer.settings.v1', usePrefs.getState()); }
// o ambiente padrão era a sala e ficou guardado sem ninguém escolher: passa para o palco, uma vez
if (!prefs.onStage) { if (prefs.room === 'sala') prefs.room = 'palco'; setPref('onStage', true); }
// sopro e ruído das chaves chegaram ligados sem ninguém pedir: desliga, uma vez
if (!prefs.quiet) { prefs.air = prefs.keys = 0; setPref('quiet', true); }
export const bests = load('sax-trainer.takes.v1', {});   // música -> { percent, speed } da melhor vez
// quem mexe nestas listas chama refresh() depois, para as telas verem
export const mine = load('sax-trainer.scores.v1', { list: [] }).list; // partituras abertas pela pessoa
export const local = [];             // partituras da pasta minhas-partituras, ao lado do site (não faz parte dele)
export const opened = new Map();     // id -> MusicXML inteiro, só enquanto a página está aberta
