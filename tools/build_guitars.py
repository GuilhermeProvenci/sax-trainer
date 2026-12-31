"""As guitarras do site: um corpo para cada som, o mesmo braço para todas (as mãos foram resolvidas nele).

    blender -b --factory-startup -P tools/build_guitars.py -- <pasta temporária> <modelo> [modelo…]

Modelos: classica, tres, metal, jazz, violao. Saem em assets/guitarras/<modelo>.glb e .json (cordas e braço).
O contorno da clássica e as medidas do braço (assets/guitarras/braco.json) vêm do modelo "Guitar_Gibson", de Radzik
(CC BY 4.0, https://sketchfab.com/3d-models/guitar-gibson-8cb0c8768aab4208aad79cc992ea4807); o resto é feito aqui.
"""
import json
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from guitar_shop import *                                     # noqa: F403

args = sys.argv[sys.argv.index('--') + 1:]
temp, names = Path(args[0]), args[1:]
OUT = Path(__file__).resolve().parent.parent / 'assets' / 'guitarras'
BASE = json.loads((OUT / 'braco.json').read_text(encoding='utf-8'))
H, W = 2048, 1472                                             # a pintura do tampo: 3,6 pontos por milímetro
CREAM, BLACK, WHITE = (.93, .87, .72), (.022, .022, .026), (.93, .92, .88)


def metals():
    return dict(
        cromado=material('cromado', (.86, .87, .89), .13, 1.), niquel=material('niquel', (.80, .77, .71), .24, 1.), grafite=material('grafite', (.20, .20, .22), .32, 1.),
        ouro=material('ouro', (.80, .52, .16), .20, .55, .9), refletor=material('refletor', (.95, .74, .34), .22, 1.), letra=material('letra', (.96, .84, .50), .45), traste=material('traste', (.80, .79, .75), .20, 1.),
        creme=material('creme', CREAM, .34, 0, .3), capa=material('capa', (.93, .91, .84), .32, 0, .3), preto=material('preto', BLACK, .28, 0, .4), osso=material('osso', (.92, .89, .80), .38),
        perola=material('perola', (.86, .88, .86), .16, .25, .6), marca=material('marca', (.88, .87, .82), .5), fenda=material('fenda', (.03, .03, .03), .6), ima=material('ima', (.55, .55, .56), .42, 1.),
        tinta=material('tinta', (.13, .20, .17), .6), dentro=material('dentro', (.10, .065, .04), .9), friso=material('friso', (.94, .90, .79), .30, 0, .5), branco=material('branco', (.92, .92, .90), .26, 0, .5))


def wood(name, *args, rough=.32, coat=0., **more):
    return material(name, rough=rough, coat=coat, image=picture(f'{NAME}-{name}', board(*args, **more), temp))


ROSEWOOD = ((.115, .058, .036), (.30, .175, .115))
EBONY = ((.035, .030, .030), (.105, .088, .080))
MAHOGANY = ((.27, .105, .055), (.43, .19, .10))
MAPLE = ((.74, .53, .30), (.87, .69, .45))
OPEN = [[-21.8, -1], [-22.2, 9], [-29, 24], [-33.5, 44], [-35.5, 86], [-38.5, 122], [-36, 131], [-24, 130], [-9, 137], [0, 134], [9, 137], [24, 130], [36, 131], [38.5, 122], [35.5, 86], [33.5, 44], [29, 24], [22.2, 9], [21.8, -1]]


def lining(light=1.):
    """As madeiras do lado de dentro: sem verniz, claras, mais escuras longe da boca."""
    slots = np.ones((64, 64, 3)) * (.62, .43, .25)
    slots[:, :9] *= .22
    out = dict(corte=((.62, .42, .24), (.80, .60, .38)), avesso=((.34, .23, .13), (.48, .34, .20)), barra=((.60, .43, .25), (.80, .62, .40)), taco=((.36, .18, .10), (.52, .28, .16)))
    made = {k: material(k, rough=.85, image=picture(f'{NAME}-{k}', board(256, 256, *(np.array(v) * light), 60 + i, lines=26, fibre=.4), temp)) for i, (k, v) in enumerate(out.items())}
    return dict(made, reforco=material('reforco', rough=.9, image=picture(f'{NAME}-reforco', slots * light, temp)), papel=material('papel', (.87, .81, .66), .8), letreiro=material('letreiro', (.16, .10, .07), .8))


