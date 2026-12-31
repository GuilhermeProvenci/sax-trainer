# Partituras locais

Só para estudo. A cópia de segurança fica num repositório **privado** do GitHub (`minhas-partituras`):
não torne público e não copie para dentro do site (`sax-trainer`, que é público).
Para restaurar: baixe este repositório ao lado da pasta `sax-trainer`, com o nome `minhas-partituras`.
O formato dos arquivos está em `../sax-trainer/docs/PARTITURAS.md`.

## The End of the World (tom da Sienna Spiro)

- **Melodia**: partitura da versão dos Carpenters (tartelet.dk, Lá maior, 12/8), com as alturas
  conferidas nas letras de irish-folk-songs.com. Transposta para Si maior, o tom dela segundo songbpm
  e Chordify: Lá♭ maior escrito para o alto. Semínima pontuada = 68.
- **Não conferido com a gravação**: forma, floreios e final. Não havia áudio.
- **Níveis**: Média é a transcrição; Fácil e Difícil são arranjos feitos aqui sobre ela. Custom é o
  primeiro Difícil, com 519 ataques, mantido para praticar.
- **Acompanhamento inventado**, a partir das cifras: piano, baixo, violão, bateria, segunda voz, trombones.
- Como refazer: `the-end-of-the-world/como-foi-feito/`, com o `node`, nesta ordem: `make.mjs`
  (melodia e piano; escreve `sax-alto.json`, que hoje se chama `media.json`), `levels.mjs`, `real.mjs`
  (o Difícil atual) e `combo.mjs <caminho do make.mjs>`. Eles gravam por cima dos arquivos e da
  `lista.json`: faça uma cópia antes.

- **Cordas e harpa** (28/12/2026): `como-foi-feito/cordas.py`, a partir dos acordes do piano; formação "Com cordas".
  Rodar de novo depois de `make.mjs` ou `combo.mjs`.

## Carta sem endereço

Balada original, feita para este projeto. `carta-sem-endereco/compor.py` escreve todas as partes e a entrada
na `lista.json`. Pode ir para o site público quando for aprovada.

## M.I.A. (Avenged Sevenfold)

- **Banda**: transcrição de fã em Guitar Pro (`mia/mia.gp4`), igual em gprotab.net e guitarprotabs.org, então conta como uma fonte só.
  `mia/conferir.py` compara nota por nota o que o site toca com o arquivo.
- **Conferido com 30 s da gravação oficial** (pré-refrão e refrão): tom igual; 79% das batidas de caixa e 76% das de prato caem em
  ataques do áudio; o bumbo só 50%. Andamento medido: 165, e não 162 como no arquivo. **O resto da música não foi conferido.**
- A transcrição só tem 23 toques de surdo e nenhum tom agudo: as viradas de tom da gravação devem ter ficado de fora.
- **Sax inventado** (`mia/sax.py`) em Fácil, Média e Difícil, escrito sem ouvir. Não é a melodia da voz. Nas guitarras dobradas ele segue a linha delas.
- **Nível "Melodia da voz"** (refeito em 31/12/2026): só o pré-refrão e o refrão são a voz da gravação, lidos no espectrograma da voz separada
  (30 s oficiais, compassos 84 a 105), tudo uma oitava acima. Os compassos 50/51 e 82/83 e o refrão em meio tempo repetem a mesma melodia por dedução.
  **O verso (34 a 49) está em pausa**: é cantado, mas nenhuma fonte aberta traz a melodia. Os compassos 1 a 25 são introdução instrumental (não há verso ali);
  de 17 a 25 o sax faz o violão, e nas guitarras dobradas e no 106 a 113, a guitarra. O resto é pausa. Nada inventado nesse nível.
- Relógio: caixa, bumbo e pratos da transcrição encaixam na gravação no mesmo ponto, com 165 bpm exatos nesse trecho.
- Refazer: `pip install PyGuitarPro` e `python compor.py`, que reescreve `partes/` e a entrada da `lista.json`.

## Músicas montadas a partir de Guitar Pro (`banda.py`)

`banda.py` lê um arquivo de Guitar Pro, escreve as partes da banda e os níveis do sax, e confere nota por nota com o arquivo.
Cada música tem um `compor.py` pequeno; refazer com `python <pasta>/compor.py` (precisa de `pip install PyGuitarPro`).
Aqui o sax toca a **melodia da voz**: é o nível "Melodia da voz" (arquivo `media.json`). Fácil simplifica; Difícil acrescenta floreios, respostas feitas aqui
e os solos de guitarra onde a voz descansa. "Segunda voz" são os vocais de apoio da transcrição.
Uma parte da banda pode usar só alguns compassos de uma faixa, quando a mesma guitarra troca de limpa para pesada: `(faixa, [(de, até)], oitava em semitons)`.

