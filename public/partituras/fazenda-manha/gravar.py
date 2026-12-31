"""Grava a "Manhã no Curral" em áudio, num loop sem emenda, a partir de partes/*.json.

uso: python -I gravar.py E:/Sax/amostras-cc0/vsco      (amostras: ver baixar.py)
Precisa de numpy, scipy e ffmpeg. Sai em audio/: a música inteira, a versão calma e os naipes
separados. A volta do fim para o começo é contínua: o que ainda soa no fim entra no início.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.ndimage import maximum_filter1d, uniform_filter1d, map_coordinates, spline_filter1d
from scipy.signal import lfilter, butter, sosfilt, sosfreqz

HERE = Path(__file__).resolve().parent
SAMPLES = Path(sys.argv[1]) if len(sys.argv) > 1 else None
SAX = HERE.parents[1] / 'sax-trainer' / 'assets' / 'som'
RATE = 44100
rng = np.random.default_rng(7)
NAMES = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
LENGTH = {'w': 4, 'h': 2, 'q': 1, 'e': .5, 's': .25}


def midi(name):
    m = re.fullmatch(r'([A-G])([#b]?)(-?\d)', name)
    return 12 * (int(m[3]) + 1) + NAMES[m[1]] + {'': 0, '#': 1, 'b': -1}[m[2]]


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)


def trim(x, level=.04):
    loud = np.abs(x)
    onset = int(np.argmax(loud > loud.max() * level))
    return x[max(0, onset - int(.004 * RATE)):]


def measured(x):
    """Altura por autocorrelação (midi com fração)."""
    x = x[int(.05 * RATE):int(.6 * RATE)]
    x = x - x.mean()
    spectrum = np.fft.rfft(x * np.hanning(len(x)), 4 * len(x))
    ac = np.fft.irfft(np.abs(spectrum) ** 2)[:len(x)]
    low, high = int(RATE / 4500), int(RATE / 28)
    start = low + int(np.argmax(ac[low:high] < 0))     # passa o pico do zero
    best = start + int(np.argmax(ac[start:high]))
    k = best
    for part in range(8, 1, -1):
        j = round(best / part)
        if j > start:
            s = max(start, j - 3)
            near = s + int(np.argmax(ac[s:j + 4]))
            if ac[near] > ac[best] * .9:
                k = near
                break
    a, b, c = ac[k - 1:k + 2]
    return 69 + 12 * np.log2(RATE / (k + (a - c) / (2 * (a - 2 * b + c))) / 440)


# ------------------------------------------------------------------ bancos de gravações
SUSTAINED = {'flauta', 'clarinete', 'oboe', 'trompa', 'violino', 'violinos', 'violas', 'cellos'}
MALLET = {'marimba', 'xilofone', 'glock', 'harpa', 'pizz', 'pizz-viola', 'contrabaixo'}
banks = {}


def bank(kind):
    """midi -> gravação. A altura vem do nome; a oitava do nome é conferida medindo o som."""
    if kind in banks:
        return banks[kind]
    files = []
    for path in sorted((SAMPLES / kind).glob('*.wav')):
        named = re.search(r'_([A-G]#?-?\d)(?=[_.])', path.name)
        files.append((midi(named[1]), trim(load(path))))
    # cada acervo conta as oitavas de um jeito: a mais votada entre as gravações vale para todas
    off = [(measured(x) - n) for n, x in files]
    votes = [round(o / 12) for o in off if abs(o - 12 * round(o / 12)) < .6]
    shift = 12 * max(set(votes), key=votes.count)
    notes = {}
    for (named, x), o in zip(files, off):
        cents = o - shift
        key = named + shift + (cents if abs(cents) < .45 else 0)     # desafinação da gravação, corrigida
        if kind in SUSTAINED:
            x = x * (.12 / max(1e-4, np.sqrt(np.mean(x[int(.15 * RATE):int(1.2 * RATE)] ** 2))))
        else:
            x = x * (.5 / np.abs(x).max())
        notes[key] = x
    good = sum(abs(o - shift) < .45 for o in off)
    print(f'  {kind}: {len(notes)} gravações, oitava {shift:+d}, {good} conferem pela medida')
    banks[kind] = notes
    return notes


splines = {}


def resample(x, ratio, length, loop=None, wobble=None):
    step = np.full(length, ratio) if wobble is None else ratio * wobble
    where = np.concatenate([[0], np.cumsum(step[:-1])])
    if loop:
        a, b = loop
        where = np.where(where < b, where, a + (where - a) % (b - a))
    else:
        where = where[where < len(x) - 2]
    if id(x) not in splines:                                  # prepara cada gravação uma vez só
        splines[id(x)] = (x, spline_filter1d(x, order=3, mode='nearest'))
    return map_coordinates(splines[id(x)][1], [where], order=3, mode='nearest', prefilter=False)


def envelope(x, attack, held, release):
    n = len(x)
    env = np.ones(n)
    a = min(n, max(1, int(attack * RATE)))
    env[:a] = np.linspace(0, 1, a)
    h = int(held * RATE)
    if h < n:
        env[h:] *= np.exp(-np.arange(n - h) / (release * RATE / 4))
    env[-64:] *= np.linspace(1, 0, len(env[-64:]))
    return x * env


# som -> (ataque, soltura)
SHAPE = {'flauta': (.045, .22), 'clarinete': (.03, .18), 'oboe': (.04, .2), 'trompa': (.12, .5), 'violino': (.12, .45),
         'violinos': (.14, .6), 'violas': (.35, .9), 'cellos': (.35, .9), 'fagote': (.002, .12), 'tuba': (.002, .15),
         'clarinete-curto': (.002, .1), 'pizz': (.002, .5), 'pizz-viola': (.002, .5), 'contrabaixo': (.002, .35),
         'harpa': (.002, 1.6), 'marimba': (.002, .9), 'xilofone': (.002, .6), 'glock': (.002, 2.0)}


def sampled(kind, note, seconds):
    notes = bank(kind)
    src = min(notes, key=lambda k: abs(k - note))
    attack, release = SHAPE[kind]
    ratio = 2 ** ((note - src) / 12)
    x = resample(notes[src], ratio, int((seconds + release * 1.5) * RATE))
    return envelope(x, attack, seconds, release)


saxbook = json.loads((SAX / 'notas.json').read_text(encoding='utf-8'))
saxtakes = {}


def saxophone(note, seconds):
    keys = sorted(map(int, saxbook['notas']))
    src = min(keys, key=lambda k: abs(k - note))
    if src not in saxtakes:
        saxtakes[src] = load(SAX / f'{src}.flac')
    info = saxbook['notas'][str(src)]
    length = int((seconds + .25) * RATE)
    t = np.arange(length) / RATE
    deep = np.clip((t - .3) / .4, 0, 1)                      # o vibrato entra depois e cresce
    wobble = 2 ** (deep * 14 * np.sin(2 * np.pi * 5.2 * t) / 1200)
    x = resample(saxtakes[src], 2 ** ((note - src) / 12), length, loop=[s * RATE for s in info['loop']], wobble=wobble)
    return envelope(x * info['gain'] * .6, .035, seconds, .16)


plucked = {}


def caipira(note, seconds):
    """Viola de dez cordas, sintetizada (Karplus-Strong): cada ordem tem duas cordas,
    em oitava nas graves e quase em uníssono nas agudas."""
    if note not in plucked:
        total = np.zeros(int(2.6 * RATE))
        pairs = [(note, 1.0), (note + 12, .55)] if note < 62 else [(note, .8), (note + .07, .7)]
        for i, (m, weight) in enumerate(pairs):
            f = 440 * 2 ** ((m - 69) / 12)
            period = int(RATE / f - .5)
            burst = np.zeros(len(total))
            noise = lfilter([.55], [1, -.45], rng.uniform(-1, 1, period))
            noise -= np.roll(noise, max(1, period // 7))         # ponto onde o dedo fere a corda
            burst[:period] = noise - noise.mean()
            decay = .996 ** (220 / f) if f < 440 else .994
            back = np.zeros(period + 2)
            back[0], back[period], back[period + 1] = 1, -decay / 2, -decay / 2
            string = lfilter([1], back, burst)
            exact = RATE / (period + .5)
            string = resample(string, f / exact, len(total))
            string = np.pad(string, (0, len(total) - len(string)))
            late = int(.006 * i * RATE)
            total[late:] += weight * string[:len(total) - late]
        total = sosfilt(butter(2, 90, 'highpass', fs=RATE, output='sos'), total)
        plucked[note] = total * (.45 / np.abs(total).max())
    x = plucked[note][:int((seconds + .5) * RATE)]
    return envelope(x.copy(), .001, seconds + .15, .4)


HITS = {'b': ('percussao', 'BDrumNewhit'), 'k': ('percussao', 'Claves'), 'l': ('percussao', 'LogDrumLo'),
        'm': ('percussao', 'LogDrumHi'), 't': ('percussao', 'Triangle'), 'w': ('percussao', 'Cowbell'), 's': ('chocalho', 'shake')}
HITGAIN = {'b': .55, 'k': .2, 'l': .4, 'm': .34, 't': .14, 'w': .18, 's': .15}
hits = {}


def hit(piece, turn):
    if piece not in hits:
        folder, prefix = HITS[piece]
        takes = [trim(load(p), .1) for p in sorted((SAMPLES / folder).glob(f'{prefix}*.wav'))]
        hits[piece] = [t[:int(3 * RATE)] / np.abs(t).max() * HITGAIN[piece] for t in takes]
    x = hits[piece][turn % len(hits[piece])].copy()
    x[-2000:] *= np.linspace(1, 0, 2000)
    return x


KIT = SAX / 'banda' / 'bateria'
kit_takes = {}


def drumkit(piece, turn):
    if piece not in kit_takes:
        kit_takes[piece] = [load(p) for p in sorted(KIT.glob(f'{piece}*.flac'))]
    return kit_takes[piece][turn % len(kit_takes[piece])].copy()


piano_book = json.loads((SAX / 'banda' / 'notas.json').read_text(encoding='utf-8'))['notas']['piano']


def piano(note, seconds):
    if 'piano' not in banks:
        banks['piano'] = {int(k): load(SAX / 'banda' / 'piano' / f'{k}.flac') * g for k, g in piano_book.items()}
    notes = banks['piano']
    src = min(notes, key=lambda k: abs(k - note))
    x = resample(notes[src], 2 ** ((note - src) / 12), int((seconds + .7) * RATE))
    return envelope(x * 2.2, .002, seconds + .1, .6)


# ------------------------------------------------------------------ dinâmica (as mesmas regras de src/dynamics.js)
LEVEL = {'pp': .2, 'p': .29, 'mp': .41, 'mf': .56, 'f': .78, 'ff': 1.0}


def force_curve(table):
    points, now, open_ = [], None, False
    for bar, text in sorted((int(k), v) for k, v in table.items()):
        for token in text.split():
            mark, at = token.split('@')
            start = (bar - 1) * 4 + float(at)
            if mark in '<>':
                now = now or LEVEL['mf']
                points.append((start, now))
                open_ = True
                continue
            if not open_ and now is not None:
                points.append((start, now))
            now = LEVEL[mark]
            points.append((start, now))
            open_ = False
    times, forces = zip(*points)
    return lambda beat: np.exp(np.interp(beat, times, np.log(forces)))


# ------------------------------------------------------------------ partitura
def events(data, shift):
    """[(tempo, duração, nota ou peça, acento)] a partir dos compassos."""
    out, held = [], {}
    for n, measure in enumerate(data['measures']):
        for layer_no, layer in enumerate(measure.split(' & ')):
            at = n * 4.0
            for token in layer.split():
                accent, names, letter, dot, tie = re.fullmatch(r'(>?)(\S+?)([whqes])(\.?)(~?)', token).groups()
                beats = LENGTH[letter] * (1.5 if dot else 1)
                if names != 'r':
                    for name in names.split('+'):
                        what = name if len(name) == 1 else midi(name) + shift
                        out.append((at, beats, what, bool(accent)))
                at += beats
    return sorted(out, key=lambda e: e[0])


# parte -> (naipe, volume, lado −1 a 1, sala)
MIX = {
    'sax': ('solo', .95, -.05, .28), 'flauta': ('madeiras', .7, -.2, .3), 'clarinete': ('madeiras', .68, .18, .26),
    'oboe': ('madeiras', .44, .28, .32), 'fagote': ('madeiras', .7, .22, .2), 'trompa': ('madeiras', .34, -.38, .46),
    'violino': ('cordas', .3, -.35, .42), 'violinos': ('cordas', .66, -.4, .4), 'violas': ('cordas', .4, .3, .44),
    'cellos': ('cordas', .46, .42, .38), 'pizz': ('cordas', .4, -.3, .3), 'tuba': ('base', .48, .05, .14),
    'contrabaixo': ('base', .8, 0, .08), 'viola': ('base', .42, .46, .2), 'harpa': ('base', .46, -.48, .36),
    'piano': ('base', .36, .28, .24), 'bateria': ('percussao', .78, 0, .14),
    'marimba': ('percussao', .68, -.15, .24), 'xilofone': ('percussao', .28, .3, .28), 'glock': ('percussao', .14, .25, .42),
    'percussao': ('percussao', .55, .15, .18),
}
# tira de cada um a faixa que não é dele, para os outros caberem
EQ = {
    'sax': (110, 11000, [(500, -1.5, 1), (2400, 1.5, 1)]), 'flauta': (240, 12000, [(3000, -1.5, 1)]),
    'clarinete': (140, 9000, [(350, -1.5, 1)]), 'oboe': (250, 8500, [(1400, -3, 1.4)]),
    'fagote': (60, 6000, []), 'trompa': (110, 4500, [(400, -2, 1)]), 'violino': (200, 9000, [(3200, -3, 1.2)]),
    'violinos': (180, 11000, [(3200, -2.5, 1), (8000, 2, .8)]), 'violas': (140, 7000, [(350, -2, 1)]),
    'cellos': (60, 6500, [(250, -2, 1)]), 'pizz': (150, 8000, []), 'tuba': (40, 2500, []),
    'contrabaixo': (38, 4000, [(90, 2, 1), (250, -2.5, 1), (900, 2, 1)]), 'viola': (160, 10000, [(400, -3, 1), (3500, 2, 1)]),
    'harpa': (110, 9000, []), 'piano': (150, 7500, [(350, -3, 1), (2500, -1.5, 1)]),
    'bateria': (35, 14000, [(400, -2.5, 1), (9000, 1.5, .8)]), 'marimba': (90, 9000, []),
    'xilofone': (300, 8000, [(2500, -3, 1)]), 'glock': (600, 12000, []), 'percussao': (90, 12000, []),
}
# ajuste por seção, em dB: quem sustenta abre espaço para quem tem a melodia
RIDE = {
    'Amanhecer': {'flauta': 4, 'clarinete': 2, 'harpa': 1.5, 'violinos': -3},
    'O sítio': {'clarinete': 5, 'flauta': 4.5, 'violinos': -5, 'violas': -3, 'cellos': -2, 'piano': -4, 'bateria': -2.5, 'viola': -2, 'contrabaixo': -1.5},
    'No pasto': {'flauta': 5, 'oboe': 1.5, 'violinos': -2, 'piano': -3, 'harpa': -2, 'contrabaixo': -2, 'bateria': -1.5},
    'Hora da ordenha': {'violinos': -4, 'violas': -4, 'cellos': -2, 'marimba': 2, 'contrabaixo': -1},
    'Fim de tarde': {'sax': 4, 'violino': -1, 'violinos': -2, 'piano': -3.5, 'bateria': -6, 'harpa': -1},
    'Volta ao curral': {'violinos': 2, 'flauta': 2, 'sax': -2, 'trompa': -1, 'cellos': 1, 'contrabaixo': -1},
    'Porteira': {'flauta': 4},
}
MELODIC = {'sax', 'flauta', 'clarinete', 'oboe', 'violino', 'violinos', 'violas', 'cellos', 'trompa'}


def biquad(kind, f, db=0.0, q=1.0):
    A, w = 10 ** (db / 40), 2 * np.pi * f / RATE
    al, c = np.sin(w) / (2 * q), np.cos(w)
    b = np.array([1 + al * A, -2 * c, 1 - al * A])
    a = np.array([1 + al / A, -2 * c, 1 - al / A])
    return np.concatenate([b / a[0], a / a[0]])[None]


def equalize(x, high, low, peaks):
    """No domínio da frequência: o filtro também dá a volta no fim da música."""
    n = len(x) // 2 + 1
    w = np.linspace(0, np.pi, n)
    chain = [butter(2, high, 'highpass', fs=RATE, output='sos'), butter(1, low, 'lowpass', fs=RATE, output='sos')]
    chain += [biquad('peak', *p) for p in peaks]
    h = np.prod([sosfreqz(s, worN=w)[1] for s in chain], axis=0)
    return np.fft.irfft(np.fft.rfft(x, axis=0) * h[:, None], n=len(x), axis=0)


def swung(beat):
    """A colcheia do contratempo atrasa um pouco: o passo fica mais solto."""
    return beat + (.045 if abs(beat % 1 - .5) < 1e-6 else 0)


def play(part, data, bus, send, spb, size, curve):
    group, volume, side, room = MIX[part]
    pan = np.array([np.cos((side + 1) * np.pi / 4), np.sin((side + 1) * np.pi / 4)]) * volume
    notes = events(data, -9 if part == 'sax' else 0)
    turn, last_at, strum = {}, None, 0
    track = np.zeros((size, 2))
    soften = butter(1, 1800, 'lowpass', fs=RATE, output='sos')
    for at, beats, what, accent in notes:
        strum = strum + 1 if at == last_at else 0
        last_at = at
        seconds = beats * spb
        force = (1.12 if accent else 1.0 if at % 4 == 0 else .93 if at % 1 == 0 else .84) * rng.uniform(.95, 1.04)
        if isinstance(what, str):
            turn[what] = turn.get(what, -1) + 1
            x = drumkit(what, turn[what]) if part == 'bateria' else hit(what, turn[what])
        elif part == 'sax':
            x = saxophone(what, seconds * .97)
        elif part == 'piano':
            x = piano(what, seconds)
        elif part == 'viola':
            x = caipira(what, seconds)
        elif part == 'clarinete' and beats <= .5 and int(at // 4) >= data['stabs'][0] and int(at // 4) < data['stabs'][1]:
            x = sampled('clarinete-curto', what, seconds) * .55
        elif part == 'pizz':
            x = sampled('pizz' if what >= 64 else 'pizz-viola', what, seconds)
        else:
            x = sampled(part, what, seconds * (.98 if part in SUSTAINED else 1))
        late = rng.uniform(-.006, .008) + (strum * .016 if part == 'viola' else strum * .004)
        if part == 'bateria':
            late *= .4
        begin = swung(at)
        # a dinâmica muda o volume e o brilho: tocar fraco também é soar mais escuro
        now = float(curve(at))
        if now < .56 and not isinstance(what, str):
            dull = min(1, (.56 - now) / .36) * .7
            x = x * (1 - dull) + sosfilt(soften, x) * dull
        if part in MELODIC and beats >= 1.5 and not isinstance(what, str):
            # nota comprida respira: cresce até o meio e assenta
            t = np.arange(len(x)) / RATE / seconds
            x = x * np.interp(t, [0, .5, 1, 2], [.86, 1.1, .92, .92])
            x = x * (curve(at + np.arange(len(x)) / RATE / spb) / now) ** .9      # o crescendo dentro da nota
        if part in MELODIC and not isinstance(what, str):
            force *= 2 ** ((what - 72) / 12 * .12)                                  # o agudo da frase sobe um pouco
        start = int(round((begin * spb + late) * RATE)) % size
        where = (start + np.arange(len(x))) % size            # o que passa do fim volta ao começo
        track[where] += np.outer(x * force * (now / .56) ** .9, pan)
    track = equalize(track, *EQ[part])
    bars = len(data['measures'])
    marks = sorted((int(k) - 1, v) for k, v in data['marks'].items())
    edge = size / bars
    ride = np.zeros(size)
    for (first, title), (last, _) in zip(marks, marks[1:] + [(bars, '')]):
        ride[int(first * edge):int(last * edge)] = RIDE.get(title, {}).get(part, 0)
    track *= 10 ** (uniform_filter1d(ride, RATE // 2, mode='wrap') / 20)[:, None]
    bus[group] += track
    send[group] += track * room


def room_response(size):
    """Sala de madeira, curta e quente. Do tamanho da música: a convolução dá a volta nela."""
    n = int(1.8 * RATE)
    t = np.arange(n) / RATE
    out = np.zeros((size, 2))
    for c in range(2):
        tail = rng.standard_normal(n) * 10 ** (-3 * t / 1.5)
        tail[:int(.018 * RATE)] = 0
        tail = sosfilt(butter(1, 4200, 'lowpass', fs=RATE, output='sos'), tail)
        tail = sosfilt(butter(1, 180, 'highpass', fs=RATE, output='sos'), tail)
        out[:n, c] = tail / np.sqrt(np.sum(tail ** 2))
    return out


def loudness(mix):
    pcm = mix.astype('<f4').tobytes()
    log = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', '-',
                          '-af', 'ebur128', '-f', 'null', '-'], input=pcm, capture_output=True, check=True).stderr.decode()
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', log)[-1])


def limiter(mix, ceiling=.89):
    """Segura os picos. A janela dá a volta no fim: o ganho é o mesmo nos dois lados da emenda."""
    peak = np.abs(mix).max(1)
    peak = maximum_filter1d(peak, int(.012 * RATE), mode='wrap')
    gain = np.minimum(1, ceiling / np.maximum(peak, 1e-9))
    return uniform_filter1d(gain, int(.008 * RATE), mode='wrap')[:, None]


def write(name, mix):
    out = HERE / 'audio'
    out.mkdir(exist_ok=True)
    pcm = (np.clip(mix, -1, 1) * 32767 + rng.uniform(-.5, .5, mix.shape) + rng.uniform(-.5, .5, mix.shape)).round()
    pcm = np.clip(pcm, -32768, 32767).astype('<i2').tobytes()
    source = ['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '2', '-i', '-']
    if '/' not in name:
        subprocess.run([*source, str(out / f'{name}.wav')], input=pcm, check=True)
    (out / name).parent.mkdir(exist_ok=True)
    subprocess.run([*source, '-c:a', 'libvorbis', '-q:a', '6', str(out / f'{name}.ogg')], input=pcm, check=True)


def main():
    parts = {p: json.loads((HERE / 'partes' / f'{p}.json').read_text(encoding='utf-8')) for p in MIX}
    first = parts['sax']
    bars, spb = len(first['measures']), 60 / first['bpm']
    size = int(round(bars * 4 * spb * RATE))
    starts = sorted((int(k) - 1, v) for k, v in first['marks'].items())
    ordenha = next(i for i, (_, v) in enumerate(starts) if v == 'Hora da ordenha')
    parts['clarinete']['stabs'] = (starts[ordenha][0], starts[ordenha + 1][0])
    groups = ['solo', 'madeiras', 'cordas', 'base', 'percussao']
    ir = np.fft.rfft(room_response(size), axis=0)
    curve_of = force_curve(first['dynamics'])

    lively = ('percussao', 'bateria', 'xilofone', 'glock', 'tuba')      # ficam fora da versão calma

    def render(names):
        bus = {g: np.zeros((size, 2)) for g in groups}
        send = {g: np.zeros((size, 2)) for g in groups}
        for part in names:
            play(part, parts[part], bus, send, spb, size, curve_of)
            print('   ', part, flush=True)
        for g in groups:
            if not bus[g].any():
                continue
            wet = np.fft.irfft(np.fft.rfft(send[g], axis=0) * ir, n=size, axis=0)
            bus[g] += wet * .75
        return bus

    def master(bus, target=-17):
        # acabamento: menos embolado nos médios-graves e um pouco mais de ar
        mix = equalize(sum(bus.values()), 28, 18000, [(300, -1.5, .8), (7500, 1.5, .6), (65, 1, .9)])
        gain = 10 ** ((target - loudness(mix)) / 20)
        curve = limiter(mix * gain)
        print(f'limitador: até {-20 * np.log10(curve.min()):.1f} dB, {100 * np.mean(curve < .97):.2f}% do tempo')
        return mix * gain * curve, gain * curve

    quiet = render([p for p in parts if p not in lively])
    loud = render([p for p in parts if p in lively])
    bus = {g: quiet[g] + loud[g] for g in groups}
    full, curve = master(bus)
    write('manha-no-curral', full)
    for g in groups:                                   # somados dão a música antes do acabamento
        write(f'naipes/{g}', bus[g] * curve)
    calm, _ = master(quiet, target=-19)
    write('manha-no-curral-calma', calm)

    print(f'\n{size / RATE:.3f} s, {size} amostras, pico {np.abs(full).max():.2f}, {loudness(full):.1f} LUFS')
    jump = np.abs(full[0] - full[-1]).max()
    usual = np.percentile(np.abs(np.diff(full, axis=0)).max(1), 99.9)
    print(f'emenda: salto {jump:.4f} (no meio da música, até {usual:.4f})')
    spb_bar = int(4 * spb * RATE)
    for (start, title), end in zip(starts, [s for s, _ in starts[1:]] + [bars]):
        chunk = full[start * spb_bar:end * spb_bar]
        print(f'  {title:18s} {20 * np.log10(np.sqrt(np.mean(chunk ** 2))):6.1f} dB   naipes: ' +
              ' '.join(f'{g} {20 * np.log10(np.sqrt(np.mean((bus[g] * curve)[start * spb_bar:end * spb_bar] ** 2)) + 1e-9):.0f}' for g in groups))


if __name__ == '__main__':
    main()