def floor_of(line, dark, light, seed, mouths):
    """O fundo por dentro, na mesma medida da pintura do tampo: a luz que entra pelas bocas clareia ali embaixo."""
    h, w = H // 4, W // 4
    X, Y = paint_grid(h, w)
    glow = np.max([np.exp(-((X - x) ** 2 + (Y - y) ** 2) / r ** 2) for x, y, r in mouths], 0)
    return board(h, w, dark, light, seed, lines=44, pores=.25) * (.42 + .58 * glow)[..., None]


def strings_of(tail=None, posts=None):
    out = json.loads(json.dumps(BASE['strings']))
    for i, s in enumerate(out):
        if tail:
            s['tail'] = tail(s)
        if posts:
            s['post'] = posts[i]
    return out


def three_by_three(shop, face, slope, **more):
    """Três tarraxas de cada lado. -> pontas das cordas, da mais grave à mais aguda."""
    spots = [(-.0218, .0476), (-.0225, .0760), (-.0232, .1039), (.0226, .1039), (.0219, .0760), (.0212, .0476)]
    return [tuner(shop, face, x, y, -1 if x < 0 else 1, .0065, slope, **more) for x, y in spots]


def in_line(shop, face, slope, **more):
    """Seis em linha, todas do lado grave; cada corda sai reta do capotraste."""
    out = []
    for i, s in enumerate(BASE['strings']):
        y = .040 + i * .0252
        out.append(tuner(shop, face, s['nut'][0] * .97 - .0012, y, -1, .0050, slope, **more))
    return out


def seated(part, shop, body, x, y, r, *more):
    """Põe a peça assentada na curva do tampo, inclinada como ele."""
    at, basis = body.seat(x, y, r)
    part(shop, at, *more, basis=basis)


def outline_of(points, n=400):
    return ccw(curve(mm(points), n))


def pearl_mark(shop, face, y, s=1.):
    """Marca da paleta, sem nome de fábrica: um losango de madrepérola com uma pauta."""
    p0 = face(0, y, .00012)
    d = face(0, y + .01, .00012) - p0
    d /= np.linalg.norm(d)
    basis = np.stack([[1, 0, 0], d, np.cross([1, 0, 0], d)], 1)
    shop.slab('perola', mm([[0, -13], [7.5, 0], [0, 13], [-7.5, 0]]) * s, -.0002, .0001, 0, p0, basis)
    for k in (-1, 0, 1):
        shop.slab('fenda', mm([[-4.4 + abs(k) * 1.4, -.35 + k * 2.6], [4.4 - abs(k) * 1.4, -.35 + k * 2.6], [4.4 - abs(k) * 1.4, .35 + k * 2.6], [-4.4 + abs(k) * 1.4, .35 + k * 2.6]]) * s, 0, .00016, 0, p0, basis)


def mended(p, from_y=-.787):
    """O contorno medido dava um laço em volta da tomada; o corpo é simétrico ali, e o outro lado tem a curva inteira."""
    p = np.roll(p, -int(np.argmax(p[:, 1])), 0)
    low = p[:, 1] < from_y
    left = p[low & (p[:, 0] < -.002)]
    left = left[np.argsort(left[:, 0])]
    path = np.concatenate([left, left[::-1] * [-1, 1]])       # de uma ponta à outra, por baixo
    rest = np.where(~low)[0]
    k = int(np.argmax(np.diff(rest)))                         # onde o pedaço de cima é interrompido
    first, second = p[rest[:k + 1]], p[rest[k + 1:]]
    return ccw(curve(np.concatenate([first, path if first[-1, 0] < 0 else path[::-1], second]), 400))


