"""Chapter Four (Avenged Sevenfold). original.gp: gprotab.net/en/tabs/avenged-sevenfold/chapter-four (diz 200; a gravação anda a 192). Tom conferido com 30 s oficiais."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import cantar, escrever, fazer, fechar, presa
def voz(s, heads): return cantar(s, heads, [(1, 236, 6, max), (63, 66, 6, presa), (123, 126, 6, presa)])     # a voz segura e o coro entra por cima
def vozes(bars, notes, s, heads, flats): return [('segunda-voz', 'Segunda voz', escrever(cantar(s, heads, [(63, 66, 6, max), (123, 126, 6, max), (201, 202, 6, min)])[0], heads, flats), False)]
fazer(HERE, 'original.gp', 'chapter-four', 'Chapter Four', 'Avenged Sevenfold', 192, None, 2,
  {1: 'Introdução', 41: 'Verso 1', 57: 'Subida', 69: 'Refrão', 83: 'Interlúdio', 101: 'Verso 2', 117: 'Subida', 129: 'Refrão', 143: 'Interlúdio', 169: 'Ponte', 185: 'Guitarras', 201: 'Grito', 203: 'Final'},
  {1: 'f@0', 41: 'mf@0', 67: '<@0', 69: 'f@0', 101: 'mf@0', 127: '<@0', 129: 'f@0', 143: 'mf@0', 168: '>@0', 169: 'mp@0', 183: '<@0', 185: 'f@0', 201: 'ff@0', 203: 'f@0', 232: '>@0', 235: 'mf@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-metal', 0, 3), ('baixo', 'Baixo', 'Base', 'baixo', 0, 4), ('guitarra-1', 'Guitarra 1', 'Guitarras', 'guitarra-metal', -.5, 1), ('guitarra-2', 'Guitarra 2', 'Guitarras', 'guitarra-metal', .5, 2), ('guitarra-3', 'Guitarra 3', 'Guitarras', 'guitarra-metal', 0, 5)],
  voz, extra=vozes, preparo=lambda s: fechar(s), dificil=([(101, 116)], [(85, 100, 2, 'auto'), (145, 152, 2, 'auto'), (204, 218, 2, 'auto')], {}, {44: '2 e 0 1 2 0', 52: '2 e 2 1 0 2', 61: '2 e 0 1 2 5', 72: '2 e 0 1 2 -1', 84: '0 q 0 1 2 h', 104: '2 e 1 2 1 0', 112: '2 e 0 1 2 5', 132: '2 e 0 1 2 2', 142: '2 e 2 1 0 2', 144: '0 q 2 1 0 h', 156: '0 q 0 1 0 h', 160: '0 q 2 1 0 h', 164: '0 q 0 1 -2 h', 168: '0 e 0 1 2 3 5 h', 185: '2 e 0 1 2 1', 202: '2 e 0 -1 -2 -1', 222: '0 q 0 1 2 1 -2 h', 226: '0 q 2 1 0 1 3 h', 230: '0 q 0 -1 0 1 1 h'}))
