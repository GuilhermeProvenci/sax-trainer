"""Leva os instrumentos novos para o "Ouvir junto" do Sax Trainer (assets/som/banda). Sem isto o site
toca essas partes com o som do sax e a percussão nova fica muda.

uso: python -I instalar_sons.py E:/Sax/amostras-cc0/vsco
Gravações: VSCO 2 Community Edition (CC0-1.0). A viola caipira é sintetizada pelo gravar.py.
"""
import importlib.util
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('gravar', HERE / 'gravar.py')
g = importlib.util.module_from_spec(spec)
spec.loader.exec_module(g)
OUT = HERE.parents[1] / 'sax-trainer' / 'assets' / 'som' / 'banda'


def save(x, kind, name):
    (OUT / kind).mkdir(parents=True, exist_ok=True)
    pcm = (np.clip(x, -1, 1) * 32767).round().astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(g.RATE), '-ac', '1', '-i', '-',
                    '-compression_level', '12', str(OUT / kind / f'{name}.flac')], input=pcm, check=True)


def fade(x, seconds, tail):
    x = x[:int(seconds * g.RATE)].copy()
    n = min(len(x), int(tail * g.RATE))
    x[-n:] *= np.linspace(1, 0, n)
    return x


# naipe -> (pastas de origem, segundos, fade)
KINDS = {
    'flauta': (['flauta'], 4.5, .4), 'clarinete': (['clarinete'], 4.5, .4), 'oboe': (['oboe'], 4.5, .4),
    'fagote': (['fagote'], 1.5, .2), 'trompa': (['trompa'], 4.5, .5), 'tuba': (['tuba'], 2, .3),
    'violino': (['violino'], 5, .5), 'violinos': (['violinos'], 5, .6), 'violas': (['violas'], 5, .6),
    'cellos': (['cellos'], 5, .6), 'pizz': (['pizz-viola', 'pizz'], 1.6, .5), 'contrabaixo': (['contrabaixo'], 2, .5),
    'harpa': (['harpa'], 3, 1.2), 'marimba': (['marimba'], 1.8, .7), 'xilofone': (['xilofone'], 1.2, .5), 'glock': (['glock'], 2.5, 1.2),
}
notes = {}
for kind, (folders, seconds, tail) in KINDS.items():
    for folder in folders:
        for key, x in g.bank(folder).items():
            midi = int(round(key))
            # a gravação desafinada é corrigida aqui, para o site poder confiar no nome
            x = g.resample(x, 2 ** ((midi - key) / 12), int(min(seconds * g.RATE, len(x) * .99)))
            peak = np.abs(x).max()
            x = x * min(1, .95 / peak)
            save(fade(x, seconds, tail), kind, midi)
            notes.setdefault(kind, {})[midi] = 1.0
for midi in range(48, 76, 2):
    save(fade(g.caipira(midi, 2.0), 2.2, .5), 'viola', midi)
    notes.setdefault('viola', {})[midi] = 1.0
for piece in g.HITS:
    for turn in range(4 if piece == 's' else 2):
        save(g.hit(piece, turn), 'percussao', f'{piece}{turn + 1}')
        notes.setdefault('percussao', {})[f'{piece}{turn + 1}'] = 1.0

book = json.loads((OUT / 'notas.json').read_text(encoding='utf-8'))
book['notas'].update({k: {str(m): v for m, v in sorted(d.items())} for k, d in notes.items()})
if 'viola caipira' not in book['fonte']:
    book['fonte'] += '. Orquestra e percussão: VSCO 2 CE (CC0-1.0); viola caipira sintetizada'
(OUT / 'notas.json').write_text(json.dumps(book, ensure_ascii=False, indent=1), encoding='utf-8')
print(len(notes), 'naipes', round(sum(f.stat().st_size for k in notes for f in (OUT / k).glob('*.flac')) / 1e6, 1), 'MB')