# ---------------------------------------------------------------- 1. clássica: corte simples, tampo de bordo tigrado
def classica():
    shop, mats = Shop(), metals()
    line = mended(np.array(BASE['classica']))
    body = Body(line, top=-.0055, back=-.0560, rise=.0062, carve=.062)
    body.build(shop, binding=.0062)
    d = edge_map(line, H, W)
    f = flame(H, W, 11, 40)
    rng = np.random.default_rng(3)
    t = d + noise(H, W, 6, 5, rng) * .010 + np.abs(paint_grid(H, W)[0]) * -.05
    c = ramp(t, [(-.01, (.050, .020, .014)), (.012, (.10, .030, .016)), (.030, (.33, .075, .030)), (.050, (.62, .19, .045)), (.078, (.84, .41, .085)), (.115, (.93, .58, .17))])
    c = np.clip(c * (1 + f[..., None] * np.array([.20, .30, .36]) * smooth(d / .03)[..., None]), 0, 1)
    mats.update(tampo=material('tampo', rough=.30, coat=1., image=picture('classica-tampo', c, temp)), lado=wood('lado', 512, 512, *MAHOGANY, 5, lines=40, pores=.35, coat=.8), escala=wood('escala', 1024, 512, *ROSEWOOD, 7, lines=80, pores=.5, rough=.55), frente=material('frente', BLACK, .22, 0, 1.))
    mats['fundo'], mats['braco'] = mats['lado'], mats['lado']
    half = neck(shop, BASE, -.42, (-.325, .035, .75))
    marks(shop, 'trapezios', half)
    face = headstock(shop, mm(OPEN), .176, 0, 'frente', binding=True)
    pearl_mark(shop, face, .078, 1.25)
    ends = three_by_three(shop, face, .176, button='creme', style='tulipa')
    strings = strings_of(posts=ends)
    humbucker(shop, body, -.4795, strings, -.0012, poles=-1)
    humbucker(shop, body, -.5850, strings, .0002, poles=1)
    inside = tom_bridge(shop, body, strings)
    for s in strings:
        s['tail'][2] = round(float(inside), 5)
    for k, (x, y) in enumerate(((.083, -.655), (.126, -.690), (.082, -.735), (.122, -.772))):
        seated(knob, shop, body, x, y, .0136, 'cartola', (8, 10, 7, 9)[k])
    seated(toggle, shop, body, -.094, -.428, .0178, 'creme')
    # escudo creme, preso por parafusos
    guard = curve(mm([[36, -455], [44, -452], [78, -512], [96, -560], [92, -588], [72, -600], [55, -606], [50, -596], [50, -470]]), 90)
    shop.slab('creme', guard, .0002 - .0036, -.0002 - .0016, .0008, bottom=True)
    shop.screw((.052, -.476, -.0018), .0022)
    shop.screw((.080, -.572, -.0018), .0022)
    jack(shop, on_side(body, .4, -.78, 1), out_of(body, .4, -.78, 1))
    strap(shop, *body.rim(0, -.9, -.030))
    strap(shop, *body.rim(-.115, -.395, -.031))
    return shop, mats, strings


def side_point(body, y, side):
    """Ponto do contorno numa altura, do lado pedido, e a direção para fora."""
    p = body.line
    k = [i for i in range(len(p)) if (p[i][1] - y) * (p[(i + 1) % len(p)][1] - y) <= 0]
    i = max(k, key=lambda i: p[i][0] * side)
    t = p[(i + 1) % len(p)] - p[i - 1]
    n = np.array([t[1], -t[0]]) / np.linalg.norm(t)
    return p[i], n
on_side = lambda body, _, y, side: (*side_point(body, y, side)[0], -.031)
out_of = lambda body, _, y, side: (*side_point(body, y, side)[1], 0)


# ---------------------------------------------------------------- 2. três captadores: dois chifres, alavanca e escudo branco
HORNS = [[30, -446], [38, -458], [57, -465], [78, -450], [94, -424], [108, -411], [122, -419], [129, -448], [127, -492], [118, -540], [113, -582], [122, -628], [146, -680], [160, -735], [155, -790], [126, -830], [72, -852], [0, -856],
         [-72, -851], [-128, -827], [-160, -782], [-165, -728], [-151, -668], [-127, -616], [-115, -570], [-121, -520], [-136, -470], [-142, -424], [-134, -386], [-118, -369], [-100, -380], [-82, -416], [-62, -446], [-42, -456], [-30, -446]]
LINE6 = [[-21.8, -1], [-22, 8], [-27, 18], [-36, 27], [-37, 40], [-26, 80], [-14, 125], [-3, 166], [3, 181], [14, 190], [28, 188], [37, 177], [36, 164], [29, 154], [27, 142], [30, 128], [28, 100], [25, 60], [22.6, 24], [21.8, 8], [21.8, -1]]


