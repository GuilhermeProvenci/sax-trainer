"""Monta src/music/hard-songs.ts: músicas difíceis em domínio público, levadas para o sax alto.

Uso: python -I tools/build_songs.py PASTA src/music/hard-songs.ts
PASTA tem mid/ e ly/ baixados do Mutopia Project (mutopiaproject.org/ftp/…) e busca/ com os
MIDIs de Tico-tico no fubá e Czardas do Flutetunes (flutetunes.com/tunes/…), com os nomes
da lista SONGS aqui embaixo. A altura e o ritmo saem do MIDI que o próprio LilyPond gerou;
aqui só se escolhe o tom, o nome das notas e a oitava do que não cabe no sax.
"""
import json, re, struct, sys
from pathlib import Path

HERE = Path(sys.argv[1])
LOW, HIGH = 58, 90               # Si♭ grave e Fá♯ agudo, escritos
T = 24                           # partes de uma semínima: cabe fusa e tercina
VALUES = [(96, 'w'), (72, 'h.'), (48, 'h'), (36, 'q.'), (24, 'q'), (18, 'e.'), (16, 'q3'), (12, 'e'), (9, 's.'), (8, 'e3'), (6, 's'), (4, 's3'), (3, 't')]
CODE = dict(VALUES)


def midi(path):
    b = path.read_bytes()
    n, div = struct.unpack('>HH', b[10:14])
    i, tracks, tempos = 14, [], []
    for _ in range(n):
        size = struct.unpack('>I', b[i + 4:i + 8])[0]
        j = i + 8
        i = end = j + size
        t = status = 0
        on, notes = {}, []

        def number(j):
            v = 0
            while True:
                v = v << 7 | b[j] & 127
                j += 1
                if b[j - 1] < 128:
                    return v, j
        while j < end:
            step, j = number(j)
            t += step
            if b[j] == 255:
                kind = b[j + 1]
                size, j = number(j + 2)
                if kind == 0x51:
                    tempos.append((t / div * T, 60e6 / int.from_bytes(b[j:j + size], 'big')))
                j += size
                continue
            if b[j] >= 128:
                status = b[j]
                j += 1
            kind = status >> 4
            if kind in (12, 13):
                j += 1
                continue
            pitch, force = b[j], b[j + 1]
            j += 2
            if kind == 9 and force:
                on.setdefault(pitch, []).append(t)
            elif kind in (8, 9) and on.get(pitch):
                start = on[pitch].pop(0)
                notes.append((start / div * T, (t - start) / div * T, pitch))
        tracks.append(sorted(notes))
    return tracks, tempos


def held(length):
    """Duração escrita: o LilyPond encurta um pouco as notas soltas."""
    for factor in (1, 8 / 7, 4 / 3, 2):
        near = min(CODE, key=lambda v: abs(v - length * factor))
        if abs(near - length * factor) < 0.3:
            return near
    # nota comprida, já com as ligadas somadas
    return max(3, min((round(length / g) * g for g in (3, 4)), key=lambda v: abs(v - length)))


def ornament(at, length):
    """Enfeite: curto e fora do lugar das figuras."""
    off = lambda grid: abs(at / grid - round(at / grid)) > 0.04
    return length < 4 and off(3) and off(4)


def retime(notes, places):
    """Quiáltera que a pauta do site não desenha: as mesmas notas, em figuras comuns."""
    out = list(notes)
    for a, b, onsets in places:
        inside = [k for k, n in enumerate(out) if a * T - 0.1 <= n[0] < b * T - 0.1]
        assert len(inside) == len(onsets), (a, len(inside), len(onsets))
        for k, at, after in zip(inside, onsets, [*onsets[1:], b]):
            out[k] = (at * T, (after - at) * T, out[k][2])
    return out


def melody(notes, start, end, staccato=False):
    """Uma voz só: a nota de cima, sem os enfeites, no lugar escrito."""
    best, grace = {}, []
    for at, length, pitch in notes:
        if not start - 0.5 <= at < end - 0.5:
            continue
        if ornament(at, length):
            grace.append(at)
            continue
        slot = min((round(at / g) * g for g in (3, 4)), key=lambda s: abs(s - at))
        if slot not in best or pitch > best[slot][1]:
            best[slot] = (held(length), pitch, at + length)
    out, slots = [], sorted(best)
    for k, at in enumerate(slots):
        room = (slots[k + 1] if k + 1 < len(slots) else end) - at
        length, pitch, stop = best[at]
        # o ponto corta a nota ao meio só no som; semicolcheia no fim do tempo é ela mesma
        if staccato and length < 7 and at % T + length * 2 <= T:
            length = min(room, length * 2)
        # enfeite tira um pouco da nota vizinha: ela volta a ocupar o seu lugar
        if length > room or room - length < 3 or any(abs(g - stop) < 0.3 for g in grace):
            length = room
        out.append([at - start, length, pitch])
    return out


