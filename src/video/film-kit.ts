// Onde a bateria fica no palco dos vídeos e os planos de câmera dela e dos dois juntos.
// O sax fica no centro da cena, na altura de quem toca em pé; a bateria, atrás e ao lado, de frente
// para a plateia. Tudo em metros. Sem DOM nem 3D: tools/test_film_kit.mjs confere.
export const KIT = { at: [0.62, -1.08, -1.75], turn: Math.PI };

// Um ponto da bateria (x para a direita de quem toca, z para as costas dele) no palco.
export const onStage = ([x, y, z]) => [KIT.at[0] - x, KIT.at[1] + y, KIT.at[2] - z];
// az: 0 atrás de quem toca, 180 na plateia. fit: meia largura que precisa caber na tela.
const place = ({ at, az, ...shot }) => ({ meters: true, see: 'kit', ...shot, at: onStage(at), az: az + KIT.turn * 180 / Math.PI });
const plan = (a, b) => ({ a: place(a), b: place({ ...a, ...b }) });
const swing = (s, slow) => Math.sin(s / slow);

// layout: o da bateria montada (drum-layout.ts); os planos seguem as peças que ela tem.
export function kitCameras(layout) {
  const { kicks, snare, hat, cymbals, floors, toms, reach, two } = layout;
  const kick = kicks[0], face = kick.z - kick.H / 2;
  const crash = cymbals.find((c) => c.id === 'ataqueD') ?? cymbals.find((c) => c.type === 'ataque') ?? cymbals[0];
  const top = Math.max(...cymbals.map((c) => c.at[1])), wide = reach * 0.98;
  const whole = { at: [0, top * 0.5, 0.05], fit: wide, whole: true };
  const HERO = plan({ ...whole, az: 208, el: 9, dist: 3.5, envY: 0.4 }, { az: 172, el: 13, dist: 3.2, envY: 2.2 });
  const SEAT = plan({ at: [0, 0.58, -0.02], fit: reach * 0.92, whole: true, az: 7, el: 37, dist: 2.75, envY: 1 }, { az: -7, el: 34, dist: 2.6, envY: 2.4 });
  const FEET = plan({ at: [two ? -0.02 : kick.x - 0.02, 0.19, 0.18], fit: two ? 0.5 : 0.36, az: 19, el: 30, dist: 1.25, envY: 1.4 }, { az: 10, el: 26, dist: 1.12, envY: 2.6 });
  const HANDS = plan({ at: [(snare.at[0] + hat.at[0]) / 2, 0.72, 0.34], fit: 0.5, az: -42, el: 34, dist: 1.6, envY: 2 }, { az: -24, el: 30, dist: 1.42, envY: 3 });
  const CRASH = plan({ at: [crash.at[0], crash.at[1] - 0.12, crash.at[2]], fit: 0.5, az: 64, el: 17, dist: 1.8, envY: 3 }, { az: 40, el: 21, dist: 1.6, envY: 4.2 });
  const KICK = plan({ at: [kick.x, kick.y + 0.06, face], fit: 0.42, az: 206, el: 5, dist: 1.7, envY: 0.8 }, { az: 178, el: 3, dist: 1.45, envY: 2 });
  const right = floors[0] ?? toms.at(-1) ?? snare;
  const TOMS = plan({ at: [right.at[0] * 0.55, 0.78, 0.12], fit: 0.62, az: 38, el: 33, dist: 1.9, envY: 5 }, { az: 16, el: 36, dist: 1.8, envY: 6 });
  return {
    cinema: { shots: [HERO, SEAT, HANDS, KICK, CRASH, FEET, TOMS, HERO, HANDS, FEET] },
    calm: { orbit: (s) => place({ ...whole, az: 188 + 30 * swing(s, 9), el: 11 + 4 * swing(s, 13), dist: 3.4 + 0.15 * swing(s, 11), envY: s * 0.14 }) },
    seat: { orbit: (s) => place({ ...SEAT_AT, fit: reach * 0.92, az: 7 * swing(s, 8), el: 36 + 2 * swing(s, 12), dist: 2.7, envY: s * 0.1 }) },
    feet: { shots: [FEET, KICK] },
    half: { shots: [HERO, SEAT] },
    own: { HERO, SEAT, FEET, HANDS, CRASH, KICK, TOMS },
  };
}
const SEAT_AT = { at: [0, 0.58, -0.02], whole: true };

