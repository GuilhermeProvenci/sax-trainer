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

### Articulação e ornamentos

No fim da nota, depois do `~`: `D5q:st`, `E5h~:tr,ac`. Som e lista em `src/music/technique.ts`, desenho em `technique()` (`src/score/score.ts`), teste em `tools/test_technique.mjs`.

`st` staccato, `tn` tenuto, `ac` acento, `mc` marcato, `sl`…`el` ligadura, `tr` trinado, `mo` mordente, `gr` grupeto, `ap` apojatura, `gl` glissando, `tm` trêmulo, `sf` sforzando, `fe` fermata, `rt` "rit.", `at` "a tempo", `vb` vibrato forte (notas de um tempo e meio para cima; nas cordas da banda é `:vf`).

- Só nas partes de ler. Ritardando, acelerando, fermata e rubato mudam o tempo por `tempos: [[tempo da música, bpm], …]`; `rt` e `fe` só desenham.
- Havendo marcas, o sax só liga o que está entre `sl` e `el`.
- As marcas só soam pelo "Ouvir junto" (com banda, contagem ou metrônomo); o sax sozinho toca sem elas.
- Não há harmônicos. 8va/8vb: escrever a altura direto.
- Música para ele tocar deve usar essas técnicas, e não perder os agudos ao facilitar.

### Melodia e segunda voz

Respostas, preenchimentos de pausa, arpejos e figuras de acompanhamento vão numa parte "Segunda voz", não dentro da melodia, mesmo no Difícil. Enfeite automático em toda nota vira vício: variar à mão, em poucos lugares.

## Onde cada partitura mora

1. **Do site** (domínio público): `src/music/songs.ts` e `src/music/hard-songs.ts` (este, gerado por `tools/build_songs.py`).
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
- A parte do sax só lê as figuras `w h q e s t`, com `.`, `3` e `~`. Quintina (`5`) e semifusa (`x`) valem apenas na banda: no sax, a música nem abre.
- Antes de um crescendo ou diminuendo, a última dinâmica não pode estar escondida no meio de uma pausa longa (vários compassos vazios seguidos): o desenho da pauta quebra. Ponha essa dinâmica num compasso com nota ou com marca de seção.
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

- Sons: `sax`, `trompete`, `trombone`, `baixo`, `guitarra`, `guitarra-metal`, `guitarra-limpa`, `piano`, `bateria`, `bateria-rock`, `bateria-metal`, `outro`.
- `guitarra-metal` e `guitarra-limpa` usam as mesmas gravações limpas (`guitarra-pura`, MIDI 40 a 85, `tools/build_guitar.py`); o amplificador é do site (`src/audio/guitar-tones.ts`) e age sobre a guitarra inteira. `pan` na `lista.json` (−1 a 1) separa guitarras iguais no palco.
- Alcance das gravações (MIDI): baixo 26–46, guitarra 40–73, piano 28–94, trombone 39–65, trompete 53–84.
- Bateria: `b` bumbo, `c` caixa, `h` chimbal, `f` chimbal com o pé, `p` prato de ataque, `t` tom, `g` surdo. A lista toda está em "Bateria", mais abaixo.
- Depois da figura, nesta ordem: `.`, `3` tercina ou `5` quintina, `~`, e `:técnica` (`D5q:b4,vb`): `bN` bend de N quartos de tom, `rN` sobe e volta, `nN` três vezes, `pN` já começa em cima, `qN` começa em cima e desce, `vb` vibrato, `gl` escorrega até o próximo, `gi`/`ga` chega de baixo/de cima, `go` cai no fim, `lr` soa até o fim do compasso, `pm`/`dn` abafada. Figuras extras: `t` fusa, `x` semifusa.
- `made: true` quando a parte foi inventada: o site avisa a pessoa.

### Orquestra

- Sons além dos de cima: `flauta`, `clarinete`, `oboe`, `fagote`, `trompa`, `tuba`, `violino`, `violinos`, `violas`, `cellos`, `pizz`, `contrabaixo`, `viola` (caipira), `harpa`, `marimba`, `xilofone`, `glock`, `percussao`.
- `percussao`: `b` bumbo, `k` claves, `l`/`m` tronco grave e agudo, `t` triângulo, `w` sino de vaca, `s` chocalho.
- Parte sem os sons instalados toca com o som do sax, e a percussão fica muda.

### Cuidados que já deram problema

