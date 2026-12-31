"""De um arquivo de Guitar Pro para as partes do site. Cada música tem um compor.py pequeno que chama fazer().
Precisa de: pip install PyGuitarPro (ou --leitor <pasta com ele>). Só para estudo: nada daqui vai para o site público."""
import copy, json, re, subprocess, sys
from collections import Counter
from pathlib import Path
HOME = Path(__file__).resolve().parent; SITE = HOME.parent / 'sax-trainer'
if '--leitor' in sys.argv: sys.path.insert(0, sys.argv[sys.argv.index('--leitor') + 1])
sys.stdout.reconfigure(encoding='utf-8')
import guitarpro as gp
SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']; FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
LETTER = {1: 'w', 2: 'h', 4: 'q', 8: 'e', 16: 's', 32: 't', 64: 'x'}
DRUM = {35: 'b', 36: 'b', 38: 'c', 40: 'c', 37: 'c', 39: 'c', 42: 'h', 44: 'f', 46: 'a', 49: 'p', 57: 'l', 52: 'y', 55: 's', 51: 'd', 59: 'd', 53: 'k', 56: 'k', 41: 'v', 43: 'g', 45: 'e', 47: 'm', 48: 't', 50: 'j'}
SLIDES = {'shiftSlideTo': 'gl', 'legatoSlideTo': 'gl', 'intoFromBelow': 'gi', 'intoFromAbove': 'ga', 'outDownwards': 'go'}
BANK = {'guitarra-metal': 'guitarra-pura', 'guitarra-limpa': 'guitarra-pura'}
sounds = json.loads((SITE / 'assets/som/banda/notas.json').read_text(encoding='utf-8'))['notas']

def ler(path):
    for code in ('cp1252', 'cp1251', 'latin-1'):
        try: return gp.parse(str(path), encoding=code)
        except UnicodeDecodeError: pass
def named(m, flats=True): return f'{(FLAT if flats else SHARP)[m % 12]}{m // 12 - 1}'
def figure(d): return LETTER[d.value] + ('.' if d.isDotted else '') + {(1, 1): '', (3, 2): '3', (6, 4): '3', (12, 8): '3', (5, 4): '5'}[(d.tuplet.enters, d.tuplet.times)]
def full(ticks, r='r'):
    out = []
    for size, f in ((3840, 'w'), (2880, 'h.'), (1920, 'h'), (1440, 'q.'), (960, 'q'), (720, 'e.'), (480, 'e'), (240, 's'), (120, 't')):
        while ticks >= size: out.append(r + f); ticks -= size
    return ' '.join(out)
def manner(b):
    fx = set()
    for n in b.notes:
        e = n.effect
        if n.type.name == 'dead': fx.add('dn')
        if n.type.name == 'tie': continue
        fx |= {k for k, on in (('lr', e.letRing), ('pm', e.palmMute), ('vb', e.vibrato)) if on} | {SLIDES[s.name] for s in e.slides if s.name in SLIDES}
        if e.isBend and e.bend.points:
            ps = [p.value for p in e.bend.points]; top = max(ps)
            if top: fx.add(('n' if sum(1 for i, v in enumerate(ps) if v == top and (i == 0 or ps[i - 1] != top)) > 2 else ('q' if ps[0] == top else 'r') if ps[-1] < top else 'p' if ps[0] == top else 'b') + str(top))
    return sorted(fx)