def fit(notes, shift):
    """Oitava de cada nota: muda só o que não cabe, e troca onde a melodia já saltava."""
    INF = 1e9
    cost, back = {0: 0, -12: 0, 12: 0}, []
    for k, (_, _, pitch) in enumerate(notes):
        leap = abs(pitch - notes[k - 1][2]) if k else 0
        now, came = {}, {}
        for o in cost:
            def total(p):
                if p == o or not k:
                    return cost[p]
                new = abs((pitch + o) - (notes[k - 1][2] + p))
                return cost[p] + 3 + max(0, new - leap) * 0.5
            p = min(cost, key=total)
            fine = LOW <= pitch + shift + o <= HIGH
            now[o] = total(p) + (0.35 if o else 0) if fine else INF
            came[o] = p
        cost = now
        back.append(came)
    o = min(cost, key=cost.get)
    moved = 0
    for k in range(len(notes) - 1, -1, -1):
        notes[k][2] += shift + o
        moved += bool(o)
        o = back[k][o]
    return moved


FIFTHS = 'FCGDAEB'
def spell(pitches, key, minor):
    tonic = key + 1 + (3 if minor else 0)            # lugar na linha das quintas, Fá = 0
    pc = lambda place: ('FCGDAEB'.index(FIFTHS[place % 7]), place)
    usual = {0: 0, 7: 1, 2: 2, 5: -1, 9: 3, 4: 4, 11: 5, 6: 6, 1: 7, 8: 8, 3: 9, 10: -2}
    if minor:
        usual = {0: 0, 7: 1, 2: 2, 5: -1, 10: -2, 3: -3, 8: -4, 9: 3, 4: 4, 11: 5, 6: 6, 1: 7}
    down = {1: -5, 3: -3, 8: -4, 10: -2} if not minor else {1: -5}
    up = {10: 10} if not minor else {}
    root = [5, 0, 7, 2, 9, 4, 11][tonic % 7] + (tonic // 7)
    out = []
    for k, p in enumerate(pitches):
        d = (p - root) % 12
        after = pitches[k + 1] if k + 1 < len(pitches) else p
        place = usual[d]
        if after != p + 1 and (minor or d != 1 or after == p - 1):
            place = down.get(d, place)
        else:
            place = up.get(d, place)
        place += tonic
        sign = place // 7
        if abs(sign) > 1:                             # sem dobrado: o vizinho de mesmo som
            place += -12 if sign > 0 else 12
            sign = place // 7
        letter = FIFTHS[place % 7]
        natural = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}[letter]
        octave = (p - sign - natural) // 12 - 1
        assert (octave + 1) * 12 + natural + sign == p
        out.append(letter + {-1: 'b', 0: '', 1: '#'}[sign] + str(octave))
    return out


def pieces(at, length):
    """Parte uma duração em figuras, sem esconder o tempo."""
    out = []
    while length > 0:
        room = T - at % T
        fits = [v for v, _ in VALUES if v <= length and (v <= room or at % T == 0)]
        if at % 3 or (length % 3 and length < T):       # dentro de tercina
            fits = [v for v in fits if v in (16, 8, 4)] or fits
        else:
            fits = [v for v in fits if v not in (16, 8, 4)] or fits
        if not fits:
            raise ValueError(f'não sei escrever {length} em {at}')
        v = fits[0]
        out.append(v)
        at += v
        length -= v
    return out


def write(notes, names, sizes, pickup, total):
    """-> texto das notas, com ligadura ao atravessar barra."""
    events, at = [], 0
    for (start, length, _), name in zip(notes, names):
        if start > at:
            events.append((at, start - at, 'r'))
        events.append((start, length, name))
        at = start + length
    if at < total:
        events.append((at, total - at, 'r'))
    bars = [[]]
    edge = sizes[0]
    begin = 0
    for start, length, name in events:
        while length > 0:
            if start >= edge:
                bars.append([])
                begin, edge = edge, edge + sizes[len(bars) - 1]
            part = min(length, edge - start)
            values = pieces(start - begin + (sizes[1] - pickup if len(bars) == 1 and pickup else 0), part)
            if name == 'r' and part == edge - begin and part in CODE:
                values = [part]
            start += part
            length -= part
            for k, v in enumerate(values):
                more = name != 'r' and (length > 0 or k < len(values) - 1)
                bars[-1].append(name + CODE[v] + ('~' if more else ''))
    return ' | '.join(' '.join(b) for b in bars)


