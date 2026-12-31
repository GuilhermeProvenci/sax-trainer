// As guitarras da tela (tools/build_guitars.py): corpo, madeira e ferragens mudam; o braço é o mesmo, e por isso
// a mão serve em todas.
export const MODELS = {
  classica: { name: 'Clássica', hint: 'Corte simples, bordo tigrado e dois captadores duplos' },
  tres: { name: 'Três captadores', hint: 'Dois chifres, escudo branco e alavanca' },
  metal: { name: 'Metal', hint: 'Preta de filetes prateados, ponte de travas' },
  jazz: { name: 'Semiacústica', hint: 'Cereja, com as duas bocas em f' },
  violao: { name: 'Violão de aço', hint: 'Tampo de abeto, boca com roseta' },
};
// a que combina com a parte: { sound, voice, title } como em guitar-desk.ts
export function modelFor({ sound = '', voice = '', title = '', chords = false } = {}) {
  if (/viol[aã]o|doze-cordas/i.test(`${voice} ${title}`)) return 'violao';
  if (chords || !voice) return 'classica';
  return { 'guitarra-metal': 'metal', 'guitarra-limpa': 'tres', guitarra: 'jazz' }[sound] ?? 'classica';
}
