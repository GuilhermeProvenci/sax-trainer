"""Bat Country (Avenged Sevenfold). original.gp: gprotab.net/en/tabs/avenged-sevenfold/bat-country. Andamento e tom conferidos com 30 s oficiais.
Os ruídos de guitarra dos compassos 1 a 4 ficaram de fora."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import escrever, fazer, linha
def vozes(bars, notes, s, heads, flats): return [('segunda-voz', 'Segunda voz', escrever(linha(s.tracks[8], heads)[0], heads, flats), False)]
LIMPA = [(49, 64), (129, 163)]
fazer(HERE, 'original.gp', 'bat-country', 'Bat Country', 'Avenged Sevenfold', 125, None, 2,
  {1: 'Introdução', 9: 'Verso 1', 17: 'Pré-refrão', 21: 'Refrão', 29: 'Verso 2', 37: 'Pré-refrão', 41: 'Refrão', 49: 'Parte calma', 65: 'Quebra', 73: 'Solo de guitarra', 89: 'Guitarras dobradas', 103: 'Verso 3', 110: 'Quebra', 121: 'Refrão final', 129: 'Final calmo'},
  {1: 'mf@0', 9: 'f@0', 17: 'mf@0', 20: '<@0', 21: 'f@0', 37: 'mf@0', 40: '<@0', 41: 'f@0', 49: 'mp@0', 63: '<@0', 65: 'f@0', 119: '<@0', 121: 'ff@0', 129: 'mf@0', 145: 'f@0', 158: '>@0', 163: 'p@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-metal', 0, 7), ('baixo', 'Baixo', 'Base', 'baixo', 0, 6), ('guitarra-1', 'Guitarra 1', 'Guitarras', 'guitarra-metal', -.5, (1, [(5, 48), (65, 128)])), ('guitarra-2', 'Guitarra 2', 'Guitarras', 'guitarra-metal', .5, (3, [(1, 48), (65, 128)])),
   ('limpa-1', 'Guitarra limpa 1', 'Guitarras', 'guitarra-limpa', -.4, (1, LIMPA)), ('limpa-2', 'Guitarra limpa 2', 'Guitarras', 'guitarra-limpa', .4, (3, LIMPA)), ('dueto-1', 'Guitarra dobrada 1', 'Guitarras', 'guitarra-metal', -.2, 2), ('dueto-2', 'Guitarra dobrada 2', 'Guitarras', 'guitarra-metal', .2, 4),
   ('guitarra-3', 'Guitarra 3', 'Guitarras', 'guitarra-metal', 0, 5)],
  8, extra=vozes, dificil=([], [(73, 75, 1), (77, 79, 1), (80, 86, 1, -12), (89, 101, 2, -12)], {}))
