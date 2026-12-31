"""Last to Know (Three Days Grace). original.gp: gprotab.net/en/tabs/three-days-grace/last-to-know, transcrição de diman376.
A transcrição não tem baixo: o daqui é feito com a fundamental do piano e das guitarras. Nos refrões a voz vem com o coro junto: a melodia é a nota de baixo (conferido com a gravação)."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import cantar, escrever, fazer, fechar, grave, ler
def voz(s, heads): return cantar(s, heads, [(1, 115, 4, min)])
def vozes(bars, notes, s, heads, flats): return [("segunda-voz", "Segunda voz", escrever(cantar(s, heads, [(1, 115, 4, max)])[0], heads, flats), False)]
s = ler(HERE / 'original.gp'); BAIXO = grave([s.tracks[k] for k in (4, 0, 1)], s.measureHeaders, [(24, 40, 'h'), (53, 69, 'q. e'), (78, 105, 'q. e'), (106, 110, 'h')])
fazer(HERE, 'original.gp', 'last-to-know', 'Last to Know', 'Three Days Grace', 139, None, 4,
  {1: 'Introdução', 5: 'Verso 1', 24: 'Refrão', 41: 'Interlúdio', 43: 'Verso 2', 53: 'Refrão', 70: 'Interlúdio', 78: 'Refrão final', 106: 'Final'},
  {1: 'p@0', 5: 'mp@0', 23: '<@0', 24: 'mf@0', 40: '>@0', 41: 'mp@0', 52: '<@0', 53: 'mf@0', 70: 'mp@0', 76: '<@0', 78: 'f@0', 104: '>@0', 106: 'mp@0', 109: '>@0', 111: 'p@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-rock', 0, 6), ('baixo', 'Baixo', 'Base', 'baixo', 0, BAIXO, {'made': True}), ('piano', 'Piano', 'Base', 'piano', -.1, 5),
   ('violao', 'Violão', 'Guitarras', 'guitarra-limpa', .35, 1), ('guitarra', 'Guitarra', 'Guitarras', 'guitarra-metal', -.35, 2)],
  voz, extra=vozes, preparo=lambda s: fechar(s), dificil=([(43, 50)], [], {}, {7: '2 e 0 1 2 2', 13: '2 e 0 1 2 2', 19: '2 e 2 1 0 -3', 42: '0 e 0 1 2 1 -2 h', 48: '1 e 0 1 2 1 2 q', 51: '0 e 2 3 2 1 -1 h', 71: '0 e 0 1 2 1 2 h', 73: '0 e 3 2 1 0 -2 h', 75: '0 e 0 1 2 1 0 h', 77: '0 e 2 3 4 3 4 h', 112: '0 q 2 1 0 h', 114: '0 q 0 -1 0 h'}))
