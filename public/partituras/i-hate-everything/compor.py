"""I Hate Everything About You (Three Days Grace).
Banda: original.gp, de gprotab.net/en/tabs/three-days-grace/i-hate-everything-about-you-2.
Voz: voz.json, melodia da estrofe e do refrão publicada em hooktheory.com/theorytab/view/three-days-grace/i-hate-everything-about-you
([tempo a 89, duração, grau, oitava]). A introdução, a ponte e a volta calma (129 a 132) não estão lá: a linha do sax ali é nossa."""
import json, sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import eventos, fazer, montar
TUNE = json.loads((HERE / 'voz.json').read_text(encoding='utf-8')); MINOR = [0, 2, 3, 5, 7, 8, 10]
def trecho(name, bar, a=1, z=999):       # a transcrição conta em 179: cada tempo de lá são dois daqui
    return [[(bar - 1) * 4 + (at - a) * 2, d * 2, 66 + 12 * o + MINOR[sd - 1] + 9] for at, d, sd, o in TUNE[name] if a <= at < z]
def voz(s, heads):
    ev = trecho('verse', 9) + trecho('verse', 73, 1, 33) + trecho('verse', 89, 65)
    for bar in (49, 97, 133, 149): ev += trecho('chorus', bar)
    ev += trecho('chorus', 129, 1, 9)
    return montar(ev + eventos(PONTE, heads), heads)
PONTE = {113: 'rq F#5q F#5q E#5q', 114: 'F#5q. G#5e~ G#5q F#5q', 115: 'E#5h. C#5q', 116: 'rw', 117: 'rq D#5q E#5q F#5q', 118: 'A#5q. G#5e~ G#5q F#5q', 119: 'G#5h. E#5q', 120: 'E#5h rh',
  121: 'rq F#5q F#5q E#5q', 122: 'F#5q. B5e~ B5q A#5q', 123: 'G#5h. E#5q', 124: 'G#5q. A#5e~ A#5q G#5q', 125: 'rq A#5q A#5q G#5q', 126: 'A#5q. C#6e~ C#6q A#5q', 127: 'G#5h. A#5q', 128: 'C#6h. rq'}
# Difícil: o desenho da guitarra na introdução e no interlúdio, e respostas nos vazios do refrão
R1, R2 = 'D#4q D#5q A#5q. B4e', 'F#4q G#5q A#5q. B4e'
DIFICIL = {**{n: R1 for n in (1, 2, 3, 4, 65, 66, 67)}, **{n: R2 for n in (5, 6, 7)}, 8: 'F#4q G#5q A#5q rq',
  68: 'rq A#5q B5q A#5q', 69: 'C#6q D#6q A#5h~', 70: 'A#5h. rq', 71: R2, 72: 'F#4q G#5q A#5q rq',
  49: 'D#5e:sl F#5e A#5e F#5e:el E#5h', 50: 'B5e:sl A#5e F#5e D#5e:el E#5q. re', 53: 'G#5q D#5e:sl F#5e:el E#5h', 54: 'B4e:sl D#5e F#5e B5e:el F#5q E#5q',
  57: 'A#5e:sl F#5e D#5e F#5e:el E#5h', 58: 'D#5e:sl F#5e A#5e B5e:el E#5q. re', 61: 'G#5q F#5e:sl D#5e:el E#5h', 62: 'B5e:sl F#5e D#5e B4e:el F#5q E#5q',
  97: 'D#6e:sl A#5e F#5e D#5e:el E#5h', 98: 'F#5e:sl B5e D#6e B5e:el E#5q. re', 101: 'G#5q A#5e:sl C#6e:el E#5h', 102: 'D#6e:sl B5e A#5e F#5e:el F#5q E#5q',
  105: 'D#5e:sl F#5e A#5e D#6e:el E#5h', 106: 'D#6e:sl C#6e B5e F#5e:el E#5q. re', 109: 'G#5q F#5e:sl A#5e:el E#5h', 110: 'B4e:sl D#5e F#5e B5e:el F#5q E#5q',
  116: 'C#5h E#5e:sl G#5e A#5e C#6e:el', 120: 'E#5h G#5e:sl A#5e C#6e E#5e:el', 128: 'C#6q. B5e:sl G#5e E#5e C#5e:el re'}
for old_bar, bar in ((49, 133), (97, 149)):
    for k in (0, 1, 4, 5, 8, 9, 12, 13): DIFICIL[bar + k] = DIFICIL[old_bar + k]
DIFICIL.update({149: 'F#6e:sl D#6e A#5e F#5e:el E#5h', 150: 'D#6e:sl F#6e D#6e B5e:el E#5q. re', 154: 'B5e:sl D#6e F#6e D#6e:el F#5q E#5q', 162: 'F#6e:sl D#6e B5e F#5e:el F#5q E#5q', 165: 'D#6w~', 166: 'D#6h. rq'})
if __name__ == '__main__':
    fazer(HERE, 'original.gp', 'i-hate-everything', 'I Hate Everything About You', 'Three Days Grace', 179, None, 6,
      {1: 'Introdução', 9: 'Verso 1', 41: 'Pré-refrão', 49: 'Refrão', 65: 'Interlúdio', 73: 'Verso 2', 89: 'Pré-refrão', 97: 'Refrão', 113: 'Ponte', 129: 'Volta calma', 133: 'Refrão final', 165: 'Fim'},
      {1: 'p@0', 9: 'mp@0', 41: 'mf@0', 46: '<@0', 49: 'f@0', 73: 'mp@0', 89: 'mf@0', 94: '<@0', 97: 'f@0', 113: 'mp@0', 121: '<@0', 125: 'f@0', 128: '>@0', 129: 'p@0', 132: '<@0', 133: 'f@0'},
      [('bateria', 'Bateria', 'Base', 'bateria-rock', 0, 3), ('baixo', 'Baixo', 'Base', 'baixo', 0, 2), ('limpa', 'Guitarra limpa', 'Guitarras', 'guitarra-limpa', -.2, 1),
       ('guitarra-1', 'Guitarra 1', 'Guitarras', 'guitarra-metal', -.5, 5), ('guitarra-2', 'Guitarra 2', 'Guitarras', 'guitarra-metal', .5, 4)],
      voz, dificil=([], [], DIFICIL))
