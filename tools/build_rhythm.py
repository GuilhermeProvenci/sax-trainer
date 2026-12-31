# Gera os sons da base do "Ouvir junto" (bateria, guitarra e piano) em assets/som/banda/
# e os junta ao notas.json do build_band.py. Tudo CC0-1.0:
#   bateria:  Virtuosity Drums, https://github.com/sfzinstruments/virtuosity_drums
#   guitarra: Black and Green Guitars, Karoryfer, https://github.com/sfzinstruments/karoryfer.black-and-green-guitars
#   piano:    VCSL, "Grand Piano, Steinway B", https://github.com/sgossner/VCSL
# uso: python -I tools/build_rhythm.py <pasta>
#   <microfone>-<peça><n>.flac (bateria), gt_*.wav (guitarra), pn_*.wav (piano)
# Precisa de numpy e ffmpeg. A altura é medida na própria gravação.
import json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np

SRC = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'som' / 'banda'
RATE = 44100
# peça: quanto de cada microfone, segundos e pico (o equilíbrio do kit já sai daqui)
KIT = {
    'b': ({'kickmic': 1, 'oh': .5}, .5, .9),       # bumbo
    'c': ({'snaremic': 1, 'oh': .9}, .45, .8),     # caixa
    'h': ({'mid': .7, 'oh': 1}, .22, .3),          # chimbal fechado
    'a': ({'mid': .7, 'oh': 1}, 1.6, .42),         # chimbal aberto (oh_hh_open do acervo)
    'p': ({'mid': .7, 'oh': 1}, 2.6, .5),          # prato de ataque
    't': ({'mid': .8, 'oh': 1}, .7, .75),          # tom agudo
    'g': ({'mid': .8, 'oh': 1}, .9, .75),          # tom grave
    'k': ({'mid': .8, 'oh': 1}, 1.3, .5),          # cúpula da condução
    'x': ({'mid': .7, 'oh': 1}, 2.4, .55),         # condução em cheio (flatride_crash)
    'o': ({'kickmic': 1, 'oh': .5}, .7, .95),      # bumbo no golpe mais forte (rock)
    'n': ({'snaremic': 1, 'oh': 1}, .7, .92),      # caixa no golpe mais forte (rock)
}


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)


def cut(wave, seconds):
    loud = np.abs(wave)
    onset = int(np.argmax(loud > loud.max() * .06))
    wave = wave[max(0, onset - int(.002 * RATE)):][:int(seconds * RATE)].copy()
    fade = min(len(wave) // 2, int(.35 * seconds * RATE))
    wave[-fade:] *= np.linspace(1, 0, fade) ** 1.5
    return wave


def save(wave, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    pcm = (np.clip(wave, -1, 1) * 32767).round().astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-',
                    '-compression_level', '12', str(path)], input=pcm, check=True)


def midi_of(x):
    x = x - x.mean()
    spectrum = np.fft.rfft(x * np.hanning(len(x)), 4 * len(x))
    ac = np.fft.irfft(np.abs(spectrum) ** 2)[:len(x)]
    low, high = int(RATE / 1900), int(RATE / 25)
    k = best = low + int(np.argmax(ac[low:high]))
    for part in range(8, 1, -1):           # múltiplo do período: fica com o menor que explica o som
        j = round(best / part)
        if j > low:
            start = max(low, j - 3)
            near = start + int(np.argmax(ac[start:j + 4]))
            if ac[near] > ac[best] * .9:
                k = near
                break
    a, b, c = ac[k - 1:k + 2]
    return 69 + 12 * np.log2(RATE / (k + (a - c) / (2 * (a - 2 * b + c))) / 440)


def smooth(wave, hertz):                   # passa-baixas de uma volta, sem atraso
    spectrum = np.fft.rfft(wave)
    f = np.fft.rfftfreq(len(wave), 1 / RATE)
    return np.fft.irfft(spectrum / (1 + (f / hertz) ** 4), len(wave))


def drum(name):
    mics, seconds, peak = KIT[name[0]]
    waves = {m: load(SRC / f'{m}-{name}.flac') for m in mics}
    size = min(map(len, waves.values()))
    # cada microfone tem o seu volume de gravação: iguala antes de misturar
    wave = cut(sum(waves[m][:size] / np.abs(waves[m]).max() * w for m, w in mics.items()), seconds)
    save(wave / np.abs(wave).max() * peak, OUT / 'bateria' / f'{name}.flac')
    return 'bateria', name, 1.0


# O acervo só tem dois tons e nenhum splash: saem destes, afinados de outro jeito.
# nova peça: (de qual, quanto mais rápido, segundos, volume)
DERIVED = {'m': ('t', .80, .85, 1.0), 's': ('p', 1.55, .9, .85)}


def derive(name):
    source, rate, seconds, level = DERIVED[name[0]]
    wave = load(OUT / 'bateria' / f'{source}{name[1:]}.flac')
    out = np.interp(np.arange(int((len(wave) - 1) / rate)) * rate, np.arange(len(wave)), wave)[:int(seconds * RATE)] * level
    fade = int(len(out) * .45)
    out[-fade:] *= np.linspace(1, 0, fade) ** 1.5
    save(out, OUT / 'bateria' / f'{name}.flac')
    return 'bateria', name, 1.0


def tuned(path):
    kind, seconds = {'gt': ('guitarra', 1.6), 'pn': ('piano', 2.2)}[path.stem[:2]]
    wave = cut(load(path), seconds)
    exact = midi_of(wave[int(.08 * RATE):int(.7 * RATE)])
    midi = round(exact)
    assert abs(exact - midi) < .3, (path.name, exact)
    if kind == 'guitarra':                 # amplificador: satura de leve e o falante corta o agudo
        wave = wave / np.abs(wave).max()
        wave = smooth(np.tanh(5 * wave + .15) - np.tanh(.15), 4200)
        wave[-2000:] *= np.linspace(1, 0, 2000)
    body = lambda w: float(np.sqrt(np.mean(w[int(.01 * RATE):int(.35 * RATE)] ** 2)))
    wave *= min(.12 / body(wave), .95 / np.abs(wave).max())
    save(wave, OUT / kind / f'{midi}.flac')
    return kind, midi, round(.12 / body(wave), 3), path.stem, round(exact - midi, 2)


pieces = sorted({p.stem.split('-')[1] for p in SRC.glob('oh-*.flac')})
notes = {}
with ThreadPoolExecutor(4) as pool:
    for kind, key, gain, *extra in [*pool.map(drum, pieces), *pool.map(tuned, sorted(SRC.glob('*.wav')))]:
        notes.setdefault(kind, {})[key] = gain
        if extra: print(kind, key, gain, *extra)
for name in [new + old[1:] for new, (source, *_) in DERIVED.items() for old in sorted(notes.get('bateria', {})) if old[0] == source]:
    notes['bateria'][name] = derive(name)[2]
book = json.loads((OUT / 'notas.json').read_text(encoding='utf-8'))
book['notas'].update({k: dict(sorted(v.items())) for k, v in notes.items()})
book['fonte'] = ('VSCO 2 Community Edition (metais), Karoryfer Black and Blue Basses (baixo), Virtuosity Drums (bateria), '
                 'Karoryfer Black and Green Guitars (guitarra) e VCSL Steinway B (piano), CC0-1.0')
(OUT / 'notas.json').write_text(json.dumps(book, ensure_ascii=False, indent=1), encoding='utf-8')
for kind in notes:
    print(kind, len(notes[kind]), round(sum(f.stat().st_size for f in (OUT / kind).glob('*.flac')) / 1e6, 2), 'MB')
