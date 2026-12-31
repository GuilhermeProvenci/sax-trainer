# "Carta sem endereço": balada original em 4/4. Escreve as partes desta pasta e a entrada na lista.json.
# Melodia escrita para sax alto (Ré maior); a banda soa em Fá maior.
import json, re
from pathlib import Path
HERE = Path(__file__).resolve().parent
bars = lambda t: [' '.join(b.split()) for b in t.strip().split('|')]

# ---- harmonia que soa, compasso a compasso
CHORDS = bars('''Bb | F | Bb | Cs |
 Bb | Am | Gm Cs C7 | F | Bb | Bbm | Am D7 | Gm C7 |
 Bb | Am | Gm Cs C7 | F | Bb | Bbm | Gm C7 | F |
 Dm | Dm/C | Bo | Bb | Am | D7 | Gm | Cs C7 |
 Bb | Am | Gm C7 | F F7 | Bb | Bbm | Am D7 | Gm C7 |
 Bb | Bbm | F | F''')
VOICE = {'Bb': 'A3 D4 F4', 'Am': 'G3 C4 E4', 'Gm': 'F3 Bb3 D4', 'C7': 'E3 Bb3 D4', 'Cs': 'F3 Bb3 D4', 'F': 'A3 C4 G4',
         'F7': 'A3 C4 Eb4', 'Bbm': 'G3 Db4 F4', 'D7': 'F#3 C4 Eb4', 'Dm': 'F3 A3 C4', 'Dm/C': 'F3 A3 D4', 'Bo': 'A3 D4 F4'}
ROOT = {'Bb': 'Bb', 'Am': 'A', 'Gm': 'G', 'C7': 'C', 'Cs': 'C', 'F': 'F', 'F7': 'F', 'Bbm': 'Bb', 'D7': 'D', 'Dm': 'D', 'Dm/C': 'C', 'Bo': 'B'}
BASS = {'Bb': 'Bb1', 'A': 'A1', 'G': 'G1', 'C': 'C2', 'F': 'F1', 'D': 'D2', 'B': 'B1'}
FIFTH = {'Bb': 'F2', 'A': 'E2', 'G': 'D2', 'C': 'G2', 'F': 'C2', 'D': 'A2', 'B': 'F2'}
LEFT = {'Bb': 'Bb2', 'A': 'A2', 'G': 'G2', 'C': 'C3', 'F': 'F2', 'D': 'D3', 'B': 'B2'}

def spans(bar):                      # [(acorde, tempos)]
    c = bar.split()
    return list(zip(c, {1: [4], 2: [2, 2], 3: [2, 1, 1]}[len(c)]))
FIG = {4: 'w', 2: 'h', 1: 'q'}

MEDIA = bars('''rw | rw | rw | rw |
 re B4e D5e F#5e~ F#5q E5e D5e | C#5h. re A4e | re G4e B4e D5e~ D5q C#5e B4e | A4h. re A4e |
 re B4e D5e F#5e~ F#5e G5e A5e F#5e | G5h F5e E5e D5q | C#5q. E5e D#5h | re G4e B4e D5e C#5h |
 re B4e D5e F#5e~ F#5q E5e D5e | C#5q. E5e A4h | re G4e B4e D5e~ D5e E5e F#5e G5e | F#5h. re A5e |
 B5q. A5e F#5q D5q | Bb5q. A5e G5q E5q | D5q. E5e C#5q A4q | D5h. rq |
 re F#4e B4e C#5e D5h | re F#4e B4e D5e C#5h | re G#4e B4e D5e F#5h | E5e D5e B4q~ B4h |
 re A4e C#5e E5e A5h | G5e F#5e D#5q~ D#5h | re E5e G5e B5e~ B5q A5e G5e | A5h G5e E5e C#5q |
 re B4e D5e F#5e B5h | A5q. F#5e C#5h | re G4e B4e D5e G5q F#5e E5e | F#5h F#5e E5e D5e C5e |
 B4e D5e F#5e A5e~ A5h | G5q. F5e E5q D5q | C#5h D#5h | E5q. G5e C#5h |
 re B4e D5e F#5e~ F#5h | re Bb4e D5e E5e~ E5h | re A4e D5e E5e F#5h | D5w''')
