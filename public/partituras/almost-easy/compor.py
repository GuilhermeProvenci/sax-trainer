"""Almost Easy (Avenged Sevenfold). original.gp: guitarprotabs.org/tabs/avenged-sevenfold/almost-easy-21174. Andamento e tom conferidos com 30 s oficiais."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import escrever, fazer, linha
def vozes(bars, notes, s, heads, flats): return [('segunda-voz', 'Segunda voz', escrever(linha(s.tracks[5], heads, 0, min)[0], heads, flats), False)]
fazer(HERE, 'original.gp', 'almost-easy', 'Almost Easy', 'Avenged Sevenfold', 175, None, -5,
  {1: 'Introdução', 17: 'Tema', 25: 'Verso 1', 41: 'Pré-refrão', 49: 'Refrão', 57: 'Verso 2', 73: 'Pré-refrão', 81: 'Refrão', 97: 'Tema', 105: 'Solo', 129: 'Interlúdio', 151: 'Parada', 159: 'Refrão final', 175: 'Final'},
  {1: 'mp@0', 16: '<@0', 17: 'f@0', 25: 'mf@0', 41: 'mp@0', 47: '<@0', 49: 'f@0', 57: 'mf@0', 73: 'mp@0', 79: '<@0', 81: 'f@0', 129: 'mf@0', 147: '>@0', 151: 'p@0', 157: '<@0', 159: 'f@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-metal', 0, 4), ('baixo', 'Baixo', 'Base', 'baixo', 0, 3), ('piano', 'Piano', 'Base', 'piano', .2, 7),
   ('guitarra-1', 'Guitarra 1', 'Guitarras', 'guitarra-metal', -.5, 1), ('guitarra-2', 'Guitarra 2', 'Guitarras', 'guitarra-metal', .5, 2)],
  5, extra=vozes, dificil=([], [(105, 106, 1), (107, 111, 1, -12), (112, 128, 1)], {
    36: 'C5q Bb4q F4e:sl Bb4e C5e Db5e:el', 44: 'F5h Bb4e:sl C5e Eb5e F5e:el', 56: 'Gb5e F5h:sl Eb5e Db5e C5e:el', 68: 'C5q Bb4q F4e:sl Bb4e C5e Db5e:el', 76: 'F5h Bb4e:sl C5e Eb5e F5e:el',
    88: 'Gb5e F5q. F5e:sl Gb5e F5e Eb5e:el', 96: 'Gb5e F5q. Bb4e:sl Db5e F5e Bb5e:el', 166: 'Gb5e F5q. F5e:sl Ab5e Gb5e F5e:el', 175: 'F5h Bb5h:vb'}))
