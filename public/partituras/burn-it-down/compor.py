"""Burn It Down (Avenged Sevenfold). original.gp: guitarprotabs.org/tabs/avenged-sevenfold/burn-it-down-21183, transcrição de KenseiShredder (diz 176; a gravação anda a 175).
Onde M. Shadows descansa e o coro responde, o sax segue a voz do The Rev, a mais aguda."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import caber, cantar, escrever, fazer
def voz(s, heads): return cantar(s, heads, [(30, 30, 11, max), (36, 36, 11, max), (49, 51, 11, max), (109, 113, 11, max), (195, 199, 11, max), (1, 218, 8, max)])
def vozes(bars, notes, s, heads, flats): return [('segunda-voz', 'Segunda voz', escrever(caber(cantar(s, heads, [(1, 218, 9, max)])[0], heads), heads, flats), False)]
fazer(HERE, 'original.gp', 'burn-it-down', 'Burn It Down', 'Avenged Sevenfold', 175, None, 2,
  {1: 'Introdução', 17: 'Verso 1', 25: 'Pré-refrão', 37: 'Refrão', 53: 'Interlúdio', 71: 'Verso 2', 79: 'Pré-refrão', 91: 'Refrão', 113: 'Interlúdio', 133: 'Ponte', 157: 'Antes do solo', 163: 'Solo de guitarra', 177: 'Refrão final', 199: 'Final'},
  {1: 'f@0', 17: 'mf@0', 35: '<@0', 37: 'f@0', 71: 'mf@0', 89: '<@0', 91: 'f@0', 113: 'mf@0', 131: '<@0', 133: 'f@0', 157: 'mf@0', 161: '<@0', 163: 'f@0', 175: '<@0', 177: 'ff@0', 199: 'f@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-metal', 0, 7), ('baixo', 'Baixo', 'Base', 'baixo', 0, 6), ('guitarra-1', 'Guitarra 1', 'Guitarras', 'guitarra-metal', -.55, 1), ('guitarra-2', 'Guitarra 2', 'Guitarras', 'guitarra-metal', .55, 2),
   ('solo-1', 'Guitarra solo 1', 'Guitarras', 'guitarra-metal', -.2, 4), ('solo-2', 'Guitarra solo 2', 'Guitarras', 'guitarra-metal', .2, 5)],
  voz, extra=vozes, dificil=([], [(1, 16, 4, 'auto'), (63, 70, 4, 'auto'), (167, 174, 4, 'auto')], {}, {29: '2 e 0 1 2 0', 37: '2 e 0 1 2 4', 44: '2 e 2 1 0 0', 56: '2 e 0 1 2 0', 58: '0 e 0 1 2 1 -1 h', 61: '0 e 2 3 2 1 -2 h', 84: '0 e 0 1 2 1 3 h', 90: '0 e 2 1 0 1 3 h', 100: '2 e 0 1 2 1', 115: '0 q 0 1 2 h', 119: '0 q 2 1 0 h', 132: '0 e 0 1 2 1 0 h', 149: '2 e 0 1 2 3', 152: '0 e 0 1 2 3 1 h', 176: '0 e 2 3 2 1 1 h', 186: '2 e 0 1 2 4', 201: '0 e 0 1 0 -1 -2 h', 205: '0 e 2 1 0 1 2 h'}))
