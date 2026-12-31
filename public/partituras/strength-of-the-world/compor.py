"""Strength of the World (Avenged Sevenfold). original.gp: gprotab.net/en/tabs/avenged-sevenfold/strength-of-the-world-2, transcrição de xxx_A7X_xxx. Tom e andamento conferidos com 30 s oficiais.
Nos compassos 219 a 233 a transcrição põe a voz uma oitava acima; aqui ela fica na região do resto do canto, e o Difícil guarda os agudos."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import caber, cantar, escrever, fazer, linha, oitava
def voz(s, heads): bars, notes = linha(s.tracks[10], heads); return oitava(bars, notes, [(219, 233)], -12)
def vozes(bars, notes, s, heads, flats): return [('segunda-voz', 'Segunda voz', escrever(caber(cantar(s, heads, [(1, 339, 12, max)])[0], heads), heads, flats), False)]
fazer(HERE, 'original.gp', 'strength-of-the-world', 'Strength of the World', 'Avenged Sevenfold', 81, {29: 160}, 2,
  {1: 'Violões', 9: 'Violino', 29: 'Entrada da banda', 56: 'Verso 1', 83: 'Refrão', 99: 'Quebra', 113: 'Verso 2', 147: 'Refrão', 162: 'Quebra', 194: 'Solo curto', 203: 'Parte acústica', 242: 'Solo de guitarra', 264: 'Quebra', 272: 'Refrão final', 302: 'Final com orquestra'},
  {1: 'p@0', 9: 'mp@0', 27: '<@0', 29: 'f@0', 56: 'mf@0', 81: '<@0', 83: 'f@0', 113: 'mf@0', 145: '<@0', 147: 'f@0', 202: '>@0', 203: 'mp@0', 217: '<@0', 219: 'mf@0', 240: '<@0', 242: 'f@0', 270: '<@0', 272: 'ff@0', 300: '>@0', 302: 'mf@0', 322: '>@0', 334: 'p@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-metal', 0, 10), ('baixo', 'Baixo', 'Base', 'baixo', 0, 9), ('violao-1', 'Violão 1', 'Guitarras', 'guitarra-limpa', -.4, 1), ('violao-2', 'Violão 2', 'Guitarras', 'guitarra-limpa', .4, 2),
   ('guitarra-1', 'Guitarra 1', 'Guitarras', 'guitarra-metal', -.55, 7), ('guitarra-2', 'Guitarra 2', 'Guitarras', 'guitarra-metal', .55, 8), ('violino', 'Violino', 'Cordas', 'violino', .1, 3), ('violinos', 'Violinos', 'Cordas', 'violinos', -.25, 4),
   ('orquestra', 'Orquestra', 'Cordas', 'cellos', .25, 5), ('flauta', 'Flauta', 'Cordas', 'flauta', -.1, 6)],
  voz, extra=vozes, dificil=([(219, 233), (280, 287)], [(9, 27, 3, 'auto'), (183, 189, 7, 'auto'), (195, 201, 7, 'auto'), (242, 258, 7, 'auto'), (264, 270, 7, 'auto'), (302, 313, 5, 'auto'), (314, 325, 3, 'auto')], {}, {47: '0 e 0 1 2 1 0 h', 51: '0 e 2 1 0 1 3 h', 61: '2 e 0 1 2 -1', 78: '2 e 0 1 2 4', 82: '2 e 2 1 0 3', 107: '2 e 0 1 2 3', 117: '2 e 2 1 0 -1', 136: '2 e 0 1 2 1', 146: '2 e 0 1 2 3', 180: '2 e 0 1 2 0', 182: '2 e 2 1 0 1', 218: '2 e 0 -1 -2 -1', 261: '0 e 0 1 2 1 2 h', 284: '2 e 2 1 0 -2'}))
