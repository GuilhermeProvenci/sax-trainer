"""Dear God (Avenged Sevenfold). original.gp: guitarprotabs.org/tabs/avenged-sevenfold/dear-god-21190, transcrição de Aburadzi. Andamento e tom conferidos com 30 s oficiais."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import fazer
fazer(HERE, 'original.gp', 'dear-god', 'Dear God', 'Avenged Sevenfold', 140, None, 2,
  {1: 'Introdução', 18: 'Verso 1', 34: 'Refrão', 56: 'Verso 2', 72: 'Refrão', 96: 'Verso 3', 116: 'Ponte', 124: 'Refrão', 146: 'Final cantado', 154: 'Solos de guitarra', 202: 'Guitarras dobradas'},
  {1: 'p@0', 18: 'mp@0', 33: '<@0', 34: 'mf@0', 56: 'mp@0', 71: '<@0', 72: 'f@0', 95: '>@0', 96: 'mp@0', 116: 'p@0', 122: '<@0', 124: 'f@0', 146: 'mf@0', 162: 'f@0', 226: '>@0', 233: 'p@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-metal', 0, 6), ('baixo', 'Baixo', 'Base', 'baixo', 0, 5), ('violao-1', 'Violão 1', 'Guitarras', 'guitarra-limpa', -.4, (2, [(1, 95)])), ('violao-2', 'Violão 2', 'Guitarras', 'guitarra-limpa', .4, (3, [(1, 153)])),
   ('violao-3', 'Violão do final', 'Guitarras', 'guitarra-limpa', -.3, 7), ('slide', 'Guitarra slide', 'Guitarras', 'guitarra-limpa', .2, (4, [(1, 95)])), ('teclado', 'Teclado (cordas)', 'Cordas', 'violinos', -.2, (4, [(96, 233)])),
   ('guitarra-1', 'Guitarra 1', 'Guitarras', 'guitarra-metal', -.4, (2, [(96, 233)])), ('guitarra-2', 'Guitarra 2', 'Guitarras', 'guitarra-metal', .4, (3, [(154, 233)]))],
  1, minor=False, dificil=([], [(154, 161, 3), (162, 177, 2), (178, 188, 3), (189, 232, 2)], {
    21: 'A4h. F#4e:sl G4e:el', 25: 'E4h A4e:sl B4e C#5e E5e:el', 41: 'C#5h A4e:sl C#5e E5e A5e:el', 54: 'B4h F#4e:sl A4e B4e D5e:el', 63: 'E4h A4e:sl B4e C#5e E5e:el', 79: 'C#5h A4e:sl C#5e E5e A5e:el',
    97: 'C#5h A4e:sl B4e C#5e E5e:el', 105: 'C#5h A4e:sl B4e C#5e E5e:el', 131: 'C#5h A4e:sl C#5e E5e A5e:el', 144: 'B4h D5e:sl E5e F#5e A5e:el'}))
