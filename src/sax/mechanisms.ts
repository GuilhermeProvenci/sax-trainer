// O que cada mecanismo do sax é e como funciona, para o modo Mecanismos.
// Sem three.js e sem DOM. Quem se move com quem está em sax-linkage.ts; aqui só
// se diz que conjuntos do modelo formam cada mecanismo e o que mostrar deles.
//
// parts:  conjuntos (ou peças paradas) do mecanismo; also: vizinhos que ele arrasta
// with:   o que sai do lugar junto com ele; fixed: soldado, não se desmonta
// lift:   caminho de cada peça ao desmontar, quando não é o normal dela; kinds: o que listar
// shade:  o quanto o resto do sax aparece, quando não é só uma sombra
// demo:   passos [teclas, legenda, nota] - a nota só quando a digitação não a diz
// from:   de onde a câmera olha, quando o cálculo automático não serve

const RIGHT = ['R1', 'R2', 'R3'];
const LEFT = ['L1', 'L2', 'L3'];
const DOWN_TO_D = [...LEFT, ...RIGHT];
const DOWN_TO_C = [...DOWN_TO_D, 'RPC'];
const PALMS = ['OCT', 'PALM_D', 'PALM_Eb'];
const TOP_F = [...PALMS, 'SIDE_E', 'PALM_F'];

