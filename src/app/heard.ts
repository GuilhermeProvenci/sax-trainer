// Quem soa em cada música. A escolha é uma só para Músicas, Bateria e Guitarra: trocar de tela não muda o que se ouve.
// prefs.band[música]: os ids de quem soa além do sax. Sem nada escolhido (null), cada tela decide.
import { prefs, setPref } from './storage.ts';

// antes a Bateria e a Guitarra guardavam cada uma a sua: vale o que já estava lá, até a pessoa mexer de novo
export const chosenIds = (id: string): string[] | null => prefs.band[id] ?? prefs.guitarBand?.[id] ?? prefs.drumBand?.[id] ?? null;
export const setHeard = (id: string, ids: Iterable<string>) => setPref('band', { ...prefs.band, [id]: [...new Set(ids)] });

// o sax, que é a versão escolhida da música, soa ou não
export const saxOn = (id: string): boolean => (prefs.muted?.[id] == null ? prefs.own : !prefs.muted[id]);
export const muteSax = (id: string, muted: boolean) => { if (saxOn(id) === muted) setPref('muted', { ...prefs.muted, [id]: muted }); };
export function ownSax(id: string, on: boolean) {
  const { [id]: _, ...rest } = prefs.muted ?? {};
  setPref('muted', rest);
  setPref('own', on);
}
export const isSax = (s, id: string) => id === s.part || id === 'melodia';

// Dos que podem acompanhar o instrumento da tela, os que soam.
export function heardOf(s, voices): string[] {
  const ids = chosenIds(s.id), levels = (s.parts ?? []).filter((p) => p.level).map((p) => p.id);
  return voices.filter((v) => (isSax(s, v.id) ? saxOn(s.id) : !ids || ids.includes(v.id) || (v.level && levels.some((id) => ids.includes(id))))).map((v) => v.id);
}
