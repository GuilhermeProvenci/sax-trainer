# Como o código está organizado

TypeScript, montado pelo [Vite](https://vite.dev), com componentes em [Preact](https://preactjs.com) e o 3D em three.js.

## Comandos

| Comando | O que faz |
|---|---|
| `npm install` | instala tudo, uma vez |
| `npm run dev` (ou `node serve.mjs`) | abre em http://127.0.0.1:4173/sax-trainer/ e atualiza sozinho ao salvar |
| `npm run check` | tipos, testes e versão pronta: rode antes de commitar |
| `npm run build` | deixa o site pronto em `dist/` |
| `npm run types` | refaz `src/core/page-elements.ts` depois de criar ou tirar um `id` no `index.html` |

O endereço é sempre o mesmo de propósito: as partituras e os ajustes da pessoa ficam guardados por endereço.

## Pastas

| Pasta | O que tem |
|---|---|
| `src/app` | as telas. `main.ts` só liga cada uma, na ordem; `state.ts` é o que muda e várias telas usam; `storage.ts`, o que fica guardado |
| `src/ui` | os componentes, sem nada de sax nem de música |
| `src/core` | notas, endereços de arquivos, `$('id')` com o tipo certo de cada elemento |
| `src/music`, `src/score` | músicas, ritmo, expressão; pauta e leitura de partituras |
| `src/audio` | som, banda, afinador |
| `src/sax`, `src/hands`, `src/drums`, `src/guitar` | cada instrumento e as mãos, em 3D |
| `src/video` | gravação de vídeo |

## Componentes

Uma tela desenha um componente num lugar do `index.html`:

```ts
renderInto('guitar-kinds', Choices, { options, chosen: chord.kind, onPick: (id) => { … } });
```

Chamar de novo com dados novos muda só o que ficou diferente. O lugar passa a ser do componente: não use `replaceChildren` nem `append` nele.
No lugar do `id` também serve um elemento.

| Componente | Para |
|---|---|
| `Shelf` | listas com título, nome e detalhe: Músicas, Partitura, Bateria, Guitarra, Mecanismos |
| `Choices` | botões que ficam apertados, em geral um só: vistas, modelos, acordes, figuras, kits, vídeo. Com `on`, mais de um |
| `Range`, `Ranges` | controles deslizantes com o valor escrito |
| `Stepper` | menos, a conta e mais |
| `Checks` | caixas de marcar |
| `Keys` | botões que agem na hora |

O que só serve a uma parte fica na pasta dela, num `*-views.tsx`: kit da bateria, banda, afinador, peças do sax, busca e páginas
de partitura. Ainda são feitos à mão os cartões de acorde da guitarra, as páginas da partitura e as duas telas de calibração
(marcador de dedos e teclas). A aparência vem de `src/styles/site.css`.

## Tipos

- O projeto inteiro passa sem erros, e `npm run check` reprova o primeiro que aparecer.
- `src/ui` e todo `.tsx` seguem a regra cheia (`tsconfig.ui.json`). No resto, que veio de JavaScript, o que o TypeScript
  não consegue deduzir ainda passa como `any`: ao mexer num arquivo, dê tipo ao que tocar.
- Tipos usados em vários lugares ficam em `src/core/types.ts`.
- Os testes rodam o `.ts` direto no Node, por isso os imports levam a extensão.

## Publicar

O site precisa ser montado antes de ir ao ar. Quem faz isso é `.github/workflows/pages.yml`: todo push em `main`
publica, se `npm run check` passar. No GitHub, Settings > Pages > Source fica em "GitHub Actions".
