"""Ronda Noturna: original para big band, funk em Ré menor. Escreve as partes e a entrada na lista.json.
Mesma formação da "The Jazz Police" (5 saxes, 4 trompetes, 4 trombones e base), com música própria.

uso: python -I compor.py
As notas daqui estão no som real; cada arquivo sai escrito para o seu instrumento.
"""
import json
import re
from pathlib import Path

HERE = Path(__file__).resolve().parent
ID, BPM = 'ronda-noturna', 112
STEPS = {'w': 16, 'h.': 12, 'h': 8, 'q.': 6, 'q': 4, 'e.': 3, 'e': 2, 's': 1}
PCS = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'Bb': 10, 'B': 11}
SHARP = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']
FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']


def midi(n):
    m = re.fullmatch(r'([A-G][#b]?)(\d)', n)
    return PCS[m[1]] + 12 * (int(m[2]) + 1)


def name(m, key=-1):
    return f'{(SHARP if key >= 0 else FLAT)[m % 12]}{m // 12 - 1}'


# acorde: (notas do acorde, abertura grave sem a fundamental, baixo)
CHORD = {
    'Dm': ('D F A C', 'F3 A3 C4 E4', 'D2'), 'Gm': ('G Bb D F', 'F3 A3 Bb3 D4', 'G2'), 'A7': ('A C# E G', 'G3 C4 C#4 F4', 'A1'),
    'Bb': ('Bb D F A', 'D3 F3 A3 C4', 'Bb1'), 'C': ('C E G Bb', 'E3 G3 Bb3 D4', 'C2'), 'Am': ('A C E G', 'C3 E3 G3 B3', 'A1'),
    'Em': ('E G Bb D', 'G3 Bb3 D4 E4', 'E2'),
}
FORM = [('Introdução', 'Dm Dm Dm Dm Dm Dm Dm A7'),
        ('A: o tema', 'Dm Dm Dm Dm Gm Gm Dm A7 Dm Dm Dm Dm Gm Gm Dm A7'),
        ('B: os metais', 'Bb C Am Dm Gm C Em A7'),
        ('A: com a banda', 'Dm Dm Dm Dm Gm Gm Dm A7'),
        ('Soli dos saxes', 'Dm Dm Gm Gm Bb A7 Dm A7'),
        ('Solo de alto', 'Dm Dm Dm Dm Gm Gm Dm Dm Bb A7 Dm Dm Gm A7 Dm A7'),
        ('Respiro', 'Dm Dm Dm A7'),
        ('Tutti', 'Dm Dm Dm Dm Gm Gm Dm A7 Dm Dm Dm Dm Gm Gm Dm A7'),
        ('Final', 'Dm Dm Dm Dm Dm Dm Dm Dm')]
CHORDS, MARKS = [], {}
for title, chords in FORM:
    MARKS[len(CHORDS) + 1] = title
    CHORDS += chords.split()
BARS = len(CHORDS)

SAXES = ['alto-1', 'alto-2', 'tenor-1', 'tenor-2', 'baritono']
TPTS = [f'trompete-{i}' for i in range(1, 5)]
TBNS = [f'trombone-{i}' for i in range(1, 5)]
parts = {k: ['rw'] * BARS for k in SAXES + TPTS + TBNS + ['guitarra', 'piano', 'baixo', 'bateria']}


def put(who, bar, measure):
    parts[who][bar - 1] = measure


def mapped(measure, fn):
    return re.sub(r'[A-G][#b]?\d', lambda m: name(fn(midi(m[0]))), measure)


def mapped_as(measure, fn, key):
    return re.sub(r'[A-G][#b]?\d', lambda m: name(fn(midi(m[0])), key), measure)


def close(lead, chord, n):
    """A melodia em cima e as notas do acorde logo abaixo. Nota de passagem leva o acorde junto."""
    tones = [PCS[x] for x in CHORD[chord][0].split()]
    for slide in (0, 1, -1, 2, -2):
        if (lead + slide) % 12 in tones:
            break
    out, m = [lead + slide], lead + slide
    while len(out) < n:
        m -= 1
        if m % 12 in tones and out[-1] - m > 1:
            out.append(m)
    return [x - slide for x in out]


