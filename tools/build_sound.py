# Gera assets/som/ a partir do Weresax (Karoryfer Samples, CC0-1.0):
# https://github.com/sfzinstruments/karoryfer.weresax
# uso: python -I tools/build_sound.py <pasta com os alto_map_*_condenser.sfz, LICENSE e os *_cnd.wav> [camada...]
# Precisa de numpy e ffmpeg. Uma gravação por semitom, altura real (midi 49 a 80), em quatro
# camadas: toque forte (f1, na raiz, e f2) e suave (p1 e p2), duas tomadas de cada. Sem
# dizer as camadas faz todas; as que não forem pedidas ficam como estão.
import json, re, shutil, struct, subprocess, sys
from pathlib import Path
import numpy as np

SRC = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'som'
TAIL = 4410          # repete o começo do loop depois do fim: a emenda não estala


def read(path):
    data, chunks, i = path.read_bytes(), {}, 12
    while i + 8 <= len(data):
        size = struct.unpack('<I', data[i + 4:i + 8])[0]
        chunks[data[i:i + 4]] = data[i + 8:i + 8 + size]
        i += 8 + size + (size & 1)
    _, channels, rate, _, _, bits = struct.unpack('<HHIIHH', chunks[b'fmt '][:16])
    assert (channels, bits) == (1, 24), path
    raw = np.frombuffer(chunks[b'data'], np.uint8).reshape(-1, 3).astype(np.int32)
    wave = ((raw[:, 0] << 8 | raw[:, 1] << 16 | raw[:, 2] << 24) >> 8) / 8388608
    start, end = struct.unpack('<2I', chunks[b'smpl'][44:52])
    return wave, rate, start, min(end + 1, len(wave))   # no wav o fim é inclusivo


LAYERS = {'f1': ('forte', 'f_rr1'), 'f2': ('forte', 'f_rr2'), 'p1': ('piano', 'p_rr1'), 'p2': ('piano', 'p_rr2')}
OUT.mkdir(parents=True, exist_ok=True)
INDEX = OUT / 'notas.json'
index = json.loads(INDEX.read_text(encoding='utf-8')) if INDEX.exists() else {}
index = {'fonte': 'Weresax, Karoryfer Samples, CC0-1.0', 'notas': index.get('notas', {}), 'camadas': index.get('camadas', {})}


def build(layer):
    touch, take = LAYERS[layer]
    folder = OUT if layer == 'f1' else OUT / layer
    folder.mkdir(exist_ok=True)
    # a segunda tomada usa as mesmas notas da primeira
    regions = re.findall(rf'(\w+)_{touch[0]}_rr1_cnd\.wav\s+lokey=(\d+)', (SRC / f'alto_map_{touch}_condenser.sfz').read_text())
    notes = {}
    for name, midi in regions:
        wave, rate, start, end = read(SRC / f'{name}_{take}_cnd.wav')
        rms = float(np.sqrt(np.mean(wave[start:end] ** 2)))
        out = np.concatenate([wave[:end], wave[start:start + TAIL]])
        pcm = (np.clip(out, -1, 1) * 32767).round().astype('<i2').tobytes()
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(rate), '-ac', '1', '-i', '-',
                        '-compression_level', '12', str(folder / f'{midi}.flac')], input=pcm, check=True)
        notes[midi] = {'loop': [round(start / rate, 6), round(end / rate, 6)], 'gain': round(0.2 / rms, 3)}
    if layer == 'f1':
        index['notas'] = notes
    else:
        index['camadas'][layer] = notes
    print(layer, len(notes), 'notas,', round(sum(f.stat().st_size for f in folder.glob('*.flac')) / 1e6, 1), 'MB')


for layer in sys.argv[2:] or LAYERS:
    build(layer)
INDEX.write_text(json.dumps(index, ensure_ascii=False, indent=1), encoding='utf-8')
shutil.copy(SRC / 'LICENSE', OUT / 'LICENSE.txt')
