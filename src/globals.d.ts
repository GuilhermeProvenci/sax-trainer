// O que o site pendura em window: nomes antigos do Safari e as portas de teste.
interface Window {
  webkitAudioContext: typeof AudioContext;
  webkitOfflineAudioContext: typeof OfflineAudioContext;
  __sax: any;
  __drums: any;
  __guitar: any;
  __guitarDesk: any;
  __mapper: any;
}
// O navegador escreve o número sozinho: setAttribute('x', 12).
interface Element {
  setAttribute(name: string, value: string | number): void;
}