def harmony(measure, chord, voice, n=4):
    return mapped(measure, lambda m: close(m, chord, n)[voice])


def saxes_soli(bar, lead):
    c = CHORDS[bar - 1]
    if max((midi(n) for n in re.findall(r'[A-G][#b]?\d', lead)), default=0) > 81:
        lead = mapped(lead, lambda m: m - 12)          # acima do Lá agudo o alto não vai
    for i, who in enumerate(SAXES[:4]):
        put(who, bar, harmony(lead, c, i))
    put('baritono', bar, mapped(lead, lambda m: m - 12))


def saxes_unison(bar, line):
    for who in SAXES[:2]:
        put(who, bar, line)
    for who in SAXES[2:]:                                  # tenores e barítono uma oitava abaixo
        put(who, bar, mapped(line, lambda m: m - 12))


def low_chord(who, bar, rhythm):
    """rhythm usa X: cada trombone pega a sua nota da abertura grave."""
    voicing = CHORD[CHORDS[bar - 1]][1].split()
    put(who, bar, rhythm.replace('X', voicing[3 - TBNS.index(who)]))


def trombones(bar, rhythm):
    for who in TBNS:
        low_chord(who, bar, rhythm)


def trumpets(bar, lead):
    for i, who in enumerate(TPTS):
        put(who, bar, harmony(lead, CHORDS[bar - 1], i))


def stabs(bar, rhythm, top='A5'):
    trumpets(bar, rhythm.replace('X', top))
    trombones(bar, rhythm)


# ---------------------------------------------------------------- o tema
# Um motivo só ("lá-ré-mi-FÁ, ré") que volta a música toda, no registro confortável do sax.
T1 = 're A3e D4e E4e F4q D4q'
T2 = 'E4q C4e A3e~ A3q rq'
T3 = 're A3e D4e E4e F4q G4q'
T4 = 'A4q. D4e~ D4h'
G1 = 're Bb3e D4e F4e G4q. F4e'
G2 = 'D4q Bb3e G3e~ G3q rq'
H1 = 'A3e D4e F4e E4e~ E4e D4e C4q'
H2 = 'C#4q. E4e~ E4q rq'
H3 = 'A3e D4e F4e G4e~ G4e F4e E4q'
H4 = 'C#4e E4e G4e F4e~ F4q E4q'
THEME = [T1, T2, T3, T4, G1, G2, H1, H2, T1, T2, T3, T4, G1, G2, H3, H4]

# o mesmo desenho só em semínimas e mínimas
f1, f2, f3, f4 = 'rq D4q F4q D4q', 'E4q C4q A3h', 'rq D4q F4q G4q', 'A4h D4h'
g1, g2 = 'rq D4q G4q F4q', 'D4q Bb3q G3h'
EASY = [f1, f2, f3, f4, g1, g2, 'D4q F4q E4q C4q', 'C#4h. rq', f1, f2, f3, f4, g1, g2, 'D4q F4q G4q E4q', 'C#4q E4q F4q E4q']

LEVELS = {'facil': ['rw'] * BARS, 'media': parts['alto-1'], 'dificil': None}


def easy(bar, measure):
    LEVELS['facil'][bar - 1] = measure


def up(measure, semitones=12):
    return mapped(measure, lambda m: m + semitones)


# A: o tema em uníssono, com os metais respondendo nos vazios
for i, line in enumerate(THEME):
    saxes_unison(9 + i, line)
    easy(9 + i, EASY[i])
for bar in (10, 14, 18, 22):
    stabs(bar, 'rh. Xs rs Xe', 'A5' if CHORDS[bar - 1] == 'Dm' else 'Bb5')
for bar in (12, 20):
    stabs(bar, 'rh. re Xe', 'C6')

