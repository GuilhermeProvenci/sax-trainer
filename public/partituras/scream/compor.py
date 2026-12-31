"""Scream (Avenged Sevenfold). original.gp: guitarprotabs.org/tabs/avenged-sevenfold/scream-21205, transcrição de ForReal. Tom e andamento conferidos com 30 s oficiais.
A voz vem com oitava e quinta de efeito: a melodia é a nota de cima."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import fazer
fazer(HERE, 'original.gp', 'scream', 'Scream', 'Avenged Sevenfold', 130, None, 6,
  {1: 'Introdução', 10: 'Verso 1', 18: 'Pré-refrão', 26: 'Verso 2', 34: 'Pré-refrão', 42: 'Refrão', 58: 'Verso 3', 66: 'Pré-refrão', 74: 'Refrão', 90: 'Solo de guitarra', 114: 'Ponte', 122: 'Refrão final', 138: 'Final'},
  {1: 'f@0', 10: 'mf@0', 40: '<@0', 42: 'f@0', 58: 'mf@0', 72: '<@0', 74: 'f@0', 114: 'mf@0', 120: '<@0', 122: 'ff@0', 137: '>@0', 138: 'f@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-metal', 0, 11), ('baixo', 'Baixo', 'Base', 'baixo', 0, 9), ('guitarra-1', 'Guitarra 1', 'Guitarras', 'guitarra-metal', -.55, 2), ('guitarra-2', 'Guitarra 2', 'Guitarras', 'guitarra-metal', .55, 3),
   ('solo-1', 'Guitarra solo 1', 'Guitarras', 'guitarra-metal', -.15, 4), ('solo-2', 'Guitarra solo 2', 'Guitarras', 'guitarra-metal', .2, 5), ('limpa', 'Guitarra limpa', 'Guitarras', 'guitarra-limpa', 0, 6)],
  1, dificil=([(130, 137)], [(91, 97, 4, 'auto'), (98, 105, 4, 'auto'), (109, 113, 4, 'auto')], {}, {4: '0 e 0 -1 0 -1 -1 h', 8: '0 e -2 -1 0 -1 0 h', 18: '0 e 0 1 2 1 0 h', 41: '2 e 0 1 2 2', 49: '2 e 1 2 1 -1', 73: '2 e 2 1 0 2', 81: '2 e 0 1 2 4', 90: '2 e 0 -1 -2 -5', 108: '2 e 0 1 2 0', 121: '2 e 0 1 2 5', 129: '2 e 2 1 0 -1', 139: '0 e 0 -1 -2 -1 -2 h', 143: '0 e 0 1 0 -1 -2 h', 147: '0 e 0 -1 -2 -1 0 h', 151: '0 e 0 -1 -2 -1 -2 h'}))