export interface Mechanism { id: string; name: string; key?: string; parts: string[]; also?: string[]; with?: string[]; [more: string]: any }
export const GROUPS: { id?: string; name?: string; items: Mechanism[]; [more: string]: any }[] = [
  { name: 'Mão esquerda', items: [
    {
      id: 'si', name: 'Si', key: 'L1', parts: ['B'], also: ['C_SMALL'],
      what: 'A primeira das três Marias de cima. Fecha o furo do Si.',
      how: 'O rubi fica no mesmo braço do copo, então o dedo empurra a sapatilha direto contra o furo. Um pé na lateral leva junto o copinho do Dó médio, que está logo acima.',
      finger: 'Indicador esquerdo',
      demo: [[[], 'Tudo aberto: o ar sai logo no alto do tubo.'], [['L1'], 'O copo do Si desce e leva o copinho do Dó.']],
    },
    {
      id: 'do-medio', name: 'Copinho do Dó médio', parts: ['C_SMALL'], also: ['B', 'A', 'BIS'],
      what: 'O menor copo da pilha. Nenhum dedo toca nele.',
      how: 'Ele fica no mesmo eixo do Si e do Lá e desce quando qualquer um dos dois desce. Por isso o Dó médio sai só com o dedo do Lá: este copo fecha e o furo do Si continua aberto.',
      finger: 'Vai junto com o Si ou com o Lá',
      demo: [[[], 'Aberto em repouso, a mola segura o copo no alto.'], [['L2'], 'O Lá puxa o copinho e o furo do Si fica livre.'], [['L1'], 'O Si também puxa o copinho.']],
    },
    {
      id: 'bis', name: 'Bis', key: 'BIS', parts: ['BIS'], also: ['B'],
      what: 'O rubi pequeno entre o Si e o Lá. Faz o Si♭ mais prático do sax.',
      how: 'O indicador aperta o Si e o Bis ao mesmo tempo, deitado entre os dois. O copo dele também desce com o Lá e com a barra do Fá♯: é esse segundo caminho que permite o Si♭ “1 e 1”, com um indicador de cada mão.',
      finger: 'Indicador esquerdo, junto com o Si',
      demo: [[['L1'], 'Só o Si.'], [['L1', 'BIS'], 'O Bis fecha mais um furo: desce meio tom.'], [['L1', 'R1'], 'Mesma nota pela mão direita: a barra do Fá♯ fecha o Bis.']],
    },
    {
      id: 'la', name: 'Lá', key: 'L2', parts: ['A'], also: ['BIS', 'C_SMALL'],
      what: 'A segunda Maria de cima. Um dedo só fecha três furos.',
      how: 'O copo do Lá está mais embaixo do que o rubi, na outra ponta do braço. Ao descer, o eixo dele empurra o Bis e o copinho do Dó, que ficam acima.',
      finger: 'Médio esquerdo',
      demo: [[['L1'], 'Com o Si apertado.'], [['L1', 'L2'], 'O Lá desce com o Bis.']],
    },
    {
      id: 'sol', name: 'Sol', key: 'L3', parts: ['G'], also: ['OCT_SWIVEL', 'OCT_BODY', 'OCT_NECK_PIN'],
      what: 'A terceira Maria de cima. Além de fechar o furo, escolhe a chave de oitava.',
      how: 'A posição dela comanda o balancim da oitava. Com o Sol fechado, o polegar abre o furinho do corpo. Com o Sol solto, abre o do tudel.',
      finger: 'Anelar esquerdo',
      demo: [[['L1', 'L2'], 'Com o Si e o Lá apertados.'], [LEFT, 'O Sol fecha o furo grande logo abaixo.']],
    },
    {
      id: 'sol-sustenido', name: 'Sol♯ articulado', key: 'G#', parts: ['GS_TOUCH', 'GS_CUP'], also: ['FS', 'F'],
      what: 'Duas peças separadas: a tecla do mindinho e o copo. O encontro delas é o truque.',
      how: 'O copo tem uma mola fraca que quer abrir, e a tecla tem uma mola forte que o segura fechado. Apertar a tecla solta o copo. Mas, se algum dedo da mão direita estiver apertado, a barra do Fá♯ mantém o copo fechado e o Sol♯ não escapa.',
      finger: 'Mindinho esquerdo',
      demo: [[LEFT, 'O copo fica fechado em repouso.'], [[...LEFT, 'G#'], 'A tecla solta o copo e ele se abre.'], [[...LEFT, 'G#', 'R1'], 'Tecla apertada, copo fechado: a barra do Fá♯ segura.', 'F4']],
    },
    {
      id: 'fa-frontal', name: 'Fá frontal', key: 'FRONT_F', parts: ['FRONT_F', 'FRONT_F_LEVER'], also: ['B', 'PALM_F'],
      what: 'O rubi acima do Si. Um atalho para o Fá agudo, sem usar a palma.',
      how: 'Ele faz duas coisas ao mesmo tempo: encosta no copo do Si, que fecha, e gira uma alavanca que levanta o copo do Fá de palma lá em cima.',
      finger: 'Indicador esquerdo, rolando para cima',
      demo: [[['OCT', 'L1'], 'Com o Si apertado.'], [['OCT', 'FRONT_F', 'L2'], 'O Si fecha e o copo do Fá de palma abre.']],
    },
  ] },
  { name: 'Polegar esquerdo', items: [
    {
      id: 'oitava', name: 'Chave de oitava', key: 'OCT', parts: ['OCT_THUMB', 'OCT_SWIVEL', 'OCT_BODY', 'OCT_NECK_PIN', 'OCT_NECK', 'BODY_VENT', 'NECK_VENT'], also: ['G'],
      from: [-1, 0.25, 0.75], lift: { BODY_VENT: [0, 0, 0], NECK_VENT: [0, 0, 0] },
      kinds: ['octave', 'neckVent', 'pin', 'vent', 'bodyVent', 'swivel', 'thumb'],
      what: 'Uma tecla e dois furinhos, um no corpo e um no tudel. Nunca os dois abertos.',
      how: 'O furinho faz a coluna de ar vibrar em duas metades, e a mesma digitação soa uma oitava acima. O balancim no meio decide qual abrir: de Ré a Sol♯ é o do corpo, do Lá para cima é o do tudel. Quem avisa o balancim é a chave do Sol.',
      finger: 'Polegar esquerdo',
      demo: [[LEFT, 'Sol, sem a oitava.'], [['OCT', ...LEFT], 'Sol fechado: abre o furinho do corpo.'], [['OCT', 'L1', 'L2'], 'Sol solto: o balancim troca para o furinho do tudel.']],
    },
  ] },
  { name: 'Palma esquerda', items: [
    {
      id: 'palma-re', name: 'Ré de palma', key: 'PALM_D', parts: ['PALM_D'],
      what: 'A primeira das três chaves de palma. Abre o primeiro furo dos agudos.',
      how: 'Funciona como uma gangorra: a palma empurra uma ponta e o copo levanta na outra. Em repouso, a mola mantém o furo fechado.',
      finger: 'Palma, perto da base do indicador esquerdo',
      demo: [[['OCT'], 'Dó♯ agudo, todos os dedos soltos.'], [['OCT', 'PALM_D'], 'O copo levanta: o tubo fica mais curto.']],
    },
    {
      id: 'palma-mib', name: 'Mi♭ de palma', key: 'PALM_Eb', parts: ['PALM_EB'], also: ['PALM_D'],
      what: 'Abre um furo acima do Ré de palma.',
      how: 'Mesma gangorra do Ré. As chaves de palma se somam: para o Mi♭, o Ré continua apertado.',
      finger: 'Palma, junto da base do indicador esquerdo',
      demo: [[['OCT', 'PALM_D'], 'Com o Ré de palma aberto.'], [PALMS, 'Mais um furo aberto, mais acima.']],
    },
    {
      id: 'palma-fa', name: 'Fá de palma', key: 'PALM_F', parts: ['PALM_F'], also: ['PALM_D', 'PALM_EB'],
      what: 'A mais alta das três de palma.',
      how: 'O braço é o mais comprido, porque o furo fica quase no topo do corpo. O mesmo copo também abre pelo Fá frontal.',
      finger: 'Palma, entre o polegar e o indicador esquerdos',
      demo: [[[...PALMS, 'SIDE_E'], 'Mi agudo.'], [TOP_F, 'O copo mais alto da palma se abre.']],
    },
  ] },
  { name: 'Mindinho esquerdo', items: [
    {
      id: 'do-sustenido-grave', name: 'Dó♯ grave', key: 'LPC', parts: ['LOW_CS_TOUCH', 'LOW_CS_CUP'], also: ['LOW_B'],
      what: 'Das três teclas graves do mindinho, a única que abre um furo.',
      how: 'A tecla e o copo ficam em eixos diferentes e se encontram num braço. O Si grave tem um braço que segura este copo: se as duas forem apertadas juntas, o Dó♯ fica fechado e a nota grave não vaza.',
      finger: 'Mindinho esquerdo',
      demo: [[DOWN_TO_C, 'Dó grave.'], [[...DOWN_TO_C, 'LPC'], 'O copo na curva se abre.'], [[...DOWN_TO_C, 'LPC', 'LPB'], 'Com o Si junto, o braço dele segura o copo fechado.', 'B3']],
    },
    {
      id: 'si-grave', name: 'Si grave', key: 'LPB', parts: ['LOW_B'], also: ['LOW_CS_CUP', 'GS_TOUCH'],
      what: 'Fecha o primeiro furo da campana.',
      how: 'O eixo comprido leva o movimento do mindinho, lá em cima, até a campana. O copo é largo porque, no fim do tubo cônico, os furos também são.',
      finger: 'Mindinho esquerdo',
      demo: [[DOWN_TO_C, 'Dó grave: o ar ainda sai pela campana aberta.'], [[...DOWN_TO_C, 'LPB'], 'Mais um furo fechado: desce meio tom.']],
    },
    {
      id: 'sib-grave', name: 'Si♭ grave', key: 'LPBb', parts: ['LOW_BB'], also: ['LOW_B'],
      what: 'A nota mais grave do sax. Com ela, todos os furos grandes ficam fechados.',
      how: 'Esta tecla leva a do Si junto, então um dedo só fecha os dois copos da campana. O ar percorre o tubo inteiro e só sai pela boca.',
      finger: 'Mindinho esquerdo',
      demo: [[[...DOWN_TO_C, 'LPB'], 'Si grave.'], [[...DOWN_TO_C, 'LPBb'], 'O Si♭ desce e arrasta o copo do Si.']],
    },
  ] },
  { name: 'Mão direita', items: [
    {
      id: 'fa', name: 'Fá', key: 'R1', parts: ['F'], also: ['FS', 'BIS'],
      what: 'A primeira das três Marias de baixo.',
      how: 'O pé do copo do Fá encosta na barra do Fá♯ e a leva junto. São dois furos fechados com um dedo.',
      finger: 'Indicador direito',
      demo: [[LEFT, 'Sol: mão esquerda fechada.'], [[...LEFT, 'R1'], 'O Fá desce e arrasta a barra do Fá♯.']],
    },
    {
      id: 'mi', name: 'Mi', key: 'R2', parts: ['E'], also: ['FS', 'F'],
      what: 'A segunda Maria de baixo.',
      how: 'Também tem um pé sobre a barra do Fá♯. Sozinho, sem o Fá, é ele que faz o Fá♯ comum: o copo dele desce, mas o que muda a nota é a barra.',
      finger: 'Médio direito',
      demo: [[[...LEFT, 'R1'], 'Fá.'], [[...LEFT, 'R1', 'R2'], 'Mais um furo fechado.'], [[...LEFT, 'R2'], 'Sem o Fá: a barra fecha sozinha e sai Fá♯.']],
    },
    {
      id: 're', name: 'Ré', key: 'R3', parts: ['D'], also: ['FS', 'E'],
      what: 'A terceira Maria de baixo.',
      how: 'Fecha o último furo do tubo reto. Daqui para baixo, só os mindinhos.',
      finger: 'Anelar direito',
      demo: [[[...LEFT, 'R1', 'R2'], 'Mi.'], [DOWN_TO_D, 'Os seis dedos principais apertados.']],
    },
    {
      id: 'barra', name: 'Barra do Fá♯', parts: ['FS'], also: ['F', 'E', 'D', 'GS_CUP', 'BIS'],
      what: 'O copo auxiliar que nenhum dedo aperta. É o centro da mecânica do sax.',
      how: 'Fá, Mi e Ré têm um pé apoiado nesta barra, e qualquer um deles a leva. Ela fecha o furo do Fá♯, segura o Sol♯ fechado e ainda empurra o Bis. Se ela não vedar bem, tudo abaixo do Sol falha.',
      finger: 'Vai junto com Fá, Mi ou Ré',
      demo: [[LEFT, 'Solta: o furo do Fá♯ está aberto.'], [[...LEFT, 'R2'], 'O pé do Mi leva a barra.'], [[...LEFT, 'R1'], 'O pé do Fá também.']],
    },
    {
      id: 'fa-sustenido', name: 'Fá♯ cromático', key: 'ALT_F#', parts: ['ALT_FS'], also: ['F'],
      what: 'Uma chave pequena entre as de baixo, para ir de Fá a Fá♯ sem trocar de dedo.',
      how: 'Com o Fá apertado, ela abre um furo atrás do tubo. O Fá não precisa sair, e a passagem fica limpa.',
      finger: 'Anelar direito',
      demo: [[[...LEFT, 'R1'], 'Fá.'], [[...LEFT, 'R1', 'ALT_F#'], 'O furo de trás se abre: sobe meio tom.']],
    },
    {
      id: 'fa-sustenido-agudo', name: 'Fá♯ agudo', key: 'HIGH_F#', parts: ['HIGH_FS_TOUCH', 'HIGH_FS_CUP'],
      what: 'O furo mais alto do corpo, aberto por uma tecla que está lá embaixo.',
      how: 'São dois eixos lado a lado. A tecla gira o de baixo, um braço passa o movimento para o outro, e o copo abre quase no topo do tubo.',
      finger: 'Anelar direito',
      demo: [[TOP_F, 'Fá agudo.'], [[...TOP_F, 'HIGH_F#'], 'O último copo se abre: é a nota mais aguda.']],
    },
  ] },
  { name: 'Laterais da mão direita', items: [
    {
      id: 'lateral-mi', name: 'Mi agudo', key: 'SIDE_E', parts: ['SIDE_E'],
      what: 'A lateral mais alta. Completa as chaves de palma.',
      how: 'Um eixo só, do tamanho de quase todo o corpo. O lado do indicador gira a ponta de baixo e o copo abre na de cima.',
      finger: 'Lado do indicador direito',
      demo: [[PALMS, 'Mi♭ agudo, com duas chaves de palma.'], [[...PALMS, 'SIDE_E'], 'O copo do alto se abre.']],
    },
    {
      id: 'lateral-do', name: 'Dó lateral', key: 'SIDE_C', parts: ['SIDE_C_TOUCH', 'SIDE_C_CUP'], also: ['B'],
      what: 'Outro jeito de fazer o Dó médio, bom para trinado com o Si.',
      how: 'O eixo comprido termina numa forquilha que levanta um copo curto, com eixo próprio. Em repouso a mola o deixa fechado.',
      finger: 'Lado do indicador direito',
      demo: [[['L1'], 'Si.'], [['L1', 'SIDE_C'], 'Um furo lateral se abre e o Si vira Dó.']],
    },
    {
      id: 'lateral-sib', name: 'Si♭ lateral', key: 'SIDE_Bb', parts: ['SIDE_BB_TOUCH', 'SIDE_BB_CUP'], also: ['A'],
      what: 'O Si♭ mais afinado e o mais usado em escalas.',
      how: 'É igual ao Dó lateral, uma tecla abaixo: o eixo empurra a forquilha, e ela levanta o copo.',
      finger: 'Lado do indicador direito',
      demo: [[['L1', 'L2'], 'Lá.'], [['L1', 'L2', 'SIDE_Bb'], 'O furo lateral se abre e o Lá sobe meio tom.']],
    },
  ] },
  { name: 'Mindinho direito', items: [
    {
      id: 'mib-grave', name: 'Mi♭ grave', key: 'RPEb', parts: ['LOW_EB'], also: ['LOW_C'],
      what: 'A tecla de cima do mindinho. Abre um furo.',
      how: 'Aqui apertar levanta o copo, ao contrário da vizinha de baixo. O rolete preto na borda deixa o dedo deslizar de uma para a outra.',
      finger: 'Mindinho direito',
      demo: [[DOWN_TO_D, 'Ré grave.'], [[...DOWN_TO_D, 'RPEb'], 'O copo de trás levanta: sobe meio tom.']],
    },
    {
      id: 'do-grave', name: 'Dó grave', key: 'RPC', parts: ['LOW_C'], also: ['LOW_EB'],
      what: 'A tecla de baixo do mindinho. Fecha o furo grande da curva.',
      how: 'O copo fica aberto em repouso e o mindinho o fecha. É pela curva de baixo que a água da respiração se junta, e este é um dos primeiros copos a vazar.',
      finger: 'Mindinho direito',
      demo: [[DOWN_TO_D, 'Ré grave.'], [DOWN_TO_C, 'O copo da curva fecha.']],
    },
  ] },
  { name: 'O corpo', items: [
    {
      id: 'corpo', name: 'Tubo e campana', parts: ['BODY', 'HOLES'], also: ['NECK', 'NECK_VENT', 'BODY_VENT', 'MOUTH', 'LIGATURE', 'REED'], fixed: true, shade: 0.55,
      what: 'Um cone de latão dobrado em U, que vai abrindo da boquilha até a campana.',
      how: 'O sax toca a coluna de ar que está dentro dele. Ela vai da boquilha até o primeiro furo aberto grande: fechar furos de cima para baixo alonga a coluna, e a nota desce.',
      demo: [[[], 'Tudo aberto: coluna curta, nota aguda.'], [['L1', 'L2'], 'Dois dedos: a coluna passa do Lá.'], [[...LEFT, 'R1'], 'O ar já desce até a mão direita.'], [DOWN_TO_D, 'O tubo reto está todo fechado.'], [[...DOWN_TO_C, 'LPBb'], 'Tubo inteiro: a nota mais grave.']],
    },
    {
      id: 'furos', name: 'Chaminés dos furos', parts: ['HOLES'], also: ['BODY'], fixed: true, shade: 0.55,
      what: 'Os anéis de latão em volta de cada furo, onde a sapatilha encosta.',
      how: 'A borda precisa ser lisa e plana: uma fresta da espessura de um papel já estraga os graves. Os furos crescem para baixo porque o tubo também cresce.',
      demo: [[[], 'Furos abertos: o ar sai por eles.'], [DOWN_TO_D, 'Copos fechados: as sapatilhas vedam as bordas.']],
    },
    {
      id: 'tudel', name: 'Tudel', parts: ['NECK'], with: ['NECK_VENT', 'OCT_NECK', 'MOUTH', 'LIGATURE', 'REED'], also: ['BODY', 'POSTS', 'BODY_VENT'], from: [-0.3, 0.16, 1],
      lift: { NECK: [0, 30, 0], NECK_VENT: [0, 30, 0], OCT_NECK: [8, 92, 0], MOUTH: [-34, 43, 0], LIGATURE: [-76, 59, 0], REED: [-43, 19, 0] },
      kinds: ['octave', 'neckVent', 'holders', 'neck', 'tenon', 'cork', 'mouth', 'ligature', 'reed'],
      what: 'O cano curvo de cima, que sai do corpo para guardar no estojo.',
      how: 'A espiga desce no encaixe do corpo e um parafuso aperta em volta dela. Na outra ponta, a cortiça segura a boquilha: enfiar mais sobe a afinação, tirar um pouco desce. Em cima vai o furinho de oitava, com a chave em forma de anel.',
    },
    {
      id: 'boquilha', name: 'Boquilha e braçadeira', parts: ['MOUTH', 'LIGATURE'], with: ['REED'], also: ['NECK', 'NECK_VENT'], from: [-0.3, 0.2, 1],
      lift: { REED: [-47, -12, 0] },
      kinds: ['mouth', 'ligature', 'reed'],
      what: 'A peça que vai à boca e o anel que prende a palheta nela.',
      how: 'Embaixo da boquilha há uma janela, e a palheta a cobre quase toda. A folga que sobra na ponta é por onde o ar entra. A braçadeira aperta a palheta com dois parafusos e deixa a ponta livre para vibrar.',
    },
    {
      id: 'palheta', name: 'Palheta', parts: ['REED'], with: ['LIGATURE'], also: ['MOUTH', 'NECK', 'NECK_VENT'], from: [-0.3, -0.25, 1],
      lift: { LIGATURE: [-43, 17, 0] },
      kinds: ['reed', 'ligature'],
      what: 'Uma lâmina de cana. É ela que faz o som.',
      how: 'O sopro faz a ponta fina bater contra a boquilha centenas de vezes por segundo: no Lá médio, umas 260 vezes. O tubo e as chaves só escolhem que nota essa vibração vira. Ela gasta: quando fica mole ou lasca, troca-se.',
    },
    {
      id: 'protetores', name: 'Protetores dos graves', parts: ['GUARDS'], also: ['LOW_B', 'LOW_BB', 'LOW_CS_CUP', 'LOW_C'],
      what: 'As grades sobre os copos grandes.',
      how: 'Protegem os copos de batidas e servem de batente: o feltro do parafuso, em cima de cada um, regula quanto o copo abre. Pouca abertura deixa a nota abafada, muita deixa desafinada.',
      demo: [[[...DOWN_TO_C, 'LPBb'], 'Copos da campana fechados.'], [DOWN_TO_D, 'Ao soltar, eles sobem até o batente da grade.']],
    },
    {
      id: 'colunas', name: 'Colunas', parts: ['POSTS'], also: ['BODY'], fixed: true,
      what: 'Os postes soldados no tubo que seguram os eixos.',
      how: 'Cada eixo gira entre duas colunas. Uma mola de agulha sai de uma delas e empurra a chave de volta quando o dedo solta. Se uma coluna entorta, a chave prende.',
    },
    {
      id: 'apoios', name: 'Apoios e argola', parts: ['THUMBS', 'STRAP'], also: ['BODY'], fixed: true, from: [-1, 0.15, -0.5],
      what: 'Onde o sax descansa: apoio do polegar esquerdo, gancho do direito e a argola da correia.',
      how: 'A correia carrega o peso pela argola. O polegar direito só empurra o sax para a frente, sem levantar, e o esquerdo fica no botão preto, pronto para rolar até a chave de oitava.',
    },
  ] },
];