# B: parte cantada, notas longas; saxes na melodia e trompetes uma oitava acima, a quatro vozes
B = ['D4h F4q. D4e', 'E4h. C4q', 'C4h E4q. C4e', 'D4h. rq', 'D4h G4q. D4e', 'E4h. G4q', 'G4q E4q D4q Bb3q', 'C#4h rh']
B_EASY = ['D4h F4h', 'E4h. C4q', 'C4h E4h', 'D4h. rq', 'D4h G4h', 'E4h. G4q', 'G4q E4q D4q Bb3q', 'C#4h rh']
for i, line in enumerate(B):
    saxes_unison(25 + i, line)
    easy(25 + i, B_EASY[i])
    trumpets(25 + i, up(line))
    trombones(25 + i, 'Xw')

# o tema de novo, com os metais por baixo e por cima
for i, line in enumerate(THEME[:8]):
    saxes_unison(33 + i, line)
    easy(33 + i, EASY[i])
    trombones(33 + i, 'rq Xs rs re rs Xs re Xe re')
for bar, top in [(34, 'A5'), (36, 'C6'), (38, 'Bb5'), (40, 'A5')]:
    trumpets(bar, 'rh. Xs rs Xe'.replace('X', top))

# soli: o motivo desenvolvido em colcheias, os cinco saxes a vozes
SOLI = ['re A3e D4e E4e F4e E4e D4e C4e', 'D4e F4e A4q G4e F4e D4q', 're Bb3e D4e F4e G4e A4e G4e F4e', 'D4e F4e G4q Bb4q rq',
        're D4e F4e A4e Bb4q A4e F4e', 'E4e C#4e E4e G4e Bb4q A4q', 'F4e D4e rq A3e D4e F4q', 'E4q G4q A4h']
SOLI_EASY = ['rq D4q F4q E4q', 'D4q F4q A4h', 'rq D4q F4q G4q', 'D4h G4h', 'rq F4q Bb4q A4q', 'E4q G4q Bb4q A4q', 'F4h D4h', 'E4q G4q A4h']
for i, line in enumerate(SOLI):
    saxes_soli(41 + i, line)
    easy(41 + i, SOLI_EASY[i])

SOLO = ['re A3e D4e E4e F4h', 'rq F4e D4e C4e D4e A3q', 're A3e D4e F4e G4e G#4e A4q', 'A4e G4e F4e D4e~ D4h',
        're D4e G4e A4e Bb4q. A4e', 'G4e F4e D4q Bb3h', 're A3e D4e E4e F4q D4q', 'F4q E4e D4e~ D4q rq',
        'D4q F4q Bb4q. A4e', 'G4e E4e C#4q E4h', 're A4e A4e G4e A4q C5q', 'D5q. A4e~ A4h',
        'Bb4e A4e G4e F4e G4q D4q', 'C#4e E4e G4e Bb4e A4q G4q', 'F4q. E4e D4h', 'rq C#4q E4q A4q']
SOLO_EASY = ['D4h F4h', 'E4h D4h', 'F4h A4h', 'D4w', 'G4h Bb4h', 'G4h D4h', 'F4h D4h', 'D4h. rq',
             'F4h Bb4h', 'E4h C#4h', 'F4h A4h', 'D5h A4h', 'G4h D4h', 'E4h G4h', 'F4h D4h', 'C#4h A4h']
for i, line in enumerate(SOLO):
    put('alto-1', 49 + i, line)
    easy(49 + i, SOLO_EASY[i])
for bar in range(57, 65):                          # fundo do solo, crescendo na segunda metade
    trombones(bar, 'Xh rh' if bar < 61 else 'rq Xs rs re rq Xe. Xs')
    if bar >= 61:
        trumpets(bar, 'rh. Xs rs Xe'.replace('X', 'A5' if CHORDS[bar - 1] != 'A7' else 'G5'))