FACIL = bars('''rw | rw | rw | rw |
 B4q D5q F#5h | C#5h. rq | G4q B4q D5q C#5q | A4h. rq | B4q D5q F#5h | G5h E5h | C#5h D#5h | D5h C#5h |
 B4q D5q F#5h | C#5h A4h | G4q B4q D5q E5q | F#5h. rq | B5h F#5h | Bb5h G5h | D5h C#5h | D5h. rq |
 F#4q B4q D5h | F#4q B4q C#5h | G#4q B4q F#5h | D5h B4h | A4q C#5q A5h | F#5h D#5h | E5q G5q B5h | A5h C#5h |
 B4q D5q B5h | A5h C#5h | B4q D5q G5h | F#5h D5h | D5q F#5q A5h | G5h E5h | C#5h D#5h | E5h C#5h |
 B4q D5q F#5h | Bb4q D5q E5h | F#5w | D5w''')
DIFICIL = bars('''rw | rw | rw | rw |
 re B4s C#5s D5e F#5e~ F#5q E5s F#5s E5s D5s | C#5h re A4s C#5s E5s F#5s E5s C#5s | re G4s A4s B4e D5e~ D5q C#5s D5s C#5s B4s | A4h re F#4s A4s D5s E5s F#5s A5s |
 re B4s C#5s D5e F#5e~ F#5e G5e A5s B5s A5s F#5s | G5q. A5s G5s F5e E5e D5q | C#5q. E5e D#5e F#5e A5e C6e | B5e3 G5e3 E5e3 D5q C#5q. A4e |
 re B4s C#5s D5e F#5e~ F#5q E5s F#5s E5s D5s | C#5q. E5e A4e C#5e E5e A5e | G5e3 E5e3 D5e3 B4e D5e~ D5e E5e F#5s G5s A5s B5s | F#5h F#5e E5s F#5s A5e A5s Bb5s |
 B5q. A5e F#5s A5s F#5s E5s D5q | Bb5q. A5e G5s A5s G5s F5s E5q | D5q. E5s F#5s G5s F#5s E5s D5s C#5e A4e | D5q. A4s D5s F#5s A5s F#5s D5s A4q |
 re F#4e B4s C#5s D5s C#5s D5q. C#5s B4s | re F#4e B4s C#5s D5s F#5s C#5h | re G#4e B4s D5s F#5s G#5s F#5h | E5s F#5s E5s D5s B4q~ B4e G4e B4e D5e |
 re A4e C#5s E5s F#5s G5s A5h | G5s A5s G5s F#5s D#5q~ D#5e F#5e A5e C6e | B5e G5s B5s E6q D6s C#6s B5s A5s G5s F#5s E5s D5s | A5q. B5s A5s G5s F#5s G5s E5s C#5q |
 re B4s C#5s D5s E5s F#5s A5s B5h | A5q. G5s F#5s C#5q. E5s F#5s | G4s B4s D5s G5s B5q A5s G5s F#5s E5s C#5s E5s G5s B5s | F#5h F#5s G5s F#5s E5s D5e C5e |
 B4e D5e F#5s A5s B5s C#6s D6h | Bb5e3 A5e3 G5e3 F5q E5e F5e E5s D5s Bb4s D5s | C#5q. E5e D#5e F#5e A5e C6e | B5e. A5s G5e E5e C#5h |
 re B4s C#5s D5e F#5e~ F#5h | re Bb4s C5s D5e E5e~ E5h | re A4e D5e E5e F#5e3 A5e3 D6e3 C#6q | A5q F#5q D5h''')
