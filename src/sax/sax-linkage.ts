// Lógica do mecanismo do sax alto: teclas apertadas -> o que cada conjunto faz.
// Sem three.js (dá para portar). Cada valor vai de 0 (repouso, mola) a 1 (acionado).
// Aceita um Set de teclas ou uma função tecla -> profundidade 0..1 (movimento).
//
// "Acionado" depende do copo: os que ficam abertos em repouso FECHAM (B, A, G, F,
// E, D, F♯ auxiliar, bis, dó médio e os graves C, B, B♭); os que a mola mantém
// fechados ABREM (palma, laterais, G♯, E♭, C♯ grave, F♯ cromático e agudo).

export function solveLinkage(pressed) {
  const on = typeof pressed === 'function' ? pressed : (key) => (pressed.has(key) ? 1 : 0);
  const any = (...values) => Math.max(...values);

  // --- empilhamento inferior: F, E e D têm um pé que arrasta a barra do F♯
  const F = on('R1');
  const E = on('R2');
  const D = on('R3');
  const FS = any(F, E, D);

  // --- empilhamento superior
  const B = any(on('L1'), on('FRONT_F'));   // a pérola do F frontal se apoia no copo do Si
  const A = on('L2');
  const G = on('L3');
  const C_SMALL = any(B, A);                // Si ou Lá sozinhos já fecham o copo pequeno
  const BIS = any(on('BIS'), A, FS);        // Lá fecha o bis; a barra do F♯ também (B♭ "1 e 1")

  // --- mesa do mindinho esquerdo
  const LOW_BB = on('LPBb');
  const LOW_B = any(on('LPB'), LOW_BB);     // o B♭ grave leva o copo do Si junto
  const LOW_CS_TOUCH = on('LPC');
  const LOW_CS_CUP = LOW_CS_TOUCH * (1 - LOW_B); // braço do Si grave segura o C♯ fechado
  // G♯ articulado: C♯, B e B♭ graves também soltam o G♯, mas a barra do F♯ o
  // mantém fechado enquanto qualquer dedo da mão direita estiver apertado.
  const GS_TOUCH = any(on('G#'), LOW_CS_TOUCH, LOW_B);
  const GS_CUP = GS_TOUCH * (1 - FS);

  // --- oitava: um polegar, dois ouvidos. Com o Sol fechado abre o do corpo (D–G♯);
  // com o Sol aberto abre o do tudel (A para cima). Nunca os dois.
  const OCT = on('OCT');
  const OCT_BODY = OCT * G;
  const OCT_NECK = OCT * (1 - G);

  return {
    C_SMALL, B, BIS, A, G, GS_TOUCH, GS_CUP, FS, F, E, D,
    LOW_EB: on('RPEb'), LOW_C: on('RPC'), LOW_CS_TOUCH, LOW_CS_CUP, LOW_B, LOW_BB,
    ALT_FS: on('ALT_F#'),
    HIGH_FS_TOUCH: on('HIGH_F#'), HIGH_FS_CUP: on('HIGH_F#'),
    SIDE_E: on('SIDE_E'),
    SIDE_C_TOUCH: on('SIDE_C'), SIDE_C_CUP: on('SIDE_C'),
    SIDE_BB_TOUCH: on('SIDE_Bb'), SIDE_BB_CUP: on('SIDE_Bb'),
    PALM_D: on('PALM_D'), PALM_EB: on('PALM_Eb'),
    PALM_F: any(on('PALM_F'), on('FRONT_F')), // o F frontal levanta o mesmo copo
    FRONT_F: on('FRONT_F'), FRONT_F_LEVER: on('FRONT_F'),
    OCT_THUMB: OCT, OCT_SWIVEL: OCT, OCT_BODY, OCT_NECK_PIN: OCT_NECK, OCT_NECK,
  };
}

// Copos na ordem do tubo, do mais agudo ao mais grave. `open`: aberto em repouso.
export const CUPS = [
  { id: 'HIGH_FS_CUP', open: false }, { id: 'PALM_F', open: false }, { id: 'SIDE_E', open: false },
  { id: 'PALM_EB', open: false }, { id: 'PALM_D', open: false }, { id: 'C_SMALL', open: true },
  { id: 'B', open: true }, { id: 'SIDE_C_CUP', open: false }, { id: 'BIS', open: true },
  { id: 'A', open: true }, { id: 'SIDE_BB_CUP', open: false }, { id: 'G', open: true },
  { id: 'GS_CUP', open: false }, { id: 'FS', open: true }, { id: 'ALT_FS', open: false },
  { id: 'F', open: true }, { id: 'E', open: true }, { id: 'D', open: true },
  { id: 'LOW_EB', open: false }, { id: 'LOW_C', open: true }, { id: 'LOW_CS_CUP', open: false },
  { id: 'LOW_B', open: true }, { id: 'LOW_BB', open: true },
];

// Que furos estão abertos para um conjunto de teclas.
export function openHoles(pressed) {
  const state = solveLinkage(pressed);
  return CUPS.filter((c) => (c.open ? state[c.id] < 0.5 : state[c.id] > 0.5)).map((c) => c.id);
}
