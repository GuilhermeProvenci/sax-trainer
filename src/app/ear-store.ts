// O que chega do microfone muda dezenas de vezes por segundo: fica à parte do estado do site,
// para só o mostrador e a barra de volume se redesenharem.
import { create } from 'zustand';

export const useEar = create(() => ({
  idle: false,                       // ninguém tocando
  good: false,                       // afinada
  left: null as number | null,       // onde a bolinha está no trilho, em %
  text: 'Toque uma nota no sax',
  hold: 0,                           // medindo: quanto já segurou, de 0 a 1
  level: 0,                          // volume que chega, em %
  low: false,
  clipped: false,
  about: '',
  microphones: [] as { id: string; name: string }[],
}));
