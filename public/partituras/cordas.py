"""Traz do Guitar Pro em que corda cada nota da guitarra é tocada, para a guitarra 3D fazer a digitação da transcrição.
Uso: python cordas.py --leitor <pasta com PyGuitarPro>. Roda depois do compor.py; só acrescenta 'tuning' e 'tab' às partes.
tuning: as cordas soltas, da 6ª para a 1ª. tab: por compasso escrito, '0=50.6,57.5 0.5=62.4' (tempo=altura.corda)."""
import json
from collections import defaultdict
from pathlib import Path
from banda import ler
HOME = Path(__file__).resolve().parent
SEMI = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}; SIZE = {'w': 4, 'h': 2, 'q': 1, 'e': .5, 's': .25, 't': .125, 'x': .0625}
import re
TOKEN = re.compile(r'^([<>]?)(\S+?)([whqestx])(\.*)([35]?)(~?)(?::\S+)?$')
def notas(text):
    out = set()
    for layer in text.split(' & '):
        at = 0
        for tok in layer.split():
            _, names, f, dots, group, _ = TOKEN.match(tok).groups()
            if names != 'r':
                for n in names.split('+'): out.add((round(at, 2), (int(re.search(r'-?\d+$', n)[0]) + 1) * 12 + SEMI[n[0]] + n.count('#') - n[1:].count('b')))
            at += SIZE[f] * (2 - .5 ** len(dots)) * {'': 1, '3': 2 / 3, '5': .8}[group]
    return out
def main():
    book = json.loads((HOME / 'lista.json').read_text(encoding='utf-8'))
    for song in book:
        files = [p for p in [HOME / song['id'] / 'original.gp', HOME / song['id'] / 'mia.gp4'] if p.exists()]
        parts = [p for p in song['parts'] if str(p.get('sound')).startswith('guitarra')]
        if not files or not parts: continue
        tracks = []
        for t in ler(files[0]).tracks:
            if t.isPercussionTrack or len(t.strings) != 6: continue
            rows = defaultdict(dict)
            for m in t.measures:
                for v in m.voices:
                    for b in v.beats:
                        for n in b.notes: rows[m.header.number][round((b.start - m.start) / 960, 2), n.realValue + (t.offset or 0)] = n.string
            tracks.append(([s.value + (t.offset or 0) for s in t.strings][::-1], rows))
        for p in parts:
            path = HOME / p['notes']; data = json.loads(path.read_text(encoding='utf-8'))
            want = [notas(x) for x in data['measures']]
            score = lambda t: sum(key in t[1].get(i + 1, {}) for i, bar in enumerate(want) for key in bar)
            tuning, rows = max(tracks, key=score); found = score((tuning, rows)); total = sum(map(len, want))
            tab = []
            for i, bar in enumerate(want):
                by = defaultdict(list)
                for at, midi in sorted(bar):
                    if (at, midi) in rows.get(i + 1, {}): by[at].append(f'{midi}.{rows[i + 1][at, midi]}')
                tab.append(' '.join(f'{at:g}={",".join(x)}' for at, x in by.items()))
            print(f"{song['id']:18}{p['id']:12} {found} de {total}")
            data['tuning'], data['tab'] = tuning, tab
            path.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding='utf-8')
if __name__ == '__main__': main()