def tocada(track, heads, move=0, low=0, high=127):
    """Guitarra, baixo, piano: acordes, técnicas e quantas vozes houver. As notas fora do alcance do som mudam de oitava."""
    move += track.offset or 0; layers = []
    def pitch(n):
        p = n.realValue + move
        while p < low: p += 12
        while p > high: p -= 12
        return p
    for k in range(max(len(m.voices) for m in track.measures)):
        flat = [(m, b) for m in track.measures if k < len(m.voices) for b in m.voices[k].beats]; out, last, ring = {}, [], set()
        for i, (m, b) in enumerate(flat):
            row = out.setdefault(m.header.number, [])
            if not b.notes: row.append('r' + figure(b.duration)); last, ring = [], set(); continue
            tied = {pitch(n) for n in b.notes if n.type.name == 'tie'}; struck = {pitch(n) for n in b.notes if n.type.name != 'tie'}
            notes = sorted(struck | (tied & set(last)) - ring) or last or sorted(tied); last, ring = notes, set()
            after = flat[i + 1][1].notes if i + 1 < len(flat) else []
            held = {pitch(n) for n in after if n.type.name == 'tie'}; again = {pitch(n) for n in after} - held
            tie = '~' if held & set(notes) or (held and not again) else ''; fx = manner(b)
            if tie and again & set(notes): tie, ring, fx = '', held, sorted({*fx, 'lr'})
            row.append('+'.join(map(named, notes)) + figure(b.duration) + tie + (':' + ','.join(fx) if fx else ''))
        layers.append(out)
    def bar(h):
        rows = [' '.join(o[h.number]) for o in layers if any(not t.startswith('r') for t in o.get(h.number, []))]
        return ' & '.join(rows) or full(h.length)
    return [bar(h) for h in heads]

def bateria(track, heads, bank):
    have = {k[0] for k in sounds[bank]}; have |= {'d'} if 'r' in have else set(); lost, out = Counter(), []
    have |= set('flysxkjemva')         # o que o kit não tem gravado, o site toca com a peça parecida (STAND_IN em band.js)
    swap = {}
    for m in track.measures:
        rows = []
        for v in m.voices:
            if not any(b.notes for b in v.beats): continue
            layer = {'>': [], '': [], '<': []}
            for b in v.beats:
                hits = {'>': set(), '': set(), '<': set()}
                for n in b.notes:
                    if n.type.name == 'tie': continue
                    p = DRUM.get(n.value)
                    if p is None: lost[n.value] += 1; continue
                    p = p if p in have else swap.get(p, p); e = n.effect
                    hits['>' if e.accentuatedNote or e.heavyAccentuatedNote or n.velocity > 111 else '<' if e.ghostNote or n.velocity < 64 or n.value == 44 else ''].add(p)
                f = figure(b.duration)
                for force, names in hits.items(): layer[force].append(force + '+'.join(sorted(names)) + f if names else 'r' + f)
            rows += [' '.join(t) for t in layer.values() if any(not x.startswith('r') for x in t)]
        out.append(' & '.join(rows) or full(m.header.length))
    if lost: print('  peças de bateria sem som aqui:', dict(lost))
    return out

def linha(track, heads, move=0, pick=max):
    """Uma melodia para ler no alto: a nota de cima (pick=min: a de baixo), uma oitava só. Devolve compassos e notas [compasso, tempo, duração, altura]."""
    bars, notes, prev = {}, [], None; flat = [(m, b) for m in track.measures for b in m.voices[0].beats]
    for i, (m, b) in enumerate(flat):
        row = bars.setdefault(m.header.number, []); f = figure(b.duration)
        if not b.notes: row.append((None, f, '')); prev = None; continue
        top = pick(b.notes, key=lambda n: n.realValue); p = prev if top.type.name == 'tie' and prev else top.realValue + (track.offset or 0) + move + 9
        after = flat[i + 1][1].notes if i + 1 < len(flat) else []
        tie = '~' if after and pick(after, key=lambda n: n.realValue).type.name == 'tie' else ''
        row.append((p, f, tie)); at = (b.start - m.start) / 960
        if top.type.name == 'tie' and prev and notes: notes[-1][2] += b.duration.time / 960
        else: notes.append([m.header.number, at, b.duration.time / 960, p])
        prev = p
    for h in heads:                      # compasso sem nada escrito é pausa
        if not bars.get(h.number): bars[h.number] = [(None, f, '') for f in full(h.length, '').split()]
    return dict(sorted(bars.items())), notes
