import { HARD_SONGS } from './hard-songs.ts';

// Melodias em domínio público, escritas para sax alto, e um estudo original.
// Cada nota é altura + duração: w=4 h=2 q=1 e=½ s=¼ t=⅛ de semínima, r = pausa,
// "." = pontuada, "3" = em quiáltera de três, "~" = ligada à seguinte.
// key: sustenidos (+) ou bemóis (−) na clave.
const LENGTH = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25, t: 0.125 };
const LINK = '~';

// Uma sequência toda da mesma figura: run('s', 'E5 D#5 …')
const run = (value, notes) => notes.trim().split(/\s+/).map((n) => (n === '|' ? n : n + value)).join(' ');
const twice = (bar) => `${bar} ${bar}`;

const SOURCES = [
  {
    id: 'ode', key: 1, title: 'Ode à alegria', by: 'Beethoven', meter: '4/4', bpm: 104,
    score: `B4q B4q C5q D5q | D5q C5q B4q A4q | G4q G4q A4q B4q | B4q. A4e A4h |
            B4q B4q C5q D5q | D5q C5q B4q A4q | G4q G4q A4q B4q | A4q. G4e G4h`,
  },
  {
    id: 'sino', key: 1, title: 'Bate o sino (refrão)', by: 'Pierpont', meter: '4/4', bpm: 132,
    score: `B4q B4q B4h | B4q B4q B4h | B4q D5q G4q. A4e | B4w |
            C5q C5q C5q. C5e | C5q B4q B4q B4e B4e | B4q A4q A4q B4q | A4h D5h |
            B4q B4q B4h | B4q B4q B4h | B4q D5q G4q. A4e | B4w |
            C5q C5q C5q. C5e | C5q B4q B4q B4e B4e | D5q D5q C5q A4q | G4w`,
  },
  {
    id: 'brilha', key: 1, title: 'Brilha, brilha, estrelinha', by: 'tradicional', meter: '4/4', bpm: 100,
    score: `G4q G4q D5q D5q | E5q E5q D5h | C5q C5q B4q B4q | A4q A4q G4h |
            D5q D5q C5q C5q | B4q B4q A4h | D5q D5q C5q C5q | B4q B4q A4h |
            G4q G4q D5q D5q | E5q E5q D5h | C5q C5q B4q B4q | A4q A4q G4h`,
  },
  {
    id: 'saints', key: 1, title: 'When the Saints Go Marching In', by: 'tradicional', meter: '4/4', bpm: 138,
    score: `rq G4q B4q C5q | D5w | rq G4q B4q C5q | D5w | rq G4q B4q C5q | D5h B4h | G4h B4h | A4w |
            rq B4q B4q A4q | G4h. G4q | B4h D5q D5q | D5q C5h. | rq B4q B4q C5q | D5h B4h | G4h A4h | G4w`,
  },
  {
    id: 'parabens', key: 1, title: 'Parabéns a você', by: 'Hill', meter: '3/4', bpm: 100, pickup: 1,
    score: `D4e D4e | E4q D4q G4q | F#4h D4e D4e | E4q D4q A4q | G4h D4e D4e |
            D5q B4q G4q | F#4q E4q C5e C5e | B4q G4q A4q | G4h`,
  },
  {
    id: 'noite', key: 1, title: 'Noite feliz', by: 'Gruber', meter: '3/4', bpm: 92,
    score: `D5q. E5e D5q | B4h. | D5q. E5e D5q | B4h. | A5h A5q | F#5h. | G5h G5q | D5h. |
            E5h E5q | G5q. F#5e E5q | D5q. E5e D5q | B4h. | E5h E5q | G5q. F#5e E5q | D5q. E5e D5q | B4h. |
            A5h A5q | C6q. A5e F#5q | G5h. | B5h. | G5q D5q B4q | D5q. C5e A4q | G4h.`,
  },
  {
    id: 'greensleeves', title: 'Greensleeves', by: 'tradicional', meter: '6/8', bpm: 72, pickup: 0.5,
    score: `A4e | C5q D5e E5e. F5s E5e | D5q B4e G4e. A4s B4e | C5q A4e A4e. G#4s A4e | B4q G#4e E4q A4e |
            C5q D5e E5e. F5s E5e | D5q B4e G4e. A4s B4e | C5e. B4s A4e G#4e. F#4s G#4e | A4q. A4q. |
            G5q. G5e. F#5s E5e | D5q B4e G4e. A4s B4e | C5q A4e A4e. G#4s A4e | B4q G#4e E4q. |
            G5q. G5e. F#5s E5e | D5q B4e G4e. A4s B4e | C5e. B4s A4e G#4e. F#4s G#4e | A4h.`,
  },
  {
    id: 'montanha', title: 'No salão do rei da montanha', by: 'Grieg', meter: '4/4', bpm: 138, key: 1, hard: true,
    score: (() => {
      const low = `${run('e', 'E4 F#4 G4 A4 B4 G4')} B4q | A#4e F#4e A#4q A4e F4e A4q | ${run('e', 'E4 F#4 G4 A4 B4 G4 B4 E5')} | D5e B4e G4e B4e D5h`;
      const mid = `${run('e', 'B4 C#5 D#5 E5 F#5 D#5')} F#5q | G5e D#5e G5q F#5e D#5e F#5q`;
      const top = `${run('e', 'E5 F#5 G5 A5 B5 G5')} B5q | A#5e F#5e A#5q A5e F5e A5q | ${run('e', 'E5 F#5 G5 A5 B5 G5 B5 E6')}`;
      return [low, low, mid, mid.replace(/F#5e D#5e F#5q$/, 'F#5h'), top, 'D6e B5e G5e B5e D6h', top, 'D6e B5e G5e B5e E6h'].join(' | ');
    })(),
  },
  {
    id: 'turca', title: 'Marcha turca (tema)', by: 'Mozart', meter: '2/4', bpm: 112, pickup: 1, hard: true,
    score: (() => {
      const theme = 'B4s A4s G#4s A4s | C5e re D5s C5s B4s C5s | E5e re F5s E5s D#5s E5s | B5s A5s G#5s A5s B5s A5s G#5s A5s |';
      const scale = 'G5e G5e A5s G5s F5s E5s | D5q';
      const lower = 'E5e E5e F5s E5s D5s C5s | B4q';
      return `${theme} C6q A5e C6e | B5e A5e G5e A5e | B5e A5e G5e A5e | B5e A5e G5e F#5e | E5q E5e F5e |
        ${scale} E5e F5e | ${scale} C5e D5e | ${lower} C5e D5e | ${lower} ${theme}
        C6q A5e B5e | C6e B5e A5e G#5e | A5e E5e F5e D5e | C5q B4q | A4q`;
    })(),
  },
  {
    id: 'entertainer', title: 'The Entertainer (tema)', by: 'Scott Joplin', meter: '2/4', bpm: 76, pickup: 0.5, hard: true,
    score: (() => {
      const call = 'E4s C5e E4s C5e E4s C5s~ |';
      const answer = 'C5q rs C5s D5s D#5s | E5s C5s D5s E5e B4s D5e |';
      return `D4s D#4s | ${call} ${answer} C5q. D4s D#4s | ${call} C5q. A4s G4s | F#4s A4s C5s E5e D5s C5s A4s | D5q. D4s D#4s |
        ${call} ${answer} C5q. C5s D5s | E5s C5s D5s E5e C5s D5s C5s | E5s C5s D5s E5e C5s D5s C5s | E5s C5s D5s E5e B4s D5e | C5q.`;
    })(),
  },
  {
    id: 'preludio', title: 'Prelúdio da suíte nº 1 (abertura)', by: 'Bach', meter: '4/4', bpm: 66, key: -1, mode: 'maior', hard: true,
    score: [
      twice(run('s', 'F4 C5 A5 G5 A5 C5 A5 C5')), twice(run('s', 'F4 D5 Bb5 A5 Bb5 D5 Bb5 D5')), twice(run('s', 'F4 E5 Bb5 A5 Bb5 E5 Bb5 E5')),
      run('s', 'F4 F5 A5 G5 A5 F5 A5 F5 F4 F5 A5 G5 A5 F5 A5 E5'), run('s', 'F4 D5 A5 G5 A5 F5 E5 F5 D5 F5 E5 F5 A4 C5 B4 A4'),
      twice(run('s', 'B4 F5 G5 F5 G5 F5 G5 F5')), run('s', 'E5 G5 C6 B5 C6 G5 F5 G5 E5 G5 F5 G5 C5 E5 D5 C5'),
      twice(run('s', 'D4 A4 F5 E5 F5 A4 F5 A4')), run('s', 'D4 B4 C5 D5 C5 B4 A4 G4 F5 E5 D5 C6 B5 A5 G5 F5'),
      run('s', 'E5 D5 C5 C6 G5 C6 E5 G5 C5 D5 E5 G5 F5 E5 D5 C5'), 'C5w',
    ].join(' | '),
  },
  {
    id: 'besouro', title: 'O voo do besouro (arranjo)', by: 'Rimsky-Korsakov', meter: '2/4', bpm: 144, hard: true,
    score: (() => {
      const low = run('s', 'E5 D#5 D5 C#5 C5 F5 E5 D#5 | E5 D#5 D5 C#5 C5 C#5 D5 D#5');
      const lowTurn = run('s', 'E5 D#5 D5 C#5 D5 C#5 C5 B4 | C5 C#5 D5 D#5 E5 F5 E5 D#5');
      const high = run('s', 'A5 G#5 G5 F#5 F5 Bb5 A5 G#5 | A5 G#5 G5 F#5 F5 F#5 G5 G#5');
      const highTurn = run('s', 'A5 G#5 G5 F#5 G5 F#5 F5 E5 | F5 F#5 G5 G#5 A5 Bb5 A5 G#5');
      return [
        run('s', 'E6 D#6 D6 C#6 D6 C#6 C6 B5 | C6 B5 Bb5 A5 G#5 G5 F#5 F5 | E5 D#5 D5 C#5 D5 C#5 C5 B4 | C5 B4 Bb4 A4 G#4 G4 F#4 F4'),
        run('s', 'E4 F4 E4 D#4 E4 F4 E4 D#4 | E4 F4 F#4 G4 G#4 A4 Bb4 B4 | C5 C#5 D5 D#5 E5 F5 E5 D#5'),
        low, low, lowTurn, lowTurn, high, high, highTurn, highTurn, low, lowTurn,
        run('s', 'E5 F5 F#5 G5 G#5 A5 Bb5 B5 | C6 C#6 D6 D#6 E6 D#6 D6 C#6 | C6 B5 Bb5 A5 G#5 G5 F#5 F5 | E5 F5 E5 D#5 E5 F#5 G5 G#5'), 'A5q A4q',
      ].join(' | ');
    })(),
  },
  {
    id: 'plantao', title: 'Plantão da madrugada', by: 'estudo original, estilo funk de big band', meter: '4/4', bpm: 112, key: 2, hard: true,
    score: (() => {
      const riff = 'E4e G4s A4s rs Bb4s B4e D5s B4s re E5e rs D5s';
      const reply = 'B4s A4s G4e~ G4s E4s rs G4s A4s Bb4s A4s G4s E4q';
      return `${riff} | ${reply} | ${riff} | B4s D5s E5e~ E5s G5s rs F#5s G5s F#5s E5s D5s B4q |
        rs E5s rs E5s G5e E5s D5s B4e D5s E5s~ E5q | rs D5s rs D5s F#5e D5s B4s A4e B4s D5s~ D5q |
        C#5e3 D5e3 E5e3 G5e3 F#5e3 E5e3 D5s B4s A4s G4s A4s Bb4s B4e | E4q rs B4s D5s E5s G5e. E5s rq |
        A5e A5s G5s rs E5s G5e A5s C6s A5s G5s E5q | D5s E5s G5s A5s G5s E5s D5s C5s D5e. E5s~ E5q |
        A5e A5s G5s rs E5s G5e A5s C6s D6s C6s A5q | ${run('s', 'B5 A5 G5 F#5 A5 G5 F#5 E5 G5 F#5 E5 D5 F#5 E5 D5 B4')} |
        ${riff} | ${reply} | ${run('s', 'E5 F#5 G5 A5 Bb5 B5 D6 E6 D6 B5 Bb5 A5 G5 E5 D5 B4')} | A4s Bb4s B4s D5s E5e rs E5s~ E5e rs E6s E5q`;
    })(),
  },
];

// -> [{ pitch: 'B4' | null, beats, value: 'q', dotted, triplet, tied, bar }]
// tied: continuação da nota anterior, sem novo ataque
export function parseScore(score) {
  let linked = false;
  return score.split('|').flatMap((bar, barIndex) => bar.trim().split(/\s+/).filter(Boolean).map((token) => {
    const m = token.match(/^(r|[A-G][#b]?\d)([whqest])(\.?)(3?)(~?)(?::([a-z]{2}(?:,[a-z]{2})*))?$/);
    if (!m) throw new Error(`Nota inválida: ${token}`);
    const tied = linked;
    linked = m[5] === LINK;
    return {
      pitch: m[1] === 'r' ? null : m[1],
      beats: LENGTH[m[2]] * (m[3] ? 1.5 : 1) * (m[4] ? 2 / 3 : 1),
      value: m[2],
      dotted: !!m[3],
      triplet: !!m[4],
      tied,
      bar: barIndex,
      ...(m[6] && { marks: m[6].split(',') }),      // ver technique.ts
    };
  }));
}

export const finish = (song) => ({ ...song, range: new Set(song.items.flatMap((i) => i.pitch ?? [])).size });

// Acompanhamento compacto: 'espera,duração,altura' de cada nota, em 1/24 de semínima.
function unpack(text) {
  let at = 0;
  return text.split(' ').map((note) => {
    const [wait, length, midi] = note.split(',').map(Number);
    at += wait;
    return { start: at / 24, beats: length / 24, midi };
  });
}
const withBacking = ({ backing, ...song }: any) => (backing ? {
  ...song,
  part: 'solo',
  voices: [
    { id: 'solo', name: 'Sax alto', group: 'Solo', sound: 'sax', notes: [] },
    { id: 'piano', name: backing.name, group: 'Acompanhamento', sound: 'piano', notes: unpack(backing.notes) },
  ],
} : song);

const base = [...SOURCES, ...HARD_SONGS.map((song) => ({ hard: true, ...withBacking(song) }))]
  .map((song: any) => finish({ key: 0, ...song, items: parseScore(song.score) }));
export const SONGS = base;
