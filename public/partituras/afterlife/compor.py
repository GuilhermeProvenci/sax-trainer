"""Afterlife (Avenged Sevenfold). original.gp: gprotab.net/en/tabs/avenged-sevenfold/afterlife, transcrição de KenseiShredder. Tom e andamento conferidos com 30 s oficiais.
A voz passa por três faixas: M. Shadows (versos e refrões), Synyster Gates (pré-refrão) e The Rev (ponte). Ela não traz a segunda metade dos versos
(compassos 28 a 35 e 58 a 65): a linha do sax ali é nossa, sobre os acordes da banda."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import cantar, escrever, fazer, trocar
NOSSA = ['F#5e D5e F#5e D5e B4q. re', 'E5e C#5e A4e re C#5e D5e E5q', 'F#5e D5e F#5e A5e F#5q. re', 'E5e C#5e A4e re E5e F#5e G5q', 'F#5q B5e A5e F#5q D5q', 'E5q. C#5e E5q A5q', 'G5q. B5e D5q G5q', 'E5q C#5q F#5q A#4q']
def voz(s, heads):
    bars, notes = cantar(s, heads, [(36, 39, 5, max), (66, 69, 5, max), (103, 111, 6, max), (18, 25, 3, max), (40, 55, 3, max), (70, 85, 3, max), (138, 153, 3, max)])
    return trocar(bars, notes, {a + i: t for a in (28, 58) for i, t in enumerate(NOSSA)})
def vozes(bars, notes, s, heads, flats): return [('segunda-voz', 'Segunda voz', escrever(cantar(s, heads, [(40, 47, 5, max), (70, 85, 5, max), (138, 153, 5, max)])[0], heads, flats), False)]
fazer(HERE, 'original.gp', 'afterlife', 'Afterlife', 'Avenged Sevenfold', 110, None, 2,
  {1: 'Orquestra', 9: 'Introdução', 18: 'Verso 1', 28: 'Verso 1 (linha nossa)', 36: 'Pré-refrão', 40: 'Refrão', 49: 'Verso 2', 58: 'Verso 2 (linha nossa)', 66: 'Pré-refrão', 70: 'Refrão', 87: 'Interlúdio', 103: 'Ponte', 111: 'Solo de guitarra', 127: 'Interlúdio', 138: 'Refrão final'},
  {1: 'mp@0', 8: '<@0', 9: 'f@0', 18: 'mf@0', 35: '<@0', 36: 'f@0', 48: '>@0', 49: 'mf@0', 65: '<@0', 66: 'f@0', 87: 'mp@0', 103: 'mf@0', 110: '<@0', 111: 'f@0', 127: 'mf@0', 136: '<@0', 138: 'ff@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-metal', 0, 7), ('baixo', 'Baixo', 'Base', 'baixo', 0, 14), ('orquestra-1', 'Orquestra 1', 'Cordas', 'violinos', -.3, 1), ('orquestra-2', 'Orquestra 2', 'Cordas', 'violinos', .3, 2),
   ('guitarra-1', 'Guitarra 1', 'Guitarras', 'guitarra-metal', -.55, 11), ('guitarra-2', 'Guitarra 2', 'Guitarras', 'guitarra-metal', .55, 13), ('solo-1', 'Guitarra solo 1', 'Guitarras', 'guitarra-metal', -.15, 10), ('solo-2', 'Guitarra solo 2', 'Guitarras', 'guitarra-metal', .2, 12)],
  voz, extra=vozes, dificil=([], [(1, 8, 2, 'auto'), (9, 16, 10, 'auto'), (87, 94, 1, 'auto'), (111, 126, 10, 'auto')], {}, {26: '0 e 0 1 2 1 3 h', 27: '0 e 3 2 1 0', 48: '1 e 0 1 2 1 0 q', 56: '0 e 2 3 2 1 -2 h', 57: '0 e 0 1 2 3', 86: '0 e 0 -1 -2 -1 -2 h', 97: '0 e 0 1 2 1 -2 h', 101: '0 e 2 1 0 1 3 h', 109: '2 e 0 1 2 3', 129: '0 e -2 -1 0 -1 -2 h', 133: '0 e 0 -1 0 1 0 h', 137: '0 e 0 1 2 1 2 h'}))