SEGUNDA = bars('''rw | rw | rw | rw |
 F#4h E4h | E4h. rq | D4h D4q E4q | F#4h. rq | D4h F#4h | Bb4h G4h | A4h A4h | B4h G4h |
 re G4e B4e D5e~ D5q C#5e B4e | A4q. C#5e F#4h | re E4e G4e B4e~ B4e C#5e D5e E5e | D5h. re F#5e |
 G5q. F#5e D5q B4q | D5q. C5e Bb4q Bb4q | B4q. B4e G4q E4q | F#4h. rq |
 D4h F#4h | D4h A4h | D4h D5h | E4h re G4e F#4e E4e | F#4q A4q C#5h | A4q B4q A4h | B4h G5q F#5e E5e | D5h C#5q G4q |
 re G4e B4e D5e F#5h | E5q. C#5e A4h | re E4e G4e B4e C#5q D5e C#5e | D5h A4h | G4e B4e D5e F#5e~ F#5h | D5q. D5e Bb4q Bb4q | A4h A4h | B4q. D5e G4h |
 re G4e B4e D5e~ D5h | re G4e Bb4e Bb4e~ Bb4h | D5w | F#4w''')

SECTIONS = {1: 'Entrada', 5: 'A', 13: 'A, segunda vez', 21: 'Ponte', 29: 'A, auge', 37: 'Final'}
DYN = {5: 'p@0', 9: 'p@0 <@0.5', 10: 'mp@0 >@2', 12: 'p@0', 13: 'mp@0', 15: '<@0', 17: 'mf@0 >@2', 19: 'mp@0 >@2', 20: 'p@0',
       21: 'mp@0', 23: '<@0', 25: 'mf@0 <@1', 27: 'f@0 >@3', 28: 'mf@0 <@2', 29: 'f@0', 32: '>@0', 33: 'mf@0 <@0.5', 34: 'f@0 >@1',
       35: 'mp@0 >@2', 37: 'p@0', 39: 'p@0 >@2', 40: 'pp@0'}

