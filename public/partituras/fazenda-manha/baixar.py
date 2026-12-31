# Baixa só as gravações usadas, do VSCO 2 Community Edition (CC0-1.0), para uma pasta fora dos repositórios.
# uso: python -I baixar.py E:/Sax/amostras-cc0/vsco
import json, re, sys, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

OUT = Path(sys.argv[1])
TREE = json.load(urllib.request.urlopen('https://api.github.com/repos/sgossner/VSCO-2-CE/git/trees/master?recursive=1'))
PATHS = [p['path'] for p in TREE['tree']]
W, S, P, B = 'Woodwinds/', 'Strings/', 'Percussion/', 'Brass/'
WANT = {
    'flauta': (W + 'Flute/susvib/', r'_v1_1'), 'clarinete': (W + 'Clarinet/susLong/', r'_v2_'),
    'clarinete-curto': (W + 'Clarinet/stac/', r'_v2_rr1'), 'oboe': (W + 'Oboe/Sus/', r'_v1_'),
    'fagote': (W + 'Bassoon/stac/', r'_v2_rr1'), 'trompa': (B + 'F Horn/sus/', r'_v2_'),
    'tuba': (B + 'Tuba/stac/', r'_v2_rr1'), 'violino': (S + 'Solo Violin/Arco Vib/', r'_p\.'),
    'violinos': (S + 'Violin Section/susVib/', r'_v1'), 'violas': (S + 'Viola Section/susvib/', r'_v1_'),
    'cellos': (S + 'Cello Section/susvib/', r'_v1_1'), 'pizz': (S + 'Violin Section/Pizz/', r'_v1_rr1'),
    'pizz-viola': (S + 'Viola Section/pizz/', r'_v1_rr1'), 'contrabaixo': (S + 'Solo Contrabass/Pizz/', r'_v1_rr1'),
    'harpa': (S + 'Harp/', r'.'), 'marimba': (P + 'Marimba/', r'.'), 'xilofone': (P + 'Xylo/', r'.'), 'glock': (P + 'Glock/', r'.'),
    'percussao': (P, r'^(Triangle3-Hit_v1|Cowbell1_Hit_v1|LogDrum(Hi|Lo)_MedM_v2|Claves1_Hit_v2|BDrumNewhit_v2)_rr[12]'),
    'chocalho': ("VSCO 1 Percussion/varWood/Camo's Shaker/", r'shake[1-6]'),
}


def get(job):
    kind, path = job
    target = OUT / kind / path.rsplit('/', 1)[1]
    if not target.exists():
        url = 'https://raw.githubusercontent.com/sgossner/VSCO-2-CE/master/' + urllib.parse.quote(path)
        data = urllib.request.urlopen(url, timeout=120).read()
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
    return kind, target.stat().st_size


jobs = []
for kind, (folder, pattern) in WANT.items():
    found = [p for p in PATHS if p.startswith(folder) and '/' not in p[len(folder):] and p.endswith('.wav') and re.search(pattern, p[len(folder):])]
    print(kind, len(found), end='; ')
    jobs += [(kind, p) for p in found]
with ThreadPoolExecutor(8) as pool:
    total = sum(size for _, size in pool.map(get, jobs))
(OUT / 'LICENSE').write_bytes(urllib.request.urlopen('https://raw.githubusercontent.com/sgossner/VSCO-2-CE/master/LICENSE').read())
print('\n', len(jobs), 'arquivos', round(total / 1e6), 'MB')
