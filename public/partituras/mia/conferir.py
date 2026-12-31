"""Confere, nota por nota, se o que o site vai tocar é o que está no mia.gp4.
uso: python conferir.py [--leitor <pasta do PyGuitarPro>]"""
import json, subprocess, sys
from collections import Counter
from pathlib import Path
HERE = Path(__file__).resolve().parent; SITE = HERE.parent.parent / 'sax-trainer'
if '--leitor' in sys.argv: sys.path.insert(0, sys.argv[sys.argv.index('--leitor') + 1])
sys.stdout.reconfigure(encoding='utf-8')
import guitarpro as gp
JS = """import { ensemble } from '%s'; import fs from 'node:fs';
const out = {}; for (const f of process.argv.slice(1)) out[f] = ensemble(JSON.parse(fs.readFileSync(f, 'utf8')), 0).map((n) => [n.start, n.beats, n.hit ?? n.midi, n.loud]);
console.log(JSON.stringify(out));""" % (SITE / 'src/music/arrangement.ts').as_uri()
TRACK = {'guitarra-1': 3, 'guitarra-2': 4, 'guitarra-3': 5, 'limpa-1': 0, 'limpa-2': 1, 'violao': 2, 'baixo': 6, 'bateria': 7, 'cordas': 8}
DRUM = {35: 'b', 36: 'b', 38: 'c', 40: 'c', 42: 'h', 44: 'h', 46: 'a', 49: 'p', 57: 'x', 51: 'r', 53: 'k', 59: 'x', 43: 'g'}
files = [str(p) for p in (HERE / 'partes').glob('*.json') if p.stem in TRACK]
played = json.loads(subprocess.run(['node', '--input-type=module', '-e', JS, *files], capture_output=True, text=True, encoding='utf-8', check=True).stdout)
s = gp.parse(str(HERE / 'mia.gp4')); bad = 0
for f in files:
    data = json.loads(Path(f).read_text(encoding='utf-8')); order = [n for p in data['order'].split() for a, b in [p.split('-')] for n in range(int(a), int(b) + 1)]
    t = s.tracks[TRACK[Path(f).stem]]; want, at = Counter(), 0
    for n in order:
        m = t.measures[n - 1]
        for v in m.voices:
            for b in v.beats:
                for x in b.notes:
                    if x.type.name == 'tie': continue
                    want[(round((at + (b.start - m.start) / 960) * 96), DRUM[x.value] if t.isPercussionTrack else x.realValue)] += 1
        at += m.header.length / 960
    want = set(want); got = {(round(a * 96), p) for a, _, p, _ in played[f]}; extra, missing = got - want, want - got
    bad += len(missing) + (0 if t.isPercussionTrack else len(extra))
    print(f'{Path(f).stem:11} escritas {len(want)} | tocadas {len(got)} | faltam {len(missing)} | sobram {len(extra)}', sorted(missing)[:5], sorted(extra)[:5])
print('confere' if not bad else f'{bad} diferença(s)')