def montar(events, heads):
    """De [início, duração, altura escrita] em semínimas desde o começo para compassos e notas, com ligaduras."""
    starts, at = {}, 0
    for h in heads: starts[h.number] = at; at += h.length / 960
    bars, notes = {h.number: [] for h in heads}, []
    def put(h, a, z, p, more):           # um pedaço dentro do compasso, partido no meio dele quando começa fora do tempo
        size = h.length / 960; half = size / 2; cuts = [a, z]
        if a < half < z and not (a == 0 or (a % 1 == 0 and z % 1 == 0 and z - a <= 2 and p is not None)): cuts = [a, half, z]
        for i in range(len(cuts) - 1):
            x, y = cuts[i], cuts[i + 1]
            if x % 1 and y - x > 1 - x % 1 and not (y - x in (1, 1.5) and x % 1 == .5): cuts[i + 1:i + 1] = [x + 1 - x % 1]
        for x, y in zip(cuts, cuts[1:]):
            figs = full(round((y - x) * 960), '').split()
            for j, f in enumerate(figs): bars[h.number].append((p, f, '~' if p is not None and (more or y < z or j < len(figs) - 1) else ''))
    events = sorted(events); events = [[a, min(d, (events[i + 1][0] if i + 1 < len(events) else at) - a), p] for i, (a, d, p) in enumerate(events)]
    line, now = [], 0
    for a, d, p in events:
        if a > now: line.append((now, a, None))
        line.append((a, a + d, p)); now = a + d
    if now < at: line.append((now, at, None))
    for a, z, p in line:
        first = True
        for h in heads:
            x, y = max(a, starts[h.number]), min(z, starts[h.number] + h.length / 960)
            if y <= x: continue
            put(h, x - starts[h.number], y - starts[h.number], p, y < z)
            if p is not None and first: notes.append([h.number, x - starts[h.number], z - a, p]); first = False
    return bars, notes
def eventos(texts, heads):
    """De {compasso: 'F#5q rq …'} para [início, duração, altura], juntando as ligaduras."""
    starts, at = {}, 0; size = {'w': 4, 'h': 2, 'q': 1, 'e': .5, 's': .25, 't': .125}; out, tied = [], False
    for h in heads: starts[h.number] = at; at += h.length / 960
    for n, text in texts.items():
        now = starts[n]
        for tok in text.split():
            m = re.fullmatch(r'(r|[A-G][#b]?\d)([whqest])(\.?)(3?)(~?)(?::\S+)?', tok); d = size[m[2]] * (1.5 if m[3] else 1) * (2 / 3 if m[4] else 1)
            if m[1] != 'r':
                p = (int(m[1][-1]) + 1) * 12 + {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}[m[1][0]] + m[1].count('#') - m[1].count('b')
                if tied: out[-1][1] += d
                else: out.append([now, d, p])
            tied = bool(m[5]); now += d
    return out
def oitava(bars, notes, spans, by=12):
    """Sobe uma oitava (by=-12 desce) nos trechos (de, até), em compassos; 47.5 é o meio do compasso 47."""
    inside = lambda n, at: any(a <= n + at / 4 < (z if z % 1 else z + 1) for a, z in spans); size = {'w': 4, 'h': 2, 'q': 1, 'e': .5, 's': .25, 't': .125, 'x': .0625}
    out = {}
    for n, row in bars.items():
        at, out[n] = 0, []
        for p, f, t in row: out[n].append((p + by if p is not None and inside(n, at) else p, f, t)); at += size[f[0]] * (1.5 if '.' in f else 1) * (2 / 3 if '3' in f else .8 if '5' in f else 1)
    return out, [[n, a, d, p + by if inside(n, a) else p] for n, a, d, p in notes]
def soltar(texts):
    """Tira a ligadura do fim de um compasso quando o seguinte não continua a mesma nota (borda de solo ou de trecho refeito)."""
    first = [re.match(r'[A-G][#b]?\d', t) for t in texts] + [None]
    for i, t in enumerate(texts):
        m = re.search(r'([A-G][#b]?\d)[a-z]\.?3?(~)(:\S+)?$', t)
        if m and not (first[i + 1] and first[i + 1][0] == m[1]): texts[i] = t[:m.start(2)] + (m[3] or '')
    return texts
def escrever(bars, heads, flats):
    return [' '.join(('r' if p is None else named(p, flats)) + f + t for p, f, t in bars[h.number]) if any(p for p, *_ in bars.get(h.number, [])) else full(h.length) for h in heads]
