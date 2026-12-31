# Baixa só as batidas usadas pelos kits de bateria, já com os nomes que o build_drum_kits.py espera:
#   {pasta}/{kit}/{microfone}-{peça}{camada}{tomada}.flac      (camada: p fantasma, n normal, f acento)
# uso: python -I tools/fetch_drums.py <pasta> [duplo estudio vassoura rock natural]
#   duplo:    MuldjordKit, DrumGizmo (CC BY 4.0), dois bumbos de verdade: b é o da direita, 2 o da esquerda
#   estudio:  DRSKit, DrumGizmo (CC BY 4.0)
#   vassoura: Swirly Drums, Karoryfer (CC0-1.0), tocada com escovinhas
#   rock e natural: só as peças que faltavam no Big Rusty Drums e no Virtuosity Drums (CC0-1.0)
import subprocess, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

RAW = 'https://raw.githubusercontent.com/sfzinstruments/'
OUT = Path(sys.argv[1])
WANT = sys.argv[2:] or ['duplo', 'estudio', 'vassoura', 'rock', 'natural']


def spread(count, layers):
    """As gravações vêm da mais fraca para a mais forte: reparte as tomadas de cada camada por faixa."""
    zone = {'p': (.12, .30), 'n': (.48, .72), 'f': (.80, 1)}
    out = {}
    for layer, many in layers.items():
        a, b = (z * (count - 1) + 1 for z in zone[layer])
        picks = sorted({round(a + (b - a) * k / max(1, many - 1)) for k in range(many)})
        out.update({f'{layer}{k + 1}': i for k, i in enumerate(picks)})
    return out


def gizmo(repo, kit, pieces):
    """DrumGizmo: um arquivo mono por microfone. Os pares esquerda e direita viram um estéreo."""
    base = f'{repo}/master/DrumGizmo/{kit}/Samples'
    for letter, (name, count, layers, close) in pieces.items():
        for take, i in spread(count, layers).items():
            url = lambda mic: f'{base}/{name}/{i}-{name}-{mic}.flac'
            for mic, channel in close.items():
                yield f'{mic}-{letter}{take}', [url(channel)]
            yield f'oh-{letter}{take}', [url('OHL'), url('OHR')]
            yield f'amb-{letter}{take}', [url('AmbL'), url('AmbR')]


def velocities(base, pieces):
    """Karoryfer: vl é a força, rr a tomada; {t} no nome é trocado por vlX_rrY."""
    for letter, (mics, layers) in pieces.items():
        for layer, (level, many) in layers.items():
            for k in range(1, many + 1):
                for mic, path in mics.items():
                    yield f'{mic}-{letter}{layer}{k}', [f'{base}/{path.replace("{t}", f"vl{level}_rr{k}")}']


