# Gera os kits de bateria em assets/som/banda/ e os junta ao notas.json.
#   rock:     Big Rusty Drums, da Karoryfer (CC0-1.0), https://github.com/sfzinstruments/karoryfer.big-rusty-drums
#   metal:    Naked Drums, da Wilkinson Audio (CC BY 4.0: exige crédito),
#             https://github.com/sfzinstruments/WilkinsonAudio.NakedDrums
#   duplo:    MuldjordKit, do DrumGizmo (CC BY 4.0: exige crédito), com dois bumbos de verdade: b e 2
#   estudio:  DRSKit, do DrumGizmo (CC BY 4.0: exige crédito)
#   vassoura: Swirly Drums, da Karoryfer (CC0-1.0)
# uso: python -I tools/build_drum_kits.py <pasta> <kit>          o kit inteiro
#      python -I tools/build_drum_kits.py <pasta> <kit> fyl      só estas peças, no volume do kit que já existe
#   <pasta>/{microfone}-{peça}{camada}{tomada}.flac, por exemplo top-cf1.flac (tools/fetch_drums.py baixa).
#   camada: p toque fantasma, n normal, f acento. São batidas gravadas nessa força, não a
#   mesma batida mais baixa.
# No Naked Drums os nomes se repetem entre as peças: quem diz o que é cada arquivo são os mapas em Data/.
# Precisa de numpy e ffmpeg.
import json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np

SRC = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'som' / 'banda'
WHICH = sys.argv[2] if len(sys.argv) > 2 else 'rock'
ONLY = sys.argv[3] if len(sys.argv) > 3 else ''
KIND = 'bateria' if WHICH == 'natural' else f'bateria-{WHICH}'
GAIN = 1.8     # as batidas ficam abaixo do pico; isto as põe no volume do kit natural
RATE = 44100
# peça: (microfone de perto e quanto de cada um dos outros, segundos, intensidade em dB, corte de graves em Hz)
# A intensidade é a ponderada pelo ouvido (curva K) nos primeiros 400 ms: por pico, prato fica alto demais.
ROCK = {
    'b': (('kick', {'oh': .45, 'sn': .15}), .9, -17, 28),       # bumbo de 24"
    'c': (('top', {'btm': .5, 'oh': .9}), .8, -17, 70),         # caixa de 14"
    'q': (('top', {'btm': .35, 'oh': .9}), .8, -17, 70),        # caixa com o aro junto
    't': (('cl', {'oh': .7}), 1.2, -18.5, 50),                  # tom de 14"
    'm': (('cl', {'oh': .7}), 1.3, -18.5, 45),                  # tom de 15"
    'g': (('cl', {'oh': .7}), 1.6, -18, 35),                    # surdo de 18"
    'h': (('oh', {'cl': .3}), .4, -30, 180),                    # chimbal fechado
    'a': (('oh', {'cl': .3}), 1.5, -27, 180),                   # chimbal meio aberto, o do rock
    'p': (('oh', {'cl': .3}), 3.2, -23, 140),                   # crash de 17"
    'r': (('oh', {'cl': .35}), 2.0, -29, 160),                  # condução de 22"
    'k': (('oh', {'cl': .35}), 1.8, -26.5, 160),                # cúpula
    'x': (('oh', {'cl': .3}), 3.0, -24, 140),                   # condução em cheio
}


