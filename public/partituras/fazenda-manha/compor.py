"""Manhã no Curral: trilha original para o jogo de fazenda. Escreve as partes (formato do Sax Trainer,
ver docs/PARTITURAS.md) e a entrada na lista.json. Este arquivo é a partitura: mude as notas aqui.

uso: python -I compor.py      depois: python -I gravar.py E:/Sax/amostras-cc0/vsco
Fá maior (som real), 4/4, semínima = 100. 92 compassos, feitos para repetir sem emenda.
"""
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
BPM = 100
STEPS = {'w': 16, 'h.': 12, 'h': 8, 'q.': 6, 'q': 4, 'e.': 3, 'e': 2, 's': 1}   # em semicolcheias
NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']


def midi(name):
    m = re.fullmatch(r'([A-G])([#b]?)(\d)', name)
    return 12 * (int(m[3]) + 1) + {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}[m[1]] + {'': 0, '#': 1, 'b': -1}[m[2]]


def pitch(m):
    return f'{NAMES[m % 12]}{m // 12 - 1}'


# ------------------------------------------------------------------ forma e harmonia
SECTIONS = [
    ('intro', 'Amanhecer', 'F Bb F Bb Dm Gm C7s C7'),
    ('a', 'O sítio', 'F F Bb F Dm Gm C7 C7  F F Bb F/A Gm C7 F F'),
    ('b', 'No pasto', 'Bb C Am Dm Gm C F F7  Bb Bbm F/A D7 Gm C7s F C7'),
    ('c', 'Hora da ordenha', 'Dm A7 Dm Dm Gm Dm Bb A7  F C7 C7 F Bb F/C G7 C7'),
    ('d', 'Fim de tarde', 'F Am Bb C Dm Am Bb C7  F F7 Bb Bbm F/C D7 Gm C7'),
    ('e', 'Volta ao curral', 'F F Bb F Dm Gm C7 C7  F F Bb F/A Gm C7 F F'),
    ('ponte', 'Porteira', 'Bb Am Gm C7'),
]
TONES = {'F': 'F A C', 'Bb': 'Bb D F', 'Dm': 'D F A', 'Gm': 'G Bb D', 'C7': 'C E G Bb', 'C7s': 'C F G Bb', 'C': 'C E G',
         'Am': 'A C E', 'F7': 'F A C Eb', 'Bbm': 'Bb Db F', 'D7': 'D F# A C', 'A7': 'A C# E G', 'G7': 'G B D F',
         'F/A': 'F A C', 'F/C': 'F A C'}
PC = {n: i for i, n in enumerate(NAMES)} | {'C#': 1}
CHORDS, SPAN, MARKS = [], {}, {}
for key, title, chords in SECTIONS:
    bars = chords.split()
    SPAN[key] = (len(CHORDS), len(bars))
    MARKS[len(CHORDS) + 1] = title
    CHORDS += bars
BARS = len(CHORDS)


def bass_of(chord):
    return PC[chord.split('/')[1] if '/' in chord else TONES[chord].split()[0]]


def within(pc, low):
    """A nota com essa classe na oitava que começa em `low`."""
    return low + (pc - low) % 12


def voicing(chord, low, count=3):
    """Acorde em posição cerrada a partir de `low`."""
    pcs = [PC[n] for n in TONES[chord].split()]
    notes = sorted(within(p, low) for p in pcs)
    if len(notes) > count:                       # com sétima, a quinta é a que sai
        notes = [n for n in notes if n % 12 != pcs[2]] if count == 3 else notes[:count]
    return notes[:count]


# ------------------------------------------------------------------ as melodias (som real)
def bars(text):
    return [b.strip() for b in text.split('|') if b.strip()]


THEME = bars('''
C5e D5e F5q A5q. G5e | F5q C5q C5h | D5e F5e Bb5q A5q G5q | A5q. F5e C5h |
D5e E5e F5q A5q. F5e | G5q D5q D5e E5e F5e G5e | E5q. D5e C5q E5q | G5h rq C5q |
C5e D5e F5q A5q. C6e | A5q F5q F5h | D5e F5e Bb5q D6q C6e Bb5e | C6q. A5e F5h |
Bb5q A5e G5e D5q G5q | E5e G5e C6q Bb5e A5e G5e E5e | F5h. C5q | F5q rq rh''')