def tres():
    shop, mats = Shop(), metals()
    line = outline_of(HORNS)
    body = Body(line, top=-.0068, back=-.0510, arm=.0125, round_top=.0105, round_back=.0105)
    body.build(shop)
    d = edge_map(line, H, W)
    rng = np.random.default_rng(8)
    g = grain(H, W, rng, 42, .55)
    c = ramp(d + noise(H, W, 5, 4, rng) * .008, [(0, (.045, .022, .018)), (.012, (.08, .026, .018)), (.030, (.36, .07, .030)), (.050, (.74, .33, .07)), (.085, (.90, .60, .20))])
    c = np.clip(c * (1 + g[..., None] * np.array([.24, .32, .42]) * smooth(d / .025)[..., None]), 0, 1)
    dark = material('verniz', (.045, .022, .018), .25, 0, 1.)
    mats.update(tampo=material('tampo', rough=.28, coat=1., image=picture('tres-tampo', c, temp)), lado=dark, fundo=dark, escala=wood('escala', 1024, 512, *ROSEWOOD, 21, lines=80, pores=.5, rough=.55), braco=wood('braco', 512, 512, *MAPLE, 9, lines=34, fibre=.3, coat=.6))
    half = neck(shop, BASE, -.485)
    marks(shop, 'pontos', half)
    face = headstock(shop, mm(LINE6), 0, .0068, 'braco')
    ends = in_line(shop, face, 0, metal='cromado', button='cromado', style='moderna')
    for x, y in ((.0040, .058),):                              # abaixador das cordas agudas
        p = face(x + .008, y)
        shop.lathe('cromado', [(.0062, 0), (.0062, .0012), (.0030, .0018), (.0030, .0048), (.0001, .0050)], p, 20)
    tail = lambda s: [round(s['bridge'][0], 5), -.6445, -.0060]
    strings = strings_of(tail, ends)
    # escudo de três camadas
    guard = ccw(curve(mm([[31, -456], [44, -466], [66, -467], [83, -452], [95, -437], [104, -434], [110, -450], [109, -498], [102, -545], [99, -585], [108, -632], [123, -676], [130, -718], [122, -742], [100, -748], [78, -728], [63, -690], [52, -652], [45, -617], [-48, -617], [-66, -606], [-82, -580], [-93, -540], [-101, -490], [-92, -468], [-60, -462], [-34, -455]]), 170))
    guard = ccw(curve(within(line, guard, .0045), 170))
    base = -.0068
    for lift, inn, m in ((.0006, 0, 'branco'), (.0011, .0005, 'preto'), (.0021, .0009, 'branco')):
        shop.slab(m, inset(guard, inn), base - .001, base + lift, .0004 if m == 'branco' else 0, steps=1)
    plate = Body(line, top=base + .0021)
    single(shop, plate, -.4745, strings, .0000)
    single(shop, plate, -.5330, strings, .0002)
    single(shop, plate, -.5880, strings, .0010, slant=.17)
    for k, i in enumerate(np.linspace(9, 166, 11).astype(int)):
        p = inset(guard, .0052)[i]
        shop.screw((*p, base + .0021), .0018, turn=k * 1.1, cross=True)
    trem_bridge(shop, body, strings)
    for k, (x, y) in enumerate(((.075, -.628), (.092, -.668), (.107, -.708))):
        knob(shop, (x, y, base + .0021), 'saia', (10, 8, 6)[k], ('VOLUME', 'TOM', 'TOM')[k])
    blade(shop, (.088, -.578, base + .0021), .42)
    # tomada em barquinho
    at = body.on(.118, -.768, -.0002)
    m = np.array(Matrix.Rotation(-.75, 3, 'Z'))
    shop.slab('cromado', curve(mm([[-14, 0], [-12, 22], [0, 28], [12, 22], [14, 0], [12, -22], [0, -28], [-12, -22]]), 60), 0, .0022, .0012, at, m)
    shop.slab('fenda', curve(mm([[-8, 0], [-6, 13], [0, 16], [6, 13], [8, 0], [6, -13], [0, -16], [-6, -13]]), 40), .0010, .0023, 0, at, m)
    shop.lathe('niquel', [(.0058, .0016), (.0058, .0030), (.0034, .0032), (.0034, .0005)], at, 28, close=(False, False))
    for k in (-.0235, .0235):
        shop.screw(at + m @ [0, k, .0022], .0019, cross=True)
    strap(shop, *body.rim(0, -.9, -.029))
    strap(shop, *body.rim(-.122, -.360, -.029))
    return shop, mats, strings


# ---------------------------------------------------------------- 3. metal: preta de filetes prateados, ponte de travas
SPIKES = [[30, -446], [38, -455], [56, -464], [77, -450], [98, -422], [118, -395], [127, -392], [128, -404], [124, -450], [118, -500], [110, -545], [107, -585], [116, -632], [142, -684], [158, -738], [152, -792], [122, -834], [70, -855], [0, -861],
          [-72, -857], [-130, -834], [-164, -788], [-168, -730], [-152, -668], [-124, -612], [-110, -566], [-116, -514], [-132, -460], [-146, -404], [-150, -362], [-144, -346], [-132, -352], [-106, -396], [-78, -438], [-54, -456], [-38, -458], [-30, -446]]
