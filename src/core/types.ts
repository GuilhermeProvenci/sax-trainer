// Tipos que várias pastas usam.

export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number];

// O que muda num compasso no meio da música: a armadura (quintas) e a fórmula.
export interface Change { key?: number; meter?: string }
export type Changes = Record<number, Change>;

// Quem recebe um aviso pode ignorar o que vem nele.
export type Listener<Args extends unknown[] = any[]> = (...args: Args) => void;