- Parte **de ler** (sem `band: true`) não aceita acorde (`+`), vozes com `&` nem acento. Um erro desses numa música escondia todas as da pasta.
- `dynamics` só nas partes de ler: a banda segue a da parte aberta.
- Na bateria o acento vem antes de tudo: `>p+b+he`, nunca `p+>b+he`.
- Depois de gerar, ler todas as partes da `lista.json` com `arrange` e `ensemble` e rodar `test_dynamics`.
- Melodia original: um motivo curto e cantável que volta a música toda, com pausas e notas longas; semicolcheias em sequência soam como exercício. Sax escrito entre Mi4 e Si5.
- Música nova com sax sai já em três níveis (`level: true`, Média com `first: true`).
- Música nova nasce completa: bateria, baixo, harmonia (piano ou violão), cordas, dinâmica escrita e mixagem. A referência de qualidade é "The End of the World".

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

## Escrever e corrigir (`src/music/writing.ts`, `src/score/sheet-edit.ts`)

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
- `src/music/abc.ts` lê ABC: tom com modo, ritornelos, casas 1 e 2, `>`/`<`, tercinas, acorde (nota de cima).
- Domínio público varia por país. O site mostra a fonte de cada resultado.

## Estilos e som

`src/audio/flavors.ts`: natural, jazz, pop, groovy, funky. São equalização, compressão, ataque, duração
das notas, vibrato e portamento sobre as mesmas gravações reais (Weresax, CC0). VST não roda em página.

**Cuidado com ruído agendado.** As notas da banda são agendadas até 1,6 s antes. Um `GainNode` novo
vale **1** até o primeiro `setValueAtTime`: uma fonte contínua ligada nele soa a todo volume nesse
intervalo (foi um chiado ensurdecedor). Comece sempre com `gain.value = 0` e meça também o silêncio
antes e entre as notas, não só a nota.

## Tela Partitura, seleção e gerar compasso

- Menu **Partitura** abre a mesa (`src/app/desk.ts`): folha, estante à esquerda, bandeja de figuras embaixo. "Guardar em Músicas" é a marca `draft`: desligada, a partitura fica só na estante.
- `src/music/selection.ts` trabalha com trechos (copiar, colar, repetir, mover, inverter, apagar compassos). `overwrite` em `src/music/writing.ts` escreve uma lista de notas por cima, sem mudar o tamanho do compasso. Há desfazer e refazer (`src/score/sheet-parts.ts`).
- `src/music/ideas.ts` gera compassos por regras, no próprio navegador: aprende ritmos, alcance e tom da música aberta e dá três ideias. Não usa inteligência artificial nem internet.
- MusicXML com nota de dois pontos de aumento vira duas figuras ligadas (`undouble` em `src/music/musicxml.ts`).

## Bateria

