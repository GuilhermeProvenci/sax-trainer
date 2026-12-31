"""It's All Over (Three Days Grace). Banda: original.gp, de gprotab.net/en/tabs/three-days-grace/it-s-all-over (diz 85; a gravação anda a 83,5).
Voz: voz.json, a mão direita de um arranjo de piano de freemidi.org (26313), já no tempo da banda (o arranjo começa um compasso antes)."""
import json; import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import fazer, montar
def voz(s, heads): return montar([[a, d, p + 9] for a, d, p in json.loads((HERE / 'voz.json').read_text())], heads)
fazer(HERE, 'original.gp', 'its-all-over', "It's All Over", 'Three Days Grace', 83.5, None, 0,
  {1: 'Introdução', 6: 'Verso 1', 15: 'Refrão', 23: 'Verso 2', 32: 'Refrão', 40: 'Ponte', 44: 'Solo', 52: 'Refrão final', 68: 'Final'},
  {1: 'mf@0', 6: 'mp@0', 14: '<@0', 15: 'f@0', 23: 'mf@0', 31: '<@0', 32: 'f@0', 40: 'mf@0', 43: '<@0', 44: 'f@0', 68: 'ff@0', 71: '>@0', 72: 'mf@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-rock', 0, 3), ('baixo', 'Baixo', 'Base', 'baixo', 0, 2), ('guitarra-1', 'Guitarra 1', 'Guitarras', 'guitarra-metal', -.45, 1), ('guitarra-2', 'Guitarra 2', 'Guitarras', 'guitarra-metal', .45, 4)],
  voz, dificil=([(60, 67)], [], {}, {41: '0 e 0 1 2 1 -2 h', 43: '0 s 2 1 0 1 2 1 4 h', 46: '0 e 0 1 2 3 2 h', 47: '0 s 3 2 1 0 1 2 0 h', 50: '0 e 2 1 2 3 5 h', 51: '0 s 0 -1 0 -1 -2 -1 2 h', 68: '1 e 0 1 2 1 0 q', 70: '0 e -1 0 1 0 -2 h', 72: '0 q 0 -1 -2 h'}))