# respiro: base sozinha, depois os saxes graves puxam a volta com o motivo
for who in ('tenor-1', 'tenor-2', 'baritono'):
    for bar, line in ((67, T1), (68, H2)):
        put(who, bar, up(line, -12))

# tutti: o mesmo tema, agora nos trompetes lá em cima, com a banda inteira
for i, line in enumerate(THEME):
    bar = 69 + i
    saxes_soli(bar, line)
    trumpets(bar, up(line))
    easy(bar, EASY[i])
    trombones(bar, 'Xq rs Xs re rq Xe. Xs' if i % 2 == 0 else 'Xh rq Xe re')

# final: o motivo mais uma vez, dois golpes e o acorde
for i, line in enumerate([T1, T2, T3, T4, T1, T2]):
    bar = 85 + i
    saxes_unison(bar, line)
    easy(bar, EASY[i % 4 if i < 4 else i - 4])
    if bar >= 89:
        for who in TPTS:
            put(who, bar, up(line))
        for who in TBNS:
            put(who, bar, line)
for bar, rhythm in ((91, 'Xe. Xs~ Xs rs Xe rq Xs Xs re'), (92, 'rq rs Xe. Xh')):
    stabs(bar, rhythm, 'A5')
    saxes_soli(bar, rhythm.replace('X', 'A4'))
    easy(bar, rhythm.replace('X', 'A4'))


# ---------------------------------------------------------------- níveis
# Fácil: a melodia no registro médio. Média: os agudos (tema repetido, fim do solo e tutti uma oitava
# acima). Difícil: a média com aproximações rápidas e os ornamentos mais trabalhosos.
LEVELS['facil'] = list(parts['alto-1'])
for i, line in enumerate(THEME[8:]):                # segunda volta do tema, lá em cima
    saxes_unison(17 + i, up(line))
for i, line in enumerate(THEME):                    # tutti
    saxes_soli(69 + i, up(line))
HIGH_SOLO = ['D5e F5e A5q. G5e F5q', 'G5q E5e C#5e~ C#5e E5e A5q', 'A5h~ A5e G5e F5e E5e', 'F5q. E5e D5q A4q',
             're D5e G5e A5e G5q. F5e', 'E5e G5e A5q~ A5e G5e E5e C#5e', 'D5e F5e A5e F5e A5q rq', 'rs G4s A4s C#5s E5e G5e A5h']
for i, line in enumerate(HIGH_SOLO):
    put('alto-1', 57 + i, line)


# Difícil: o esqueleto é o da Média; só entra aqui o que ainda é a melodia, andando de outro jeito.
VARIATIONS = {
    16: 'C#4q. E4e~ E4e G4e A4s G4s E4s C#4s',      18: 'E5q C5e A4e~ A4q rs C5s E5s A5s',
    22: 'D5q Bb4e G4e~ G4e Bb4s D5s G5q',           24: 'C#5e E5e G5e A5e G5s F5s E5s D5s C#5q',
    36: 'A4q. D4e~ D4e A4e D5q',                    38: 'D4q Bb3e G3e~ G3e D4e G4q',
    42: 'D4e F4e A4q G4e3 A4e3 G4e3 F4e D4e',       48: 'E4q G4q A4e3 C#5e3 E5e3 A5q',
    70: 'E5q C5e A4e~ A4q C5e E5e',                 72: 'A5q. D5e~ D5e A4e D5q',
    76: 'C#5q. E5e~ E5q E5s G5s A5s G5s',           84: 'C#5e E5e G5e A5e~ A5q E5e C#5e',
}
LEVELS['dificil'] = list(parts['alto-1'])
for bar, line in VARIATIONS.items():
    LEVELS['dificil'][bar - 1] = line