def facil(notes, heads, flats):
    """Tira floreios: ataques só nas colcheias, notas repetidas curtas viram uma, tercina vira colcheia."""
    start, at = {}, 0
    for h in heads: start[h.number] = at; at += h.length / 960
    row = []
    for bar, t, d, p in notes:
        a = round((start[bar] + t) * 2) / 2; end = start[bar] + t + d
        if row and row[-1][0] == a:
            if d > row[-1][1] - row[-1][0]: row[-1] = [a, end, p]
            else: row[-1][1] = max(row[-1][1], end)
        elif row and row[-1][2] == p and a - row[-1][1] < .3 and a - row[-1][0] < 1 and a % 1: row[-1][1] = end
        else: row.append([a, end, p])
    cells = [None] * int(at * 2); first = set()
    for i, (a, e, p) in enumerate(row):
        limit = row[i + 1][0] if i + 1 < len(row) else at; stop = max(a + .5, min(limit, round(e * 2) / 2))
        if limit - stop <= .5: stop = min(limit, stop + .5) if limit - stop > 0 and limit < at else stop
        first.add(int(a * 2))
        for c in range(int(a * 2), min(len(cells), int(stop * 2))): cells[c] = p
    out = []
    for h in heads:
        a, size = int(start[h.number] * 2), h.length // 480; text, c = [], 0
        while c < size:
            p = cells[a + c]; n = 1
            while c + n < size and cells[a + c + n] == p and (a + c + n) not in first: n += 1
            follows = a + c + n < len(cells) and p is not None and cells[a + c + n] == p and (a + c + n) not in first
            figs = full(n * 480, '').split(); text += [('r' if p is None else named(p, flats)) + f + ('~' if p is not None and (j < len(figs) - 1 or follows) else '') for j, f in enumerate(figs)]; c += n
        out.append(' '.join(text))
    return out

# ---- transcrições com defeito, vozes espalhadas por várias faixas e respostas do nível Difícil ----
def pausas(ticks):
    """As figuras de pausa que somam tantos ticks, como durações do Guitar Pro."""
    out = []
    for size, value, dot in ((3840, 1, 0), (2880, 2, 1), (1920, 2, 0), (1440, 4, 1), (960, 4, 0), (720, 8, 1), (480, 8, 0), (240, 16, 0), (120, 32, 0)):
        while ticks >= size: out.append(gp.Duration(value=value, isDotted=bool(dot))); ticks -= size
    return out
def fechar(s):
    """Compassos que não fecham a conta: sobra sai do fim, falta vira pausa."""
    fixed = 0
    for t in s.tracks:
        for m in t.measures:
            for v in m.voices:
                if not any(b.notes for b in v.beats): v.beats = []; continue
                size, at, keep = m.header.length, 0, []
                for b in v.beats:
                    if at + b.duration.time > size:
                        left = pausas(size - at); fixed += 1
                        if b.notes and left: b.duration = left[0]; at += left[0].time; keep.append(b)
                        break
                    keep.append(b); at += b.duration.time
                for d in pausas(size - at): keep.append(gp.Beat(v, duration=d, status=gp.BeatStatus.rest)); fixed += 1
                at = m.header.start
                for b in keep: b.start = at; at += b.duration.time
                v.beats = keep
    return fixed
def desdobrar(s):
    """Escreve os ritornelos por extenso (sem casas 1 e 2)."""
    order, opened = [], 0
    for i, h in enumerate(s.measureHeaders):
        if h.isRepeatOpen: opened = i
        order.append(i)
        if h.repeatClose > 0:
            for _ in range(h.repeatClose): order += range(opened, i + 1)
    at, heads = 960, []
    for n, i in enumerate(order, 1): h = copy.copy(s.measureHeaders[i]); h.number, h.start, h.isRepeatOpen, h.repeatClose = n, at, False, -1; at += h.length; heads.append(h)
    for t in s.tracks:
        rows = []
        for h, i in zip(heads, order):
            old = t.measures[i]; m = copy.copy(old); m.header, m.voices = h, []
            for v in old.voices:
                v = copy.copy(v); v.beats = [copy.copy(b) for b in v.beats]; m.voices.append(v)
                for b in v.beats: b.start += h.start - s.measureHeaders[i].start
            rows.append(m)
        t.measures = rows
    s.measureHeaders = heads
