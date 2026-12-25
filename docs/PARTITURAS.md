# Partituras: como funcionam e como escrever novas

Guia para quem for mexer nisto de novo. O que é específico das partituras locais (com
direitos autorais) está em `../minhas-partituras/LEIA-ME.md`, fora do site.

## A escrita das notas

Cada nota é `altura + figura`, separada por espaço: `C5q. re D5e~ | D5h`.

| Parte | Valores |
|---|---|
| Altura | `C D E F G A B`, com `#` ou `b`, e a oitava: `F#5`, `Bb3`. Pausa: `r` |
| Figura | `w` semibreve, `h` mínima, `q` semínima, `e` colcheia, `s` semicolcheia, `t` fusa |
| Depois | `.` pontuada, `3` tercina, `~` ligada à próxima, nesta ordem |

- Tudo é **escrito para sax alto**. O que soa está 9 semitons abaixo: escrito = som + 9.
- Extensão do sax: Si♭3 a Fá♯6 escritos. Fora disso `fitRange` muda a oitava.
- Os tempos contam em **semínimas**. Um compasso 12/8 tem 6; 6/8 tem 3.
- `bpm` é sempre em semínimas. Em 12/8 com semínima pontuada a 68, `bpm` = 68 × 1,5 = 102.
- `key`: sustenidos (+) ou bemóis (−). Escreva os acidentes nas notas mesmo assim: `F#5`, não `F5`.

## Onde cada partitura mora

1. **Do site** (domínio público): `src/songs.js` e `src/hard-songs.js` (este, gerado por `tools/build_songs.py`).
2. **Da pasta `minhas-partituras`**, ao lado do site: nunca publicar nem copiar para cá. `lista.json` diz o que há.
3. **Da pessoa**, no navegador (`localStorage`, `sax-trainer.scores.v1`): PDF lido, MusicXML ou escrita à mão.

### Arquivo de uma parte (JSON)

```json
{ "meter": "12/8", "bpm": 102, "keys": { "1": -4 }, "order": "1-32 9-21",
  "mode": "maior",
  "marks": { "3": "Verso 1" },
  "dynamics": { "3": "p@0 <@4.5", "4": "mp@0 >@1.5" },
  "meters": { "9": "3/4" },
  "measures": ["rw.", "C5q.~ C5e C5e Bb4e Ab4q.~ Ab4e C5e F5e"] }
```

- As tabelas (`keys`, `meters`, `marks`, `dynamics`) usam o número do compasso escrito, a partir de 1.
- `order` é o caminho tocado, com as repetições. Sem ele, toca do primeiro ao último.
- `mode` (`maior`/`menor`) só é preciso quando a última nota não é a tônica.

### Entrada na `lista.json`

- `parts[]`: `id`, `name`, `group`, `sound`, `shift`, `notes` (arquivo) e, se houver página, `files`.
- `shift`: semitons do escrito ao que soa. Alto −9, tenor −14, barítono −21, soprano −2, trompete −2, em dó 0, baixo −12.
- `level: true`: níveis da mesma música (aparece "Nível"); um não toca por cima do outro.
- `first: true`: a parte que abre. `band: true`: só acompanha, não aparece para ler.
- `mixes`: formações prontas do "Ouvir junto": `[{ "name": "Trio", "voices": ["piano", "baixo", "bateria"] }]`.

### Acompanhamento (`band: true`)

Formato próprio, lido por `ensemble()`: acordes com `+`, vozes simultâneas com ` & `, acento com `>`.
Exemplo: `B2h. A#2h. & F#3e B3e D#4e F#4e D#4e B3e rh.` As alturas são as que **soam** (com `shift: 0`).

- Sons: `sax`, `trompete`, `trombone`, `baixo`, `guitarra`, `piano`, `bateria`, `outro`.
- Alcance das gravações (MIDI): baixo 26–46, guitarra 40–73, piano 28–94, trombone 39–65, trompete 53–84.
- Bateria: `b` bumbo, `c` caixa, `h` chimbal, `p` prato, `t` tom, `g` surdo. Aqui não há tercina: use 12/8.
- `made: true` quando a parte foi inventada: o site avisa a pessoa.

## Dinâmica

`dynamics: { compasso: "marca@posição …" }`, com a posição em semínimas dentro do compasso.
Níveis: `pp p mp mf f ff`. `<` e `>` valem até o próximo nível escrito. A força entre dois
níveis muda em proporção, não em linha reta, porque é assim que se ouve.
O som muda de três jeitos: volume, brilho e, abaixo de força 0,38, a gravação de toque suave.

## Fazer uma música que não tem partitura

1. Achar **duas fontes** independentes da melodia e comparar as alturas. Partitura de outra versão serve de base.
2. Achar o tom e o andamento da gravação desejada; transpor com `transpose(pitch, passos, semitons)`.
3. Escrever compasso a compasso e conferir que cada um fecha a conta.
4. Dizer o que **não** foi conferido (forma, floreios, final) se não houve áudio para ouvir.
5. Níveis: **Fácil** tira floreios e notas curtas. **Difícil** acrescenta enfeites curtos *entre* as notas
   da melodia e dinâmica, e mantém quase todas as notas no mesmo lugar (uns 95%).
   Um arranjo com notas demais deixa de parecer a música: virou o nível "Custom".

O que dá expressão no sax: ataque macio nas baladas, poucos portamentos, vibrato de 5 a 6,7 Hz
que entra depois do começo da nota e cresce, frase que sobe e respira, final baixinho.