BLADE6 = [[-21.8, -1], [-22, 8], [-27, 18], [-36, 26], [-38, 38], [-27, 80], [-15, 125], [-4, 164], [6, 192], [20, 214], [26, 218], [28, 210], [26, 186], [33, 168], [40, 158], [38, 152], [30, 142], [28, 110], [25, 60], [22.6, 24], [21.8, 8], [21.8, -1]]


def metal():
    shop, mats = Shop(), metals()
    line = outline_of(SPIKES)
    body = Body(line, top=-.0060, back=-.0500, rise=.0060, carve=.045, round_top=.0030, round_back=.0060)
    body.build(shop)
    X, Y = paint_grid(H, W)
    rng = np.random.default_rng(4)
    c = np.ones((H, W, 3)) * np.array([.020, .020, .024]) + noise(H, W, 9, 7, rng)[..., None] * .006
    silver = (.74, .75, .78)
    for a, w in ((.0080, .0011), (.0125, .0005)):
        stroke(c, X, Y, inset(line, a), w, silver, True)
    # filetes: curvas que saem da cintura e abraçam a ponte
    for side in (-1, 1):
        for k in range(3):
            q = curve(mm([[side * (96 - k * 7), -548 - k * 9], [side * (70 - k * 5), -606 - k * 4], [side * (74 - k * 6), -680], [side * (100 - k * 8), -742 + k * 3], [side * (104 - k * 9), -790 + k * 8], [side * (62 - k * 7), -822 + k * 10], [side * 8, -830 + k * 12], [0, -830 + k * 12]]), 48, False)
            stroke(c, X, Y, q, .0009 if k == 0 else .0005, silver)
    ink = material('verniz', BLACK, .2, 0, 1.)
    mats.update(tampo=material('tampo', rough=.24, coat=1., image=picture('metal-tampo', c, temp)), lado=ink, fundo=ink, frente=ink, escala=wood('escala', 1024, 512, *EBONY, 31, lines=90, pores=.25, rough=.5), braco=wood('braco', 512, 512, *MAHOGANY, 32, lines=40, pores=.3, coat=.5))
    half = neck(shop, BASE, -.485)
    marks(shop, 'lascas', half)
    face = headstock(shop, mm(BLADE6), .16, 0, 'frente')
    ends = in_line(shop, face, .16, metal='grafite', button='grafite', style='moderna')
    for x in (-.0115, 0, .0115):                               # trava do capotraste
        shop.box('grafite', (x, .0098, -.0015), (.0098, .0092, .0052), .0012, None, 3, .001)
        shop.lathe('fenda', [(.0018, .0012)], (x, .0098, 0), 6)
    strings = strings_of(lambda s: [round(s['bridge'][0], 5), -.6420, -.0008], ends)
    humbucker(shop, body, -.4795, strings, -.0010, 'bobinas', None)
    humbucker(shop, body, -.5850, strings, .0004, 'bobinas', None)
    lock_bridge(shop, body, strings)
    for x, y, v in ((.090, -.672, 10), (.104, -.716, 8)):
        seated(knob, shop, body, x, y, .0136, 'metal', v)
    seated(toggle, shop, body, .119, -.757, .0066, None, 'preto')
    jack(shop, on_side(body, 0, -.785, 1), out_of(body, 0, -.785, 1), 'grafite')
    strap(shop, *body.rim(0, -.9, -.028), 'grafite')
    strap(shop, *body.rim(-.150, -.352, -.028), 'grafite')
    return shop, mats, strings


# ---------------------------------------------------------------- 4. jazz: semiacústica de duas bocas em f, cereja
WAIST = [[28, -418], [34, -436], [54, -438], [80, -418], [106, -402], [129, -405], [142, -427], [143, -464], [134, -503], [123, -541], [120, -577], [131, -618], [158, -664], [178, -716], [180, -770], [160, -822], [118, -858], [62, -876]]


def f_hole(side):
    """A boca em f: haste que engrossa no meio, um olho redondo em cada ponta e os dois dentinhos."""
    stem = curve(mm([[93, -578], [90, -574], [85, -573.5], [81.2, -579], [81.5, -594], [89, -620], [98.5, -645], [108, -670], [111.5, -688], [109, -696], [104.5, -697.5], [100.5, -694]]), 60, False)
    t = np.linspace(0, 1, 60)
    body = ribbon(stem, .0046 + .0052 * np.sin(np.pi * t) ** 2)
    m = stem[30]
    nick = np.array([m + [-.0072, .0016], m + [-.0040, -.0012], m + [.0072, -.0020], m + [.0040, .0012]])
    f = merge([body, circle(.0948, -.5815, .0058, 32), circle(.0988, -.6892, .0063, 32), nick])
    f = np.array([q for i, q in enumerate(f) if np.linalg.norm(q - f[i - 1]) > .0003])
    return f * [side, 1]


