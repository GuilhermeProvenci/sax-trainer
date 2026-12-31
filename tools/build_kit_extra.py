# Sons extras do painel "Timbre" da bateria (src/drums/drum-kit.ts). Rode depois do build_rhythm.py:
#   python tools/build_kit_extra.py PASTA
# PASTA tem as gravações do Virtuosity Drums (CC0-1.0) renomeadas como {microfone}-{nome}.flac:
# q aro (snare_rimshot), i aro deitado (snare_crossstick), u caixa abafada (snare_muted),
# y crash com rebite (crash_sizzle), z condução lisa (flatride_ride).
# Os eletrônicos são sintetizados aqui, sem gravação de ninguém.
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

SRC = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'som' / 'banda'
RATE = 44100
# peça: quanto de cada microfone, segundos, pico
KIT = {
    'q': ({'snaremic': 1, 'oh': .9}, .55, .9),
    'i': ({'snaremic': 1, 'oh': 1}, .35, .6),
    'u': ({'snaremic': 1, 'oh': .7}, .3, .75),
    'y': ({'mid': .7, 'oh': 1}, 2.8, .5),
    'z': ({'mid': .7, 'oh': 1}, 1.4, .42),
}
rng = np.random.default_rng(808)


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)


def save(wave, name, peak):
    wave = wave / np.abs(wave).max() * peak
    fade = min(len(wave) // 4, int(.03 * RATE))
    wave[-fade:] *= np.linspace(1, 0, fade)
    pcm = (wave * 32767).round().astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-',
                    '-compression_level', '12', str(OUT / 'bateria' / f'{name}.flac')], input=pcm, check=True)


def recorded(name):
    mics, seconds, peak = KIT[name[0]]
    waves = {m: load(SRC / f'{m}-{name}.flac') for m in mics}
    size = min(map(len, waves.values()))
    wave = sum(waves[m][:size] / np.abs(waves[m]).max() * w for m, w in mics.items())
    loud = np.abs(wave)
    onset = int(np.argmax(loud > loud.max() * .06))
    wave = wave[max(0, onset - int(.002 * RATE)):][:int(seconds * RATE)].copy()
    fade = min(len(wave) // 2, int(.35 * seconds * RATE))
    wave[-fade:] *= np.linspace(1, 0, fade) ** 1.5
    save(wave, name, peak)


def clock(seconds):
    return np.arange(int(seconds * RATE)) / RATE


def sweep(t, start, end, fall):
    """Senoide que desce de `start` para `end` Hz."""
    return np.sin(2 * np.pi * np.cumsum(end + (start - end) * np.exp(-t / fall)) / RATE)


def noise(t, low, high):
    spectrum = np.fft.rfft(rng.standard_normal(len(t)))
    f = np.fft.rfftfreq(len(t), 1 / RATE)
    spectrum *= 1 / (1 + (low / np.maximum(f, 1)) ** 6) / (1 + (f / high) ** 6)
    wave = np.fft.irfft(spectrum, len(t))
    return wave / np.abs(wave).max()


def metal(t):
    """Os seis osciladores quadrados dos chimbais de caixa de ritmo."""
    wave = sum(np.sign(np.sin(2 * np.pi * f * t)) for f in (205.3, 304.4, 369.6, 522.7, 540, 800)) / 6
    spectrum = np.fft.rfft(wave)
    f = np.fft.rfftfreq(len(t), 1 / RATE)
    wave = np.fft.irfft(spectrum / (1 + (7000 / np.maximum(f, 1)) ** 8), len(t))
    return wave / np.abs(wave).max()


def claps(t):
    burst = sum(np.where(t >= d, np.exp(-np.maximum(t - d, 0) / .007), 0) for d in (0, .011, .022))
    tail = np.where(t >= .03, np.exp(-np.maximum(t - .03, 0) / .09), 0)
    return noise(t, 800, 3500) * (burst + .7 * tail)


def electronic():
    t = clock(1.1)          # bumbo grave e comprido
    yield 'e1', sweep(t, 130, 48, .045) * np.exp(-t / .34), .95
    t = clock(.45)          # bumbo seco, com estalo
    yield 'w1', np.tanh(2.5 * sweep(t, 260, 52, .03) * np.exp(-t / .13)) + .25 * noise(t, 2000, 9000) * np.exp(-t / .004), .95
    t = clock(.4)
    yield 'f1', (.6 * sweep(t, 330, 185, .02) * np.exp(-t / .07) + noise(t, 1500, 9000) * np.exp(-t / .11)), .85
    t = clock(.5)
    yield 'v1', claps(t), .8
    t = clock(.09)
    yield 'j1', metal(t) * np.exp(-t / .022), .34
    t = clock(.9)
    yield 'l1', metal(t) * np.exp(-t / .26), .36
    t = clock(.6)           # um tom só: a afinação faz os três
    yield 'd1', sweep(t, 260, 130, .06) * np.exp(-t / .2), .8


names = sorted({p.stem.split('-')[1] for p in SRC.glob('oh-*.flac')})
for name in names:
    recorded(name)
for name, wave, peak in electronic():
    save(wave, name, peak)
    names.append(name)
book = json.loads((OUT / 'notas.json').read_text(encoding='utf-8'))
book['notas']['bateria'] = dict(sorted({**book['notas']['bateria'], **{n: 1.0 for n in names}}.items()))
(OUT / 'notas.json').write_text(json.dumps(book, ensure_ascii=False, indent=1), encoding='utf-8')
print(len(names), 'sons;', sum(f.stat().st_size for f in (OUT / 'bateria').glob('*.flac')) // 1024, 'KB no total')
