# Como o código está organizado

TypeScript, montado pelo [Vite](https://vite.dev), com as telas em [React](https://react.dev), o estado em
[zustand](https://zustand.docs.pmnd.rs) e o 3D em three.js.

## Comandos

| Comando | O que faz |
|---|---|
| `npm install` | instala tudo, uma vez |
| `npm run dev` (ou `node serve.mjs`) | abre em http://127.0.0.1:4173/sax-trainer/ e atualiza sozinho ao salvar |
| `npm run check` | tipos, testes e versão pronta: rode antes de commitar |
| `npm run build` | deixa o site pronto em `dist/` |

O endereço é sempre o mesmo de propósito: as partituras e os ajustes da pessoa ficam guardados por endereço.

## Pastas

| Pasta | O que tem |
|---|---|
| `src/main.tsx`, `src/screens` | a página: `App.tsx` junta as telas, uma por arquivo |
| `src/app` | o que o site faz, sem desenhar nada: `state.ts` é o que muda e várias telas usam; `storage.ts`, o que fica guardado; `site.ts`, a ponte com o React |
| `src/ui` | os componentes que servem a qualquer tela, sem nada de sax nem de música |
| `src/core` | notas, endereços de arquivos, tipos e `places.ts`, os lugares onde o 3D e a pauta desenham |
| `src/music`, `src/score` | músicas, ritmo, expressão; pauta e leitura de partituras |
| `src/audio` | som, banda, afinador |
| `src/sax`, `src/hands`, `src/drums`, `src/guitar` | cada instrumento e as mãos, em 3D |
| `src/video` | gravação de vídeo |

## Estado e telas

A lógica muda o estado, e cada tela diz o que lê dele:

```tsx
state.mode = 'songs';                             // em src/app: já avisa as telas
const mode = useSite(() => state.mode);           // na tela: redesenha só quando isso muda
```

- Mudou algo por dentro de um objeto (uma nota da partitura)? Chame `refresh()`.
- Vai medir ou rolar a página logo depois de mudar? Chame `settle()` antes: a tela fica em dia na hora.
- Tela que vive sozinha tem a própria loja, com os dados e as ações em `act`: guitarra (`guitar-store.ts`), bateria (`drum-store.ts`),
  vídeo, afinador e trazer partitura.
- O que muda a cada quadro (3D, agulha do afinador, marcador na pauta) vai direto ao elemento por `ref`, sem passar pelo React.
- Não procure elementos com `getElementById` nem `querySelector` na página toda: receba o lugar por `ref`.

## Componentes

| Componente | Para |
|---|---|
| `Shelf` | listas com título, nome e detalhe: Músicas, Partitura, Bateria, Guitarra, Mecanismos |
| `Choices` | botões que ficam apertados, em geral um só: vistas, modelos, acordes, figuras, kits, vídeo. Com `on`, mais de um |
| `Range`, `Ranges` | controles deslizantes com o valor escrito |
| `Stepper` | menos, a conta e mais |
| `Checks` | caixas de marcar |
| `Keys` | botões que agem na hora |
| `Tick`, `Field`, `NumberField`, `RichSelect` | campos de formulário (`fields.tsx`) |
| `useFloat` | janela que abre junto de um botão, fecha com Esc ou com um clique fora |

O que só serve a uma parte fica na pasta dela, num `*-views.tsx`. A aparência vem de `src/styles/site.css`.

## Testes de tela

`tools/fake-page.mjs` abre uma página de mentira, sem 3D e com som que só anda o relógio. `test_app.mjs` passa pelo site inteiro;
`test_guitar_screen.mjs` e `test_drum_screen.mjs`, por uma tela cada. O 3D se confere no navegador.

## Tipos

- O projeto inteiro passa sem erros, e `npm run check` reprova o primeiro que aparecer.
- `src/ui` e todo `.tsx` seguem a regra cheia (`tsconfig.ui.json`). No resto, que veio de JavaScript, o que o TypeScript
  não consegue deduzir ainda passa como `any`: ao mexer num arquivo, dê tipo ao que tocar.
- Tipos usados em vários lugares ficam em `src/core/types.ts`.
- Os testes rodam o `.ts` direto no Node, por isso os imports levam a extensão.

## Publicar

O site precisa ser montado antes de ir ao ar. Quem faz isso é `.github/workflows/pages.yml`: todo push em `main`
publica, se `npm run check` passar. No GitHub, Settings > Pages > Source fica em "GitHub Actions".
