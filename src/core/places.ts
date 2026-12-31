// Os lugares da página que não são desenhados pelo React: as cenas 3D, a pauta e o diagrama entram neles.
export interface Places {
  app: HTMLElement;
  viewport: HTMLElement;
  chart: HTMLElement;
  score: HTMLElement;
  file: HTMLInputElement;        // o seletor de arquivo de partitura
  picker: HTMLElement;           // nos Ajustes: as ferramentas de montar o sax
  mapper: HTMLElement;
  mechanism: HTMLElement;
  demo: HTMLButtonElement;
}
export const places = {} as Places;
const keep = <K extends keyof Places>(name: K) => (el: Places[K] | null) => { if (el) places[name] = el; };
export const placed = { app: keep('app'), viewport: keep('viewport'), chart: keep('chart'), score: keep('score'), file: keep('file'), picker: keep('picker'), mapper: keep('mapper'), mechanism: keep('mechanism'), demo: keep('demo') };