// Os dois no mesmo palco. sax: as câmeras dele (film.ts).
export function duoCameras(layout, sax) {
  const kit = kitCameras(layout), { HERO, SEAT, FEET, HANDS, CRASH, KICK } = kit.own;
  const both = (a, b) => ({ a: { meters: true, see: 'both', whole: true, ...a }, b: { meters: true, see: 'both', whole: true, ...a, ...b } });
  const STAGE = both({ at: [0.26, -0.27, -0.3], fit: 0.86, az: -11, el: 6, dist: 2.95, envY: 0 }, { az: 5, el: 8, dist: 2.75, envY: 1.8 });
  const LOW = both({ at: [0.26, -0.3, -0.4], fit: 0.86, az: 9, el: 1, dist: 3.3, envY: 2 }, { az: -6, el: 3, dist: 3, envY: 3.4 });
  const BEHIND = both({ at: [0.42, -0.24, -1], fit: 0.95, az: 157, el: 13, dist: 3.1, envY: 3 }, { az: 164, el: 11, dist: 2.85, envY: 4.4 });
  const play = sax.hands?.shots ?? [], close = sax.detail?.shots ?? [];
  return {
    cinema: { shots: [STAGE, play[0], HERO, play[1], HANDS, LOW, FEET, play[2], BEHIND, close[1], KICK, STAGE, CRASH, play[0], SEAT].filter(Boolean) },
    stage: { orbit: (s) => ({ ...STAGE.a, az: -4 + 10 * swing(s, 10), el: 6 + 2 * swing(s, 14), dist: 3 + 0.12 * swing(s, 12), envY: s * 0.12 }) },
    split: { split: [sax.calm ?? { shots: null }, kit.half] },
  };
}

export const KIT_CAMERAS = { cinema: ['Como um clipe', 'Troca de plano: kit inteiro, mãos, pedais e pratos'], calm: ['Kit inteiro', 'Vista da plateia, sem cortes'], seat: ['Do banco', 'A vista de quem toca'], feet: ['Bumbo e pedais', 'De perto, para ver os pés'] };
export const DUO_CAMERAS = { cinema: ['Como um clipe', 'Troca de plano entre o sax, a bateria e os dois'], stage: ['No palco', 'O sax na frente e a bateria atrás, sem cortes'], split: ['Lado a lado', 'A tela dividida, um de cada lado'] };

// ---------------------------------------------------------------- guitarra no palco do vídeo
// A guitarra é segurada na frente de quem toca; o ponto de referência é o corpo dela.
// Tudo em metros. tools/test_film_kit.mjs confere as da bateria; as da guitarra seguem a mesma ideia.
export const GUITAR = { at: [0.25, -0.4, -1.9], turn: Math.PI };

const guitarPlace = ({ at, az, ...shot }) => ({ meters: true, see: 'guitar', ...shot, at: [GUITAR.at[0] + at[0], GUITAR.at[1] + at[1], GUITAR.at[2] + at[2]], az: az + GUITAR.turn * 180 / Math.PI });
const guitarPlan = (a, b) => ({ a: guitarPlace(a), b: guitarPlace({ ...a, ...b }) });
const guitarSwing = (s, slow) => Math.sin(s / slow);

const GUITAR_HERO = guitarPlan({ at: [0, 0, 0], fit: 0.8, whole: true, az: 20, el: 6, dist: 3.2, envY: 0.2 }, { az: 10, el: 9, dist: 2.9, envY: 1.8 });
const GUITAR_HANDS = guitarPlan({ at: [0.15, 0.3, -0.1], fit: 0.5, az: -30, el: 25, dist: 1.6, envY: 1.2 }, { az: -15, el: 28, dist: 1.4, envY: 2.4 });
const GUITAR_DETAIL = guitarPlan({ at: [0, 0.6, -0.3], fit: 0.4, az: 45, el: 15, dist: 1.1, envY: 0.6, macro: true }, { az: 60, el: 10, dist: 1.0, envY: 1.4 });
const GUITAR_BODY = guitarPlan({ at: [-0.1, -0.3, 0.1], fit: 0.6, az: 160, el: 5, dist: 2.2, envY: 1 }, { az: 140, el: 8, dist: 2.0, envY: 2.2 });

export function guitarCameras() {
  return {
    cinema: { shots: [GUITAR_HERO, GUITAR_HANDS, GUITAR_DETAIL, GUITAR_BODY, GUITAR_HERO, GUITAR_HANDS] },
    calm: { orbit: (s) => ({ ...GUITAR_HERO.a, az: 20 + 15 * guitarSwing(s, 10), el: 6 + 3 * guitarSwing(s, 14), dist: 3.1 + 0.2 * guitarSwing(s, 12), envY: s * 0.12 }) },
    hands: { shots: [GUITAR_HANDS, GUITAR_DETAIL, GUITAR_HANDS] },
    detail: { shots: [GUITAR_DETAIL, GUITAR_BODY] },
    own: { HERO: GUITAR_HERO, HANDS: GUITAR_HANDS, DETAIL: GUITAR_DETAIL, BODY: GUITAR_BODY },
  };
}

export const GUITAR_CAMERAS = {
  cinema: ['Como um clipe', 'Troca de plano: guitarra inteira, mãos, cordas e corpo'],
  calm: ['Guitarra inteira', 'Uma volta lenta, sem cortes'],
  hands: ['Mãos', 'De perto, para ver a digitação'],
  detail: ['Detalhes', 'Cordas, trastes e corpo bem de perto'],
};
