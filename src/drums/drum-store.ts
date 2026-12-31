// O que a tela da Bateria mostra. Quem toca e escreve (drum-desk.ts) escreve aqui; as telas só leem.
import { create } from 'zustand';
import type { ShelfGroup } from '../ui/shelf.tsx';

export interface DrumPage {                      // a folha aberta
  title: string;
  by: string;
  mine: { meter: string; song: string } | null;  // null: só para tocar
}
export interface DrumScreenState {
  groups: ShelfGroup[];
  chosen: string;
  page: DrumPage | null;
  songs: { id: string; name: string }[];         // com que música ela pode tocar
  systems: string[];                             // cada linha da pauta, já em SVG
  silent: boolean;                               // folha em branco: não há o que filmar
  tempo: number;
  playing: 'all' | 'bar' | null;
  wide: boolean;                                 // a partitura no lugar da cena
  hint: string;
  say: string;                                   // aviso por cima da cena
  band: { picked: number; total: number } | null;
  figure: number;
  force: string;
  pen: string | null;                            // a peça que se escreve
  pads: string[];                                // as peças que o kit em cena tem
  canPaste: boolean;
  canUndo: boolean;
  canRedo: boolean;
}

export const useDrums = create<DrumScreenState>(() => ({
  groups: [], chosen: '', page: null, songs: [], systems: [], silent: false, tempo: 100, playing: null, wide: false, hint: '', say: '', band: null,
  figure: 0.5, force: 'normal', pen: null, pads: [], canPaste: false, canUndo: false, canRedo: false,
}));

// O que a tela pede a quem toca. Vazio até alguém abrir a bateria.
export interface DrumActions {
  choose(id: string): void;
  fresh(): void;                                 // escrever do zero
  copy(): void;
  remove(): void;
  rename(title: string): void;
  meter(meter: string): void;
  link(song: string): void;
  undo(): void;
  redo(): void;
  bar(what: 'copy' | 'paste' | 'again' | 'add' | 'clear' | 'cut'): void;
  expand(): void;
  toggle(): void;                                // tocar ou parar
  loop(): void;                                  // ouvir o compasso
  tempo(bpm: number): void;
  tempoSet(): void;
  figure(id: number): void;
  force(id: string): void;
  press(piece: string): void;
  touch(event: PointerEvent | MouseEvent): void; // clique na pauta
  hover(event: PointerEvent | null): void;
}
// sheet e score: a folha e a pauta dentro dela. O marcador anda muitas vezes por segundo, direto no desenho.
export const drums: { act: Partial<DrumActions>; sheet: HTMLElement | null; score: HTMLElement | null } = { act: {}, sheet: null, score: null };