def piano():
    out = []
    for n, bar in enumerate(CHORDS, 1):
        right, left = [], []
        for name, beats in spans(bar):
            v = VOICE[name].split(); block = '+'.join(v); root = LEFT[ROOT[name]]
            left.append(root + FIG[beats])
            if n == 40: right.append(block + 'w')
            elif beats == 1: right.append(block + 'q')
            elif 21 <= n <= 28: right.append(' '.join(['re', block + 'q', block + 'e'] * (beats // 2)))
            elif beats == 2: right.append(f'{v[0]}e {v[1]}e {v[2]}e {v[1]}e')
            else: right.append(f'{v[0]}e {v[1]}e {v[2]}e {v[1]}e {block}h' if n % 2 else f'{v[0]}e {v[1]}e {v[2]}e {v[1]}e {v[0]}e {v[1]}e {v[2]}e {v[1]}e')
        out.append(' '.join(right) + ' & ' + ' '.join(left))
    return out

def bass():
    out = []
    for n, bar in enumerate(CHORDS, 1):
        if n < 5: out.append('rw'); continue
        one = []
        for name, beats in spans(bar):
            r = BASS[ROOT[name]]; f = FIFTH[ROOT[name]]
            one.append(f'{r}w' if beats == 4 and (n < 13 or n >= 37) else f'{r}q. {r}e {f}h' if beats == 4 else f'{r}q. {f}e' if beats == 2 and n >= 13 else r + FIG[beats])
        out.append(' '.join(one))
    return out

def guitar():
    out = []
    for n, bar in enumerate(CHORDS, 1):
        if n < 13 or n > 38: out.append('rw'); continue
        one = []
        for name, beats in spans(bar):
            b = '+'.join(VOICE[name].split())
            one.append(b + 'q' if beats == 1 else ' '.join(['rq', b + 'q'] * (beats // 2)))
        out.append(' '.join(one))
    return out

def drums():
    soft = 'b+he he c+he he b+he he c+he he'; full = 'b+he he c+he b+he b+he he c+he he'
    out = []
    for n in range(1, 41):
        if n < 13 or n > 38: out.append('b+pw' if n == 39 else 'rw')
        elif n in (20, 28): out.append('b+he he c+he he b+he te te ge')
        elif n in (21, 29): out.append('b+pe he c+he he b+he b+he c+he he')
        else: out.append(full if n >= 29 else soft)
    return out

TOP = {'Bb': 'D4', 'Am': 'C4', 'Gm': 'Bb3', 'C7': 'Bb3', 'Cs': 'Bb3', 'F': 'C4', 'F7': 'C4', 'Bbm': 'Db4', 'D7': 'C4', 'Dm': 'A3', 'Dm/C': 'A3', 'Bo': 'A3'}
LOW = {'Bb': 'F3', 'Am': 'G3', 'Gm': 'F3', 'C7': 'E3', 'Cs': 'F3', 'F': 'A3', 'F7': 'Eb3', 'Bbm': 'G3', 'D7': 'F#3', 'Dm': 'F3', 'Dm/C': 'F3', 'Bo': 'D3'}
bones = lambda t: ['rw' if n < 21 else ' '.join(t[name] + FIG[b] for name, b in spans(bar)) for n, bar in enumerate(CHORDS, 1)]

def save(name, measures, own=True, **more):
    assert len(measures) == 40, (name, len(measures))
    data = {'meter': '4/4', 'bpm': 66, 'order': '1-40', 'keys': {'1': 2 if own else -1}, 'mode': 'maior', 'marks': {str(k): v for k, v in SECTIONS.items()}, **more, 'measures': measures}
    (HERE / f'{name}.json').write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding='utf-8')
dyn = {str(k): v for k, v in DYN.items()}
save('facil', FACIL, dynamics=dyn); save('media', MEDIA, dynamics=dyn); save('dificil', DIFICIL, dynamics=dyn); save('segunda-voz', SEGUNDA, dynamics=dyn)
for name, part in [('piano', piano()), ('baixo', bass()), ('violao', guitar()), ('bateria', drums()), ('metais-1', bones(TOP)), ('metais-2', bones(LOW))]: save(name, part, own=False)

D = 'carta-sem-endereco'
solo = lambda i, n, **m: {'id': i, 'name': n, 'group': 'Solo', 'sound': 'sax', 'shift': -9, **m, 'notes': f'{D}/{i}.json'}
back = lambda i, n, g, s: {'id': i, 'name': n, 'group': g, 'sound': s, 'shift': 0, 'band': True, 'notes': f'{D}/{i}.json'}
song = {'id': D, 'title': 'Carta sem endereço', 'by': 'balada original', 'parts': [
    solo('facil', 'Fácil', level=True), solo('media', 'Média', level=True, first=True), solo('dificil', 'Difícil', level=True),
    back('piano', 'Piano', 'Base', 'piano'), back('baixo', 'Baixo', 'Base', 'baixo'), back('violao', 'Violão', 'Base', 'guitarra'), back('bateria', 'Bateria', 'Base', 'bateria'),
    solo('segunda-voz', 'Segunda voz'), back('metais-1', 'Trombone agudo', 'Sopros', 'trombone'), back('metais-2', 'Trombone grave', 'Sopros', 'trombone')],
  'mixes': [{'name': 'Só piano', 'voices': ['piano']}, {'name': 'Violão e baixo', 'voices': ['violao', 'baixo']}, {'name': 'Trio', 'voices': ['piano', 'baixo', 'bateria']},
            {'name': 'Dois saxes', 'voices': ['piano', 'baixo', 'segunda-voz']}, {'name': 'Banda toda', 'voices': ['piano', 'baixo', 'violao', 'bateria', 'segunda-voz', 'metais-1', 'metais-2']}]}
if __name__ == '__main__':
    f = HERE.parent / 'lista.json'
    rows = [r for r in json.loads(f.read_text(encoding='utf-8')) if r['id'] != D] + [song]
    f.write_text(json.dumps(rows, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