PASTO = bars('''
D5h F5q Bb5q | G5h. E5q | C5h E5q A5q | F5h. D5q | Bb4q D5q G5q Bb5q | A5q. G5e E5h | A5h G5q F5q | Eb5h. F5q |
D5q F5q Bb5q. C6e | Db6h. Bb5q | C6h A5q F5q | F#5h. A5q | Bb5q. A5e G5q D5q | F5h G5q Bb5q | A5w | G5q E5q C5q rq''')

OBOE_PASTO = ['rw'] * 8 + bars('Bb4w | Bb4h Db5h | C5w | C5h D5h | D5w | Bb4h C5h | C5h A4h | Bb4h rh')

ORDENHA = bars('''
D5e F5e A5e re A5e G5e F5e E5e | C#5e E5e A5q G5e E5e C#5q | D5e F5e A5e D6e C6e A5e F5q | A5e re F5e re D5q rq |
G5e Bb5e D6e re D6e C6e Bb5e A5e | F5e A5e D6q C6e A5e F5q | D5e F5e Bb5e D6e C6e Bb5e A5e G5e | A5q E5q C#5q rq |
C5e F5e A5e re A5e Bb5e A5e F5e | G5e E5e C5q E5e G5e Bb5q | G5e A5e Bb5e G5e E5e C5e D5e E5e | F5q A5q C6q rq |
D6e Bb5e F5q D6e Bb5e F5q | C6e A5e F5q C6e A5e F5q | B5e G5e D5q F5e G5e B5q | C6q Bb5e G5e E5q rq''')

SAX_SOLO = bars('''
A4h. C5q | E5h. C5q | D5q. C5e Bb4q D5q | C5h. G4q | A4q D5q F5q. E5e | E5h C5h | D5q F5q D5q Bb4q | C5h. rq |
A4q C5q F5q. G5e | Eb5h. C5q | D5q. Eb5e F5h | Db5h. F5q | F5h C5q A4q | F#5q. E5e D5h | D5q. Bb4e G4q Bb4q | C5w''')

SAX_VOLTA = bars('''
A4h C5h | A4w | Bb4h D5h | C5w | A4h D5h | Bb4w | G4h Bb4h | C5h rh |
A4h C5h | C5w | D5h F5h | C5w | D5h Bb4h | C5h Bb4h | A4w | A4q rq rh''')

INTRO_FLUTE = bars('rw | rw | C5e D5e F5q A5h | F5q D5q rh | A5q. G5e F5h | D5q F5q Bb5h | F5h G5h | E5h rh')
INTRO_CLAR = bars('rw | rw | rw | rh F4e A4e C5q | rw | rw | rw | rq G4q Bb4q C5q')
PONTE = bars('D5q F5q Bb5h | C5q E5q A5h | Bb4q D5q G5h | F5h E5q rq')
CLAR_UNDER = bars('A4w | C5w | D5w | C5w | Bb4w | Bb4h G4h | A4w | A4q rq rh')   # por baixo da flauta, no tema
FAGOTE_FILL = {4: 'rh A3e D4e F4e A4e', 8: 'rh A3e C#4e E4e G4e', 12: 'rh C4e A3e G3e E3e'}


# ------------------------------------------------------------------ montagem
def empty():
    return ['rw'] * BARS


def place(part, section, measures, at=0):
    start, size = SPAN[section]
    assert at + len(measures) <= size, (section, at, len(measures))
    part[start + at:start + at + len(measures)] = measures
    return part


def each(part, section, fn, only=None):
    """fn(acorde, índice na seção) -> compasso, em toda a seção (ou só nos índices de `only`)."""
    start, size = SPAN[section]
    for i in range(size):
        if only is None or i in only:
            part[start + i] = fn(CHORDS[start + i], i)


def chord(notes, value):
    return '+'.join(map(pitch, notes)) + value


parts = {k: empty() for k in ('sax flauta clarinete oboe fagote trompa tuba violino violinos violas cellos pizz '
                              'contrabaixo harpa viola piano marimba xilofone glock percussao bateria').split()}