def backing(tracks, spans, shift, merge):
    """Acompanhamento compacto: 'espera,duração,altura' de cada nota, em 1/24 de semínima."""
    out = []
    for notes in tracks:
        base = 0
        last = {}
        for a, b in spans:
            for at, length, pitch in notes:
                if not a - 0.5 <= at < b - 0.5 or length < 2:
                    continue
                at = round(at - a + base)
                length = round(length)
                before = last.get(pitch)
                # a mesma nota repetida depressa vira uma só: no piano fica melhor
                if merge and before and at - before[0] < 12 and at - before[0] - before[1] < 3:
                    before[1] = at - before[0] + length
                    continue
                last[pitch] = note = [at, length, pitch + shift]
                out.append(note)
            base += b - a
    out.sort()
    text, at = [], 0
    for start, length, pitch in out:
        text.append(f'{start - at},{length},{pitch}')
        at = start
    return ' '.join(text)


def lilypond(path):
    """A Alemanda já vem escrita para sax, em altura absoluta e um tom e meio acima."""
    text = path.read_text(encoding='utf-8')
    text = text[text.index('allemande'):text.index('corrente')]
    text = re.sub(r'\^\\markup\{.*?\}', '', text)
    first, second = re.search(r'\\alternative \{\s*\{(.*?)\|\s*\}\s*\{(.*?)\|\s*\}', text, re.S).groups()
    body = text[text.index('volta 2 {') + 9:text.index('\\alternative')]
    tail = text[text.index(second) + len(second):]
    out = []
    at = 0
    for source in (body, second, tail):
        for name, octave, value, dot in re.findall(r"(?<![\\a-z])(r|[a-g](?:isis|eses|is|es)?)(?:([',]*))[?!]?(\d+)(\.?)", source):
            length = 96 // int(value) * 3 // (2 if dot else 3)
            if name != 'r':
                step = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}[name[0]]
                sign = name.count('is') - name[1:].count('es')
                out.append([at, length, 48 + step + sign + 12 * (octave.count("'") - octave.count(','))])
            at += length
    return out, at


q = lambda *beats: [round(b * T) for b in beats]
SONGS = [
    dict(id='alemanda', title='Alemanda da Partita BWV 1013', by='Bach', source='ly/sax.ly', shift=-3, key=3, minor=True, meter='4/4', bpm=66),
    dict(id='paganini', title='Capricho nº 24 (tema e variações)', by='Paganini', source='mid/pag.mid', track=1, spans=[q(0, 32), q(32, 64), q(64, 96), q(128, 160), q(287, 319)], staccato=True, shift=2, key=2, minor=True, meter='2/4', bpm=88),
    dict(id='preludio-mi', title='Prelúdio da Partita nº 3', by='Bach', source='mid/prel.mid', track=1, shift=3, key=1, meter='3/4', bpm=104),
    dict(id='presto', title='Presto da Sonata nº 1', by='Bach', source='mid/bwv-1001_4.mid', track=1, shift=4, key=2, minor=True, meter='3/8', bpm=108),
    dict(id='inverno', title='Inverno, 1º movimento', by='Vivaldi', source='mid/inverno/winter-score.mid', track=1, shift=-1, key=1, minor=True, meter='4/4', bpm=66, back=[2, 3, 4, 5], name='Orquestra, no piano', merge=True),
    dict(id='verao', title='Verão, tempestade', by='Vivaldi', source='mid/verao/summer-score-2.mid', track=1, shift=4, key=2, minor=True, meter='3/4', bpm=126, back=[2, 3, 4, 5], name='Orquestra, no piano', merge=True),
    dict(id='maple', title='Maple Leaf Rag', by='Scott Joplin', source='mid/maple.mid', track=1, spans=[q(32.5, 64.5), q(96.5, 160.5), q(192.5, 224.5), q(256.5, 288.5)], shift=-3, key=-1, keys={48: -2, 64: -1}, meter='2/4', bpm=84, back=[2], name='Mão esquerda do piano'),
    dict(id='minuto', title='Valsa do minuto', by='Chopin', source='mid/valsa.mid', track=1, retime=[(408, 417, [c + d for c in (408, 411, 414) for d in (0, 0.5, 1, 1.5, 2, 2.25, 2.5, 2.75)])], shift=-1, key=0, meter='3/4', bpm=200, back=[2], name='Mão esquerda do piano'),
    dict(id='tico', title='Tico-tico no fubá', by='Zequinha de Abreu', credit='Flutetunes', source='busca/tico.mid', track=1, spans=[q(1.25, 162)], pickup=18, staccato=True, shift=-7, key=-1, minor=True, keys={49: (2, False), 65: (-1, True)}, meter='2/4', bpm=100),
    dict(id='czardas', title='Czardas', by='Monti', credit='Flutetunes', source='busca/monti-geral.mid', track=1, staccato=True, shift=-3, key=2, minor=True, meter='2/4', bpm=144, tempos=True, retime=[(b + 0.2, b + 1, [b + k / 8 for k in range(1, 8)]) for b in (62, 94)],
         meters={4: '4/4', 29: '2/4'}, keys={93: (5, False), 125: (2, True), 139: (5, False)}, back=[2, 3], name='Piano',
         marks={0: 'Largo', 29: 'Allegro vivo', 93: 'Molto meno', 109: 'Meno, quasi lento', 125: 'Allegro vivace', 139: 'Allegretto', 165: 'Molto più vivo'}),
]


