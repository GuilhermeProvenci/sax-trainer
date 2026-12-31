"""Pain (Three Days Grace). Banda: baixado.gp, de gprotab.net/en/tabs/three-days-grace/pain-2; original.gp é a mesma com três consertos: baixo afinado em Ré
(a tablatura é para Ré e o arquivo dizia Mi), repetições escritas por extenso e compassos que não fechavam a conta.
Voz: voz.json, a mão direita de um arranjo de piano de freemidi.org (26314), que tem os mesmos 66 compassos: [semínima, duração, altura cantada]."""
import json; import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import fazer, montar
RIFF = [*range(6, 10)]
def voz(s, heads):   # nos compassos 6 a 9 o piano faz o riff da guitarra, não a voz; as notas curtas do fim de 5, 18, 33 e 55 também são dele
    ev = [[a, d, p + 9] for a, d, p in json.loads((HERE / 'voz.json').read_text()) if int(a // 4) + 1 not in RIFF and not (int(a // 4) + 1 in (5, 18, 33, 55) and a % 4 >= 2)]
    return montar(ev, heads)
fazer(HERE, 'original.gp', 'pain', 'Pain', 'Three Days Grace', 80, None, 4,
  {1: 'Refrão (início)', 6: 'Riff', 10: 'Verso 1', 19: 'Refrão', 27: 'Verso 2', 34: 'Refrão', 43: 'Ponte', 51: 'Verso 3', 56: 'Refrão final', 64: 'Final'},
  {1: 'mp@0', 5: '<@0', 6: 'f@0', 10: 'mf@0', 18: '<@0', 19: 'f@0', 27: 'mf@0', 33: '<@0', 34: 'f@0', 43: 'mp@0', 47: 'mf@0', 50: '>@0', 51: 'mp@0', 55: '<@0', 56: 'ff@0', 64: 'f@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-rock', 0, 2), ('baixo', 'Baixo', 'Base', 'baixo', 0, 3), ('guitarra', 'Guitarra', 'Guitarras', 'guitarra-metal', -.2, 1)],
  voz, dificil=([(51, 54)], [(6, 9, 1, 'auto')], {}, {5: '3 e 0 2', 18: '3 s 0 1 2 1', 33: '3 s 1 2 3 4', 55: '2 s 0 1 2 3 4 3 4 e', 9: '3 e 0 0', 50: '3 s 0 1 2 1'}))
