"""Nightmare (Avenged Sevenfold). original.gp: gprotab.net/en/tabs/avenged-sevenfold/nightmare, transcrição de slash.r0cks. O arquivo diz 129; a gravação anda a 130.
Do compasso 185 em diante o arquivo tem uma homenagem que não é da música: fica de fora."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import escrever, fazer, linha
def vozes(bars, notes, s, heads, flats): return [('segunda-voz', 'Segunda voz', escrever(linha(s.tracks[14], heads)[0], heads, flats), False)]
fazer(HERE, 'original.gp', 'nightmare', 'Nightmare', 'Avenged Sevenfold', 130, None, 2,
  {1: 'Introdução', 24: 'Riff', 28: 'Verso 1', 45: 'Refrão', 55: 'Riff', 59: 'Verso 2', 76: 'Refrão', 96: 'Solo de guitarra', 122: 'Ponte', 160: 'Riff', 164: 'Refrão final'},
  {1: 'p@0', 9: '<@0', 13: 'f@0', 28: 'mf@0', 43: '<@0', 45: 'f@0', 59: 'mf@0', 74: '<@0', 76: 'f@0', 122: 'mf@0', 144: '<@0', 148: 'f@0', 164: 'ff@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-metal', 0, 13), ('baixo', 'Baixo', 'Base', 'baixo', 0, 12), ('caixinha', 'Caixinha de música', 'Cordas', 'glock', .2, (1, None, 12)), ('cellos', 'Cellos', 'Cordas', 'cellos', -.2, 2), ('violinos', 'Violinos', 'Cordas', 'violinos', .3, 3),
   ('guitarra-1', 'Guitarra 1', 'Guitarras', 'guitarra-metal', -.6, 5), ('guitarra-2', 'Guitarra 2', 'Guitarras', 'guitarra-metal', .6, 6), ('solo-1', 'Guitarra solo 1', 'Guitarras', 'guitarra-metal', -.25, 7), ('solo-2', 'Guitarra solo 2', 'Guitarras', 'guitarra-metal', .25, 8), ('solo-3', 'Guitarra solo 3', 'Guitarras', 'guitarra-metal', 0, 11)],
  14, extra=vozes, fim=184, dificil=([], [(13, 22, 7), (96, 101, 7), (102, 106, 11), (107, 107, 11), (108, 109, 11), (114, 117, 7), (130, 134, 7)], {}))