DRUM, HAT, CYM = {'p': 2, 'n': 3, 'f': 3}, {'p': 2, 'n': 4, 'f': 3}, {'n': 2, 'f': 2}
near = lambda channel: {'cl': channel}
JOBS = {
    'duplo': gizmo('DrumGizmo.MuldjordKit', 'MuldjordKit', {
        'b': ('KdrumR', 26, {'p': 2, 'n': 4, 'f': 4}, near('KdrumR')), '2': ('KdrumL', 25, {'p': 2, 'n': 4, 'f': 4}, near('KdrumL')),
        'c': ('Snare', 56, {'p': 3, 'n': 4, 'f': 4}, {'top': 'Snare_top', 'btm': 'Snare_bottom'}),
        't': ('Tom1', 9, DRUM, near('Tom1')), 'm': ('Tom2', 10, DRUM, near('Tom2')), 'g': ('Tom3', 10, DRUM, near('Tom3')), 'v': ('Tom4', 11, DRUM, near('Tom4')),
        'h': ('HihatClosed', 22, HAT, near('Hihat')), 'a': ('HihatOpen', 18, {'n': 3, 'f': 2}, near('Hihat')),
        'p': ('CrashL', 9, CYM, near('Hihat')), 'l': ('CrashR', 10, CYM, near('RideR')), 'y': ('China', 10, CYM, near('RideR')),
        'r': ('RideR', 9, {'p': 1, 'n': 3, 'f': 2}, near('RideR')), 'k': ('RideRBell', 8, {'n': 2, 'f': 2}, near('RideR')),
    }),
    'estudio': gizmo('DrumGizmo.DRSKit', 'DRSKit', {
        'b': ('Kdrum_with_contact', 22, {'p': 2, 'n': 4, 'f': 3}, {'in': 'Kdrum_back', 'out': 'Kdrum_front'}),
        'c': ('Snare', 49, {'p': 3, 'n': 4, 'f': 4}, {'top': 'Snare_top', 'btm': 'Snare_bottom'}),
        't': ('Tom1', 24, DRUM, near('Tom1')), 'm': ('Tom2', 18, DRUM, near('Tom2')), 'g': ('Tom3', 18, DRUM, near('Tom3')),
        'h': ('Hihat_closed', 18, HAT, near('Hihat')), 'a': ('Hihat_semi_open', 13, {'n': 3, 'f': 2}, near('Hihat')), 'f': ('Hihat_foot', 8, {'n': 3, 'f': 2}, near('Hihat')),
        'p': ('Crash_left_shank', 11, CYM, near('Hihat')), 'l': ('Crash_right_shank', 10, CYM, near('Ride')),
        'r': ('Ride_tip', 11, {'p': 1, 'n': 3, 'f': 2}, near('Ride')), 'k': ('Ride_tip_bell', 10, {'n': 2, 'f': 2}, near('Ride')), 'x': ('Ride_shank', 12, CYM, near('Ride')),
    }),
    'vassoura': velocities('karoryfer.swirly-drums/main/Samples', {
        'b': ({'cl': 'marching_kick/marching_kick_{t}_beater.wav', 'out': 'marching_kick/marching_kick_{t}_reso.wav'}, {'p': (6, 2), 'n': (13, 4), 'f': (19, 3)}),
        'c': ({'top': 'snare_main/snare_hit_{t}_top.wav', 'btm': 'snare_main/snare_hit_{t}_btm.wav'}, {'p': (3, 3), 'n': (7, 4), 'f': (11, 4)}),
        **{letter: ({'cl': f'{folder}/{file}_{{t}}.wav'}, layers) for letter, folder, file, layers in [
            ('t', 'tom_vhi', 'tom_vhi', {'p': (3, 2), 'n': (6, 3), 'f': (9, 3)}), ('m', 'tom_mhi', 'tom_mhi', {'p': (3, 2), 'n': (6, 3), 'f': (10, 3)}),
            ('e', 'tom_xmed', 'tom_xmed', {'n': (6, 3), 'f': (10, 3)}), ('g', 'tom_floor', 'tom_floor', {'p': (3, 2), 'n': (7, 3), 'f': (12, 3)}),
            ('h', 'hat_closed', 'hh_closed', {'p': (3, 2), 'n': (7, 4), 'f': (11, 3)}), ('a', 'hat_half', 'hh_half', {'n': (5, 3), 'f': (9, 2)}), ('f', 'hat_foot', 'hh_foot', {'n': (5, 3), 'f': (8, 2)}),
            ('p', 'crash', 'crash', {'n': (7, 2), 'f': (11, 2)}), ('s', 'splash', 'splash', {'n': (7, 2), 'f': (11, 2)}), ('y', 'china', 'china', {'n': (7, 2), 'f': (11, 2)}),
            ('r', 'ride', 'ride', {'p': (4, 1), 'n': (8, 3), 'f': (13, 2)})]},
    }),
    'rock': velocities('karoryfer.big-rusty-drums/main/Samples', {
        letter: ({'oh': path.replace('@', 'oh'), 'cl': path.replace('@', 'cl')}, layers) for letter, path, layers in [
            ('f', 'hihat_14/chik/@/ht_chik_{t}.flac', {'n': (3, 3), 'f': (5, 2)}), ('y', 'china_18/cn/@/cn_{t}.flac', {'n': (3, 2), 'f': (5, 2)}), ('l', 'crash_sizzle_17/cr/@/crs_{t}.flac', {'n': (4, 2), 'f': (6, 2)})]}),
    'natural': velocities('virtuosity_drums/master/Samples', {'f': ({'mid': 'mid/hh/mid_hh_pedal_{t}.flac', 'oh': 'oh/hh/oh_hh_pedal_{t}.flac'}, {'n': (2, 3), 'f': (3, 2)})}),
}


def get(url):
    for wait in (1, 3, 8, None):
        try:
            with urllib.request.urlopen(urllib.request.Request(RAW + urllib.parse.quote(url), headers={'User-Agent': 'sample-browser'}), timeout=30) as answer:
                return answer.read()
        except Exception as error:
            if wait is None or getattr(error, 'code', 0) == 404:
                raise
            time.sleep(wait)


def fetch(job):
    kit, name, urls = job
    out = OUT / kit / f'{name}.flac'
    if out.exists():
        return 0
    parts = []
    try:
        for i, url in enumerate(urls):
            part = out.with_suffix(f'.{i}{Path(url).suffix}')
            part.write_bytes(get(url))
            parts.append(part)
        merge = ['-filter_complex', '[0:a][1:a]amerge=inputs=2'] if len(parts) == 2 else []
        subprocess.run(['ffmpeg', '-v', 'error', '-y', *[x for p in parts for x in ('-i', str(p))], *merge, str(out)], check=True)
        return 1
    except Exception as error:
        print('faltou', kit, name, error, flush=True)
        return 0
    finally:
        for part in parts:
            part.unlink(missing_ok=True)


jobs = [(kit, name, urls) for kit in WANT for name, urls in JOBS[kit]]
for kit in WANT:
    (OUT / kit).mkdir(parents=True, exist_ok=True)
start = time.time()
with ThreadPoolExecutor(12) as pool:
    done = sum(pool.map(fetch, jobs))
print(f'{done} de {len(jobs)} batidas em {time.time() - start:.0f} s;', {kit: sum(f.stat().st_size for f in (OUT / kit).glob('*.flac')) // 1024 // 1024 for kit in WANT}, 'MB')
