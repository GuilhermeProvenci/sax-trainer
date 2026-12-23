# Gera assets/som/banda/ (trompete, trombone e baixo do "Ouvir junto"), tudo CC0-1.0:
#   metais: VSCO 2 Community Edition, https://github.com/sgossner/VSCO-2-CE (Brass/…/sus, camada v3)
#   baixo:  Black and Blue Basses, Karoryfer, https://github.com/sfzinstruments/karoryfer.black-and-blue-basses
# uso: python -I tools/build_band.py <pasta com tp_*.wav, tb_*.wav e bx_*.wav>
# Precisa de numpy e ffmpeg. A altura é medida na própria gravação; o silêncio do começo sai.
import json, struct, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np

SRC = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'som' / 'banda'
KINDS = {'tp': ('trompete', 4.5), 'tb': ('trombone', 4.5), 'bx': ('baixo', 3.2)}


def read(path):
    data, chunks, i = path.read_bytes(), {}, 12
    while i + 8 <= len(data):
        size = struct.unpack('<I', data[i + 4:i + 8])[0]
        chunks[data[i:i + 4]] = data[i + 8:i + 8 + size]
        i += 8 + size + (size & 1)
    _, channels, rate, _, _, bits = struct.unpack('<HHIIHH', chunks[b'fmt '][:16])
    raw = np.frombuffer(chunks[b'data'], np.uint8)
    raw = raw[:len(raw) // (bits // 8) * (bits // 8)].reshape(-1, bits // 8).astype(np.int64)
    value = sum(raw[:, k] << (8 * k) for k in range(bits // 8))
    value = np.where(value >= 1 << (bits - 1), value - (1 << bits), value) / (1 << (bits - 1))
    return value[:len(value) // channels * channels].reshape(-1, channels).mean(1), rate


def midi_of(x, rate):
    x = x - x.mean()
    spectrum = np.fft.rfft(x * np.hanning(len(x)), 4 * len(x))
    ac = np.fft.irfft(np.abs(spectrum) ** 2)[:len(x)]
    low, high = int(rate / 1400), int(rate / 25)
    k = best = low + int(np.argmax(ac[low:high]))
    for part in (4, 3, 2):                 # múltiplo do período: fica com o menor que explica o som
        j = best // part
        if j > low:
            start = max(low, j - 3)
            near = start + int(np.argmax(ac[start:j + 4]))
            if ac[near] > ac[best] * 0.93:
                k = near
                break
    a, b, c = ac[k - 1:k + 2]
    return 69 + 12 * np.log2(rate / (k + (a - c) / (2 * (a - 2 * b + c))) / 440)


def convert(path):
    folder, seconds = KINDS[path.stem.split('_')[0]]
    wave, rate = read(path)
    loud = np.abs(wave)
    onset = int(np.argmax(loud > loud.max() * 0.08))
    exact = midi_of(wave[onset + rate // 4:onset + rate * 9 // 10], rate)
    midi = round(exact)
    assert abs(exact - midi) < 0.2, (path, exact)
    wave = wave[max(0, onset - int(0.004 * rate)):][:int(seconds * rate)].copy()
    fade = int(0.25 * rate)
    wave[-fade:] *= np.linspace(1, 0, fade)
    rms = float(np.sqrt(np.mean(wave[int(0.08 * rate):rate] ** 2)))
    wave *= min(0.12 / rms, 0.95 / np.abs(wave).max())
    left = float(np.sqrt(np.mean(wave[int(0.08 * rate):rate] ** 2)))
    pcm = (wave * 32767).round().astype('<i2').tobytes()
    (OUT / folder).mkdir(parents=True, exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(rate), '-ac', '1', '-i', '-',
                    '-compression_level', '12', str(OUT / folder / f'{midi}.flac')], input=pcm, check=True)
    return folder, midi, round(0.12 / left, 3)


notes = {}
with ThreadPoolExecutor(4) as pool:
    for folder, midi, gain in pool.map(convert, sorted(SRC.glob('*.wav'))):
        notes.setdefault(folder, {})[midi] = gain
(OUT / 'notas.json').write_text(json.dumps({
    'fonte': 'VSCO 2 Community Edition (metais) e Karoryfer Black and Blue Basses (baixo), CC0-1.0',
    'notas': {k: dict(sorted(v.items())) for k, v in notes.items()}}, ensure_ascii=False, indent=1), encoding='utf-8')
print({k: len(v) for k, v in notes.items()}, round(sum(f.stat().st_size for f in OUT.rglob('*.flac')) / 1e6, 1), 'MB')
