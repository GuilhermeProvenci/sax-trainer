"""Gone Forever (Three Days Grace). original.gp: gprotab.net/en/tabs/three-days-grace/gone-forever (guitarra e voz). O baixo e a bateria são feitos aqui.
Nada foi comparado com a gravação: a loja não tem o trecho oficial desta música."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import fazer, grave, ler
s = ler(HERE / 'original.gp'); heads = s.measureHeaders
BAIXO = grave([s.tracks[0]], heads, [(5, 12, 'h'), (13, 21, 'e e e e'), (22, 32, 'q. e'), (33, 40, 'e e e e'), (41, 53, 'q. e'), (54, 65, 'e e e e'), (66, 68, 'h'), (69, 70, 'h')])
LEVE, CHEIA, VIRA = 'b+he <he c+he <he he b+he c+he <he', 'b+pe pe >c+pe b+pe pe b+pe >c+pe pe', 'b+he he >c+he he cs cs ts ts gs gs >c+gs >c+gs'
PONTE = 'b+de de >c+de b+de b+de de >c+de de'
def toque(n):
    if n < 5 or n == 70: return 'rw'
    if n == 69: return '>b+pw'
    if n in (12, 32, 53): return VIRA
    first = n in (13, 33, 41, 54, 17, 37, 58, 62)
    base = CHEIA if 13 <= n <= 21 or 33 <= n <= 40 or 54 <= n <= 65 else PONTE if 41 <= n <= 53 else LEVE
    if n in (66, 67, 68): base = LEVE
    return base.replace('b+pe', '>b+p+le', 1) if first and base == CHEIA else base.replace('b+de', '>b+pe', 1) if first else base
fazer(HERE, 'original.gp', 'gone-forever', 'Gone Forever', 'Three Days Grace', 80, {69: 50}, 5,
  {1: 'Introdução', 3: 'Verso 1', 13: 'Refrão', 23: 'Verso 2', 33: 'Refrão', 41: 'Ponte', 54: 'Refrão final', 66: 'Final'},
  {1: 'p@0', 3: 'mp@0', 12: '<@0', 13: 'f@0', 22: '>@0', 23: 'mp@0', 32: '<@0', 33: 'f@0', 41: 'mf@0', 52: '<@0', 54: 'f@0', 65: '>@0', 66: 'mp@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-rock', 0, [toque(h.number) for h in heads], {'made': True}), ('baixo', 'Baixo', 'Base', 'baixo', 0, BAIXO, {'made': True}), ('guitarra', 'Guitarra', 'Guitarras', 'guitarra-limpa', -.2, 1)],
  2, dificil=([(60, 65)], [], {}, {11: '2 s 0 1 2 1 0 1 -2 e', 12: '0 e 2 1 0 1 3 h', 21: '1 e 0 1 2 3 0 q', 22: '0 s 0 1 2 3 2 1 3 h', 32: '0 e 0 1 2 1 2 h', 53: '1 e 0 1 2 3 6 q', 66: '0 e 0 1 2 1 0 h', 67: '0 s 2 1 0 -1 0 1 2 h', 68: '0 q 0 1 0 h'}))
