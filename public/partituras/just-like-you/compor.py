"""Just Like You (Three Days Grace). Banda e voz: baixado.gp, de gprotab.net/en/tabs/three-days-grace/just-like-you (Lurch). Ela está meio tom acima da gravação
e diz 95; original.gp é a mesma com as cordas meio tom abaixo, e a gravação anda a 89 (conferido com 30 s oficiais).
A bateria (bateria.json) e os nomes das partes vêm de outra transcrição, just-like-you-3, porque a primeira tem compassos sem bateria."""
import json; import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import escrever, fazer, linha
def vozes(bars, notes, s, heads, flats): return [('segunda-voz', 'Segunda voz', escrever(linha(s.tracks[4], heads)[0], heads, flats), False)]
fazer(HERE, 'original.gp', 'just-like-you', 'Just Like You', 'Three Days Grace', 89, None, -2,
  {1: 'Introdução', 5: 'Verso 1', 13: 'Pré-refrão', 17: 'Refrão', 25: 'Verso 2', 33: 'Pré-refrão', 37: 'Refrão', 45: 'Ponte', 53: 'Pré-refrão', 57: 'Refrão final', 65: 'Final'},
  {1: 'f@0', 5: 'mf@0', 13: 'mp@0', 16: '<@0', 17: 'f@0', 25: 'mf@0', 33: 'mp@0', 36: '<@0', 37: 'f@0', 45: 'mp@0', 51: '<@0', 52: 'mf@0', 53: 'mp@0', 56: '<@0', 57: 'ff@0', 64: '>@0', 65: 'f@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-rock', 0, json.loads((HERE / 'bateria.json').read_text(encoding='utf-8'))), ('baixo', 'Baixo', 'Base', 'baixo', 0, 2), ('guitarra', 'Guitarra', 'Guitarras', 'guitarra-metal', -.2, 1)],
  3, extra=vozes, dificil=([(61, 64)], [], {}, {8: '2.5 e 0 1 2', 12: '2.5 s 2 1 0 -1 1 e', 20: '2.5 e 2 1 -1', 28: '2.5 s 0 1 2 1 2 e', 36: '3 s 3 2 1 -1', 40: '2.5 e 1 2 4', 46: '1 e 0 1 2 1 0 q', 48: '1 e 1 2 3 2 2 q', 50: '1 s 0 1 2 1 2 3 2 1 0 q', 52: '2.5 s 4 3 2 1 3 e', 60: '2.5 e 2 3 2', 64: '2.5 s 0 -1 -2 -1 1 e'}))