def semi_hollow(shop, room):
    """Por dentro da semiacústica: o bloco maciço no meio e uma barra em cada asa."""
    block = within(room['p'], resample(ccw(mm([[-50, -470], [50, -470], [58, -500], [58, -872], [-58, -872], [-58, -500]])), 160), .0004)
    shop.rings('barra', [np.c_[block, np.full(160, room['floor'] - .0002)], np.c_[block, room['ceiling'](block) + .0002]], uv=np.stack([np.tile(block[:, 1] * 2, 2), np.repeat([0, .25], 160)], 1))
    for side in (-1, 1):
        room['bar']((side * .1040, -.600), (side * .1480, -.790), .007, .008, room['floor'])


def jazz():
    shop, mats = Shop(), metals()
    pts = [*WAIST, [0, -881], *[[-x, y] for x, y in WAIST[::-1]]]
    line = outline_of(pts)
    body = Body(line, top=-.0055, back=-.0500, rise=.0085, carve=.070, holes=[f_hole(-1), f_hole(1)], hollow=semi_hollow)
    body.build(shop, binding=.0060, back_binding=.0050)
    X, Y = paint_grid(H, W)
    d = edge_map(line, H, W)
    f = flame(H, W, 27, 30, .8)
    c = ramp(d, [(0, (.30, .020, .022)), (.02, (.42, .030, .028)), (.07, (.56, .055, .036)), (.12, (.60, .075, .042))])
    c = np.clip(c * (1 + f[..., None] * np.array([.22, .34, .34])), 0, 1)
    for h in body.holes:                                       # a tinta escurece na quina do corte
        stroke(c, X, Y, h, .0014, (.09, .012, .010), True)
    red = lambda seed: wood(f'cereja{seed}', 512, 512, (.27, .020, .020), (.46, .050, .035), seed, lines=30, coat=1.)
    mats.update(tampo=material('tampo', rough=.27, coat=1., image=picture('jazz-tampo', c, temp)), lado=red(3), escala=wood('escala', 1024, 512, *ROSEWOOD, 41, lines=80, pores=.5, rough=.55), frente=material('frente', BLACK, .2, 0, 1.))
    mats['fundo'], mats['braco'] = mats['lado'], mats['lado']
    glow = [(.10, -.62, .085), (-.10, -.62, .085)]
    mats.update(lining(.9), chao=material('chao', rough=.8, image=picture('jazz-chao', floor_of(line, (.52, .32, .17), (.72, .50, .29), 71, glow), temp)), parede=wood('parede', 256, 256, (.36, .22, .12), (.50, .33, .19), 72, lines=20, rough=.8))
    half = neck(shop, BASE, -.47, (-.385, .035, .75))
    marks(shop, 'blocos', half)
    face = headstock(shop, mm(OPEN), .176, 0, 'frente', binding=True)
    pearl_mark(shop, face, .078, 1.25)
    strings = strings_of(posts=three_by_three(shop, face, .176, metal='niquel', button='niquel', style='rim'))
    humbucker(shop, body, -.4795, strings, -.0012, 'niquel', 'preto', -1)
    humbucker(shop, body, -.5850, strings, .0002, 'niquel', 'preto', 1)
    inside = tom_bridge(shop, body, strings, 'niquel')
    for s in strings:
        s['tail'][2] = round(float(inside), 5)
    for k, (x, y) in enumerate(((.083, -.716), (.122, -.742), (.078, -.764), (.114, -.792))):
        seated(knob, shop, body, x, y, .0136, 'preta', (9, 6, 8, 7)[k])
    seated(toggle, shop, body, .142, -.700, .0066, None)
    guard = curve(mm([[34, -462], [42, -458], [68, -520], [78, -562], [75, -590], [64, -604], [52, -604], [50, -590], [50, -480]]), 90)
    shop.slab('preto', guard, -.0032, -.0016, .0008, bottom=True)
    shop.screw((.050, -.482, -.0016), .0021)
    shop.screw((.069, -.576, -.0016), .0021)
    at = body.on(.146, -.772, 0)
    jack(shop, at, (0, 0, 1), 'niquel', False)
    strap(shop, *body.rim(0, -.9, -.028), 'niquel')
    strap(shop, *body.rim(-.150, -.395, -.028), 'niquel')
    return shop, mats, strings