- Tela em `src/drums/drum-desk.ts`; pauta em `src/drums/drum-staff.ts` (mesmos traços da pauta do sax); compassos <-> texto em `src/drums/drum-score.ts`.
- Peças: `b` bumbo, `c` caixa, `h` chimbal, `a` chimbal aberto, `f` chimbal com o pé, `p` e `l` ataques, `y` china, `s` splash, `d` condução (`r` sozinho é pausa), `k` cúpula, `x` condução cheia, tons do agudo ao grave `j t m e`, surdos `g v`. Peça que o kit não tem gravada toca com a parecida (`STAND_IN` em `src/audio/band.ts`). `>` acentua, `<` é toque fantasma; forças diferentes no mesmo compasso vão em vozes com `&`.
- As baterias da pessoa ficam em `localStorage` `sax-trainer.drums.v1`; `song` liga a uma música e ela entra no "Ouvir junto".
- O kit em 3D é montado em JavaScript, sem arquivo de modelo: medidas e posições em `src/drums/drum-layout.ts` (`layoutOf(stage)`, com `kicks`, `toms`, `floors`, `crashes`, `splashes`, `chinas`, `size`, `finish`), peças em `src/drums/drum-parts.ts`, materiais em `src/drums/drum-look.ts`, gestos em `src/drums/drum-rig.ts`. No "Automático", `stageFor` acrescenta as peças que a partitura pede; quatro ou mais bumbos rápidos seguidos pedem dois bumbos. `tools/test_drum_layout.mjs` confere 1080 montagens: nada pode se atravessar.
- Mãos: `src/drums/drum-path.ts` acha o caminho entre duas peças sem esbarrar em nada; `tools/test_drum_hands.mjs` confere todas as trocas. Nos pratos encosta o ombro da baqueta, na borda; na condução e no chimbal fechado, a ponta. Com a direita no chimbal, a esquerda toca a caixa por baixo dela e levanta menos.
- Pés: `splitFeet` (`src/drums/drum-motion.ts`) alterna direita e esquerda nos bumbos rápidos; `withFootHat` põe o chimbal com o pé que a pessoa liga nos Ajustes.
- Músicas, Bateria e Guitarra são a mesma música: trocar de tela mantém a música, a versão, o ponto e o andamento, tocando ou parada (`leaving`/`takeOver` em `src/app/modes.ts`, `handOver`, `place` e `enter` nas duas mesas). **Quem soa é uma escolha só por música**, em `src/app/heard.ts`. A versão se troca nas três sem parar: `chooseVersion` e `choosePart` em `src/app/my-scores.ts`. `tools/test_tabs.mjs` confere tudo isso.
- Ouvir e Tocar **pausam**: param no ponto exato e continuam dali (`holdSong`/`heldSpot` em `src/app/listen.ts`; `held` nas mesas).
- **Velocidade do bend**: o tempo até o alto é fixo (80 ms), não depende da duração da nota. Cada música pode ter o seu: `"bend": 0.12` (segundos) na entrada da `lista.json`, ou Ajustes da guitarra, "Bends nesta música", que vale mais (`src/app/bends.ts`). Som e mão usam a mesma curva (`pitchCurve`).
- Recolhida, a folha desliza devagar atrás do marcador (`src/ui/drift.ts`); perto da borda, vale o salto de sempre.
- Os sons `m*` e `s*` saem de `t*` e `p*` afinados (`DERIVED` em `tools/build_rhythm.py`); `a*` é o chimbal aberto do acervo.
- Timbre: `src/drums/drum-kit.ts` (sons de cada peça, presets, equilíbrio), `src/drums/drum-plugin.ts` (painel) e `src/drums/drum-sound.ts` (o caminho do som). No "Automático", o rock usa "Rock pesado" e o resto, "Natural".
- `bateria` é o Virtuosity Drums, um kit de **jazz**: afinar ou distorcer não o transforma em rock. O rock é `bateria-rock`, o Big Rusty Drums (`tools/build_drum_kits.py`), com camadas `p` (fantasma), `n` (normal) e `f` (acento) que `hitFor` (`src/audio/band.ts`) escolhe pela força escrita.
- `bateria-duplo` é o MuldjordKit e `bateria-estudio` é o DRSKit, os dois do DrumGizmo e **CC BY 4.0: crédito obrigatório nos Ajustes e no README**; no primeiro, o bumbo esquerdo é outra gravação (`2`). `bateria-vassoura` é o Swirly Drums, da Karoryfer (CC0). `bateria-eletronica` são os sons sintéticos. Todos saem de `tools/build_drum_kits.py`.
- `bateria-metal` é o Naked Drums, da Wilkinson Audio (`tools/build_drum_kits.py <pasta> metal`): **CC BY 4.0, o crédito nos Ajustes e no README é obrigatório**. O preset "Metal, no estilo do The Rev" é aproximação (bumbo de 22", tons de 10", 12" e 16", pratos Sabian), não os sons dele. A china é um som do Crash.
- **Efeito não pode aumentar o volume.** Os efeitos passam uma vez só pelo kit inteiro, nunca por batida, e com o volume compensado. Uma saturação por batida, com 37 vezes de ganho, deixou o rock 20 dB mais alto que o natural (-9,7 contra -29,6 LUFS). Preset novo: medir em LUFS e ficar a uns 3 dB do "Natural".
- Baquetas: `src/drums/sticks.ts` (a mão precisa saber o toque antes; `tools/test_sticks.mjs` confere que a ponta encosta).

## Guitarra

O modo Guitarra abre qualquer parte `band: true` com som `guitarra…` e também as melodias, em pauta (uma oitava acima do som) e tablatura.