def nova(ns, key): return min([n for n in ns if n.type.name != 'tie'] or ns, key=key)   # a voz que ataca por cima de outra que segura
def caber(bars, heads, low=58, high=90):
    """Segunda voz: cada frase que passa do alcance do alto muda de oitava inteira."""
    run, bars = [], dict(bars)
    for n in [h.number for h in heads] + [None]:
        if n is not None and any(p for p, *_ in bars.get(n, [])): run.append(n); continue
        ps = [p for k in run for p, *_ in bars[k] if p]; by = 12 if ps and min(ps) < low else -12 if ps and max(ps) > high else 0
        for k in run: bars[k] = [(p + by if p else p, f, t) for p, f, t in bars[k]]
        run = []
    return bars
def grave(tracks, heads, plano, low=26):
    """Baixo feito aqui: a fundamental de cada meio compasso, tirada da nota mais grave das faixas. plano = [(de, até, desenho)], desenho em figuras de meio compasso ('h', 'q. e')."""
    out, last = [], None
    for h in heads:
        shape = next((d for a, z, d in plano if a <= h.number <= z), None); half = h.length // 2; row = []
        for k in (0, 1):
            ps = [n.realValue + (t.offset or 0) for t in tracks for v in t.measures[h.number - 1].voices for b in v.beats if half * k <= b.start - h.start < half * (k + 1) for n in b.notes]
            last = min(ps) if ps else last
            if not shape or last is None: row.append(full(half)); continue
            row += [named(low + (last - low) % 12) + f if not f.startswith('r') else f for f in shape.split()]
        out.append(full(h.length) if all(x.startswith('r') for x in row) else ' '.join(row))
    return out
def presa(ns, key):                      # a nota que continua do acorde anterior é a melodia; o coro entra por cima dela
    held = [n for n in ns if n.type.name == 'tie']; return min(held or ns, key=key)
def cantar(s, heads, plano, move=0):
    """A voz passada de um cantor a outro: plano = [(de, até, faixa, max|min|presa)], o último que tiver nota vale."""
    bars, notes, cache = {h.number: [] for h in heads}, [], {}
    for a, z, track, pick in plano:
        if (track, pick) not in cache: cache[track, pick] = linha(s.tracks[track - 1], heads, move, pick)
        line, ns = cache[track, pick]
        for n in range(a, z + 1):
            if any(p is not None for p, *_ in line.get(n, [])): bars[n] = line[n]; notes = [x for x in notes if x[0] != n] + [x for x in ns if x[0] == n]
    return emendar(bars, heads), sorted(notes)
def emendar(bars, heads):
    """Tira ligaduras que não chegam na mesma nota (troca de cantor, de faixa ou de oitava)."""
    flat = [(h.number, i) for h in heads for i in range(len(bars[h.number]))]; bars = {n: list(r) for n, r in bars.items()}
    for (n, i), (m, j) in zip(flat, flat[1:] + [(None, None)]):
        p, f, t = bars[n][i]
        if t and (m is None or bars[m][j][0] != p): bars[n][i] = (p, f, '')
    return bars
FIG = {'w': 4, 'h': 2, 'q': 1, 'e': .5, 's': .25, 't': .125, 'x': .0625}
def tempo(f): return FIG[f[0]] * (1.5 if '.' in f else 1) * (2 / 3 if '3' in f else .8 if '5' in f else 1)
def trocar(bars, notes, texts):
    """Compassos escritos à mão, na altura do alto: {27: 'rq re B4e'}."""
    for n, text in texts.items():
        row, at, new = [], 0, []
        for tok in text.split():
            m = re.fullmatch(r'(r|[A-G][#b]?\d)([whqest]\.?3?)(~?)', tok); p = None
            if m[1] != 'r': p = (int(m[1][-1]) + 1) * 12 + {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}[m[1][0]] + m[1].count('#') - m[1][1:].count('b'); new.append([n, at, tempo(m[2]), p])
            row.append((p, m[2], m[3])); at += tempo(m[2])
        bars[n] = row; notes[:] = sorted([x for x in notes if x[0] != n] + new)
    return bars, notes
def repetir(bars, notes, a, z, para):
    """Os compassos a..z cantados outra vez a partir de para."""
    for n in range(a, z + 1): bars[para + n - a] = bars[n]; notes[:] = sorted([x for x in notes if x[0] != para + n - a] + [[para + n - a, *x[1:]] for x in notes if x[0] == n])