## Transposição

- `forAlto(song, shift)`: parte de outro instrumento, reescrita para o alto tocar na mesma altura.
- `rekey(song, semitons)`: a música toda em outro tom, com armadura legível (até 6 acidentes).
- `inTone(song, n)`: o mesmo, com as vozes que acompanham. A partitura guardada não muda.

## Escrever e corrigir (`src/writing.js`, `src/sheet-edit.js`)

A partitura editável é `{ kind: 'made', sheets: [parte], … }`; as notas ficam em `parte.data`, no
formato do arquivo acima. `compose(s)` monta o que aparece na tela. `writeNote` escreve por cima e passa
o que sobra, ligado, para o compasso seguinte. `toData(song)` transforma qualquer música do site em
compassos editáveis. Quem não tem `data` (MusicXML, músicas do site) se edita por cópia.

## Buscar na internet

Só servem fontes que aceitam pedido de outra página (CORS). Conferido em 25/12/2026:

| Fonte | Conteúdo | Formato | CORS |
|---|---|---|---|
| TheSession (`thesession.org/tunes/search?q=…&format=json`) | música tradicional | ABC | sim |
| OpenEWLD (GitHub `00sapo/OpenEWLD`) | 502 melodias com cifra; o acervo as declara em domínio público | MXL | sim |
| OpenScore Lieder (GitHub `OpenScore/Lieder`) | 1462 canções, voz e piano | MXL | sim |
| MuseTrainer (`musetrainer.github.io/library`) | 69 peças de piano, domínio público | MXL | sim |
| IMSLP, Mutopia | muito maior | PDF / LilyPond | **não** |

- A API do GitHub aceita 60 pedidos por hora: por isso o catálogo fica pronto em `assets/acervo.json`
  (`tools/build_catalog.mjs`) e só a partitura escolhida é baixada.
- MuseScore, Ukutabs, Chordify, Equa.ls e Harptabs recusam acesso automático (403): não insistir.
- `src/abc.js` lê ABC: tom com modo, ritornelos, casas 1 e 2, `>`/`<`, tercinas, acorde (nota de cima).
- Domínio público varia por país. O site mostra a fonte de cada resultado.

## Estilos e som

`src/flavors.js`: natural, jazz, pop, groovy, funky. São equalização, compressão, ataque, duração
das notas, vibrato e portamento sobre as mesmas gravações reais (Weresax, CC0). VST não roda em página.

**Cuidado com ruído agendado.** As notas da banda são agendadas até 1,6 s antes. Um `GainNode` novo
vale **1** até o primeiro `setValueAtTime`: uma fonte contínua ligada nele soa a todo volume nesse
intervalo (foi um chiado ensurdecedor). Comece sempre com `gain.value = 0` e meça também o silêncio
antes e entre as notas, não só a nota.

## Tela Partitura, seleção e gerar compasso

- Menu **Partitura** abre a mesa (`desk` em `src/main.js`): folha, estante à esquerda, bandeja de figuras embaixo. "Guardar em Músicas" é a marca `draft`: desligada, a partitura fica só na estante.
- `src/selection.js` trabalha com trechos (copiar, colar, repetir, mover, inverter, apagar compassos). `overwrite` em `src/writing.js` escreve uma lista de notas por cima, sem mudar o tamanho do compasso. Há desfazer e refazer (`src/sheet-parts.js`).
- `src/ideas.js` gera compassos por regras, no próprio navegador: aprende ritmos, alcance e tom da música aberta e dá três ideias. Não usa inteligência artificial nem internet.
- MusicXML com nota de dois pontos de aumento vira duas figuras ligadas (`undouble` em `src/musicxml.js`).

## Marcador durante as pausas

`melodyMarkup` (`src/score.js`) devolve `track`: para cada item, as paradas `{ t, x, row }`. Numa pausa há uma parada por tempo e uma em cada entrada das outras vozes da tela. O site (`pass`, `restStops`) e o vídeo usam o mesmo `track`.

## Gerar vídeo

- `src/video-room.js`: a tela (escolhas, prévia, gravação). `src/video.js`: desenha a partitura em imagem, monta cada quadro e grava. `src/film.js`: luz, lente e planos de câmera do vídeo promocional (`CAMERAS`, em unidades do modelo).
- Grava enquanto toca, a 30 quadros por segundo, com `MediaRecorder` (MP4 quando o navegador sabe, senão WebM). O som sai de `recordable()` em `src/audio.js`, depois do limitador.
- O relógio da gravação é `clock.raw()`; `elapsed()` desconta o atraso da caixa e só serve para a tela.
- A partitura vira uma imagem por linha. Na tira de baixo as linhas são emendadas (`edges` diz onde cortar a clave). Os estilos precisam ir dentro do SVG (`STYLE`): classe nova em `score.js` tem de entrar lá também.
- Letra na tela: ainda não existe; entra em `drawFrame`.

## Testes

`node tools/test_<nome>.mjs`: `arrangement`, `tone`, `dynamics`, `writing`, `parts`, `edit`, `timing`,
`practice`, `ear`, `sheet`. Não dependem uns dos outros: rode ao mesmo tempo.
Para ver a página sem o 3D (que pesa muito no PC), troque `stage.js` por um falso e use `--mute-audio`.

## Publicar o site

`bash tools/publicar.sh "o que mudou"`: copia o último commit, só os arquivos que a página usa, para o
repositório público `sax` (GitHub Pages). O histórico e as partituras particulares não vão.