TOMS = ('di', {'oh': .7, 'cr': .3})
METAL = {
    'b': (('in', {'sub': .6, 'oh': .5, 'cr': .4}), .6, -17, 32),   # bumbo de 22", curto para o pedal duplo
    'c': (('top', {'btm': .5, 'oh': .9, 'cr': .4}), .5, -17, 80),  # caixa seca
    'q': (('top', {'btm': .5, 'oh': .9, 'cr': .4}), .7, -17, 80),  # caixa mais cheia
    't': (TOMS, 1.0, -18.5, 60),                                   # tom de 10"
    'm': (TOMS, 1.1, -18.5, 50),                                   # tom de 12"
    'g': (TOMS, 1.4, -18, 35),                                     # surdo de 16"
    'h': (('oh', {'di': .5, 'cr': .2}), .35, -30, 200),
    'a': (('oh', {'di': .4, 'cr': .2}), 1.3, -27, 200),            # chimbal meio aberto
    'p': (('oh', {'cr': .4}), 2.8, -23, 150),                      # crash da esquerda
    'x': (('oh', {'cr': .4}), 2.8, -24, 150),                      # crash da direita, para conduzir em cheio
    's': (('oh', {'cr': .3}), 1.4, -25, 200),                      # splash
    'y': (('oh', {'cr': .4}), 2.4, -23, 150),                      # china
    'r': (('oh', {'di': .5, 'cr': .2}), 1.8, -29, 180),            # condução
    'k': (('oh', {'di': .5, 'cr': .2}), 1.8, -26.5, 180),          # cúpula
}
FEET = ('cl', {'oh': .6})
# peças acrescentadas a um kit pronto; a do pé (f) é o chimbal fechado só com o pedal
MORE = {
    'rock': {'f': (FEET, .45, -32, 180), 'y': (('oh', {'cl': .3}), 2.6, -23, 140), 'l': (('oh', {'cl': .3}), 3.4, -23.5, 140)},
    'metal': {'f': (FEET, .4, -32, 200)},
    'natural': {'f': (('mid', {'oh': .7}), .45, -1.5, 160)},      # aqui, em relação ao chimbal que já existe
}
ROOM = {'oh': .6, 'amb': .25}
DUPLO = {
    'b': (('cl', {'oh': .4, 'amb': .25}), .6, -17, 32), '2': (('cl', {'oh': .4, 'amb': .25}), .6, -17, 32),   # pé direito e pé esquerdo
    'c': (('top', {'btm': .5, 'oh': .9, 'amb': .3}), .65, -17, 80),
    't': (('cl', ROOM), 1.1, -18.5, 60), 'm': (('cl', ROOM), 1.2, -18.5, 50),
    'g': (('cl', ROOM), 1.4, -18, 40), 'v': (('cl', ROOM), 1.6, -18, 35),
    'h': (('oh', {'cl': .5}), .35, -30, 200), 'a': (('oh', {'cl': .4}), 1.3, -27, 200),
    'p': (('oh', {'cl': .3, 'amb': .3}), 2.8, -23, 150), 'l': (('oh', {'cl': .3, 'amb': .3}), 2.8, -23, 150),
    'y': (('oh', {'cl': .3, 'amb': .3}), 2.4, -23, 150),
    'r': (('oh', {'cl': .5}), 1.8, -29, 180), 'k': (('oh', {'cl': .5}), 1.8, -26.5, 180),
}
ESTUDIO = {
    'b': (('in', {'out': .6, 'oh': .4, 'amb': .3}), .75, -17, 30),
    'c': (('top', {'btm': .5, 'oh': .8, 'amb': .35}), .8, -17, 70),
    't': (('cl', ROOM), 1.2, -18.5, 55), 'm': (('cl', ROOM), 1.3, -18.5, 48), 'g': (('cl', ROOM), 1.6, -18, 36),
    'h': (('oh', {'cl': .5}), .4, -30, 180), 'a': (('oh', {'cl': .4}), 1.4, -27, 180), 'f': (FEET, .45, -32, 180),
    'p': (('oh', {'cl': .3, 'amb': .3}), 3.0, -23, 140), 'l': (('oh', {'cl': .3, 'amb': .3}), 3.0, -23, 140),
    'r': (('oh', {'cl': .5}), 2.0, -29, 160), 'k': (('oh', {'cl': .5}), 1.8, -26.5, 160), 'x': (('oh', {'cl': .3, 'amb': .3}), 2.8, -24, 140),
}
DRY = ('cl', {})
VASSOURA = {
    'b': (('cl', {'out': .6}), .8, -18, 30), 'c': (('top', {'btm': .5}), .6, -20, 90),
    't': (DRY, 1.2, -20, 60), 'm': (DRY, 1.3, -20, 50), 'e': (DRY, 1.3, -20, 45), 'g': (DRY, 1.5, -19.5, 38),
    'h': (DRY, .4, -31, 180), 'a': (DRY, 1.3, -28, 180), 'f': (DRY, .45, -32, 160),
    'p': (DRY, 3.0, -24.5, 130), 'y': (DRY, 2.6, -24.5, 130), 's': (DRY, 1.4, -26, 180), 'r': (DRY, 2.2, -29, 140),
}
KIT = MORE[WHICH] if ONLY else {'rock': ROCK, 'metal': METAL, 'duplo': DUPLO, 'estudio': ESTUDIO, 'vassoura': VASSOURA}[WHICH]
if ONLY: KIT = {letter: KIT[letter] for letter in ONLY}