# melodias
place(parts['flauta'], 'intro', INTRO_FLUTE)
place(parts['clarinete'], 'intro', INTRO_CLAR)
place(parts['clarinete'], 'a', THEME[:8])
place(parts['flauta'], 'a', THEME[8:], 8)
place(parts['clarinete'], 'a', CLAR_UNDER, 8)
place(parts['flauta'], 'b', PASTO)
place(parts['oboe'], 'b', OBOE_PASTO)
place(parts['marimba'], 'c', ORDENHA)
place(parts['xilofone'], 'c', ORDENHA[8:], 8)
place(parts['sax'], 'd', SAX_SOLO)
place(parts['violino'], 'd', bars('C6w | C6h A5h | Bb5w | Bb5w | A5w | C6h A5h | Bb5w | G5h Bb5h'), 8)
place(parts['violinos'], 'e', THEME)
place(parts['flauta'], 'e', THEME[8:], 8)
place(parts['sax'], 'e', SAX_VOLTA)
place(parts['flauta'], 'ponte', PONTE)


def first_beats(measure):
    """Glockenspiel: só a nota que cai no tempo 1 e no 3, um brilho por cima do tema."""
    at, hits = 0, {}
    for token in measure.split():
        name, value = re.fullmatch(r'(r|[A-G][#b]?\d)([whqes]\.?)', token).groups()
        if at in (0, 8) and name != 'r':
            hits[at] = name
        at += STEPS[value]
    return ' '.join(f'{hits[t]}h' if t in hits else 'rh' for t in (0, 8))


place(parts['glock'], 'e', [first_beats(m) for m in THEME])
for i, marimba in [(7, 'rh C5e E5e G5e Bb5e'), (15, 'rq A5e C6e F6q rq')]:
    for section in ('a', 'e'):
        place(parts['marimba'], section, [marimba], i)


# baixo
def walk(c, i, nxt):
    root = within(bass_of(c), 29)                       # Fá1 .. Mi2
    fifth = root + 7 if root + 7 <= 43 else root - 5
    target = within(bass_of(nxt), 29)
    lead = target - 1 if target - 1 >= 28 else target + 2
    return f'{pitch(root)}q rq {pitch(fifth)}q {pitch(lead) if i % 2 else pitch(fifth)}q'


for section in ('a', 'c', 'e'):
    start = SPAN[section][0]
    each(parts['contrabaixo'], section, lambda c, i: walk(c, i, CHORDS[(start + i + 1) % BARS]))
for section in ('b', 'ponte'):
    each(parts['contrabaixo'], section, lambda c, i: f'{pitch(within(bass_of(c), 29))}h {pitch(within(PC[TONES[c].split()[2]], 31))}h')
each(parts['contrabaixo'], 'd', lambda c, i: f'{pitch(within(bass_of(c), 29))}h. rq')
each(parts['contrabaixo'], 'intro', lambda c, i: f'{pitch(within(bass_of(c), 29))}w', only=range(4, 8))


# harpa: arpejo que sobe e desce
def arpeggio(c):
    r, t, f = voicing(c.split('/')[0], within(bass_of(c.split('/')[0]), 48), 3)[:3]
    notes = sorted([r, t, f])
    r = within(PC[TONES[c].split()[0]], 48)
    third, fifth = [within(PC[n], r) for n in TONES[c].split()[1:3]]
    line = [r, fifth, r + 12, third + 12, fifth + 12, third + 12, r + 12, fifth]
    return ' '.join(f'{pitch(n)}e' for n in line)


for section in ('intro', 'b', 'd', 'ponte'):
    each(parts['harpa'], section, lambda c, i: arpeggio(c))


# viola caipira: baixo e acorde alternados (no fim de tarde, só dedilhada devagar)
def caipira(c, i):
    low = within(bass_of(c), 48)
    other = within(PC[TONES[c].split()[2]], 48)
    up = chord(voicing(c, 60), 'e')
    return f'{pitch(low)}e {up} re {up} {pitch(other)}e {up} {up if i % 4 == 3 else "re"} {up}'


