"""Acid Rain (Avenged Sevenfold). original.gp: gprotab.net/en/tabs/avenged-sevenfold/acid-rain. Tom e andamento conferidos com 30 s oficiais.
Do compasso 10 em diante é 6/4. Na transcrição a nota longa do refrão é Sol (som real); nas cinco vezes
em que ela aparece no trecho oficial a voz canta Lá, que também é nota do acorde: REFRAO escreve Lá. Uma sétima quiáltera da guitarra (compasso 137) virou seis semicolcheias e uma colcheia."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import fazer, gp, linha, trocar
REFRAO = [46, 47, 50, 51, 74, 75, 79, 82, 83, 130, 131, 135, 138, 139]
def voz(s, heads): return trocar(*linha(s.tracks[6], heads), {n: 'F#5w E5q D5q' for n in REFRAO})
def preparo(s):
    for v in s.tracks[3].measures[136].voices:
        seven = [b for b in v.beats if (b.duration.tuplet.enters, b.duration.tuplet.times) == (7, 4)]
        if seven:
            assert len(seven) == 7 and seven[0].duration.value == 8; at = seven[0].start
            for i, b in enumerate(seven): b.duration = gp.Duration(value=16 if i < 6 else 8); b.start = at + 240 * i
fazer(HERE, 'original.gp', 'acid-rain', 'Acid Rain', 'Avenged Sevenfold', 90, {5: 100, 7: 90, 8: 60, 10: 185}, 2,
  {1: 'Piano', 10: 'Entrada da banda', 27: 'Verso 1', 38: 'Pré-refrão', 46: 'Refrão', 55: 'Verso 2', 66: 'Pré-refrão', 74: 'Refrão', 90: 'Interlúdio', 94: 'Ponte', 109: 'Solo de guitarra', 130: 'Refrão final', 145: 'Final'},
  {1: 'p@0', 10: 'mf@0', 26: '>@0', 27: 'mp@0', 38: 'mf@0', 44: '<@0', 46: 'f@0', 54: '>@0', 55: 'mp@0', 66: 'mf@0', 72: '<@0', 74: 'f@0', 90: '>@0', 94: 'mp@0', 100: '<@0', 106: 'f@0', 128: '<@0', 130: 'ff@0', 145: 'f@0', 153: '>@0', 159: 'mp@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-metal', 0, 6), ('baixo', 'Baixo', 'Base', 'baixo', 0, 8), ('piano-1', 'Piano (mão esquerda)', 'Base', 'piano', -.1, 1), ('piano-2', 'Piano (mão direita)', 'Base', 'piano', .1, 2),
   ('cordas', 'Cordas', 'Cordas', 'violinos', -.25, 5), ('limpa', 'Guitarra limpa', 'Guitarras', 'guitarra-limpa', .35, 3), ('solo', 'Guitarra solo', 'Guitarras', 'guitarra-metal', 0, 4)],
  voz, preparo=preparo, dificil=([(138, 144)], [(18, 25, 4, 'auto'), (111, 129, 4, 'auto')], {}, {29: '0 q 0 1 2 1 0 h', 33: '0 q 2 1 0 1 2 h', 41: '3 q 0 1 2', 54: '0 q 2 1 0 -1 1 h', 61: '3 e 0 1 2 1 0 -2', 69: '3 q 0 1 3', 81: '2 q 2 1 2 h', 86: '3 e 0 1 2 3 2 0', 90: '0 q 0 1 2 1 -1 h', 92: '0 q 2 1 0 -1 2 h', 108: '3 q 0 1 0', 137: '2 q 0 1 2 h', 142: '3 e 0 -1 0 -1 -2 -1', 146: '0 q 0 1 2 1 2 h', 150: '0 q 0 1 2 3 2 h', 154: '0 q 2 1 0 1 0 h', 158: '0 q 0 1 2 1 0 h'}))