# ---------------------------------------------------------------- 5. violão: cordas de aço, tampo de abeto, boca de verdade
FOLK = [[28, -352], [31, -382], [44, -412], [66, -428], [92, -426], [116, -424], [131, -440], [133, -468], [124, -506], [118, -538], [124, -574], [150, -620], [176, -672], [186, -726], [178, -782], [148, -828], [100, -851], [48, -859], [0, -861],
        [-48, -859], [-100, -851], [-148, -828], [-178, -782], [-186, -726], [-176, -672], [-150, -620], [-124, -574], [-118, -538], [-124, -500], [-138, -456], [-141, -412], [-124, -374], [-88, -355], [-44, -350]]
SQUARE = [[-21.8, -1], [-22.2, 9], [-28, 22], [-33, 40], [-35, 82], [-37.5, 128], [-35, 134], [-20, 136], [0, 139], [20, 136], [35, 134], [37.5, 128], [35, 82], [33, 40], [28, 22], [22.2, 9], [21.8, -1]]


def flat_top(shop, room):
    """Por dentro do violão: leque em X debaixo do tampo, barras no fundo, tacos do braço e da base, etiqueta."""
    bar, across, floor, under = room['bar'], room['across'], room['floor'], -.0072 - room['thick']
    for a, b, w, h in (((-.112, -.470), (.140, -.760), .008, .014), ((.112, -.470), (-.140, -.760), .008, .014),        # o X
                       ((-.036, -.690), (.062, -.765), .007, .010), ((-.030, -.735), (.050, -.800), .007, .009),        # barras do timbre
                       ((.082, -.655), (.150, -.672), .006, .007), ((-.082, -.655), (-.150, -.672), .006, .007), ((.098, -.690), (.150, -.735), .006, .007), ((-.098, -.690), (-.150, -.735), .006, .007)):
        bar(a, b, w, h, under, -1)
    for y, h in ((-.436, .016), (-.590, .010)):              # travessas acima e abaixo da boca
        a, b = across(y)
        if y == -.436:
            bar((a, y), (b, y), .011, h, under, -1)
    bar((-.062, -.462), (-.062, -.555), .012, .003, under, -1)
    bar((.062, -.462), (.062, -.555), .012, .003, under, -1)
    shop.slab('barra', rounded(.112, .062, .004) + [0, -.634], under - .0030, under + .0002, 0, bottom=True)            # chapa do cavalete
    for y in (-.425, -.558, -.668, -.775):                    # travessas do fundo, com a tira do meio entre elas
        a, b = across(y)
        bar((a, y), (b, y), .009, .015 if y > -.6 else .010, floor)
    for y0, y1 in ((-.402, -.419), (-.431, -.552), (-.564, -.662), (-.674, -.769), (-.781, -.846)):
        shop.slab('barra', np.array([[-.009, y1], [.009, y1], [.009, y0], [-.009, y0]]), floor - .0002, floor + .0022, .0008)
    block = lambda q: within(room['p'], resample(np.array(q), 60), .0004)
    shop.slab('taco', block([[-.036, -.410], [.034, -.410], [.034, -.351], [-.036, -.351]]), floor - .0002, under + .0002, 0)
    shop.slab('taco', block([[-.036, -.8585], [.036, -.8585], [.036, -.838], [-.036, -.838]]), floor - .0002, under + .0002, 0)
    at = np.array([-.030, -.497])                             # a etiqueta de papel, do lado de quem toca
    shop.slab('papel', rounded(.066, .046, .0012) + at, floor, floor + .0025, 0)
    paper = floor + .00262
    for d, w in ((.0018, .00035), (.0028, .0002)):
        q = rounded(.066 - 2 * d, .046 - 2 * d, .001) + at
        shop.rings('letreiro', [np.c_[q, np.full(len(q), paper)], np.c_[inset(q, w), np.full(len(q), paper)]])
    for word, dy, size in (('Sax Trainer', .0095, .0088), ('violão de cordas de aço', .0005, .0044), ('tampo de abeto', -.0065, .0040), ('nº 5', -.0135, .0044)):
        shop.text('letreiro', word, (*(at + [0, dy]), paper), size)