# Equalização de mixagem: o microfone de dentro do bumbo quase não traz o estalo do batedor, e
# caixa e tons embolam perto de 400 Hz. (Hz, dB, largura em oitavas)
EQS = {
    #           bumbo                          caixa                         caixa com aro                 tons
    'rock':     ([(3800, 10, 1.3), (300, -4, .8)], [(6000, 4, 1.3), (380, -3, .7)], [(6000, 4, 1.3), (360, -4, .7)], [(4500, 7, 1.2), (380, -3, .7)]),
    'metal':    ([(5000, 9, 1.2), (350, -6, .9)], [(6000, 4, 1.3), (380, -3, .7)], [(6000, 4, 1.3), (360, -4, .7)], [(5000, 6, 1.2), (400, -4, .8)]),
    'duplo':    ([(5000, 7, 1.2), (350, -6, .9)], [(6000, 3, 1.3), (400, -3, .7)], [], [(5000, 5, 1.2), (400, -4, .8)]),
    'estudio':  ([(4000, 6, 1.2), (320, -5, .9)], [(5500, 3, 1.3), (400, -3, .7)], [], [(4500, 5, 1.2), (380, -4, .8)]),
}
KICK, SNARE, RIM, TOM = EQS.get(WHICH, ([], [], [], []))
EQ = {'b': KICK, '2': KICK, 'c': SNARE, 'q': RIM, 't': TOM, 'm': TOM, 'g': TOM, 'v': TOM}

def tone(letter):
    return lambda f: 10 ** (sum(gain * np.exp(-(np.log2(np.maximum(f, 1) / at) / wide) ** 2) for at, gain, wide in EQ.get(letter, [])) / 20 + 0 * f)


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '2', '-ar', str(RATE), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float).reshape(-1, 2)


def save(wave, path):
    pcm = (np.clip(wave, -1, 1) * 32767).round().astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '2', '-i', '-',
                    '-compression_level', '12', str(path)], input=pcm, check=True)


def shaped(wave, curve):
    size = len(wave) + RATE // 10                       # folga: o filtro não dá a volta no fim
    spectrum = np.fft.rfft(wave, size, axis=0) * curve(np.fft.rfftfreq(size, 1 / RATE))[:, None]
    return np.fft.irfft(spectrum, size, axis=0)[:len(wave)]


def ear(f):                                             # curva K, a do LUFS
    s = 1j * f / 38
    return np.abs(s ** 2 / (1 + 2 * s + s ** 2)) * np.sqrt((1 + (f / 1300) ** 4 * 10 ** .4) / (1 + (f / 1300) ** 4))


def intensity(wave):
    size = int(.4 * RATE)
    window = np.zeros((size, 2))
    window[:min(size, len(wave))] = wave[:size]
    return 10 * np.log10(np.mean(shaped(window, ear) ** 2) * 2 + 1e-12)


def lag(near, far, most):
    """Quantas amostras o microfone de longe atrasa: sem alinhar, ele cancela o corpo do tambor.
    O ataque dá o atraso; o grave, em volta dele, dá o ajuste fino e a polaridade. (Só pelo
    grave, que é quase uma senoide, a conta erra por meio ciclo.)"""
    def attack(wave):
        size = np.abs(wave[:int(.1 * RATE)]).max(1)
        return int(np.argmax(size > size.max() * .12))
    low = lambda w: shaped(w[:int(.12 * RATE)], lambda f: 1 / (1 + (60 / np.maximum(f, 1)) ** 6) / (1 + (f / 700) ** 6)).mean(1)
    a, b = low(near), low(far)
    about = min(most, max(0, attack(far) - attack(near)))
    shifts = range(max(0, about - 22), about + 23)       # meio milissegundo para cada lado
    match = [np.dot(a[:len(b) - d], b[d:]) / np.sqrt(np.dot(a, a) * np.dot(b, b)) for d in shifts]
    best = int(np.argmax(np.abs(match)))
    return shifts[best], 1 if match[best] > 0 else -1, round(float(match[best]), 2)


def mixed(letter, name, shifts):
    (first, others), seconds, _, low = KIT[letter]
    total = load(SRC / f'{first}-{name}.flac')
    total = total / shifts[first]
    for mic, much in others.items():
        late, sign, _, top = shifts[mic]
        wave = load(SRC / f'{mic}-{name}.flac')[late:] * sign * much / top
        total[:len(wave)] += wave[:len(total)]
    total = shaped(total, lambda f: tone(letter)(f) / (1 + (low / np.maximum(f, 1)) ** 4))
    size = np.abs(total).max(1)
    onset = int(np.argmax(size > size.max() * .05))
    total = total[max(0, onset - int(.0015 * RATE)):][:int(seconds * RATE)].copy()
    ramp = int(.0008 * RATE)
    total[:ramp] *= np.linspace(0, 1, ramp)[:, None]
    fade = int(len(total) * .5)
    total[-fade:] *= (np.cos(np.linspace(0, np.pi, fade))[:, None] + 1) / 2
    return total


