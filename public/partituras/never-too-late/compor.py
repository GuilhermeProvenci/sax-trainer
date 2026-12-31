"""Never Too Late (Three Days Grace). original.gp: gprotab.net/en/tabs/three-days-grace/never-too-late. O arquivo diz 145; a gravação anda a 150."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import fazer
fazer(HERE, 'original.gp', 'never-too-late', 'Never Too Late', 'Three Days Grace', 150, None, 2,
  {1: 'Introdução', 9: 'Verso 1', 25: 'Refrão', 41: 'Verso 2', 57: 'Refrão', 73: 'Ponte', 89: 'Parte calma', 97: 'Refrão', 117: 'Final'},
  {9: 'p@0', 16: '<@0', 17: 'mp@0', 23: '<@0', 25: 'f@0', 41: 'mp@0', 55: '<@0', 57: 'f@0', 73: 'mf@0', 81: '<@0', 85: 'f@0', 88: '>@0', 89: 'p@0', 95: '<@0', 97: 'f@0', 114: '>@0', 116: 'mp@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-rock', 0, 4), ('baixo', 'Baixo', 'Base', 'baixo', 0, 5), ('violao', 'Violão', 'Guitarras', 'guitarra-limpa', -.3, 1),
   ('guitarra', 'Guitarra', 'Guitarras', 'guitarra-metal', .3, 7), ('teclado', 'Teclado (cordas)', 'Cordas', 'violinos', -.2, 6), ('harpa', 'Harpa', 'Cordas', 'harpa', .4, 3)],
  2, acima=[(9, 16), (41, 47.5), (89, 96)], dificil=([(97, 112)], [], {
    17: 'B4e:sl D5e E5e F#5e E5e D5e:el F#4e. rs', 19: 'F#4q. B4e:sl D5e E5e D5e:el F#4e', 21: 'G4e F#4q B4e:sl D5e E5e D5e:el F#4e', 25: 'F#5e:sl E5e D5e E5e D5e B4e:el B4e B4e',
    27: 'E5q. D5e:sl E5e D5e:el A4e A4e', 41: 'B4e:sl D5e F#5e E5e D5e B4e A4e F#4e:el', 53: 'G4e F#4q B4e:sl D5e E5e D5e:el F#4e', 57: 'F#5e:sl E5e D5e E5e D5e B4e:el B4e B4e', 59: 'E5q. D5e:sl E5e D5e:el A4e A4e',
    76: 'C#5h D5q E5e:sl D5e:el', 80: 'C#5h D5q E5e:sl D5e:el', 88: 'E4q G4e:sl B4e D5e E5e D5e B4e:el', 99: 'E6q. D6e:sl E6e D6e:el A5e A5e', 114: 'D5q F#5e:sl E5e D5e E5e F#5e A5e:el', 117: 'D5w:tr'}))