export const MECHANISMS = GROUPS.flatMap((g) => g.items);
for (const m of MECHANISMS) { m.also ??= []; m.with ??= []; }
const BY_PART = new Map();
for (const m of MECHANISMS) for (const part of m.parts) if (!BY_PART.has(part) || m.parts.length === 1) BY_PART.set(part, m);
export const mechanismOf = (part) => BY_PART.get(part) ?? null;

// Do que as chaves são feitas: nome e para que serve.
export const PIECES = {
  touch: { name: 'Rubi', about: 'Onde o dedo aperta.' },
  roller: { name: 'Rolete', about: 'Gira para o dedo escorregar até a tecla vizinha.' },
  arm: { name: 'Eixo e braço', about: 'Gira entre as colunas e leva o movimento do dedo até o copo.' },
  cup: { name: 'Copo', about: 'A tampa de latão que segura a sapatilha.' },
  pad: { name: 'Sapatilha', about: 'Disco de feltro com couro. É ela que veda o furo.' },
  resonator: { name: 'Ressonador', about: 'O disco de metal no centro devolve o som para dentro do tubo.' },
  thumb: { name: 'Tecla do polegar', about: 'A única parte que se aperta.' },
  swivel: { name: 'Balancim', about: 'Escolhe qual dos dois furinhos vai abrir.' },
  vent: { name: 'Tampa do corpo', about: 'Abre o furinho do corpo, de Ré a Sol♯.' },
  pin: { name: 'Pino', about: 'Sobe até o tudel e empurra o anel da chave de cima.' },
  octave: { name: 'Chave do tudel', about: 'O anel abraça o tudel e a ponta tampa o furinho de cima.' },
  neckVent: { name: 'Furo do tudel', about: 'Um tubinho soldado, furado até dentro do tudel. É aqui que a ponta da chave tampa.' },
  bodyVent: { name: 'Furo do corpo', about: 'O outro furinho, igual, no alto do corpo.' },
  holders: { name: 'Suportes da chave', about: 'Soldados no tudel. Num deles passa o eixo em que a chave gira.' },
  neck: { name: 'Tudel', about: 'O começo do cone, já se alargando.' },
  tenon: { name: 'Espiga', about: 'A ponta lisa que entra no corpo sem deixar passar ar.' },
  cork: { name: 'Cortiça', about: 'Veda e segura a boquilha. Leva um pouco de graxa.' },
  mouth: { name: 'Boquilha', about: 'A câmara dentro dela muda o timbre.' },
  ligature: { name: 'Braçadeira', about: 'Prende a palheta com dois parafusos.' },
  reed: { name: 'Palheta', about: 'A lâmina de cana que vibra.' },
};

export const CUP_NAMES = {
  HIGH_FS_CUP: 'Fá♯ agudo', PALM_F: 'Fá de palma', SIDE_E: 'Mi agudo', PALM_EB: 'Mi♭ de palma', PALM_D: 'Ré de palma',
  C_SMALL: 'Dó médio', B: 'Si', SIDE_C_CUP: 'Dó lateral', BIS: 'Bis', A: 'Lá', SIDE_BB_CUP: 'Si♭ lateral', G: 'Sol',
  GS_CUP: 'Sol♯', FS: 'Fá♯', ALT_FS: 'Fá♯ cromático', F: 'Fá', E: 'Mi', D: 'Ré', LOW_EB: 'Mi♭ grave', LOW_C: 'Dó grave',
  LOW_CS_CUP: 'Dó♯ grave', LOW_B: 'Si grave', LOW_BB: 'Si♭ grave',
};