# Segunda voz: as respostas entram onde a melodia segura ou respira, e na parte cantada ela
# acompanha por baixo, nas notas do acorde.
ANSWERS = {
    10: 'rh. A3e3 C4e3 D4e3', 12: 'rh. F4s E4s D4s C4s', 14: 'rh. Bb3e3 D4e3 F4e3', 20: 'rh. A4e3 C5e3 D5e3',
    34: 'rh re C4e E4q',      40: 'rh. A4e3 G4e3 E4e3',  44: 'rh. D5e3 Bb4e3 G4e3', 50: 'rh. A3e3 C4e3 D4e3',
    52: 'rh. F4s G4s G#4s A4s', 54: 'rh. D4e3 F4e3 Bb4e3', 56: 'rh. A4s Bb4s C5s C#5s', 60: 'rh. A4e3 D5e3 F5e3',
    63: 'rh. D5e3 E5e3 F5e3', 78: 'rh. A4e3 C5e3 E5e3',  86: 'rh. E4e C4e',          88: 'rh. F4e3 A4e3 D5e3',
}
parts['segunda-voz'] = ['rw'] * BARS
for bar, line in ANSWERS.items():
    parts['segunda-voz'][bar - 1] = line
for i, line in enumerate(B):
    parts['segunda-voz'][24 + i] = harmony(line, CHORDS[24 + i], 1, 2)
parts['facil'], parts['dificil'] = LEVELS['facil'], LEVELS['dificil']


# ---------------------------------------------------------------- articulação e ornamentos (ver src/technique.js)
def articulate(measures, level):
    out, linked, halves = [], False, 0
    for n, measure in enumerate(measures, 1):
        tokens = measure.split()
        marks = [[] for _ in tokens]
        parsed = [re.fullmatch(r'(r|[A-G][#b]?\d)(w|h|q|e|s)(\.?)(3?)(~?)', t) for t in tokens]
        note = [bool(m) and m[1] != 'r' for m in parsed]
        tied = []                                            # continuação de nota ligada não leva sinal
        for k, m in enumerate(parsed):
            tied.append(linked and note[k])
            linked = bool(m[5]) and note[k]
        run = []

        def close():
            if len(run) > 1:
                marks[run[0]].append('sl')
                marks[run[-1]].append('el')
            run.clear()

        for k, m in enumerate(parsed):
            if not note[k] or tied[k]:
                close()
                continue
            value, last = m[2] + m[3], k + 1 >= len(tokens) or not note[k + 1]
            if value in ('e', 's') and not m[4] and not m[5] and last and k + 1 < len(tokens):
                marks[k].append('st')                        # curta antes da pausa
                close()
            elif value in ('e', 's'):
                run.append(k)
                if m[5] or len(run) == (3 if m[4] else 4):
                    close()
            else:
                close()
            if m[5]:
                marks[k].append('ac')                        # a síncope leva acento
            elif value == 'q' and level != 'facil' and not last:
                marks[k].append('tn')
        close()
        sounding = [k for k in range(len(tokens)) if note[k] and not tied[k]]
        if sounding and level != 'facil':
            first = sounding[0]
            if n in (49, 53, 58, 62):
                marks[first].append('mo')                    # mordente
            for k in sounding:
                value = parsed[k][2] + parsed[k][3]
                if n in (12, 20, 36, 72) and value == 'q.':
                    marks[k].append('ap')                    # apojatura no alto da frase
                if value in ('q.', 'h', 'h.') and not parsed[k][5]:
                    halves += 1
                    # trinado só no agudo (Dó5 escrito para cima) e de vez em quando
                    if level == 'dificil' and midi(parsed[k][1]) >= 76 and halves % 3 == 0:
                        marks[k].append('tr')
                    elif n in (52, 60) and value != 'q.':
                        marks[k].append('gr')                # grupeto
            if level == 'dificil':
                if n in (56, 64, 76):
                    marks[sounding[0]].append('gl')          # glissando para a nota seguinte
                if n in (44, 71, 79):
                    marks[sounding[-1]].append('gr')
        if sounding:
            if n in (69, 92):
                marks[sounding[0]].append('sf')
            if n == 91:
                for k in sounding:
                    marks[k] = ['mc']
            if n == 90:
                marks[sounding[0]].append('rt')              # ritardando
            if n == 92:
                marks[sounding[-1]].append('fe')
        out.append(' '.join(t + (':' + ','.join(dict.fromkeys(ms)) if ms else '') for t, ms in zip(tokens, marks)))
    return out