def responder(bars, answers, heads, key, tons=None):
    """Onde a voz segura ou descansa, uma resposta curta e ligada: {44: '2 e 1 2 3 2'} = no tempo 2, em colcheias, passos na escala
    pentatônica do tom a partir da última nota cantada (0 é ela mesma). Um 'h' ou 'q' no fim segura a última nota."""
    last = None
    size = {h.number: h.length / 960 for h in heads}; before = {}
    for h in heads:
        before[h.number] = last
        for p, *_ in bars[h.number]: last = p if p is not None else last
    for n, text in answers.items():
        tone = [v for k, v in sorted({1: key, **(tons or {})}.items()) if k <= n][-1]; steps = [p for p in range(58, 91) if p % 12 in {(7 * tone + k) % 12 for k in (0, 2, 4, 7, 9)}]
        start, fig, *walk = text.split(); start = float(start); tail = walk.pop() if walk[-1] in ('q', 'h', 'q.', 'e') else None
        row, at, anchor = [], 0, before[n]
        for p, f, t in bars[n]:
            d = tempo(f)
            if at >= start - 1e-6: break
            anchor = p if p is not None else anchor
            if at + d > start + 1e-6: row += [(p, g, '') for g in full(round((start - at) * 960), '').split()[:1]]; at = start; break
            row.append((p, f, t)); at += d
        if at < start: row += [(None, g, '') for g in full(round((start - at) * 960), '').split()]
        if row and row[-1][2]: row[-1] = (*row[-1][:2], '')
        here = min(range(len(steps)), key=lambda i: abs(steps[i] - anchor)); tune = [steps[max(0, min(len(steps) - 1, here + int(w)))] for w in walk]; at = start
        for i, p in enumerate(tune):
            f = tail if tail and i == len(tune) - 1 else fig; mark = ':sl' if i == 0 else ':el' if i == len(tune) - 1 else ''; row.append((p, f, mark)); at += tempo(f)
        assert at <= size[n] + 1e-6, (n, text, 'passa do compasso'); row += [(None, g, '') for g in full(round((size[n] - at) * 960), '').split()]
        bars[n] = row
def lisas(row):
    """Figuras que a parte do sax não tem: cinco no tempo de quatro perde a nota repetida (ou a quarta); semifusa com fusa pontuada vira duas fusas."""
    out, i = [], 0
    while i < len(row):
        five = row[i:i + 5]; pair = [f for _, f, _ in row[i:i + 2]]
        if len(five) == 5 and all(f == five[0][1] and f.endswith('5') for _, f, _ in five):
            drop = next((k for k in range(1, 5) if five[k][0] == five[k - 1][0]), 3); out += [(p, f[:-1], t) for k, (p, f, t) in enumerate(five) if k != drop]; i += 5
        elif sorted(pair) == ['t.', 'x']: out += [(p, 't', t) for p, _, t in row[i:i + 2]]; i += 2
        else: out.append(row[i]); i += 1
    return out
LEGIVEL = re.compile(r'(r|[A-G][#b]?\d)([whqest])(\.?)(3?)(~?)(:[a-z]{2}(,[a-z]{2})*)?')
def vazios(bars, heads, least=1.5):
    """Lugares em que a voz segura ou descansa, para escolher as respostas."""
    out, last = [], None
    for h in heads:
        at = 0
        for p, f, t in bars[h.number]: d = tempo(f); out += [(h.number, at, d, named(p) if p else 'r')] if d >= least and last is not None else []; at += d; last = p if p is not None else last
    return out

