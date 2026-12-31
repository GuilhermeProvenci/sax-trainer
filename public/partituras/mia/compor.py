"""M.I.A. (Avenged Sevenfold): escreve partes/ e a entrada na lista.json. Só para estudo, nunca no site.
uso: python compor.py            (precisa de: pip install PyGuitarPro; outra pasta com ele: --leitor <pasta>)
mia.gp4 é a transcrição de fã que circula em gprotab.net e guitarprotabs.org (as duas são iguais). Bateria,
guitarras, violão, baixo e cordas saem dela, nota por nota; o sax está em sax.py e foi criado aqui."""
import json, sys
from collections import Counter
from pathlib import Path
HERE = Path(__file__).resolve().parent; HOME = HERE.parent; SITE = HOME.parent / 'sax-trainer'
if '--leitor' in sys.argv: sys.path.insert(0, sys.argv[sys.argv.index('--leitor') + 1])
sys.stdout.reconfigure(encoding='utf-8')
import guitarpro as gp
song = gp.parse(str(HERE / 'mia.gp4')); heads = song.measureHeaders
ORDER = '1-33 26-57 50-81 74-89 82-153 146-237'           # com as repetições
METERS = {1: '6/8', 26: '4/4', 106: '3/4', 130: '4/4', 186: '3/4'}
# O arquivo diz 162 nas partes rápidas; a gravação anda a 165 (medido no trecho oficial de 30 s). As de meio tempo acompanham.
SPEED = {1: 74, 26: 165, 106: 82.5, 130: 165, 170: 82.5, 198: 74}
MARKS = {1: 'Introdução', 26: 'Guitarras dobradas', 34: 'Verso', 50: 'Pré-refrão', 58: 'Refrão', 74: 'Guitarras dobradas',
         82: 'Pré-refrão', 90: 'Refrão', 106: 'Meio tempo', 114: 'Interlúdio', 126: 'Subida', 130: 'Solo de guitarra', 146: 'Interlúdio',
         154: 'Solo', 170: 'Refrão em meio tempo', 186: 'Ponte', 198: 'Volta da introdução', 221: 'Final com violão'}
bars = [n for part in ORDER.split() for a, b in [part.split('-')] for n in range(int(a), int(b) + 1)]
beats_of = lambda n: heads[n - 1].length / 960
tempos, at = [], 0
for k, n in enumerate(bars):
    v = SPEED[max(q for q in SPEED if q <= n)]
    if not tempos or tempos[-1][1] != v: tempos.append([at, v])
    at += beats_of(n)
BASE = {'meter': '6/8', 'bpm': 165, 'tempos': tempos, 'mode': 'menor', 'keys': {1: 2}, 'meters': METERS, 'order': ORDER}

FIG = {3840: 'w', 1920: 'h', 960: 'q', 480: 'e', 240: 's', 120: 't'}
def rests(ticks):
    out = []
    for size, f in FIG.items():
        while ticks >= size: out.append('r' + f); ticks -= size
    assert not ticks, ticks
    return out

DRUM = {35: 'b', 36: 'b', 38: 'c', 40: 'c', 42: 'h', 44: 'h', 46: 'a', 49: 'p', 57: 'x', 51: 'd', 53: 'k', 59: 'x', 43: 'g'}
def drums(track):
    out, soft = [], Counter()
    for m in track.measures:
        hits = {}                                            # força -> { instante: peças }
        for v in m.voices:
            for b in v.beats:
                for n in b.notes:
                    if n.type.name == 'tie': continue
                    t = b.start - m.start; e = n.effect
                    force = '>' if e.accentuatedNote or n.velocity > 111 else '<' if e.ghostNote or n.velocity < 70 or n.value == 44 else ''
                    if force == '<': soft[n.value] += 1
                    hits.setdefault(force, {}).setdefault(t, set()).add(DRUM[n.value])
                    if e.isGrace and t >= 120: hits.setdefault('<', {}).setdefault(t - 120, set()).add(DRUM[n.value])
        layers = []
        for force in ('>', '', '<'):
            row = sorted(hits.get(force, {}).items())
            if not row: continue
            text = rests(row[0][0])
            for i, (t, names) in enumerate(row):
                first, *more = rests((row[i + 1][0] if i + 1 < len(row) else m.header.length) - t)
                text += [force + '+'.join(sorted(names)) + first[1:], *more]
            layers.append(' '.join(text))
        out.append(' & '.join(layers) or ' '.join(rests(m.header.length)))
    print('toques fracos por peça:', dict(soft))
    return out

NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']
name = lambda m: f'{NAMES[m % 12]}{m // 12 - 1}'
LETTER = {1: 'w', 2: 'h', 4: 'q', 8: 'e', 16: 's', 32: 't', 64: 'x'}
SLIDES = {'shiftSlideTo': 'gl', 'legatoSlideTo': 'gl', 'intoFromBelow': 'gi', 'intoFromAbove': 'ga', 'outDownwards': 'go'}
def manner(b):
    fx = set()
    for n in b.notes:
        e = n.effect
        if n.type.name == 'dead': fx.add('dn')
        if n.type.name == 'tie': continue
        if e.letRing: fx.add('lr')
        if e.palmMute: fx.add('pm')
        if e.vibrato: fx.add('vb')
        fx |= {SLIDES[s.name] for s in e.slides if s.name in SLIDES}
        if e.isBend:
            ps = [p.value for p in e.bend.points]; top = max(ps)
            peaks = sum(1 for i, v in enumerate(ps) if v == top and (i == 0 or ps[i - 1] != top))
            fx.add(('n' if peaks > 2 else ('q' if ps[0] == top else 'r') if ps[-1] < top else 'p' if ps[0] == top else 'b') + str(top))
    return sorted(fx)