- **Never Too Late** (Three Days Grace, `never-too-late/`): banda e voz de gprotab.net/en/tabs/three-days-grace/never-too-late.
  O arquivo diz 145 bpm; pelo trecho oficial a gravação anda a 150, que é o que está na partitura.
  Voz conferida com 30 s oficiais (compassos 31 a 48): 46 de 61 notas batem.
- **I Hate Everything About You** (Three Days Grace, `i-hate-everything/`): banda de gprotab.net (versão 2). A transcrição não tem voz:
  estrofe, pré-refrão e refrão vêm da melodia publicada em hooktheory.com/theorytab (`voz.json`). **A ponte (compassos 113 a 128) e a
  volta calma (129 a 132) são nossas**, não são a voz da gravação. Conferido com 30 s oficiais (compassos 36 a 58): 83% do tempo cantado no tom escrito. Fica em 6 sustenidos no alto, que é o tom original.
- **Seize the Day** (Avenged Sevenfold, `seize-the-day/`): banda e voz de guitarprotabs.org/tabs/avenged-sevenfold/seize-the-day-21206 (RaFiQ).
  A voz foi comparada com outra transcrição (freemidi.org, 14700): mesma melodia, com semicolcheias em lugares diferentes nos refrões.
  A voz ainda não foi comparada com a gravação. No Difícil o sax também faz o solo da guitarra.

- **Avenged Sevenfold, 30/12/2026**: a voz vem inteira das transcrições; tom e andamento foram conferidos com 30 s oficiais de cada música.

  | Música | Origem | Andamento | Observações |
  |---|---|---|---|
  | Gunslinger | guitarprotabs.org, 21195 | 82 (arquivo: 83) | versos e refrões uma oitava acima da escrita, para caber no alto |
  | Almost Easy | guitarprotabs.org, 21174 | 175 | segunda voz: a nota de baixo do coro |
  | Dear God | guitarprotabs.org, 21190 | 140 | a voz acaba no 153; daí em diante são os solos (no Difícil o sax faz) |
  | Bat Country | gprotab.net, bat-country | 125 | sem os ruídos de guitarra dos compassos 1 a 4 |
  | Nightmare | gprotab.net, nightmare | 130 (arquivo: 129) | só até o 184; o resto do arquivo é uma homenagem que não é da música |
  | So Far Away | gprotab.net, so-far-away-2 | 76 | **o baixo vem de outra transcrição** (`baixo.gp`), alinhada por harmonia; dos compassos 66 a 74 ele descansa |

  Notas da voz que batem com a gravação, nos 30 s oficiais (voz separada da banda e altura medida): Gunslinger 44 de 51, Almost Easy 58 de 71,
  Dear God 41 de 57, Bat Country 76 de 104. So Far Away 55 de 62, Nightmare 22 de 39 (o refrão confere; as
  trocas estão mais no riff depois dele, com voz dobrada e gritada). Em So Far Away a faixa da voz traz o coro junto: a melodia é a nota de baixo, e a de cima foi para a Segunda voz.