def slow(c, i):
    low = within(bass_of(c), 48)
    a, b, d = voicing(c, 60)
    return f'{pitch(low)}q {pitch(a)}q {pitch(b)}q {pitch(d)}q'


for section in ('a', 'e'):
    each(parts['viola'], section, caipira)
each(parts['viola'], 'd', slow, only=range(8, 16))
each(parts['viola'], 'ponte', slow)

# pizzicato nos tempos 2 e 4
for section in ('a', 'e'):
    each(parts['pizz'], section, lambda c, i: f'rq {chord(voicing(c, 62), "q")} rq {chord(voicing(c, 62), "q")}')


# cordas sustentadas: cada voz vai para a nota do acorde mais perto da anterior
def smooth(section, part, low, high, start_at, only=None):
    state = {'last': start_at}

    def bar(c, i):
        options = [n for n in range(low, high + 1) if n % 12 in [PC[x] for x in TONES[c].split()]]
        state['last'] = min(options, key=lambda n: (abs(n - state['last']), n))
        return f'{pitch(state["last"])}w'

    each(parts[part], section, bar, only)


for section, only in [('intro', range(4, 8)), ('b', None), ('d', None), ('ponte', None)]:
    smooth(section, 'violas', 57, 67, 62, only)
    each(parts['cellos'], section, lambda c, i: f'{pitch(within(bass_of(c), 41))}w', only)
smooth('b', 'violinos', 67, 77, 72)
smooth('ponte', 'violinos', 67, 77, 72)
smooth('e', 'violas', 57, 67, 62)
smooth('b', 'trompa', 53, 62, 58, range(8, 16))
smooth('e', 'trompa', 53, 65, 60)
smooth('d', 'trompa', 53, 62, 57, range(8, 16))

# a ordenha: tuba no 1 e no 3, fagote andando, clarinete no contratempo
for i in range(16):
    n = SPAN['c'][0] + i
    c = CHORDS[n]
    root = within(bass_of(c), 34)
    fifth = within(PC[TONES[c].split()[2]], 34)
    parts['tuba'][n] = f'{pitch(root)}q rq {pitch(fifth)}q rq'
    base = within(bass_of(c), 41)
    third, five = [base + (PC[x] - base) % 12 for x in TONES[c].split()[1:3]]
    parts['fagote'][n] = f'{pitch(base)}e re {pitch(five)}e re {pitch(base + 12)}e re {pitch(five)}e {pitch(third)}e'
    stab = pitch(voicing(c, 60)[1]) + 'e'          # uma nota só: parte de ler não aceita acorde
    parts['clarinete'][n] = f're {stab} re {stab} re {stab} re {stab}'
    if i + 1 in FAGOTE_FILL:
        parts['fagote'][n] = FAGOTE_FILL[i + 1]


# percussão: b bumbo, k claves, l/m tronco grave e agudo, t triângulo, w sino de vaca, s chocalho
def drums(section, fn, only=None):
    each(parts['percussao'], section, lambda c, i: fn(i), only)


SHAKE = ' & se se se se se se se se'
drums('intro', lambda i: 'tw' if i == 0 else 'rh. tq', only=(0, 7))
drums('a', lambda i: ('bq rq bq rq' if i % 8 != 7 else 'bq rq wq we we') + (SHAKE if i >= 4 else ''))
drums('b', lambda i: 'th rh', only=(0, 4, 8, 12))
drums('c', lambda i: ('bq kq bq kq' if i % 4 != 3 else 'bq kq me me le le') + SHAKE + (' & rh. we we' if i % 2 else ' & me re re le re me le re'))
drums('d', lambda i: 'th rh', only=(0, 8))
drums('e', lambda i: ('bq le le bq le me' if i % 8 != 7 else 'bq we we bq wq') + SHAKE + (' & th rh' if i % 4 == 0 else ''))
drums('ponte', lambda i: 'rh se se se se' if i == 3 else 'rw')


