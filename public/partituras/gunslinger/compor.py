"""Gunslinger (Avenged Sevenfold). original.gp: guitarprotabs.org/tabs/avenged-sevenfold/gunslinger-21195. O arquivo diz 83; a gravação anda a 82."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import escrever, fazer, linha
def vozes(bars, notes, s, heads, flats): return [('segunda-voz', 'Segunda voz', escrever(linha(s.tracks[5], heads)[0], heads, flats), False)]
fazer(HERE, 'original.gp', 'gunslinger', 'Gunslinger', 'Avenged Sevenfold', 82, None, 2,
  {1: 'Introdução', 5: 'Verso 1', 13: 'Verso 2', 19: 'Refrão', 29: 'Interlúdio', 39: 'Refrão', 49: 'Ponte', 61: 'Solo', 71: 'Refrão final', 81: 'Final'},
  {1: 'p@0', 5: 'mp@0', 18: '<@0', 19: 'mf@0', 28: '<@0', 29: 'f@0', 49: 'mf@0', 57: '<@0', 61: 'f@0', 81: 'mf@0', 82: '>@0', 83: 'p@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-metal', 0, 4), ('baixo', 'Baixo', 'Base', 'baixo', 0, 3), ('violao', 'Violão', 'Guitarras', 'guitarra-limpa', -.3, (1, [(1, 28), (49, 68)])),
   ('guitarra-1', 'Guitarra 1', 'Guitarras', 'guitarra-metal', -.5, (1, [(29, 48), (69, 83)])), ('guitarra-2', 'Guitarra 2', 'Guitarras', 'guitarra-metal', .5, 2)],
  5, extra=vozes, acima=[(5, 28), (36.75, 49.2), (68.75, 83)], dificil=([], [(2, 4, 2), (61, 67, 2)], {
    16: 'F#5q. E5e:sl F#5q:el rs A5s B5s B5s~', 22: 'D5e B4s D5s~ D5q F#5s:sl E5s D5s B4s:el re. D5s', 26: 'D5e B4e~ B4q F#5e:sl E5e:el rs D5s E5s B5s~',
    42: 'D5e B4s D5s~ D5q F#5s:sl E5s D5s B4s:el re. B5s', 46: 'D5e B4e~ B4q D5s:sl E5s F#5s A5s:el rs B5s B5s B5s~',
    74: 'D5e B4s D5s~ D5q B4s:sl D5s F#5s B5s:el re. B5s', 78: 'D5e B4e~ B4q D5s:sl E5s F#5s A5s:el rs B5s B5s B5s~', 83: 'B4e:sl D5e F#5e B5e:el B5h'}))
