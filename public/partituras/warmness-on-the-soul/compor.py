"""Warmness on the Soul (Avenged Sevenfold). original.gp: gprotab.net/en/tabs/avenged-sevenfold/warmness-on-the-soul-2. Tom conferido com 30 s oficiais; o arquivo diz 120 e a gravação anda a 118."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import cantar, escrever, fazer
def vozes(bars, notes, s, heads, flats): return [('segunda-voz', 'Segunda voz', escrever(cantar(s, heads, [(87, 96, 1, min), (113, 122, 1, min)])[0], heads, flats), False)]
fazer(HERE, 'original.gp', 'warmness-on-the-soul', 'Warmness on the Soul', 'Avenged Sevenfold', 118, None, 4,
  {1: 'Introdução', 9: 'Verso 1', 25: 'Refrão', 31: 'Verso 2', 47: 'Refrão', 56: 'Solo de guitarra', 71: 'Verso 3', 87: 'Refrão', 97: 'Solo de piano', 113: 'Refrão final'},
  {1: 'p@0', 9: 'mp@0', 24: '<@0', 25: 'mf@0', 30: '>@0', 31: 'mp@0', 46: '<@0', 47: 'mf@0', 56: 'f@0', 70: '>@0', 71: 'mf@0', 85: '<@0', 87: 'f@0', 96: '>@0', 97: 'mp@0', 111: '<@0', 113: 'f@0', 122: '>@0', 123: 'p@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-rock', 0, 7), ('baixo', 'Baixo', 'Base', 'baixo', 0, 4), ('piano-1', 'Piano (mão direita)', 'Base', 'piano', .1, 2), ('piano-2', 'Piano (mão esquerda)', 'Base', 'piano', -.1, 3),
   ('violao', 'Violão', 'Guitarras', 'guitarra-limpa', -.35, 5), ('guitarra', 'Guitarra', 'Guitarras', 'guitarra-metal', .35, 6)],
  1, extra=vozes, minor=False, dificil=([(47, 55)], [(60, 69, 6, 'auto'), (104, 112, 2, 'auto')], {}, {16: '2 e 0 1 2 1', 29: '0 e 0 1 2 1 0 h', 42: '2 e 0 1 2 1', 46: '2 e 2 1 0 1', 50: '0 e 0 1 2 3 1 h', 57: '0 e 0 1 2 1 2 h', 59: '0 e 2 3 2 1 0 h', 70: '0 e 0 1 2 3 5 h', 82: '2 e 0 1 2 0', 86: '2 e 2 1 0 -3', 90: '0 e 1 2 3 2 1 h', 116: '0 e 0 1 2 1 0 h', 122: '2 e 0 1 2 0'}))