def violao():
    shop, mats = Shop(), metals()
    line = outline_of(FOLK)
    hole = (0, -.5085, .0485)
    body = Body(line, top=-.0072, back=-.1080, holes=[circle(*hole, 96)], hollow=flat_top)
    body.build(shop, binding=.0062, back_binding=.0050)
    X, Y = paint_grid(H, W)
    d = edge_map(line, H, W)
    rng = np.random.default_rng(12)
    half_w = W // 2
    u = np.linspace(0, 1, half_w)[None]                        # veio fino e reto, mais fechado no meio, espelhado
    rings = np.sin(2 * np.pi * (u ** 1.25 * 62 + noise(H, half_w, 3, 5, rng) * .8 + noise(H, half_w, 2, 40, rng) * .5))
    g = np.clip(rings, -.2, 1) * .42 + noise(H, half_w, 30, half_w // 3, rng) * .5 + noise(H, half_w, 60, half_w // 2, rng) * .3 + noise(H, half_w, 90, 5, rng) * .10
    g = np.concatenate([g[:, ::-1], g], 1)
    c = tint(-g * .55 + .28, (.70, .43, .19), (.93, .72, .43)) * (1 - .10 * (1 - smooth(d / .05)))[..., None]
    a = np.arange(120) / 120 * 2 * np.pi
    ring = lambda r: np.array(hole[:2]) + np.stack([np.cos(a), np.sin(a)], 1) * r
    for r, w, col in ((.0535, .0009, (.07, .05, .04)), (.0585, .0062, (.10, .07, .05)), (.0585, .0050, (.62, .66, .64)), (.0635, .0009, (.07, .05, .04)), (.0655, .0005, (.07, .05, .04))):
        stroke(c, X, Y, ring(r), w, col, True)
    for k in range(60):                                        # roseta de madrepérola, em lascas
        t = k / 60 * 2 * np.pi
        e = np.array([np.cos(t), np.sin(t)])
        stroke(c, X, Y, [np.array(hole[:2]) + e * .0561, np.array(hole[:2]) + e * .0609], .0004, (.10, .09, .08))
    stroke(c, X, Y, inset(resample(line, 170), .0040), .0009, (.07, .05, .04), True)
    dark = wood('lado', 512, 512, (.20, .085, .045), (.40, .20, .115), 51, lines=36, pores=.35, coat=.9)
    mats.update(tampo=material('tampo', rough=.30, coat=.9, image=picture('violao-tampo', c, temp)), lado=dark, fundo=dark, escala=wood('escala', 1024, 512, *ROSEWOOD, 52, lines=80, pores=.5, rough=.55), braco=wood('braco', 512, 512, *MAHOGANY, 53, lines=40, pores=.35, rough=.42, coat=.2))
    mats['casco'] = material('casco', (.075, .030, .018), .18, 0, .8)
    mats.update(lining(), chao=material('chao', rough=.8, image=picture('violao-chao', floor_of(line, (.30, .145, .08), (.52, .29, .17), 73, [(0, -.51, .15)]), temp)), parede=wood('parede', 256, 256, (.24, .115, .065), (.40, .215, .125), 74, lines=20, rough=.8))
    half = neck(shop, BASE, -.40, (-.318, .034, 3.0))
    marks(shop, 'pontinhos', half)
    face = headstock(shop, mm(SQUARE), .176, 0, 'escala', binding=False)
    pearl_mark(shop, face, .076, 1.1)
    ends = three_by_three(shop, face, .176, button='cromado', style='rim')
    # as cordas descem para dentro dos pinos
    strings = strings_of(lambda s: [round(s['bridge'][0] * 1.0, 5), -.6420, .0012], ends)
    flat_bridge(shop, body, strings)
    guard = np.concatenate([np.array(hole[:2]) + np.stack([np.cos(t), np.sin(t)], 1) * .0672 for t in [np.linspace(.35, -1.25, 24)]])
    guard = ccw(np.concatenate([guard, curve(mm([[23, -574], [42, -602], [72, -616], [92, -600], [90, -560], [74, -510], [65, -486]]), 40, False)[1:-1]]))
    shop.slab('casco', guard, -.0074, -.0066, .0003, steps=1)
    strap(shop, *body.rim(0, -.9, -.056))
    return shop, mats, strings


for NAME in names:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    glyph_cache_clear()
    shop, mats, strings = globals()[NAME]()
    deliver(shop, {k: mats[k] for k in shop.parts}, OUT / f'{NAME}.glb', NAME)
    data = {'scale': BASE['scale'], 'frets': BASE['frets'], 'strings': strings, 'neck': BASE['neck']}
    (OUT / f'{NAME}.json').write_text(json.dumps(data, ensure_ascii=False, default=float), encoding='utf-8')