- **Tablatura na parte**: `tuning` (seis números MIDI, da corda mais grave à mais aguda) e `tab` dão corda e casa de cada nota. Sem eles, `src/guitar/fretboard.ts` escolhe a digitação. Nas partes vindas de Guitar Pro, `minhas-partituras/cordas.py` copia corda, casa, bend, slide e abafado do original; rode depois do `compor.py`.
- **Mão**: `src/guitar/guitar-grip.ts` resolve punho, dedos e polegar juntos. A mão vem sempre por trás do braço, e dedo não entra em dedo: a folga é medida entre as peles, com a grossura tirada da malha (`clearances`, em `src/hands/hand-solve.ts`). Entre uma posição e outra quem cuida disso é `separate`, em `src/guitar/guitar-rig.ts`.
- **Modelos**: `src/guitar/guitar-models.ts` lista e escolhe o que combina com a parte (título ou id com "violão" usa o violão). `tools/build_guitars.py` monta corpo, madeira e ferragens. O braço é o mesmo em todos (`assets/guitarras/braco.json`): mudar o braço obriga a conferir as mãos de novo.
- **Timbre**: o da partitura, ou um amplificador escolhido em Ajustes da guitarra (`TONES`, em `src/audio/guitar-tones.ts`).
- **Teste**: `node tools/test_guitar.mjs`.

## Marcador durante as pausas

`melodyMarkup` (`src/score/score.ts`) devolve `track`: para cada item, as paradas `{ t, x, row }`. Numa pausa há uma parada por tempo e uma em cada entrada das outras vozes da tela. O site (`pass`, `restStops`) e o vídeo usam o mesmo `track`.

Na guitarra, quem diz as paradas é `stopsOf` (`src/guitar/guitar-staff.ts`): cada nota e, nas pausas e nos compassos vazios, cada tempo. Na bateria o marcador anda pela grade do compasso, com ou sem batida.

## Gerar vídeo

- `src/video/video-room.ts`: a tela (escolhas, prévia, gravação). `src/video/video.ts`: desenha a partitura em imagem, monta cada quadro e grava. `src/video/film.ts`: luz, lente e planos de câmera do vídeo promocional (`CAMERAS`, em unidades do modelo).
- Grava enquanto toca, a 30 quadros por segundo, com `MediaRecorder` (MP4 quando o navegador sabe, senão WebM). O som sai de `recordable()` em `src/audio/audio.ts`, depois do limitador.
- O relógio da gravação é `clock.raw()`; `elapsed()` desconta o atraso da caixa e só serve para a tela.
- A partitura vira uma imagem por linha. Na tira de baixo as linhas são emendadas (`edges` diz onde cortar a clave). Os estilos precisam ir dentro do SVG (`STYLE`): classe nova em `score.ts` tem de entrar lá também.
- Quem toca (`CASTS`): sax, bateria ou os dois. A bateria vem de `drums.film()` (`src/drums/drums.ts`), que empresta o kit montado para a cena do sax: mesma luz, mesma lente, e quem soa é o kit escolhido em Ajustes. `src/video/film-kit.ts` diz onde ela fica no palco e as câmeras dela e dos dois, em metros; `see` diz quem aparece em cada plano.
- A luz da bateria no vídeo é só dela (`film.ts`): panos maiores e mais fracos que os do sax, luz direta e halo menores (`GLOW`). Com a luz do ouro, as peles brancas e as ferragens estouravam.
- A pauta da bateria no vídeo é a de `src/drums/drum-staff.ts` (`drumRows` em `video.ts`). `drumDesk.filmed(id)` devolve compassos, notas e tempos; uma batida sem música se repete até dar 16 compassos.
- Aberto pela Bateria com uma música, o vídeo passa para a tela Músicas (é ela que mexe o sax) e volta ao fechar (`src/app/make-video.ts`).
- `tools/test_film_kit.mjs` confere as câmeras em todas as montagens e a pauta em tira e em página.
- Letra na tela: ainda não existe; entra em `drawFrame`.

## Testes

`node tools/test_<nome>.mjs`: `arrangement`, `tone`, `dynamics`, `writing`, `parts`, `edit`, `timing`,
`practice`, `ear`, `sheet`, `sticks`, `drum_kit`. Não dependem uns dos outros: rode ao mesmo tempo.
Para ver a página sem o 3D (que pesa muito no PC), troque `stage.ts` por um falso e use `--mute-audio`.

## Publicar o site

O repositório é público e todo `git push` em `main` publica. Como funciona e o que trocar no GitHub antes do primeiro: `docs/ESTRUTURA.md`.
Nada de `minhas-partituras` pode entrar aqui.
