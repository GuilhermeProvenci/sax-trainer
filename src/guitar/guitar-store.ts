// O que a tela da Guitarra mostra. Quem toca e desenha a mão (guitar-desk.ts) escreve aqui; as telas só leem.
import { create } from 'zustand';
import type { ShelfGroup } from '../ui/shelf.tsx';

export interface GuitarPart { id: string; name: string }
export interface GuitarPage {                    // a folha aberta
  id: string;
  title: string;
  by: string;
  chords: boolean;
  systems: string[];                             // cada linha da pauta, já em SVG
}
export interface ChordPage {
  root: number;
  kind: string;
  shape: number;
  name: string;
  about: string;
  notes: string;
  roots: { id: number; label: string }[];
  kinds: { id: string; label: string; hint: string }[];
  shapes: { drawing: string; label: string }[];
}
export interface GuitarScreenState {
  groups: ShelfGroup[];
  chosen: string | null;                         // a linha da estante: 'acordes', 'song:<música>' ou 'tune:<música>'
  parts: GuitarPart[];                           // as guitarras da música aberta
  part: string | null;                           // a que está na tela
  page: GuitarPage | null;
  chord: ChordPage | null;
  tempo: number;
  playing: 'song' | 'bar' | null;
  wide: boolean;                                 // a folha inteira no lugar da cena
  hint: string;
  say: string;                                   // aviso por cima da cena
  band: { picked: number; total: number } | null;
  view: string | null;                           // de onde se vê a guitarra
}

export const useGuitar = create<GuitarScreenState>(() => ({
  groups: [], chosen: null, parts: [], part: null, page: null, chord: null, tempo: 100, playing: null, wide: false, hint: '', say: '', band: null, view: null,
}));

// O que a tela pede a quem toca. Vazio até a cena 3D chegar.
export interface GuitarActions {
  choose(id: string): void;
  switchPart(voice: string): void;
  toggle(): void;                                // tocar ou parar
  loop(): void;                                  // ouvir o compasso
  expand(): void;
  tempo(bpm: number): void;
  tempoSet(): void;
  touch(event: number): void;                    // nota clicada na folha
  strum(down: boolean): void;
  root(id: number): void;
  kind(id: string): void;
  shape(i: number): void;
  view(id: string): void;
  band(button: HTMLElement): void;
}
export const guitar: { act: Partial<GuitarActions>; sheet: SheetHandle | null } = { act: {}, sheet: null };
export interface SheetHandle {
  // acende a nota (o número dela) ou o lugar da pausa em que se está e, com follow, rola até ali
  mark(spot: number | { x?: number; row?: number }, follow?: boolean): void;
  top(): void;
}