- **Mais Three Days Grace e Avenged Sevenfold, 31/12/2026**: 18 músicas, com a banda conferida nota por nota com a transcrição. Tom e andamento foram conferidos com 30 s
  oficiais de cada uma, menos Gone Forever, que não tem trecho oficial, e I Won't See You Tonight, em que a prova é fraca. **Ninguém ouviu o resultado.**

  | Música | Origem | Andamento | Voz: notas que batem com a gravação | Observações |
  |---|---|---|---|---|
  | Home | gprotab.net, home-2 | 83 | 47 de 56 | |
  | Just Like You | gprotab.net, just-like-you | 89 (arquivo: 95) | 35 de 52 | a gravação soa meio tom abaixo do arquivo (`baixado.gp`); `original.gp` é ele já corrigido. **A bateria vem de outra transcrição** (just-like-you-3, em `bateria.json`) |
  | Last to Know | gprotab.net, last-to-know | 139 (arquivo: 140) | 34 de 42 | **o baixo é inventado**, a partir da fundamental do piano e das guitarras. Nos refrões a melodia é a nota de baixo do coro |
  | Gone Forever | gprotab.net, gone-forever | 80 | sem trecho oficial | a transcrição só tem guitarra e voz: **baixo e bateria são inventados** |
  | Pain | gprotab.net, pain-2 | 80 | 50 de 70 | voz de um arranjo de piano (freemidi.org, 26314; `voz.json`). `original.gp` é o `baixado.gp` com o baixo reafinado, repetições por extenso e compassos fechados |
  | It's All Over | gprotab.net, it-s-all-over | 83,5 (arquivo: 85) | 45 de 58 | voz de um arranjo de piano (freemidi.org, 26313; `voz.json`) |
  | Afterlife | gprotab.net, afterlife | 110 | 55 de 65 | **a segunda metade dos dois versos (28 a 35 e 58 a 65) é linha nossa**: a transcrição não traz a voz ali. Está marcado na partitura |
  | Scream | guitarprotabs.org, 21205 | 130 | 48 de 58 | |
  | Carry On | gprotab.net, carry-on | 135 | **7 de 20** | **melodia não confirmada**: tom, acordes e andamento conferem, mas no refrão a medição quase não acha a melodia, talvez pelo coro em várias vozes. Muda de tom nos versos e refrões |
  | Acid Rain | gprotab.net, acid-rain | 90 a 185 | 21 de 27 | 6/4 a partir do compasso 10. **A nota longa do refrão foi corrigida**: a transcrição dizia uma nota abaixo do que a gravação canta |
  | I Won't See You Tonight (parte 1) | gprotab.net, i-won-t-see-you-tonight-part-1 | 60 a 68 | não deu para medir | **o trecho oficial é instrumental**: a voz não foi conferida, e tom e andamento conferem com pouca certeza |
  | Strength of the World | gprotab.net, strength-of-the-world-2 | 81 e 160 | 27 de 39 | a voz dos compassos 219 a 233 desceu uma oitava; no Difícil fica em cima |
  | Warmness on the Soul | gprotab.net, warmness-on-the-soul-2 | 118 (arquivo: 120) | 27 de 33 | |
  | Betrayed | guitarprotabs.org, 21179 | 130 (arquivo: 131) | 41 de 57 | |
  | Brompton Cocktail | guitarprotabs.org, 21182 | 150 | 55 de 62 | interlúdio (85 a 96) uma oitava acima da voz |
  | Burn It Down | guitarprotabs.org, 21183 | 175 (arquivo: 176) | 60 de 74 | onde M. Shadows descansa, o sax segue o coro do The Rev |
  | Sidewinder | gprotab.net, sidewinder | 123 | 27 de 41 | quase toda a voz está uma oitava acima, para caber no alto |
  | Chapter Four | gprotab.net, chapter-four | 192 (arquivo: 200) | 11 de 14 | |

  Nos 30 s, boa parte das notas que não batem cai em trechos de refrão em que a segunda voz canta junto, e a medição ouve uma ou outra.
  No Difícil: respostas curtas escolhidas à mão e conferidas com o acorde da banda, solos de guitarra onde a voz descansa e um trecho final uma oitava acima quando cabe.
  `cordas.py` precisa rodar depois de qualquer `compor.py` (traz as cordas da guitarra 3D).
- **Sem melodia da voz em nenhuma fonte aberta que achei**: Animal I Have Become, Riot, The Good Life, Break, Time of Dying, Get Out Alive, World So Cold (Three Days Grace);
  Hail to the King, Shepherd of Fire, Beast and the Harlot, A Little Piece of Heaven, Buried Alive, Natural Born Killer, Crimson Day, Save Me, Critical Acclaim, Lost (Avenged Sevenfold).
- **O Hooktheory não deve mais ser usado por programa**: o robots.txt dele barra robôs como este.
- **Ainda falta a voz**: versos, ponte e final de M.I.A. e a ponte de I Hate Everything About You. Nenhuma fonte aberta tem essas melodias. O Songsterr tem a de M.I.A.,
  mas baixar é recurso pago e os termos não deixam programa contornar isso: só com o arquivo baixado pela pessoa, ou com o áudio inteiro da música.

## The Jazz Police

`jazz-police/The Jazz Police - banda completa.pdf` é o original; as pastas têm as páginas e as notas de cada parte.

## Manhã no Curral (trilha do jogo de fazenda)

Original, feita para o jogo. Fá maior (som real), 100 bpm, 92 compassos (3 min 40), em loop.
Na pasta `fazenda-manha`:

- `compor.py`: a partitura (notas, forma, dinâmica). Escreve `partes/` e a entrada na `lista.json`.
- `gravar.py E:/Sax/amostras-cc0/vsco`: o áudio final em `audio/`, com a mixagem. `.ogg` para o jogo (repete sem emenda), `.wav` para editar, `-calma` sem percussão, `naipes/` separados.
- `instalar_sons.py` e `baixar.py`: sons novos no site e download das gravações (CC0; 276 MB, fora dos repositórios).

Ninguém ouviu durante a criação: volumes e equilíbrio foram acertados por medição.

## Ronda Noturna

Original para big band (funk, Ré menor no som real, 112 bpm, 92 compassos), pedida no estilo da "The Jazz Police",
com a mesma formação. `ronda-noturna/compor.py` escreve as 17 partes e a entrada na `lista.json`.
Criada sem ouvir: notas, tamanho dos compassos e alcance dos instrumentos foram conferidos por programa.
Níveis Fácil, Média e Difícil. A primeira melodia foi trocada: difícil demais e sem motivo que grudasse.

## Guitarra: corda e casa

`cordas.py` põe nas partes de guitarra a afinação e a tablatura do arquivo original, para a guitarra 3D tocar nas casas certas.
Rode depois de qualquer `compor.py` que refaça essas partes: `python cordas.py --leitor /e/Sax/_temp_voz/gp`.
