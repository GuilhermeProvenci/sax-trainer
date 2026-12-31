"""So Far Away (Avenged Sevenfold). original.gp: gprotab.net/en/tabs/avenged-sevenfold/so-far-away-2 (voz, guitarras, bateria e cordas).
Ela não tem baixo: ele vem de baixo.gp (gprotab.net/en/tabs/avenged-sevenfold/so-far-away), que casa compasso a compasso até o 65 e, um compasso antes, do 75 em diante."""
import copy, sys; from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from banda import escrever, fazer, ler, linha, soltar
def baixo(s):
    t = ler(HERE / 'baixo.gp').tracks[4]; rows = []
    for h in s.measureHeaders:
        n = h.number if h.number <= 65 else h.number - 1 if h.number >= 75 else None; old = t.measures[(n or 1) - 1]; m = copy.copy(old); m.header, m.voices = h, []
        for v in old.voices:
            v = copy.copy(v); v.beats = [copy.copy(b) for b in v.beats] if n else []; m.voices.append(v)
            for b in v.beats: b.start += h.start - old.start
        rows.append(m)
    t.measures = rows; s.tracks.append(t)
def principal(ns, key):
    # dois sons ao mesmo tempo: em oitavas vale o de cima; no resto a melodia é o de baixo e o de cima é coro (conferido com a gravação no refrão)
    lo, hi = min(ns, key=key), max(ns, key=key); return hi if (hi.realValue - lo.realValue) % 12 == 0 else lo
def voz(s, heads):
    # duas notas de entrada caem abaixo do alcance do alto; nas outras estrofes a mesma entrada é Dó sustenido e Si
    bars, notes = linha(s.tracks[6], heads, 0, principal)
    for n, old, new in ((2, 56, 61), (7, 54, 59)):
        p, f, t = bars[n][-1]; assert p == old; bars[n][-1] = (new, f, t); last = [x for x in notes if x[0] == n][-1]; last[3] = new
    return bars, notes
def vozes(bars, notes, s, heads, flats):
    coro, _ = linha(s.tracks[7], heads); cima, _ = linha(s.tracks[6], heads)
    for m in s.tracks[6].measures:
        if any(len(b.notes) > 1 and principal(b.notes, lambda n: n.realValue) is not max(b.notes, key=lambda n: n.realValue) for b in m.voices[0].beats): coro[m.header.number] = cima[m.header.number]
    return [('segunda-voz', 'Segunda voz', soltar(escrever(coro, heads, flats)), False)]
fazer(HERE, 'original.gp', 'so-far-away', 'So Far Away', 'Avenged Sevenfold', 76, {99: 60}, 4,
  {1: 'Verso 1', 9: 'Pré-refrão', 11: 'Refrão', 19: 'Verso 2', 27: 'Pré-refrão', 29: 'Refrão', 37: 'Ponte', 46: 'Solo de guitarra', 55: 'Refrão', 67: 'Interlúdio', 75: 'Solo', 85: 'Final cantado'},
  {1: 'p@0', 9: 'mp@0', 10: '<@0', 11: 'mf@0', 19: 'mp@0', 28: '<@0', 29: 'f@0', 37: 'mf@0', 43: '<@0', 46: 'f@0', 65: '>@0', 67: 'p@0', 74: '<@0', 75: 'f@0', 98: '>@0', 99: 'mp@0'},
  [('bateria', 'Bateria', 'Base', 'bateria-metal', 0, 9), ('baixo', 'Baixo', 'Base', 'baixo', 0, 11), ('violao', 'Violão', 'Guitarras', 'guitarra-limpa', -.3, 1), ('guitarra', 'Guitarra', 'Guitarras', 'guitarra-metal', .4, 2), ('limpa', 'Guitarra limpa', 'Guitarras', 'guitarra-limpa', .4, 3),
   ('riffs', 'Guitarra da ponte', 'Guitarras', 'guitarra-metal', -.4, 4), ('solo', 'Guitarra solo', 'Guitarras', 'guitarra-metal', 0, 5), ('doze-cordas', 'Violão de 12 cordas', 'Guitarras', 'guitarra-limpa', .3, 6), ('cordas', 'Cordas', 'Cordas', 'violinos', -.2, 10)],
  voz, extra=vozes, preparo=baixo, dificil=([], [(47, 54, 5), (75, 84, 5)], {}))
