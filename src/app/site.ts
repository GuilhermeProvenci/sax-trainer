// A ponte entre o estado do site e as telas em React.
// A lógica muda `state` e `prefs`; cada tela diz o que lê com useSite e só se redesenha quando isso muda.
import { useRef, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import type { StoreApi } from 'zustand';

let version = 0, waiting = false;
const listeners = new Set<() => void>();
const tell = () => { waiting = false; for (const listener of [...listeners]) listener(); };

// Algo mudou por dentro (uma partitura da lista, o exercício em andamento): as telas conferem de novo.
// Várias mudanças seguidas viram uma conferência só.
export function refresh(): void {
  version++;
  if (waiting) return;
  waiting = true;
  queueMicrotask(() => { if (waiting) tell(); });
}
// A tela fica em dia agora: para quem vai medir ou rolar algo logo em seguida.
export function settle(): void {
  flushSync(() => { if (waiting) tell(); });
}

// Ler e escrever numa loja como num objeto comum: state.mode = 'songs' já avisa as telas.
export function open<T extends object>(store: StoreApi<T>): T {
  store.subscribe(refresh);
  return new Proxy({} as T, {
    get: (_, key) => store.getState()[key as keyof T],
    set: (_, key, value) => { if (!Object.is(store.getState()[key as keyof T], value)) store.setState({ [key]: value } as Partial<T>); return true; },
    has: (_, key) => key in store.getState(),
  });
}

const plain = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && (Array.isArray(x) || Object.getPrototypeOf(x) === Object.prototype);
function same(a: unknown, b: unknown, depth = 0): boolean {
  if (Object.is(a, b)) return true;
  if (depth > 4 || !plain(a) || !plain(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => k in b && same(a[k], b[k], depth + 1));
}

// O que a tela mostra, calculado do estado de agora. `look` só pode depender do estado, não das props.
export function useSite<T>(look: () => T): T {
  const last = useRef<{ version: number; value: T } | null>(null);
  const read = () => {
    const now = last.current;
    if (now?.version === version) return now.value;
    const value = look();
    last.current = { version, value: now && same(now.value, value) ? now.value : value };
    return last.current.value;
  };
  return useSyncExternalStore(subscribe, read);
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