def pitched(track, only=None):
    flat = [(m, b) for m in track.measures for v in m.voices[:1] for b in v.beats]
    out, last, ring = {}, [], set()
    for i, (m, b) in enumerate(flat):
        row = out.setdefault(m.header.number, [])
        if len(m.voices[0].beats) == 1 and not b.notes: row += rests(m.header.length); continue
        d = b.duration; tup = {(1, 1): '', (3, 2): '3', (6, 4): '3', (5, 4): '5'}[(d.tuplet.enters, d.tuplet.times)]
        fig = LETTER[d.value] + ('.' if d.isDotted else '') + tup
        if not b.notes: row.append('r' + fig); last, ring = [], set(); continue
        tied = {n.realValue for n in b.notes if n.type.name == 'tie'}; struck = {n.realValue for n in b.notes if n.type.name != 'tie'}
        notes = sorted(struck | (tied & set(last)) - ring) or last      # ligada a uma nota que não vinha soando: fica a que vinha
        last, ring = notes, set(); after = flat[i + 1][1] if i + 1 < len(flat) else None
        held = {n.realValue for n in after.notes if n.type.name == 'tie'} if after else set(); again = {n.realValue for n in after.notes} - held if after else set()
        tie = '~' if held & set(notes) or (held and not again) else ''; fx = manner(b)
        if tie and again & set(notes): tie, ring, fx = '', held, sorted({*fx, 'lr'})      # uma segue soando e outra é tocada de novo
        row.append('+'.join(map(name, notes)) + fig + tie + (':' + ','.join(fx) if fx else ''))
    return [' '.join(out[h.number]) for h in heads]

T = song.tracks
PARTS = [  # id, nome, grupo, som, de um lado a outro do palco, compassos
    ('bateria', 'Bateria', 'Base', 'bateria-metal', 0, drums(T[7])),
    ('baixo', 'Baixo', 'Base', 'baixo', 0, pitched(T[6])),
    ('guitarra-1', 'Guitarra 1', 'Guitarras', 'guitarra-metal', -.6, pitched(T[3])),
    ('guitarra-2', 'Guitarra 2', 'Guitarras', 'guitarra-metal', .6, pitched(T[4])),
    ('guitarra-3', 'Guitarra 3', 'Guitarras', 'guitarra-metal', .15, pitched(T[5])),
    ('limpa-1', 'Guitarra limpa 1', 'Guitarras', 'guitarra-limpa', -.45, pitched(T[0])),
    ('limpa-2', 'Guitarra limpa 2', 'Guitarras', 'guitarra-limpa', .45, pitched(T[1])),
    ('violao', 'Violão', 'Guitarras', 'guitarra-limpa', .1, pitched(T[2])),
    ('cordas', 'Cordas', 'Cordas', 'violinos', -.2, pitched(T[8])),
]
ready = json.loads((SITE / 'assets/som/banda/notas.json').read_text(encoding='utf-8'))['notas']
BANK = {'guitarra-metal': 'guitarra-pura', 'guitarra-limpa': 'guitarra-pura'}
(HERE / 'partes').mkdir(exist_ok=True)
def write(key, data): (HERE / 'partes' / f'{key}.json').write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding='utf-8')
if (HERE / 'sax.py').exists():
    sys.path.insert(0, str(HERE)); import sax
    rows = sax.write(BASE, MARKS, heads, write, T, pitched)
else:      # ainda sem sax: pausas, só para a banda ter com quem tocar
    write('media', {**BASE, 'marks': MARKS, 'measures': [' '.join(rests(h.length)) for h in heads]})
    rows = [{'id': 'media', 'name': 'Sax (ainda em pausa)', 'group': 'Solo', 'sound': 'sax', 'shift': -9, 'first': True}]
band = []
for key, label, group, sound, pan, measures in PARTS:
    if BANK.get(sound, sound) not in ready: print('sem o som ainda:', label); continue
    write(key, {**BASE, 'measures': measures})
    band.append({'id': key, 'name': label, 'group': group, 'sound': sound, 'shift': 0, 'band': True, **({'pan': pan} if pan else {})})
everyone = [p['id'] for p in band]; mixes = [{'name': 'Banda toda', 'voices': everyone + [r['id'] for r in rows if r['id'] == 'segunda-voz']}]
if len(band) > 2:
    mixes += [{'name': 'Só a bateria', 'voices': ['bateria']}, {'name': 'Bateria e baixo', 'voices': ['bateria', 'baixo']}]
    if any(p['group'] == 'Guitarras' for p in band): mixes.append({'name': 'Sem bateria', 'voices': [i for i in everyone if i != 'bateria']})
else: mixes += [{'name': 'Só a bateria', 'voices': ['bateria']}]
entry = {'id': 'mia', 'title': 'M.I.A.', 'by': 'Avenged Sevenfold, com sax criado para você',
         'parts': [{**p, 'notes': f"mia/partes/{p['id']}.json"} for p in rows + band], 'mixes': mixes}
book = json.loads((HOME / 'lista.json').read_text(encoding='utf-8'))
book = [entry if s['id'] == 'mia' else s for s in book] if any(s['id'] == 'mia' for s in book) else book + [entry]
(HOME / 'lista.json').write_text(json.dumps(book, ensure_ascii=False, indent=1), encoding='utf-8')
print('na lista:', [p['id'] for p in entry['parts']], '|', len(bars), 'compassos tocados')