def piece(letter):
    (first, others), _, target, _ = KIT[letter]
    names = sorted(p.stem.split('-')[1] for p in SRC.glob(f'{first}-{letter}*.flac'))
    layer = next(x for x in 'fnp' if any(n[1] == x for n in names))
    strong = f'{letter}{layer}1'
    clear = 'qf1' if WHICH == 'rock' and letter == 'c' else strong   # mesma caixa, mesmos microfones: no aro o ataque é nítido
    near = load(SRC / f'{first}-{clear}.flac')
    shifts = {first: np.abs(load(SRC / f'{first}-{strong}.flac')).max()}
    for mic in others:                                   # a sala (cr) fica com o atraso dela
        far = load(SRC / f'{mic}-{clear}.flac')
        shifts[mic] = (*(lag(near, far, 25 if mic == 'btm' else 200) if letter in 'b2cqtmegv' and mic not in ('cr', 'amb') else (0, 1, 1)), np.abs(load(SRC / f'{mic}-{strong}.flac')).max())
    waves = {n: mixed(letter, n, shifts) for n in names}
    # cada camada chega à mesma intensidade (o volume é da partitura); entre as tomadas fica um terço da diferença
    for layer in {n[1] for n in names}:
        mine = [n for n in names if n[1] == layer]
        strength = {n: intensity(waves[n]) for n in mine}
        mean = np.mean(list(strength.values()))
        for n in mine: waves[n] *= 10 ** ((target - strength[n] + (strength[n] - mean) / 3) / 20)
    return letter, waves, {m: s[:3] for m, s in shifts.items() if m != first}


book = json.loads((OUT / 'notas.json').read_text(encoding='utf-8'))


def standing():
    """Acrescentar peças: em que volume o kit pronto ficou, medido no chimbal fechado dele."""
    ready = [n for n in book['notas'][KIND] if n[0] == 'h' and (n[1] == 'n' or WHICH == 'natural')]
    heard = np.mean([intensity(load(OUT / KIND / f'{n}.flac')) for n in ready])
    return heard if WHICH == 'natural' else heard - {'rock': ROCK, 'metal': METAL}[WHICH]['h'][2]


with ThreadPoolExecutor(4) as pool:
    kit = list(pool.map(piece, KIT))
    top = max(np.abs(w).max() for _, waves, _ in kit for w in waves.values())
    # um volume só para o kit: o equilíbrio não muda. Os kits mais novos ficam todos no volume do de
    # rock (-2.4 dB); o estalo que passar do máximo é arredondado, em vez de baixar o kit inteiro
    level = 10 ** (standing() / 20) if ONLY else min(1, .97 / top) if WHICH in ('rock', 'metal') else 10 ** (-2.4 / 20)
    for _, waves, _ in kit:
        for w in waves.values():
            size = np.abs(w) * level
            over = size > .7
            w[over] = np.sign(w[over]) * (.7 + .27 * np.tanh((size[over] - .7) / .27)) / level
    (OUT / KIND).mkdir(exist_ok=True)
    for letter, waves, shifts in kit:
        print(letter, shifts, ' '.join(f'{n}:{intensity(w * level):.1f}/{20 * np.log10(np.abs(w * level).max()):.1f}' for n, w in waves.items()))
    list(pool.map(lambda job: save(job[1] * level, OUT / KIND / f'{job[0]}.flac'), [(n, w) for _, waves, _ in kit for n, w in waves.items()]))
gain = 1 if WHICH == 'natural' else GAIN
fresh = {n: gain for _, waves, _ in kit for n in sorted(waves)}
book['notas'][KIND] = dict(sorted({**book['notas'][KIND], **fresh}.items())) if ONLY else fresh
CREDIT = {'metal': ('Naked Drums', '. Bateria de metal: Naked Drums, Wilkinson Audio (CC BY 4.0), mixada e equalizada'),
          'duplo': ('MuldjordKit', '. Bateria de dois bumbos: MuldjordKit, DrumGizmo (CC BY 4.0), mixada, equalizada e cortada'),
          'estudio': ('DRSKit', '. Bateria de estúdio: DRSKit, DrumGizmo (CC BY 4.0), mixada, equalizada e cortada; o chimbal de pé dela serve também aos kits de metal'),
          'vassoura': ('Swirly', '. Escovinhas: Karoryfer Swirly Drums (CC0-1.0)')}
name, words = CREDIT.get(WHICH, ('', ''))
if name not in book['fonte']: book['fonte'] += words
if 'Big Rusty' not in book['fonte']:
    book['fonte'] = book['fonte'].replace('Virtuosity Drums (bateria)', 'Virtuosity Drums (bateria), Karoryfer Big Rusty Drums (bateria de rock)')
(OUT / 'notas.json').write_text(json.dumps(book, ensure_ascii=False, indent=1), encoding='utf-8')
print(f'volume do kit {20 * np.log10(level):.1f} dB;', len(book['notas'][KIND]), 'sons;', sum(f.stat().st_size for f in (OUT / KIND).glob('*.flac')) // 1024, 'KB')
