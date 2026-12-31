"""Seize the Day (Avenged Sevenfold). original.gp: guitarprotabs.org/tabs/avenged-sevenfold/seize-the-day-21206, transcrição de RaFiQ."""
import sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import fazer
fazer(HERE, 'original.gp', 'seize-the-day', 'Seize the Day', 'Avenged Sevenfold', 70, None, 2,
  {1: 'Refrão (início)', 5: 'Pré-refrão', 12: 'Verso 1', 20: 'Pré-refrão', 26: 'Refrão', 30: 'Verso 2', 38: 'Pré-refrão', 44: 'Refrão', 51: 'Solo de guitarra', 63: 'Ponte', 71: 'Refrão', 79: 'Interlúdio', 83: 'Final'},
  {1: 'mp@0', 5: 'mf@0', 12: 'mp@0', 19: '<@0', 20: 'mf@0', 25: '<@0', 26: 'f@0', 30: 'mp@0', 37: '<@0', 38: 'mf@0', 43: '<@0', 44: 'f@0', 63: 'mf@0', 69: '<@0', 71: 'f@0', 83: 'mf@0', 88: '<@0', 89: 'f@0', 94: '>@0', 95: 'mp@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-metal', 0, 11), ('baixo', 'Baixo', 'Base', 'baixo', 0, 10), ('piano', 'Piano', 'Base', 'piano', .3, 9), ('violao', 'Violão', 'Guitarras', 'guitarra-limpa', -.3, 2),
   ('limpa', 'Guitarra limpa', 'Guitarras', 'guitarra-limpa', .4, 3), ('guitarra-1', 'Guitarra 1', 'Guitarras', 'guitarra-metal', -.6, 4), ('guitarra-2', 'Guitarra 2', 'Guitarras', 'guitarra-metal', .6, 5),
   ('guitarra-3', 'Guitarra 3', 'Guitarras', 'guitarra-metal', .25, 6), ('guitarra-4', 'Guitarra 4', 'Guitarras', 'guitarra-metal', -.25, 7), ('solo', 'Guitarra solo', 'Guitarras', 'guitarra-metal', 0, 8)],
  1, acima=[(1, 11), (20, 29), (38, 51), (63, 78)], dificil=([(89, 95)], [(52, 62, 8), (79, 82, 8)], {}))
