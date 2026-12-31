"""Home (Three Days Grace). original.gp: gprotab.net/en/tabs/three-days-grace/home-2, transcrição de Matthew Marion. Tom e andamento conferidos com 30 s oficiais."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import cantar, fazer, nova
def voz(s, heads): return cantar(s, heads, [(1, 88, 5, nova)])
fazer(HERE, 'original.gp', 'home', 'Home', 'Three Days Grace', 83, None, 0,
  {1: 'Introdução', 9: 'Verso 1', 21: 'Pré-refrão', 27: 'Refrão', 33: 'Verso 2', 45: 'Pré-refrão', 51: 'Refrão', 61: 'Ponte', 70: 'Pré-refrão', 76: 'Refrão final', 85: 'Final'},
  {1: 'mf@0', 9: 'mp@0', 19: 'mf@0', 26: '<@0', 27: 'f@0', 33: 'mp@0', 43: 'mf@0', 50: '<@0', 51: 'f@0', 61: 'mf@0', 66: 'mp@0', 69: '<@0', 70: 'mf@0', 75: '<@0', 76: 'ff@0', 84: '>@0', 85: 'mf@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-rock', 0, 4), ('baixo', 'Baixo', 'Base', 'baixo', 0, 3), ('guitarra-1', 'Guitarra 1', 'Guitarras', 'guitarra-metal', -.45, 1), ('guitarra-2', 'Guitarra 2', 'Guitarras', 'guitarra-metal', .45, 2)],
  voz, dificil=([(80, 83)], [(1, 8, 2, 'auto')], {}, {12: '2 e 0 1 2 2', 16: '1 e 2 1 0 -1 1 q', 31: '2 s 0 1 2 1 0 1 2 e', 36: '2 e 0 -1 -2 2', 40: '1 e 0 1 2 3 1 q', 59: '2 e 1 2 3 2', 62: '0 e 0 1 2 1 -1 h', 64: '0 s 0 1 2 3 2 1 4 h', 67: '2 e 0 1 2 5', 84: '2 s 0 1 2 3 2 1 2 e', 86: '0 e 2 1 0 -1 0 h'}))
