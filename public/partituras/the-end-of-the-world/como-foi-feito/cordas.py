"""Violinos, violas, cellos e harpa de The End of the World, tirados dos acordes do piano.
Vozes novas e uma formação nova ("Com cordas"); as que já existiam ficam como estão.

uso: python -I cordas.py   (rodar de novo depois de make.mjs ou combo.mjs, que regravam a lista.json)
"""
import json
import re
from pathlib import Path

SONG = Path(__file__).resolve().parents[1]
NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']


def midi(name):
    m = re.fullmatch(r'([A-G])([#b]?)(\d)', name)
    return 12 * (int(m[3]) + 1) + {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}[m[1]] + {'': 0, '#': 1, 'b': -1}[m[2]]


def pitch(m):
    return f'{NAMES[m % 12]}{m // 12 - 1}'


# cada compasso 12/8 tem duas metades: a nota grave do piano e o acorde que a mão direita desfaz
piano = json.loads((SONG / 'piano.json').read_text(encoding='utf-8'))
halves = []
for n, measure in enumerate(piano['measures'], 1):
    left, right = measure.split(' & ')
    low = [midi(t[:-2]) for t in left.split() if t.endswith('h.')]
    notes = right.split()
    if n == 40:
        low, notes = [midi('B2')] * 2, ['B3e', 'D#4e', 'F#4e'] * 4
    for i in range(2):
        halves.append((low[i], sorted({midi(t[:-1]) % 12 for t in notes[i * 6:i * 6 + 6]})))
assert len(halves) == 80

# desde que compasso cada um toca; do 19 (a ponte) em diante com mais força
FROM = {'cellos': 7, 'violas': 7, 'violinos': 15}


def line(part, low, high, start, avoid=None):
    last, chosen = start, []
    for k, (bass, tones) in enumerate(halves):
        if part == 'cellos':
            note = 40 + (bass - 40) % 12
        else:
            options = [m for m in range(low, high + 1) if m % 12 in tones]
            # nota diferente da outra voz, e o menor passo possível desde a anterior
            note = min(options, key=lambda m: (avoid is not None and m % 12 == avoid[k] % 12, abs(m - last), m))
        last = note
        chosen.append(note)
    return chosen


violas = line('violas', 55, 66, 59)
voices = {'cellos': line('cellos', 40, 52, 47), 'violas': violas, 'violinos': line('violinos', 66, 78, 71, violas)}


def measures(part):
    out = []
    for n in range(1, 41):
        if n < FROM[part]:
            out.append('rw.')
            continue
        a, b = voices[part][2 * n - 2: 2 * n]
        accent = '>' if n >= 19 else ''
        out.append(f'{accent}{pitch(a)}w.' if a == b else f'{accent}{pitch(a)}h. {accent}{pitch(b)}h.')
    return out


def arpeggio(k):
    """Seis colcheias subindo pelo acorde."""
    bass, tones = halves[k]
    notes = [m for m in range(48 + (bass - 48) % 12, 85) if m % 12 in tones]
    return ' '.join(f'{pitch(m)}e' for m in notes[:6])


harp = ['rw.'] * 40
for n in (1, 2):                                    # introdução
    harp[n - 1] = f'{arpeggio(2 * n - 2)} {arpeggio(2 * n - 1)}'
for n in (10, 18, 26, 34):                          # passagem para a parte seguinte
    harp[n - 1] = f'rh. {arpeggio(2 * n - 1)}'
harp[39] = 'B2e F#3e B3e D#4e F#4e B4e D#5h.'

book = json.loads((SONG.parent / 'lista.json').read_text(encoding='utf-8'))
song = next(r for r in book if r['id'] == 'the-end-of-the-world')
new = [('violinos', 'Violinos'), ('violas', 'Violas'), ('cellos', 'Cellos'), ('harpa', 'Harpa')]
song['parts'] = [p for p in song['parts'] if p['id'] not in dict(new)]
for key, name in new:
    data = {'made': True, 'meter': '12/8', 'bpm': piano['bpm'], 'order': piano['order'], 'measures': harp if key == 'harpa' else measures(key)}
    (SONG / f'{key}.json').write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding='utf-8')
    song['parts'].append({'id': key, 'name': name, 'group': 'Cordas', 'sound': key, 'shift': 0, 'band': True, 'notes': f'the-end-of-the-world/{key}.json'})
song['mixes'] = [m for m in song['mixes'] if m['name'] != 'Com cordas'] + [
    {'name': 'Com cordas', 'voices': ['piano', 'baixo', 'violao', 'bateria', 'violinos', 'violas', 'cellos', 'harpa']}]
(SONG.parent / 'lista.json').write_text(json.dumps(book, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
print('cordas e harpa escritas')
