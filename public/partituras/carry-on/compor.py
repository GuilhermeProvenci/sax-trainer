"""Carry On (Avenged Sevenfold). original.gp: gprotab.net/en/tabs/avenged-sevenfold/carry-on, transcrição de RVengeance. Tom e andamento conferidos com 30 s oficiais.
A música muda de tom: introdução e solos em Ré menor, versos em Mi menor, refrões em Sol (alturas que soam)."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import fazer, fechar
fazer(HERE, 'original.gp', 'carry-on', 'Carry On', 'Avenged Sevenfold', 135, None, 2,
  {1: 'Introdução', 13: 'Solo', 17: 'Verso 1', 29: 'Pré-refrão', 33: 'Refrão', 49: 'Interlúdio', 53: 'Verso 2', 65: 'Pré-refrão', 69: 'Refrão', 85: 'Duelo de guitarras', 101: 'Bateria', 109: 'Solo', 117: 'Refrão final', 133: 'Final'},
  {1: 'f@0', 17: 'mf@0', 31: '<@0', 33: 'f@0', 53: 'mf@0', 67: '<@0', 69: 'f@0', 101: 'mf@0', 107: '<@0', 109: 'f@0', 115: '<@0', 117: 'ff@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-metal', 0, 4), ('baixo', 'Baixo', 'Base', 'baixo', 0, 5), ('solo-1', 'Guitarra solo 1', 'Guitarras', 'guitarra-metal', -.35, 1), ('solo-2', 'Guitarra solo 2', 'Guitarras', 'guitarra-metal', .35, 2), ('guitarra', 'Guitarra base', 'Guitarras', 'guitarra-metal', 0, 3)],
  6, preparo=lambda s: fechar(s), tons={17: 4, 49: 2, 53: 4, 109: 2, 117: 4}, dificil=([], [(1, 6, 1, 'auto'), (13, 16, 1, 'auto'), (88, 100, 1, 'auto'), (109, 116, 1, 'auto'), (134, 138, 1, 'auto')], {}, {22: '2 e 0 1 2 0', 28: '2 e 1 0 -1 0', 32: '1 e 0 1 2 3 4 q', 40: '2 e 0 -1 -2 1', 50: '0 e 0 1 2 1 1 h', 52: '0 e 2 1 0 1 3 h', 58: '2 e 2 1 0 2', 64: '2 e 0 1 2 5', 68: '1 e 0 2 1 3 4 q', 76: '2 e 0 -1 -2 1', 118: '2 e 0 1 2 2', 124: '2 e 0 -1 0 1', 140: '0 e 0 1 0 -1 -4 h', 142: '0 q 0 -1 0 h'}))