def size(meter):
    top, bottom = map(int, meter.split('/'))
    return T * 4 * top // bottom


def build(song):
    bar = size(song['meter'])
    tempos = []
    if song['source'].endswith('.ly'):
        notes, total = lilypond(HERE / song['source'])
        spans = [(0, total)]
    else:
        tracks, tempos = midi(HERE / song['source'])
        spans = song.get('spans') or [(0, None)]
        last = max(a + b for t in tracks for a, b, _ in t)
        spans = [(a, b if b is not None else -(-round(last) // bar) * bar) for a, b in spans]
        notes, base = [], 0
        for a, b in spans:
            notes += [[at + base, length, pitch] for at, length, pitch in melody(retime(tracks[song['track']], song.get('retime', [])), a, b, song.get('staccato', False))]
            base += b - a
        total = base
    moved = fit(notes, song['shift'])
    # tamanho e começo de cada compasso
    meters, pickup = song.get('meters', {}), song.get('pickup', 0)
    sizes, starts, now = [], [], bar
    while sum(sizes) < total:
        now = size(meters[len(sizes)]) if len(sizes) in meters else now
        starts.append(sum(sizes))
        sizes.append(pickup if pickup and not sizes else now)
    # cada trecho com a sua armadura; 'm' depois dela: tom menor
    keys = {0: (song['key'], song.get('minor', False)), **{k: v if isinstance(v, tuple) else (v, song.get('minor', False)) for k, v in song.get('keys', {}).items()}}
    names = []
    for k, (number, (key, minor)) in enumerate(keys.items()):
        until = starts[list(keys)[k + 1]] if k + 1 < len(keys) else total + 1
        names += spell([n[2] for n in notes if starts[number] <= n[0] < until], key, minor)
    out = {k: song[k] for k in ('id', 'title', 'by', 'meter', 'bpm', 'key')}
    out['from'] = song.get('credit', 'Mutopia Project')
    out['score'] = write(notes, names, sizes, pickup, total)
    changes = {number: {'key': keys[number][0]} for number in list(keys)[1:]}
    for number, meter in meters.items():
        changes.setdefault(number, {})['meter'] = meter
    if pickup:
        out['pickup'] = pickup / T
    if changes:
        out['changes'] = changes
    if song.get('marks'):
        out['marks'] = song['marks']
    if song.get('tempos'):                            # [tempo da música, semínimas por minuto]
        out['tempos'] = [[round(at / T, 3), round(bpm)] for at, bpm in tempos if at < total]
    if song.get('back'):
        out['backing'] = dict(name=song['name'], notes=backing([tracks[k] for k in song['back']], spans, song['shift'] + 3, song.get('merge')))
    print(f"{song['id']:12} {len(notes)} notas, {len(sizes)} compassos, {moved} mudaram de oitava, faixa {min(n[2] for n in notes)}-{max(n[2] for n in notes)}", file=sys.stderr)
    return out


if __name__ == '__main__':
    songs = [build(s) for s in SONGS]
    text = ('// Gerado por tools/build_songs.py: não edite à mão.\n'
            '// Obras em domínio público, adaptadas das edições do Mutopia Project (mutopiaproject.org).\n'
            '// CC BY-SA 4.0: Prelúdio e Presto (Hajo Dezelski), Capricho nº 24 (Samuel Rummel),\n'
            '// Inverno e Verão (anônimo). CC0: Alemanda (Jacob Shapiro), Maple Leaf Rag (Chris Sawer),\n'
            '// Valsa do minuto (Magnus Lewis-Smith). Este arquivo segue a CC BY-SA 4.0.\n'
            '// Tico-tico no fubá e Czardas: das edições gratuitas do Flutetunes (flutetunes.com).\n'
            f'export const HARD_SONGS = {json.dumps(songs, ensure_ascii=False, indent=1)};\n')
    Path(sys.argv[2]).write_text(text, encoding='utf-8', newline='\n')
    print(len(text), 'bytes', file=sys.stderr)
