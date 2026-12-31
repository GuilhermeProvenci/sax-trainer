# Gera a guitarra limpa (assets/som/banda/guitarra-pura) e a junta ao notas.json. A distorção é do site
# (src/audio/guitar-tones.ts), por isso aqui não entra nenhuma.
#   Black and Green Guitars, Karoryfer (CC0-1.0), https://github.com/sfzinstruments/karoryfer.black-and-green-guitars
# uso: python -I tools/build_guitar.py <pasta>
#   <pasta>/{l|s}-{midi que soa}-{tomada}.wav: l nota longa (green/ord, forte), s abafada (green/stac).
#   No acervo os nomes estão uma oitava acima do que soa.
# Precisa de numpy e ffmpeg. Cada nota é afinada pela altura medida nela mesma.
import json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np

SRC = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'som' / 'banda'
KIND, RATE, SAVE = 'guitarra-pura', 44100, 22050        # depois do falante não sobra nada acima de 8 kHz


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)


def cents(wave, midi):
    part = wave[int(.1 * RATE):int(1.2 * RATE)] if len(wave) > RATE else wave[int(.03 * RATE):int(.4 * RATE)]
    size = 1 << 19
    power, f = np.abs(np.fft.rfft(part * np.hanning(len(part)), size)), np.fft.rfftfreq(size, 1 / RATE)
    base = 440 * 2 ** ((midi - 69) / 12)
    found = []
    for h in range(1, 5):
        band = (f > base * h * .975) & (f < base * h * 1.025)
        k = int(np.argmax(power[band]))
        found.append((f[band][k] / h, power[band][k]))
    top = max(p for _, p in found)
    return 1200 * np.log2(np.average([q for q, p in found if p > top * .1], weights=[p for _, p in found if p > top * .1]) / base)


def note(path):
    kind, midi, take = path.stem.split('-')
    midi, take = int(midi), int(take)
    wave = load(path)
    wave = wave[max(0, int(np.argmax(np.abs(wave) > np.abs(wave).max() * .05)) - int(.002 * RATE)):]
    off = cents(wave, midi)
    if abs(off) < 40:
        rate = 2 ** (-off / 1200)
        wave = np.interp(np.arange(int((len(wave) - 1) / rate)) * rate, np.arange(len(wave)), wave)
    seconds = .35 if kind == 's' else 4.6 if midi <= 64 else 3
    wave = wave[:int(seconds * RATE)].copy()
    fade = int(min(.3, seconds * .4) * RATE)
    wave[-fade:] *= np.linspace(1, 0, fade)
    body = np.sqrt(np.mean(wave[int(.01 * RATE):int(.3 * RATE)] ** 2))
    wave *= min((.16 if kind == 's' else .13) / body, .95 / np.abs(wave).max())
    name = f"{kind}{midi}{'abcd'[take - 1]}"
    pcm = (np.clip(wave, -1, 1) * 32767).round().astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-ar', str(SAVE), '-compression_level', '12', str(OUT / KIND / f'{name}.flac')], input=pcm, check=True)
    return name, round(off)


def wanted(path):
    kind, midi, take = path.stem.split('-')
    return int(take) <= (3 if kind == 'l' and int(midi) <= 64 else 2) and (kind == 'l' or (int(midi) - 40) % 6 == 0)


(OUT / KIND).mkdir(parents=True, exist_ok=True)
with ThreadPoolExecutor(4) as pool:
    done = list(pool.map(note, [p for p in sorted(SRC.glob('*.wav')) if wanted(p)]))
print(' '.join(f'{name}:{off:+d}c' for name, off in done))
book = json.loads((OUT / 'notas.json').read_text(encoding='utf-8'))
book['notas'][KIND] = {name: 1 for name, _ in done}
(OUT / 'notas.json').write_text(json.dumps(book, ensure_ascii=False, indent=1), encoding='utf-8')
print(len(done), 'notas', sum(f.stat().st_size for f in (OUT / KIND).glob('*.flac')) // 1024, 'KB')