TEMPOS = [[0, BPM], [89 * 4, 102], [90 * 4, 92], [91 * 4, 76]]      # rit. no fim

# ---------------------------------------------------------------- base
RIFF = ['D2e rs D2s re F2s G2s rs G#2s A2s C3s re D3e', 'D2e rs D2s re C2s D2s rs F2s E2s D2s C2e A1e']
for bar in range(1, BARS + 1):
    c = CHORDS[bar - 1]
    root = midi(CHORD[c][2])
    if c == 'Dm':
        line = RIFF[(bar - 1) % 2]
    elif c == 'A7':
        line = 'A1e rs A1s re C#2s E2s rs G2s A2s C3s re C#3e'
    else:                                          # o mesmo desenho sobre a fundamental do acorde
        line = mapped(RIFF[0], lambda m: m - midi('D2') + root)
        if c in ('Bb', 'C'):
            line = line.replace(name(root + 3), name(root + 4))
    put('baixo', bar, mapped(line, lambda m: m - 12 if m - 12 >= 26 else m))

    shell = [midi(x) for x in CHORD[c][1].split()]
    if bar >= 3 and not 65 <= bar <= 68:
        chop = '+'.join(name(x + 12) for x in shell[:3])
        put('guitarra', bar, f'rq {chop}s rs rs {chop}s rs {chop}s re {chop}s rs re')
    if bar >= 5 and not 65 <= bar <= 68:
        block = '+'.join(name(x) for x in shell)
        put('piano', bar, f'{block}w' if 49 <= bar <= 56 else f're {block}s rs rq re {block}e rq')

    groove = 'h+bs hs hs hs h+cs hs hs h+bs hs hs h+bs hs h+cs hs hs hs'
    if 25 <= bar <= 32 or bar >= 69:
        groove = 'h+bs hs h+bs hs h+cs hs hs h+bs hs hs h+bs hs h+cs hs h+bs hs'
    if bar in MARKS and bar > 1:
        groove = 'p+' + groove.replace('h+bs', 'bs', 1)
    if bar + 1 in MARKS:
        groove = 'h+bs hs hs hs h+cs hs hs h+bs cs cs ts ts ts ts gs gs'
    put('bateria', bar, groove)
# golpes do fim: a base junto com os sopros
dm = '+'.join(CHORD['Dm'][1].split())
for bar, rhythm in ((91, 'Xe. Xs~ Xs rs Xe rq Xs Xs re'), (92, 'rq rs Xe. Xh')):
    put('piano', bar, rhythm.replace('X', dm))
    put('guitarra', bar, rhythm.replace('X', dm))
    put('baixo', bar, rhythm.replace('X', 'D2'))
    put('bateria', bar, rhythm.replace('X', 'b+c'))
parts['bateria'][91] = 'rq rs b+ce. b+p+gh'

# ---------------------------------------------------------------- conferir e gravar
for who, measures in parts.items():
    for n, measure in enumerate(measures, 1):
        total = 0
        for t in measure.split():
            m = re.fullmatch(r'.*?([whqes]\.?)(3?)~?', t)
            total += STEPS[m[1]] * (2 / 3 if m[2] else 1)
        assert abs(total - 16) < 1e-6, (who, n, measure, total)

DYNAMICS = {1: 'mf@0', 23: 'mf@0 <@0', 25: 'f@0', 31: 'f@0 >@0', 33: 'mf@0', 37: 'mf@0 <@0', 41: 'f@0', 47: 'f@0 >@0',
            49: 'mp@0', 57: 'mp@0 <@0', 63: 'mf@0 >@0', 65: 'pp@0', 67: 'pp@0 <@0', 69: 'f@0', 77: 'f@0 <@0', 81: 'ff@0',
            83: 'ff@0 >@0', 85: 'mf@0', 89: 'mf@0 <@0', 91: 'ff@0'}