JS = """import { ensemble, arrange, pulse } from '%s'; import { noteFor } from '%s'; import fs from 'node:fs'; const out = {};
for (const f of process.argv.slice(1)) { const d = JSON.parse(fs.readFileSync(f, 'utf8')); if (/niveis-/.test(f)) continue; try { out[f] = ensemble(d, 0).map((n) => [n.start, n.hit ?? n.midi]); } catch (e) { out[f] = String(e); } }
console.log(JSON.stringify(out));""" % ((SITE / 'src/music/arrangement.ts').as_uri(), (SITE / 'src/music/practice.ts').as_uri())
def conferir(folder, song, used):
    files = {str(folder / f'{k}.json'): (t, move, keep) for k, (t, move, keep) in used.items()}
    got = json.loads(subprocess.run(['node', '--input-type=module', '-e', JS, *files], capture_output=True, text=True, encoding='utf-8', check=True).stdout); worst = []
    for f, (t, move, keep) in files.items():
        if isinstance(got[f], str): print('  ', Path(f).stem, got[f]); worst.append(f); continue
        want, at = set(), 0
        for m in t.measures:
            for v in m.voices:
                for b in v.beats:
                    for n in b.notes:
                        if not keep(m.header.number) or n.type.name == 'tie' or (t.isPercussionTrack and n.value not in DRUM): continue
                        want.add((round((at + (b.start - m.start) / 960) * 96), 'x' if t.isPercussionTrack else (n.realValue + move + (t.offset or 0)) % 12))
            at += m.header.length / 960
        have = {(round(a * 96), 'x' if t.isPercussionTrack else p % 12) for a, p in got[f]}; lack, extra = want - have, have - want
        if lack or extra: worst.append(f); print(f'   {Path(f).stem}: escritas {len(want)}, faltam {len(lack)}, sobram {len(extra)}', sorted(lack)[:4], sorted(extra)[:4])
    print('  banda igual à transcrição, nota por nota' if not worst else f'  {len(worst)} parte(s) com diferença')