# cordas também onde faltavam, para o corpo não sumir entre uma seção e outra
smooth('a', 'violas', 57, 67, 62)
each(parts['cellos'], 'a', lambda c, i: f'{pitch(within(bass_of(c), 41))}w')
smooth('a', 'violinos', 69, 76, 72, range(8, 16))
smooth('intro', 'violinos', 69, 77, 72, range(4, 8))
smooth('c', 'violas', 57, 67, 62)
each(parts['cellos'], 'c', lambda c, i: f'{pitch(within(bass_of(c), 41))}h {pitch(within(PC[TONES[c].split()[2]], 45))}h')
smooth('c', 'violinos', 69, 77, 72, range(8, 16))
each(parts['cellos'], 'e', lambda c, i: f'{pitch(within(bass_of(c), 41))}h {pitch(within(PC[TONES[c].split()[1]], 48))}h')


# piano: baixo na esquerda, acorde desfeito na direita
def keys(c, i):
    low = within(bass_of(c), 41)
    a, b, d = voicing(c, 58)
    right = ' '.join(f'{pitch(n)}e' for n in (a, b, d, b, a, b, d, b))
    return f'{right} & {pitch(low)}h {pitch(low + 12)}h'


each(parts['piano'], 'intro', keys, only=range(4, 8))
each(parts['piano'], 'a', keys, only=range(8, 16))
for section in ('b', 'd', 'e', 'ponte'):
    each(parts['piano'], section, keys)


# bateria (o mesmo kit do site): b bumbo, c caixa, h chimbal, p prato, t tom, g surdo
def kit(section, groove, fill=None, crash=False, only=None):
    start, size = SPAN[section]
    for i in range(size):
        if only is not None and i not in only:
            continue
        bar = fill if fill and (i % 8 == 7 or i == size - 1) else groove
        if crash and i == 0:
            bar = re.sub(r'^(>?)', r'\1p+', bar)        # o acento continua na frente
        parts['bateria'][start + i] = bar


kit('intro', 'he he he he he he he he', 'he he he he te te ge ge', only=range(4, 8))
kit('a', 'b+he he c+he he b+he he c+he he', 'b+he he c+he he b+he te te ge', only=range(0, 8))
kit('a', 'b+he he c+he he b+he b+he c+he he', 'b+he he c+he he b+he te te ge', only=range(8, 16))
kit('b', 'b+he he c+he he b+he b+he c+he he', 'b+he he c+he he c+he te te ge', crash=True)
kit('c', 'b+he he c+he ce b+he he c+he he', 'b+he he c+he he ce ce te ge', crash=True)
kit('d', 'b+hq hq c+hq hq', 'b+hq hq c+he he te ge', only=range(8, 16))
kit('e', '>b+he he >c+he he >b+he b+he >c+he he', 'b+he he c+he b+he ce te te ge', crash=True)
kit('ponte', 'b+he he c+he he b+he he c+he he', 'b+he he c+he he te te ge ge')
# o bumbo agora é o da bateria
parts['percussao'] = [re.sub(r'\bb(?=[whqes])', 'r', m) for m in parts['percussao']]


# ------------------------------------------------------------------ dinâmica: compasso -> marcas
DYNAMICS = {
    1: 'p@0', 6: 'p@0 <@0', 9: 'mp@0', 15: 'mp@0 <@0', 17: 'mf@0', 23: 'mf@0 >@0', 25: 'mp@0',
    29: 'mp@0 <@0', 33: 'mf@0', 35: 'mf@0 <@0', 37: 'f@0', 39: 'f@0 >@0', 41: 'mf@0', 47: 'mf@0 <@0', 49: 'f@0',
    55: 'f@0 >@0', 56: 'mf@0 >@2', 57: 'p@0', 61: 'p@0 <@0', 64: 'mp@0', 67: 'mp@0 <@0', 69: 'mf@0', 71: 'mf@0 >@0',
    72: 'mp@0 <@0', 73: 'f@0', 79: 'f@0 >@0', 81: 'mf@0 <@0', 85: 'f@0', 87: 'f@0 >@0', 89: 'mp@0', 91: 'mp@0 >@0', 92: 'p@2',
}

# ------------------------------------------------------------------ conferir e gravar
def steps(measure):
    total = []
    for layer in measure.split(' & '):
        total.append(sum(STEPS[re.fullmatch(r'.*?([whqes]\.?)', t)[1]] for t in layer.split()))
    return total