# id, nome, naipe, som, do escrito ao que soa, armadura
CAST = [('facil', 'Fácil', 'Solo', 'sax', -9, 2), ('media', 'Média', 'Solo', 'sax', -9, 2), ('dificil', 'Difícil', 'Solo', 'sax', -9, 2),
        ('segunda-voz', 'Segunda voz', 'Segunda voz', 'sax', -9, 2),
        ('alto-2', '2º sax alto', 'Saxofones', 'sax', -9, 2),
        ('tenor-1', '1º sax tenor', 'Saxofones', 'sax', -14, 1), ('tenor-2', '2º sax tenor', 'Saxofones', 'sax', -14, 1),
        ('baritono', 'Sax barítono', 'Saxofones', 'sax', -21, 2)]
CAST += [(k, f'{i}º trompete', 'Trompetes', 'trompete', -2, 1) for i, k in enumerate(TPTS, 1)]
CAST += [(k, f'{i}º trombone', 'Trombones', 'trombone', 0, -1) for i, k in enumerate(TBNS, 1)]
CAST += [('guitarra', 'Guitarra', 'Base', 'guitarra', 0, -1), ('piano', 'Piano', 'Base', 'piano', 0, -1),
         ('baixo', 'Baixo', 'Base', 'baixo', 0, -1), ('bateria', 'Bateria', 'Base', 'bateria', 0, -1)]

(HERE / 'partes').mkdir(exist_ok=True)
entries = []
for key, label, group, sound, shift, signature in CAST:
    read = group != 'Base'
    def fit(x):
        # o compasso inteiro muda de oitava quando não cabe no instrumento
        notes = [midi(n) - shift for n in re.findall(r'[A-G][#b]?\d', x)]
        move = 0
        if sound == 'sax' and notes:
            while max(notes) + move > 90:
                move -= 12
            while min(notes) + move < 58:
                move += 12
        return mapped_as(x, lambda m: m - shift + move, signature)

    measures = [fit(x) for x in parts['alto-1' if key == 'media' else key]] if read else parts[key]
    if read:
        measures = articulate(measures, key if group == 'Solo' else 'media')
    data = {'meter': '4/4', 'bpm': BPM, 'order': f'1-{BARS}', 'keys': {'1': signature}, 'mode': 'menor',
            'marks': {str(k): v for k, v in MARKS.items()}, 'measures': measures}
    if read:
        data['dynamics'] = {str(k): v for k, v in DYNAMICS.items()}
        data['tempos'] = TEMPOS
    (HERE / 'partes' / f'{key}.json').write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding='utf-8')
    entry = {'id': key, 'name': label, 'group': group, 'sound': sound, 'shift': shift, 'notes': f'{ID}/partes/{key}.json'}
    if group == 'Solo':
        entry['level'] = True
    if key == 'media':
        entry['first'] = True
    if not read:
        entry['band'] = True
    entries.append(entry)

rhythm = ['guitarra', 'piano', 'baixo', 'bateria']
song = {'id': ID, 'title': 'Ronda Noturna', 'by': 'original para big band', 'parts': entries, 'mixes': [
    {'name': 'Banda toda', 'voices': [c[0] for c in CAST if c[0] not in ('facil', 'dificil')]},
    {'name': 'Só a base', 'voices': rhythm},
    {'name': 'Dois saxes', 'voices': rhythm + ['segunda-voz']},
    {'name': 'Base e saxes', 'voices': rhythm + SAXES[1:]}]}
listing = HERE.parent / 'lista.json'
rows = [r for r in json.loads(listing.read_text(encoding='utf-8')) if r['id'] != ID] + [song]
listing.write_text(json.dumps(rows, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
print(BARS, 'compassos,', round(BARS * 240 / BPM), 's,', len(CAST), 'partes')