def fazer(folder, arquivo, id, title, by, bpm, tempos, key, marks, forces, parts, vocal, extra=None, move=0, acima=(), dificil=None, kit='bateria-rock', minor=True, flats=None, fim=None, preparo=None, tons=None):
    """parts: [(id, nome, grupo, som, pan, faixa)]; a faixa pode ser (número, [(de, até), …]), só esses compassos, com um terceiro item em semitons para mudar de oitava; vocal: faixa da voz; extra(bars, notes, s, heads) devolve mais níveis;
    fim: último compasso que vale; preparo(s): mexe na transcrição antes de tudo; tons: {compasso: armadura} onde o tom muda;
    faixa também pode ser uma lista de textos, um por compasso (parte feita aqui), e a parte pode ter um sétimo item com mais campos para a lista.json;
    o quarto item de dificil são as respostas: {compasso: 'tempo figura passos'} (ver responder)."""
    s = ler(folder / arquivo)
    if preparo: preparo(s)
    if fim:
        s.measureHeaders = s.measureHeaders[:fim]
        for t in s.tracks: t.measures = t.measures[:fim]
    heads = s.measureHeaders; out = folder / 'partes'; out.mkdir(exist_ok=True); flats = key < 0 if flats is None else flats
    meters, last = {}, None
    for h in heads:
        sig = f'{h.timeSignature.numerator}/{h.timeSignature.denominator.value}'
        if sig != last: meters[h.number] = sig; last = sig
    at, begin = 0, {}
    for h in heads: begin[h.number] = at; at += h.length / 960
    base = {'meter': meters[1], 'bpm': bpm, 'mode': 'menor' if minor else 'maior', 'keys': {1: key, **(tons or {})}, 'meters': meters, **({'tempos': [[begin[c], v] for c, v in tempos.items()]} if tempos else {})}
    if key >= 6:                         # com 6 sustenidos o Fá é Mi sustenido
        spell = lambda text: re.sub(r'F(?=\d)', 'E#', text)
    else: spell = lambda text: text
    save = lambda k, d: (out / f'{k}.json').write_text(json.dumps(d, ensure_ascii=False, indent=1), encoding='utf-8')
    band, used = [], {}
    for k, label, group, sound, pan, track, *more in parts:
        if isinstance(track, list): save(k, {**base, 'measures': track}); band.append({'id': k, 'name': label, 'group': group, 'sound': sound, 'shift': 0, 'band': True, **({'pan': pan} if pan else {}), **(more[0] if more else {})}); continue
        bank = BANK.get(sound, sound); track, only, up = (*track, 0)[:3] if isinstance(track, tuple) else (track, None, 0); t = s.tracks[track - 1]; keep = lambda n, only=only: only is None or any(a <= n <= z for a, z in only)
        if t.isPercussionTrack: rows = bateria(t, heads, sound); used[k] = (t, 0, keep)
        else:
            keys = [int(re.sub(r'\D', '', n)) for n in sounds[bank]]; reach = 7 if sound == 'baixo' else 3
            rows = tocada(t, heads, move + up, min(keys) - 4 if sound != 'baixo' else min(keys) - 4, max(keys) + reach); used[k] = (t, move, keep)
        rows = [x if keep(h.number) else full(h.length) for x, h in zip(rows, heads)]
        save(k, {**base, 'measures': rows}); band.append({'id': k, 'name': label, 'group': group, 'sound': sound, 'shift': 0, 'band': True, **({'pan': pan} if pan else {}), **(more[0] if more else {})})
    bars, notes = vocal(s, heads) if callable(vocal) else linha(s.tracks[vocal - 1], heads, move)
    bars, notes = oitava(bars, notes, acima); read = {**base, 'marks': marks, 'dynamics': forces}
    save('facil', {**read, 'measures': [*map(spell, facil(notes, heads, flats))]}); save('media', {**read, 'measures': [*map(spell, escrever(bars, heads, flats))]})
    if dificil:
        up, solos, hand, *answers = dificil; hard, _ = oitava(bars, notes, up)
        for a, z, track, *down in solos:   # onde a voz descansa, o sax faz o solo da guitarra; o quarto número é a mudança de oitava
            if down == ['auto']:         # a oitava que faz o trecho inteiro caber no alto
                ps = [n[3] for n in linha(s.tracks[track - 1], heads, move)[1] if a <= n[0] <= z]; down = [min((k for k in (0, -12, -24, 12) if max(ps) + k <= 90), key=lambda k: (sum(p + k < 58 for p in ps), abs(k)))]
            line, _ = linha(s.tracks[track - 1], heads, move + sum(down))
            for n in range(a, z + 1):
                if n in line: hard[n] = [(None if p is None else p - 12 * max(0, -(-(p - 90) // 12)) + 12 * max(0, -(-(58 - p) // 12)), f, tie) for p, f, tie in line[n]]
        if answers: responder(hard, answers[0], heads, key, tons)
        hard = {n: lisas(row) for n, row in hard.items()}; texts = escrever(hard, heads, flats); texts = [hand.get(i + 1, spell(x)) for i, x in enumerate(texts)]
        save('dificil', {**read, 'measures': soltar(texts)})
    sax = {'group': 'Solo', 'sound': 'sax', 'shift': -9}
    rows = [{'id': 'facil', 'name': 'Fácil', **sax, 'level': True}, {'id': 'media', 'name': 'Melodia da voz', **sax, 'level': True, 'first': True}] + ([{'id': 'dificil', 'name': 'Difícil', **sax, 'level': True}] if dificil else [])
    for k, label, measures, level in (extra(bars, notes, s, heads, flats) if extra else []):
        save(k, {**read, 'measures': measures}); rows.append({'id': k, 'name': label, **sax, **({'level': True} if level else {})})
    for r in rows:                       # o site não abre a música se o sax tiver uma figura que ele não conhece
        for i, b in enumerate(json.loads((HOME / folder.name / 'partes' / f"{r['id']}.json").read_text(encoding='utf-8'))['measures'], 1): assert all(LEGIVEL.fullmatch(x) for x in b.split()), (r['id'], i, b)
    everyone = [p['id'] for p in band]; mixes = [{'name': 'Banda toda', 'voices': everyone}, {'name': 'Só a bateria', 'voices': ['bateria']}, {'name': 'Bateria e baixo', 'voices': ['bateria', 'baixo']}, {'name': 'Sem bateria', 'voices': [i for i in everyone if i != 'bateria']}]
    entry = {'id': id, 'title': title, 'by': by, 'parts': [{**p, 'notes': f"{folder.name}/partes/{p['id']}.json"} for p in rows + band], 'mixes': mixes}
    book = json.loads((HOME / 'lista.json').read_text(encoding='utf-8')); book = [entry if x['id'] == id else x for x in book] if any(x['id'] == id for x in book) else book + [entry]
    (HOME / 'lista.json').write_text(json.dumps(book, ensure_ascii=False, indent=1), encoding='utf-8')
    ps = [n[3] for n in notes]; print(f'{title}: {len(heads)} compassos, voz {len(notes)} notas, escrita de {min(ps)} a {max(ps)} (limite 58 a 90)'); conferir(out, s, used)
