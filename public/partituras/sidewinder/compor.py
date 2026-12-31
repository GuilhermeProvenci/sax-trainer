"""Sidewinder (Avenged Sevenfold). original.gp: gprotab.net/en/tabs/avenged-sevenfold/sidewinder. Tom e andamento conferidos com 30 s oficiais.
A voz é grave: quase toda sobe uma oitava para caber no alto. Nos refrões vale a nota de baixo, e o Fá mais grave sobe duas."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
import banda; from banda import bateria, cantar, fazer, ler, oitava
GRAVES = [(25, 37), (55, 83), (91, 93.25), (117, 144), (153, 184)]
def voz(s, heads):
    bars, notes = cantar(s, heads, [(1, 221, 7, max), (68, 83, 7, min), (129, 144, 7, min)])
    up = lambda p: p + 12 if p is not None and p < 55 else p
    bars = {n: [(up(p), f, t) for p, f, t in r] for n, r in bars.items()}; notes = [[n, a, d, up(p)] for n, a, d, p in notes]
    return oitava(bars, notes, GRAVES)
s = ler(HERE / 'original.gp'); KIT, banda.DRUM = banda.DRUM, {64: 'l', 63: 'm', 69: 's', 80: 't', 81: 't'}; MAOS = bateria(s.tracks[8], s.measureHeaders, 'percussao'); banda.DRUM = KIT
fazer(HERE, 'original.gp', 'sidewinder', 'Sidewinder', 'Avenged Sevenfold', 123, None, 2,
  {1: 'Introdução', 18: 'Verso 1', 38: 'Riff', 48: 'Verso 2', 68: 'Refrão', 84: 'Riff', 91: 'Ponte', 96: 'Solos de guitarra', 117: 'Verso 3', 129: 'Refrão', 145: 'Violões', 153: 'Parte acústica', 185: 'Solo de violão'},
  {1: 'f@0', 18: 'mf@0', 36: '<@0', 38: 'f@0', 48: 'mf@0', 66: '<@0', 68: 'f@0', 91: 'mf@0', 94: '<@0', 96: 'f@0', 117: 'mf@0', 127: '<@0', 129: 'f@0', 144: '>@0', 145: 'mp@0', 183: '<@0', 185: 'mf@0', 216: '>@0', 220: 'p@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-metal', 0, 9), ('percussao', 'Percussão', 'Base', 'percussao', .2, MAOS), ('baixo', 'Baixo', 'Base', 'baixo', 0, 8), ('guitarra-1', 'Guitarra 1', 'Guitarras', 'guitarra-metal', -.5, 1), ('guitarra-2', 'Guitarra 2', 'Guitarras', 'guitarra-metal', .5, 2),
   ('guitarra-3', 'Guitarra 3', 'Guitarras', 'guitarra-metal', 0, 3), ('violao-1', 'Violão 1', 'Guitarras', 'guitarra-limpa', -.35, 4), ('violao-2', 'Violão 2', 'Guitarras', 'guitarra-limpa', .35, 5), ('violao-3', 'Violão 3', 'Guitarras', 'guitarra-limpa', .1, 6)],
  voz, dificil=([], [(1, 8, 1, 'auto'), (38, 45, 3, 'auto'), (96, 104, 1, 'auto'), (106, 115, 1, 'auto'), (185, 219, 4, 'auto')], {}, {46: '0 e 0 1 2 1 0 h', 70: '2 e 0 1 2 0', 86: '0 e 0 1 2 1 0 h', 88: '0 e 2 1 0 1 3 h', 90: '0 e 0 1 2 3 2 h', 116: '0 e 0 1 2 1 0 h', 131: '2 e 2 1 0 0', 147: '0 q 0 1 2 h', 149: '0 q 2 1 0 h', 151: '0 q 0 -1 0 h'}))
