// Estilos de sax: o mesmo instrumento gravado, tocado e microfonado de outro jeito.
// eq: [tipo, Hz, dB, Q]; squeeze: compressão [limiar dB, razão]; drive: saturação leve (0 a 1);
// level: para todos soarem com o mesmo volume. O resto é o jeito de tocar:
// scoop: cents abaixo de onde a nota atacada começa, e segundos até chegar;
// hold: quanto da figura soa quando a nota não é ligada; slur: maior salto que se liga;
// attack: vezes a rapidez do ataque; vibrato: ver VIBRATO em audio.js.
export const FLAVORS = {
  natural: { name: 'Natural' },
  jazz: {
    name: 'Jazz, quente e aveludado', level: 0.66,
    eq: [['lowshelf', 260, 2.5], ['peaking', 520, 2, 0.8], ['peaking', 2600, -2.5, 0.8], ['highshelf', 5200, -5]],
    squeeze: [-20, 1.6], drive: 0.08, scoop: [38, 0.05], hold: 0.94, slur: 12, attack: 1.8,
    vibrato: { rate: 4.7, spread: 0.6, depth: 17, wait: 0.5, rise: 0.38 },
  },
  pop: {
    name: 'Pop, brilhante e cantado', level: 0.68,
    eq: [['highpass', 130, 0, 0.7], ['peaking', 420, -1.5, 0.9], ['peaking', 3100, 3, 0.8], ['highshelf', 7000, 3.5]],
    squeeze: [-24, 2.6], drive: 0.05, scoop: [22, 0.03], hold: 0.97, slur: 24, attack: 1,
    vibrato: { rate: 5.4, spread: 0.5, depth: 19, wait: 0.24, rise: 0.2 },
  },
  groovy: {
    name: 'Groovy, encorpado e solto', level: 0.62,
    eq: [['lowshelf', 220, 1.5], ['peaking', 850, 2.8, 0.9], ['peaking', 2300, 1, 1], ['highshelf', 6000, -1.5]],
    squeeze: [-24, 2.4], drive: 0.16, scoop: [30, 0.035], hold: 0.8, slur: 4, attack: 1,
    vibrato: { rate: 5, spread: 0.5, depth: 12, wait: 0.45, rise: 0.25 },
  },
  funky: {
    name: 'Funky, seco e com pegada', level: 0.78,
    eq: [['highpass', 170, 0, 0.7], ['peaking', 380, -2.5, 0.9], ['peaking', 1500, 4, 0.9], ['peaking', 3600, 2.8, 1]],
    squeeze: [-28, 3.6], drive: 0.24, scoop: [16, 0.02], hold: 0.6, slur: 0, attack: 0.5,
    vibrato: null,
  },
};
