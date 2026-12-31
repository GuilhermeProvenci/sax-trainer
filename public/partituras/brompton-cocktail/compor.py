"""Brompton Cocktail (Avenged Sevenfold). original.gp: guitarprotabs.org/tabs/avenged-sevenfold/brompton-cocktail-21182. Tom e andamento conferidos com 30 s oficiais."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import caber, cantar, escrever, fazer
def vozes(bars, notes, s, heads, flats): return [('segunda-voz', 'Segunda voz', escrever(caber(cantar(s, heads, [(1, 133, 6, max)])[0], heads), heads, flats), False)]
fazer(HERE, 'original.gp', 'brompton-cocktail', 'Brompton Cocktail', 'Avenged Sevenfold', 150, None, 2,
  {1: 'Abertura', 9: 'Introdução', 13: 'Verso 1', 21: 'Pré-refrão', 29: 'Verso 2', 37: 'Refrão', 45: 'Verso 3', 53: 'Pré-refrão', 61: 'Verso 4', 69: 'Refrão', 85: 'Interlúdio', 97: 'Quebra', 105: 'Verso 5', 113: 'Refrão final', 129: 'Final'},
  {1: 'mp@0', 7: '<@0', 9: 'f@0', 13: 'mf@0', 21: 'mp@0', 27: '<@0', 29: 'mf@0', 35: '<@0', 37: 'f@0', 45: 'mf@0', 53: 'mp@0', 59: '<@0', 61: 'mf@0', 67: '<@0', 69: 'f@0', 84: '>@0', 85: 'mp@0', 95: '<@0', 97: 'f@0', 105: 'mf@0', 111: '<@0', 113: 'ff@0', 129: 'f@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-metal', 0, 4), ('baixo', 'Baixo', 'Base', 'baixo', 0, 3), ('cordas', 'Cordas', 'Cordas', 'violinos', .2, 7), ('guitarra-1', 'Guitarra 1', 'Guitarras', 'guitarra-metal', -.55, 1), ('guitarra-2', 'Guitarra 2', 'Guitarras', 'guitarra-metal', .55, 2)],
  5, extra=vozes, acima=[(85, 96)], dificil=([], [], {}, {13: '2 e 0 1 2 0', 20: '2 e 0 1 2 4', 45: '2 e 0 1 2 0', 47: '2 e 2 1 0 -2', 52: '2 e 0 2 1 4', 72: '3 e 1 3', 84: '1 e 0 1 2 1 2 q', 89: '4 e 0 1 2 0', 92: '5 e 0 1', 98: '2 e 2 1 0 1', 100: '2 e 0 1 2 3', 102: '0 e 0 -1 -2 -1 1 h', 116: '3 e 1 3', 130: '2 e 0 1 2 0', 132: '1 e 2 1 0 -1 0 q'}))
