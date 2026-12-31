// Endereço de um arquivo de assets/, a partir da página. Fora do navegador (testes), a partir do repositório.
const here = import.meta.url;
export const siteUrl = (path: string): string => new URL(path, globalThis.document?.baseURI ?? new URL('../../', here)).href;
export const assetUrl = (path: string): string => siteUrl(`assets/${path}`);