for name, part in parts.items():
    for n, measure in enumerate(part, 1):
        assert len(part) == BARS and all(t == 16 for t in steps(measure)), (name, n, measure, steps(measure))

# id, nome, naipe, som, para ler?
CAST = [
    ('sax', 'Sax alto', 'Solo', 'sax', True), ('flauta', 'Flauta', 'Madeiras', 'flauta', True),
    ('clarinete', 'Clarinete', 'Madeiras', 'clarinete', True), ('oboe', 'Oboé', 'Madeiras', 'oboe', True),
    ('fagote', 'Fagote', 'Madeiras', 'fagote', False), ('trompa', 'Trompa', 'Metais', 'trompa', False),
    ('tuba', 'Tuba', 'Metais', 'tuba', False), ('violino', 'Violino solo', 'Cordas', 'violino', True),
    ('violinos', 'Violinos', 'Cordas', 'violinos', True), ('violas', 'Violas', 'Cordas', 'violas', False),
    ('cellos', 'Cellos', 'Cordas', 'cellos', False), ('pizz', 'Pizzicato', 'Cordas', 'pizz', False),
    ('contrabaixo', 'Contrabaixo', 'Base', 'contrabaixo', False), ('viola', 'Viola caipira', 'Base', 'viola', False),
    ('harpa', 'Harpa', 'Base', 'harpa', False), ('piano', 'Piano', 'Base', 'piano', False), ('marimba', 'Marimba', 'Percussão', 'marimba', False),
    ('xilofone', 'Xilofone', 'Percussão', 'xilofone', False), ('glock', 'Glockenspiel', 'Percussão', 'glock', False),
    ('percussao', 'Percussão', 'Percussão', 'percussao', False), ('bateria', 'Bateria', 'Percussão', 'bateria', False),
]


def written(measure):
    """Som real -> escrito para o sax alto (sexta maior acima), com os nomes de Ré maior."""
    sharp = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']

    def up(m):
        value = midi(m[0]) + 9
        return f'{sharp[value % 12]}{value // 12 - 1}'

    return re.sub(r'[A-G][#b]?\d', up, measure)


ID = 'fazenda-manha'
(HERE / 'partes').mkdir(exist_ok=True)
entries = []
for key, name, group, sound, read in CAST:
    own = key == 'sax'
    data = {'meter': '4/4', 'bpm': BPM, 'order': f'1-{BARS}', 'keys': {'1': 2 if own else -1}, 'mode': 'maior',
            'marks': {str(k): v for k, v in MARKS.items()},
            'dynamics': {str(k): v for k, v in DYNAMICS.items()}, 'measures': [written(m) for m in parts[key]] if own else parts[key]}
    (HERE / 'partes' / f'{key}.json').write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding='utf-8')
    entry = {'id': key, 'name': name, 'group': group, 'sound': sound, 'shift': -9 if own else 0, 'notes': f'{ID}/partes/{key}.json'}
    if not read:                      # a banda segue a dinâmica de quem se lê
        data.pop('dynamics')
        (HERE / 'partes' / f'{key}.json').write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding='utf-8')
    if own:
        entry['first'] = True
    if not read:
        entry['band'] = True
    entries.append(entry)

everyone = [k for k, *_ in CAST if k != 'sax']
song = {'id': ID, 'title': 'Manhã no Curral', 'by': 'trilha original do jogo', 'parts': entries, 'mixes': [
    {'name': 'Orquestra toda', 'voices': everyone},
    {'name': 'Roça', 'voices': ['flauta', 'clarinete', 'viola', 'contrabaixo', 'percussao', 'bateria']},
    {'name': 'Noite (sem percussão)', 'voices': [k for k in everyone if k not in ('percussao', 'bateria', 'xilofone', 'glock', 'tuba')]},
]}
listing = HERE.parent / 'lista.json'
rows = [r for r in json.loads(listing.read_text(encoding='utf-8')) if r['id'] != ID] + [song]
listing.write_text(json.dumps(rows, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
print(BARS, 'compassos,', round(BARS * 240 / BPM, 1), 's')
