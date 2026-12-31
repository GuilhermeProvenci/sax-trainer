"""Oficina das guitarras: formas, madeiras e ferragens que tools/build_guitars.py junta em cada modelo.

Tudo em metros e nos eixos do glTF: origem no capotraste, +X lado agudo, +Y paleta, +Z frente, z = 0 no alto dos trastes.
"""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.geometry import delaunay_2d_cdt

SCALE, FRETS = 0.628, 22
BOARD = -0.001                                   # a madeira da escala; os trastes sobem dela até z = 0
AREA = (-0.205, 0.205, -0.905, -0.335)           # o retângulo que a pintura do tampo cobre: x0, x1, y0, y1
fret_at = lambda n: SCALE * (1 - 2 ** (-n / 12))
mm = lambda pts: np.array(pts, float) / 1000
smooth = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))


# ---------------------------------------------------------------- curvas
def curve(points, n=240, closed=True):
    """Curva macia por pontos (Catmull-Rom centrípeta), repartida em n passos iguais."""
    p = np.array(points, float)
    m = len(p)
    get = (lambda i: p[i % m]) if closed else (lambda i: p[0] * 2 - p[1] if i < 0 else p[-1] * 2 - p[-2] if i >= m else p[i])
    out = []
    for i in range(m if closed else m - 1):
        a, b, c, d = get(i - 1), get(i), get(i + 1), get(i + 2)
        t0, t1 = 0, max(1e-6, np.linalg.norm(b - a) ** .5)
        t2 = t1 + max(1e-6, np.linalg.norm(c - b) ** .5)
        t3 = t2 + max(1e-6, np.linalg.norm(d - c) ** .5)
        for t in np.linspace(t1, t2, 24, endpoint=False):
            A1, A2, A3 = (a * (t1 - t) + b * t) / t1, (b * (t2 - t) + c * (t - t1)) / (t2 - t1), (c * (t3 - t) + d * (t - t2)) / (t3 - t2)
            B1, B2 = (A1 * (t2 - t) + A2 * t) / t2, (A2 * (t3 - t) + A3 * (t - t1)) / (t3 - t1)
            out.append((B1 * (t2 - t) + B2 * (t - t1)) / (t2 - t1))
    return resample(np.array(out if closed else [*out, p[-1]]), n, closed)


def resample(q, n, closed=True):
    r = np.vstack([q, q[:1]]) if closed else q
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(r, axis=0), axis=1))])
    t = np.linspace(0, s[-1], n, endpoint=not closed)
    return np.stack([np.interp(t, s, r[:, k]) for k in range(r.shape[1])], 1)


def ccw(p):
    x, y = p[:, 0], p[:, 1]
    return p if np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y) > 0 else p[::-1]


def inset(p, d):
    """O contorno (anti-horário) recuado d para dentro."""
    e = np.roll(p, -1, 0) - p
    e /= np.linalg.norm(e, axis=1)[:, None] + 1e-12
    n = np.stack([-e[:, 1], e[:, 0]], 1)
    v = n + np.roll(n, 1, 0)
    v /= np.linalg.norm(v, axis=1)[:, None] + 1e-12
    return unfold(p, p + v * d, d)


def unfold(p, q, d):
    """Onde a curva é mais fechada que o recuo, os pontos passam uns pelos outros: junta-os na quina que sobra."""
    n = len(p)
    for _ in range(8):
        e, f = np.roll(p, -1, 0) - p, np.roll(q, -1, 0) - q
        back = (e * f).sum(1) <= 0
        if not back.any():
            break
        bad = back | np.roll(back, 1) | (np.abs(distance(p, q)) < abs(d) * .93)
        if bad.all():
            break
        q = q.copy()
        start = int(np.argmin(bad))                # um ponto bom, para dar a volta a partir dele
        k = 1
        while k < n:
            if not bad[(start + k) % n]:
                k += 1
                continue
            m = k
            while bad[(start + m) % n]:
                m += 1
            a, b = q[(start + k - 1) % n], q[(start + m) % n]
            for i in range(k, m):
                q[(start + i) % n] = a + (b - a) * (i - k + 1) / (m - k + 1)
            k = m
    return q


def within(line, q, d):
    """Traz para dentro do contorno, com folga d, os pontos de uma peça que passariam da beira."""
    q, e = np.array(q, float), 1e-5
    for _ in range(40):
        short = d - distance(line, q)
        if short.max() <= 1e-6:
            break
        up = np.stack([distance(line, q + v) - distance(line, q - v) for v in ([e, 0], [0, e])], 1) / (2 * e)
        q += up * np.clip(short, 0, .002)[:, None]
    return q


def merge(shapes):
    """O contorno de várias formas somadas."""
    pts, faces = [], []
    for q in shapes:
        faces.append(list(range(len(pts), len(pts) + len(q))))
        pts += [Vector(t) for t in ccw(np.asarray(q, float))]
    v, _, f, *_ = delaunay_2d_cdt(pts, [], faces, 1, 1e-7)
    v = np.array([t[:] for t in v])
    f = [t if np.cross(v[t[1]] - v[t[0]], v[t[2]] - v[t[0]]) > 0 else t[::-1] for t in f]
    edges = {(t[k], t[(k + 1) % 3]) for t in f for k in range(3)}
    after = {a: b for a, b in edges if (b, a) not in edges}
    first = at = max(after, key=lambda i: v[i][1])
    out = []
    while True:
        out.append(v[at])
        at = after[at]
        if at == first:
            return np.array(out)


def ribbon(line, widths):
    """Uma faixa de largura variável em volta de uma linha aberta."""
    t = np.gradient(line, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    n = np.stack([-t[:, 1], t[:, 0]], 1) * np.asarray(widths)[:, None] / 2
    return np.concatenate([line + n, (line - n)[::-1]])


def circle(x, y, r, n=72):
    a = np.arange(n) / n * 2 * np.pi
    return np.stack([x + np.cos(a) * r, y + np.sin(a) * r], 1)


def distance(p, q):
    """Distância de cada ponto de q à linha fechada p, positiva por dentro."""
    a, b = p, np.roll(p, -1, 0)
    d = b - a
    best = np.full(len(q), 9.)
    inside = np.zeros(len(q), bool)
    for i in range(len(p)):
        w = q - a[i]
        t = np.clip((w @ d[i]) / (d[i] @ d[i] + 1e-15), 0, 1)
        best = np.minimum(best, np.hypot(*(w - t[:, None] * d[i]).T))
        cross = (a[i][1] > q[:, 1]) != (b[i][1] > q[:, 1])
        inside ^= cross & (q[:, 0] < (d[i][0]) * (q[:, 1] - a[i][1]) / (d[i][1] + 1e-15) + a[i][0])
    return np.where(inside, best, -best)


# ---------------------------------------------------------------- malha: uma gaveta por material
class Shop:
    def __init__(self):
        self.parts = {}

    def add(self, mat, verts, faces, uv=None, normals=None):
        self.parts.setdefault(mat, []).append((np.array(verts, float).reshape(-1, 3), faces, uv, normals))

    def rings(self, mat, rings, close=(False, False), uv=None, around=True):
        """Liga anéis de mesmo tamanho; close: tampa o primeiro e o último."""
        n, v, f = len(rings[0]), np.concatenate(rings), []
        for r in range(len(rings) - 1):
            for k in range(n if around else n - 1):
                a, b = r * n + k, r * n + (k + 1) % n
                f.append((a, b, b + n, a + n))
        if close[0]:
            f.append(tuple(range(n))[::-1])
        if close[1]:
            f.append(tuple(range(len(v) - n, len(v))))
        self.add(mat, v, f, uv)

    def lathe(self, mat, profile, at, n=32, basis=None, wave=None, close=(False, True)):
        """Peça torneada: profile = [(raio, altura)]; wave(ângulo, i) estria o raio."""
        a = np.arange(n) / n * 2 * np.pi
        rings = []
        for i, (r, h) in enumerate(profile):
            q = r * (wave(a, i) if wave else 1)
            rings.append(place(np.stack([np.cos(a) * q, np.sin(a) * q, np.full(n, h)], 1), at, basis))
        self.rings(mat, rings, close)

    def slab(self, mat, outline, z0, z1, bevel=0, at=(0, 0, 0), basis=None, steps=3, bottom=False):
        """Chapa recortada, com a quina de cima arredondada."""
        p = ccw(np.array(outline, float))
        rows = [(0, z0)] + ([(bevel * (1 - math.cos(a)), z1 - bevel * (1 - math.sin(a))) for a in np.linspace(0, math.pi / 2, steps + 1)] if bevel else [(0, z1)])
        rings = []
        for d, z in rows:
            q = inset(p, d) if d else p
            rings.append(place(np.c_[q, np.full(len(q), z)], at, basis))
        self.rings(mat, rings, (bottom, True))

    def box(self, mat, center, size, bevel=.0008, basis=None, steps=2, r=None):
        """Bloco de cantos redondos (r: raio visto de cima)."""
        w, h, d = size
        self.slab(mat, rounded(w, h, r if r is not None else min(w, h) * .12), -d / 2, d / 2, min(bevel, d / 2, w / 3, h / 3), center, basis, steps, True)

    def tube(self, mat, path, radius, n=10, ends=True):
        path = np.array(path, float)
        rad = np.broadcast_to(radius, len(path))
        rings, side = [], None
        for i, p in enumerate(path):
            t = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
            t /= np.linalg.norm(t)
            side = np.cross(t, [0, 0, 1] if abs(t[2]) < .9 else [1, 0, 0]) if side is None else side - t * (side @ t)
            side /= np.linalg.norm(side)
            up = np.cross(side, t)
            a = np.arange(n) / n * 2 * np.pi
            rings.append(p + rad[i] * (np.cos(a)[:, None] * side + np.sin(a)[:, None] * -up))
        self.rings(mat, rings, (ends, ends))

    def screw(self, at, r=.0022, mat='cromado', basis=None, turn=.5, cross=False):
        self.lathe(mat, [(r, -.0004), (r, .0002), (r * .82, .0007), (r * .4, .0009), (.00001, .00095)], at, 16, basis)
        for k in range(2 if cross else 1):
            m = Matrix.Rotation(turn + k * math.pi / 2, 3, 'Z')
            b = np.array(m) if basis is None else np.array(basis) @ np.array(m)
            self.box('fenda', np.array(at, float) + (np.array(basis) @ [0, 0, .00072] if basis is not None else np.array([0, 0, .00072])), (r * (1.1 if cross else 1.5), r * .2, .0006), .00005, b, 1, 0)

    def text(self, mat, word, at, size, basis=None, turn=0):
        v, f = glyph(word)
        c, s = math.cos(turn), math.sin(turn)
        q = np.c_[(v[:, 0] * c - v[:, 1] * s) * size, (v[:, 0] * s + v[:, 1] * c) * size, np.zeros(len(v))]
        self.add(mat, place(q, at, basis), f)


def place(p, at, basis=None):
    p = np.asarray(p, float)
    return (p @ np.array(basis).T if basis is not None else p) + np.asarray(at, float)


def rounded(w, h, r, n=5):
    r = min(r, w / 2 - 1e-6, h / 2 - 1e-6)
    if r <= 0:
        return np.array([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]])
    out = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        out += [[cx + r * math.cos(math.radians(a0 + a)), cy + r * math.sin(math.radians(a0 + a))] for a in np.linspace(0, 90, n)]
    return np.array(out)


_glyphs = {}
glyph_cache_clear = _glyphs.clear
def glyph(word):
    """Letras de verdade, em malha: nítidas de qualquer distância. Centradas, altura das maiúsculas perto de 0,7."""
    if word not in _glyphs:
        c = bpy.data.curves.new('t', 'FONT')
        c.body, c.align_x, c.align_y, c.resolution_u = word, 'CENTER', 'CENTER', 2
        o = bpy.data.objects.new('t', c)
        bpy.context.scene.collection.objects.link(o)
        bpy.context.view_layer.update()
        me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        _glyphs[word] = (np.array([v.co[:] for v in me.vertices]), [tuple(p.vertices) for p in me.polygons])
        bpy.data.objects.remove(o)
    return _glyphs[word]


# ---------------------------------------------------------------- madeiras e pinturas
def noise(h, w, fy, fx, rng):
    """Manchas suaves: fy x fx pontos sorteados, esticados até h x w."""
    g = rng.random((fy + 3, fx + 3))
    y, x = np.linspace(1, fy + .999, h), np.linspace(1, fx + .999, w)
    iy, ix = y.astype(int), x.astype(int)
    ty, tx = smooth(y - iy)[:, None], smooth(x - ix)[None]
    a, b, c, d = g[iy][:, ix], g[iy][:, ix + 1], g[iy + 1][:, ix], g[iy + 1][:, ix + 1]
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty - .5


def grain(h, w, rng, lines=60, fibre=.5):
    """Veio de madeira ao comprido (na vertical): anéis largos, linhas e poros finos."""
    warp = noise(h, w, 5, 4, rng) * 1.1 + noise(h, w, 14, 7, rng) * .22
    u = np.linspace(0, 1, w)[None] * lines / 6 + warp * lines / 30
    ring = np.abs(((u + noise(h, w, 3, 30, rng) * .3) % 1) - .5) * 2
    return (ring - .5) * .55 + noise(h, w, 24, w // 3, rng) * fibre + noise(h, w, 70, w // 2, rng) * fibre * .6 + noise(h, w, 6, 9, rng) * .35


def tint(value, dark, light):
    t = np.clip(value * .8 + .5, 0, 1)[..., None]
    return np.array(dark) * (1 - t) + np.array(light) * t


def board(h, w, dark, light, seed, lines=60, pores=0., fibre=.5):
    rng = np.random.default_rng(seed)
    c = tint(grain(h, w, rng, lines, fibre), dark, light)
    if pores:
        p = noise(h, w, h // 14, w, rng) + noise(h, w, h // 30, w // 2, rng) * .5
        c *= 1 - pores * smooth((p - .32) / .2)[..., None]
    return c


def flame(h, w, seed, count=34, strength=1.):
    """Bordo tigrado, com as duas metades espelhadas no meio, como nas tampas de verdade."""
    rng = np.random.default_rng(seed)
    half = w // 2
    y = np.linspace(0, 1, h)[:, None]
    lean = np.linspace(0, 1, half)[None]
    phase = (y + lean * .05) * count + noise(h, half, 9, 3, rng) * 2.6 + noise(h, half, 30, 9, rng) * .7
    power = .55 + noise(h, half, 12, 4, rng) * .9
    s = np.sin(phase * 2 * np.pi)
    s = np.sign(s) * np.abs(s) ** .75 * np.clip(power, .15, 1.1)
    s = s + noise(h, half, 40, 90, rng) * .35 + grain(h, half, rng, 26, .25) * .32
    s = np.concatenate([s[:, ::-1], s], 1) * strength
    return np.pad(s, ((0, 0), (0, w - s.shape[1])), 'edge')


def paint_grid(h, w):
    x0, x1, y0, y1 = AREA
    return np.meshgrid(np.linspace(x0, x1, w), np.linspace(y1, y0, h))        # linha 0 no alto da imagem


def edge_map(outline, h, w):
    """Distância à beira do corpo em cada ponto da pintura."""
    a, b = h // 7, w // 7
    X, Y = paint_grid(a, b)
    d = distance(resample(outline, 150), np.stack([X.ravel(), Y.ravel()], 1)).reshape(a, b)
    return stretch(d, h, w)


def stretch(d, h, w):
    a, b = d.shape
    y, x = np.linspace(0, a - 1.001, h), np.linspace(0, b - 1.001, w)
    iy, ix = y.astype(int), x.astype(int)
    ty, tx = (y - iy)[:, None], (x - ix)[None]
    return (d[iy][:, ix] * (1 - tx) + d[iy][:, ix + 1] * tx) * (1 - ty) + (d[iy + 1][:, ix] * (1 - tx) + d[iy + 1][:, ix + 1] * tx) * ty


def ramp(t, stops):
    """Cores por distância: stops = [(posição, cor)]."""
    k = [s[0] for s in stops]
    return np.stack([np.interp(t, k, [s[1][c] for s in stops]) for c in range(3)], -1)


def stroke(px, X, Y, line, width, color, closed=False, soft=.00022):
    """Risca uma linha (ou preenche, com width None) na pintura, com a borda lisa."""
    line = np.asarray(line, float)
    xs, ys = X[0], Y[:, 0]
    def window(pts, pad):
        lo, hi = pts.min(0) - pad, pts.max(0) + pad
        return np.s_[np.searchsorted(-ys, -hi[1]):np.searchsorted(-ys, -lo[1]), np.searchsorted(xs, lo[0]):np.searchsorted(xs, hi[0])]
    box = window(line, (width or 0) + .002)
    x, y = xs[box[1]], ys[box[0]]
    if not len(x) or not len(y):
        return
    if width is None:
        gx, gy = np.meshgrid(x, y)
        d = -distance(line, np.stack([gx.ravel(), gy.ravel()], 1)).reshape(gx.shape)
    else:                                         # cada trecho só mexe nos pontos perto dele
        d = np.full((len(y), len(x)), 9.)
        for a, b in zip(line if closed else line[:-1], np.roll(line, -1, 0) if closed else line[1:]):
            w = window(np.stack([a, b]), width + .001)
            r, c = np.s_[w[0].start - box[0].start:w[0].stop - box[0].start], np.s_[w[1].start - box[1].start:w[1].stop - box[1].start]
            px_, py_ = xs[w[1]][None] - a[0], ys[w[0]][:, None] - a[1]
            v = b - a
            t = np.clip((px_ * v[0] + py_ * v[1]) / (v @ v + 1e-15), 0, 1)
            d[r, c] = np.minimum(d[r, c], np.hypot(px_ - t * v[0], py_ - t * v[1]) - width / 2)
    k = np.clip(.5 - d / soft, 0, 1)[..., None]
    px[box] = px[box] * (1 - k) + np.array(color) * k


def picture(name, px, folder):
    h, w = px.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=False)
    im.pixels.foreach_set(np.concatenate([np.clip(px, 0, 1)[::-1], np.ones((h, w, 1))], 2).astype(np.float32).ravel())
    im.filepath_raw = str(folder / f'{name}.png')
    im.file_format = 'PNG'
    im.save()
    return bpy.data.images.load(im.filepath_raw)


def linear(c):
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]


def material(name, color=(1, 1, 1), rough=.5, metal=0., coat=0., image=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*linear(color), 1)
    b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = rough, metal
    b.inputs['Coat Weight'].default_value, b.inputs['Coat Roughness'].default_value = coat, .04
    if image:
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = image
        t.extension = 'MIRROR'                    # o veio dobra sem emenda onde a madeira se repete
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    m.use_backface_culling = True
    return m


# ---------------------------------------------------------------- corpo
class Body:
    """Contorno, altura do tampo em cada ponto e o que vai por cima dele."""

    def __init__(self, outline, top=-.0068, back=-.0525, rise=0., carve=.055, arm=0., round_top=.0, round_back=.007, holes=(), hollow=None):
        self.line = ccw(outline)
        self.top, self.back, self.rise, self.carve, self.arm, self.round_top, self.round_back = top, back, rise, carve, arm, round_top, round_back
        self.holes, self.hollow = [ccw(np.asarray(h, float)) for h in holes], hollow
        self.coarse, self.dome = resample(self.line, 260), None

    def carved(self, d):
        d = np.maximum(d, 0)
        return self.rise * (smooth(d / self.carve) - 1) - self.rise * .22 * np.exp(-((d - .011) / .008) ** 2)

    def height(self, q, d=None):
        q = np.atleast_2d(np.asarray(q, float))[:, :2]
        z = np.full(len(q), self.top)
        if self.rise:
            d = distance(self.coarse, q) if d is None else d
            if self.dome is None:                  # a cúpula alisada: sem ela, o meio dos chifres vira um vinco
                gx, gy = np.meshgrid(np.arange(AREA[0], AREA[1], .002), np.arange(AREA[2], AREA[3], .002))
                f = self.carved(distance(self.coarse, np.stack([gx.ravel(), gy.ravel()], 1))).reshape(gx.shape)
                k = np.exp(-(np.arange(-12, 13) / 4.) ** 2 / 2)
                k /= k.sum()
                for _ in range(2):
                    f = np.stack([np.convolve(np.pad(r, 12, 'edge'), k, 'valid') for r in f]).T
                self.dome = f
            u, v = np.clip((q[:, 0] - AREA[0]) / .002, 0, self.dome.shape[1] - 1.001), np.clip((q[:, 1] - AREA[2]) / .002, 0, self.dome.shape[0] - 1.001)
            i, j, a, b, g = u.astype(int), v.astype(int), u % 1, v % 1, self.dome
            soft = (g[j, i] * (1 - a) + g[j, i + 1] * a) * (1 - b) + (g[j + 1, i] * (1 - a) + g[j + 1, i + 1] * a) * b
            w = smooth((d - .003) / .015)
            z = z + self.carved(d) * (1 - w) + soft * w
        if self.arm:
            z = z - self.arm * smooth((-q[:, 0] - .078) / .085) * np.exp(-((q[:, 1] + .715) / .095) ** 2)
        return z

    def on(self, x, y, lift=0.):
        return np.array([x, y, self.height([[x, y]])[0] + lift])

    def seat(self, x, y, r):
        """Apoio de uma peça redonda no tampo curvo: o ponto e os eixos que acompanham a inclinação dali."""
        q = np.concatenate([circle(x, y, r, 24), circle(x, y, r * .5, 24), [[x, y]]])
        z = self.height(q)
        a, b, c = np.linalg.lstsq(np.c_[q - [x, y], np.ones(len(q))], z, rcond=None)[0]
        up = np.array([-a, -b, 1.])
        up /= np.linalg.norm(up)
        right = np.array([1, 0, 0]) - up * up[0]
        right /= np.linalg.norm(right)
        return np.array([x, y, c]), np.stack([right, np.cross(up, right), up], 1)

    def rim(self, x, y, z):
        """O ponto da lateral mais perto de (x, y) e a direção para fora."""
        p = resample(self.line, 1400)
        i = int(np.argmin(np.hypot(*(p - [x, y]).T)))
        t = p[(i + 5) % len(p)] - p[i - 5]
        t /= np.linalg.norm(t)
        return (*p[i], z), (t[1], -t[0], 0)

    def sheet(self, ring, step, rows=()):
        """Rede de triângulos dentro de um contorno, sem as bocas. -> pontos, faces e onde começa cada boca"""
        n = len(ring)
        gx, gy = np.meshgrid(np.arange(AREA[0], AREA[1], step), np.arange(AREA[2], AREA[3], step))
        q = np.stack([gx.ravel(), gy.ravel()], 1)
        near = resample(ring, 260)
        q = q[distance(near, q) > (rows[-1] if len(rows) else 0) + step * .55]
        for k in rows:
            t = inset(resample(ring, max(90, int(230 - k * 3500))), k)
            q = np.concatenate([q, t[distance(near, t) > k * .93]])
        edges, pts, starts = [(i, (i + 1) % n) for i in range(n)], [*map(tuple, ring)], []
        for h in self.holes:
            q = q[distance(h, q) < -min(step * .45, .002)]
            m = len(pts)
            starts.append(m)
            edges += [(m + i, m + (i + 1) % len(h)) for i in range(len(h))]
            pts += [*map(tuple, h)]
        pts += [*map(tuple, q)]
        v, _, f, *_ = delaunay_2d_cdt([Vector(t) for t in pts], edges, [], 0, 1e-9)
        v = np.array([t[:] for t in v])[:, :2]
        assert len(v) == len(pts), 'pontos repetidos no tampo'
        mid = np.array([v[list(t)].mean(0) for t in f])
        ok = distance(ring, mid) > 0
        for h in self.holes:
            ok &= distance(h, mid) < 0
        return v, [tuple(t) if np.cross(v[t[1]] - v[t[0]], v[t[2]] - v[t[0]]) > 0 else tuple(t)[::-1] for t, k in zip(f, ok) if k], starts

    def inside(self, shop, uv):
        """O oco de verdade: espessura do tampo à vista na boca, lateral, fundo, reforços e barras."""
        wall, thick = .0026, .0030
        p = resample(inset(self.line, wall), 180)
        n = len(p)
        floor = self.back + .0028
        for h in self.holes:                       # o corte da madeira na boca
            z = self.height(h)
            m = len(h)
            shop.rings('corte', [np.c_[h, z], np.c_[h, z - thick]], uv=np.tile(np.stack([np.arange(m) / m * 6, np.zeros(m)], 1), (2, 1)))
        v, f, _ = self.sheet(p, .016)              # o tampo visto por dentro
        shop.add('avesso', np.c_[v, self.height(v) - thick], [t[::-1] for t in f], uv(v))
        shop.add('chao', np.c_[p, np.full(n, floor)], [tuple(range(n))], uv(p))
        length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        ceiling = self.height(p) - thick
        ring = lambda d, z: np.c_[inset(p, d) if d else p, np.broadcast_to(z, n)]
        wide = lambda rows: np.concatenate([np.stack([length * 1.8, np.full(n, r[:, 2].mean() * 5 + .5)], 1) for r in rows])
        rows = [ring(0, ceiling), ring(0, floor)]
        shop.rings('parede', rows, uv=wide(rows))
        slots = np.tile(np.stack([length / .0072, np.zeros(n)], 1), (3, 1))
        shop.rings('reforco', [ring(0, floor + .013), ring(.0035, floor + .011), ring(.0065, floor - .0002)], uv=slots)
        shop.rings('reforco', [ring(.0065, ceiling + .0002), ring(.0035, ceiling - .011), ring(0, ceiling - .013)], uv=slots)
        def across(y, pad=.006):                   # de parede a parede numa altura
            hit = [a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) for a, b in zip(p, np.roll(p, -1, 0)) if (a[1] - y) * (b[1] - y) < 0]
            return min(hit) + pad, max(hit) - pad
        def bar(a, b, w, h, z, up=1, mat='barra'):
            """Barra de reforço de a até b, colada em z, com a crista arredondada e as pontas rebaixadas."""
            a, b = np.array(a, float), np.array(b, float)
            t = (b - a) / np.linalg.norm(b - a)
            s = np.array([-t[1], t[0]])
            rows = []
            for k in np.linspace(0, 1, 13):
                c, g = a + (b - a) * k, h * (.25 + .75 * float(smooth(min(k, 1 - k) / .16)))
                shape = [(-w / 2, -.0004), (-w / 2, g * .6), (-w * .22, g), (w * .22, g), (w / 2, g * .6), (w / 2, -.0004)]
                rows.append(np.array([[*(c + s * u), z + up * e] for u, e in (shape if up > 0 else shape[::-1])]))
            if np.dot(np.cross(rows[6][1] - rows[6][2], rows[7][2] - rows[6][2]), [0, 0, up]) + np.dot(np.cross(rows[6][2] - rows[6][3], rows[7][2] - rows[6][2]), [0, 0, up]) > 0:
                rows = [r[::-1] for r in rows]     # a face fica para fora, seja qual for o rumo da barra
            shop.rings(mat, rows, (True, True), np.concatenate([np.stack([np.full(6, k * 1.5), np.arange(6) * .08], 1) for k in np.linspace(0, 1, 13)]))
        self.hollow(shop, dict(p=p, floor=floor, across=across, bar=bar, thick=thick, uv=uv, ceiling=lambda q: self.height(q) - thick))

    def build(self, shop, binding=0., back_binding=0.):
        p, n = self.line, len(self.line)
        uv = lambda q: np.stack([(q[:, 0] - AREA[0]) / (AREA[1] - AREA[0]), (q[:, 1] - AREA[2]) / (AREA[3] - AREA[2])], 1)
        edge = self.height(p, np.zeros(n))
        up = lambda d, dz: np.c_[inset(p, d) if d else p, edge + dz]
        down = lambda d, dz: np.c_[inset(p, d) if d else p, np.full(n, self.back + dz)]
        rb = self.round_back
        low = [down(rb * (1 - math.sin(a)), rb * (1 - math.cos(a))) for a in np.linspace(0, math.pi / 2, 5)]
        if back_binding:
            low = [down(.0022, 0), down(.0008, 0), down(0, .0008), down(0, back_binding)]
        length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.vstack([p, p[:1]]), axis=0), axis=1))])
        def side_uv(rings):                       # o lado corre ao comprido do veio
            return np.concatenate([np.stack([r[:, 2] * 5 + .5, length[:n] * 1.8], 1) for r in rings])
        back = low[0]
        shop.add('fundo', back, [tuple(range(n))[::-1]], np.stack([back[:, 0] * 2.4 + .5, back[:, 1] * 1.8], 1))
        if binding:
            walls = [low[-1], up(0, -binding)]
            if back_binding:
                shop.rings('friso', low)
            else:
                walls = [*low, up(0, -binding)]
            shop.rings('lado', walls, uv=side_uv(walls))
            last = up(.0024, 0)
            shop.rings('friso', [up(0, -binding), up(0, -.0007), up(.0002, -.0002), up(.0007, 0), last])
        else:
            r = self.round_top or .003
            walls = [*low, up(0, -r)]
            shop.rings('lado', walls, uv=side_uv(walls))
            arc = [up(r * (1 - math.cos(a)), -r * (1 - math.sin(a))) for a in np.linspace(0, math.pi / 2, 7)]
            last = arc[-1]
            shop.rings('tampo', arc, uv=uv(np.concatenate(arc)))
        # o tampo: uma rede de pontos que acompanha a curva; a curva da beira pede anéis, não quadrados
        rows = [.002, .004, .0065, .009, .012, .0155, .0195, .024, .029] if self.rise else []
        flat, faces, _ = self.sheet(last[:, :2], .007 if self.rise or self.arm else .02, rows)
        z = self.height(flat, np.maximum(0, distance(self.coarse, flat)) if self.rise else None)
        z[:n] = last[:, 2]
        e = .004                                   # a inclinação medida na própria curva: o brilho corre liso
        spot = within(self.coarse, flat, .0045)
        lean = np.stack([(self.height(spot + v) - self.height(spot - v)) / (2 * e) for v in ([e, 0], [0, e])], 1)
        up = np.c_[-lean, np.ones(len(flat))]
        shop.add('tampo', np.c_[flat, z], faces, uv(flat), up / np.linalg.norm(up, axis=1)[:, None])
        if self.hollow:
            self.inside(shop, uv)


# ---------------------------------------------------------------- braço, trastes e marcas
def neck(shop, data, end, heel=None):
    """O braço medido (assets/guitarras/braco.json): as mãos foram resolvidas nele, e ele é o mesmo em todas."""
    cuts = [c for c in data['neck'] if c['back'][3] > -.03]
    ys = [0.004, *[c['y'] for c in cuts]]
    at = lambda y, key: np.array([np.interp(-y, [-c['y'] for c in cuts], [k if np.isscalar(k) else k[i] for k in [c[key] for c in cuts]]) for i in range(1 if key == 'half' else 7)])
    half = lambda y: cuts[-1]['half'] + (cuts[-1]['half'] - cuts[-3]['half']) / (cuts[-1]['y'] - cuts[-3]['y']) * (y - cuts[-1]['y']) if y < cuts[-1]['y'] else at(y, 'half')[0]
    under = BOARD - .0052
    rows, uvs = [], []
    for y in [*[t for t in np.linspace(.004, end, 26)]]:
        h, back = half(y) - .0002, at(y, 'back')
        deep = 1 + (smooth((heel[0] - y) / heel[1]) * heel[2] if heel else 0)
        pts = np.array([[-1, under], [-.985, under - .003], *[[u, under + (b - under) * deep] for u, b in zip(np.linspace(-.9, .9, 7), back)], [.985, under - .003], [1, under]])
        ring = curve(pts * [h, 1], 25, False)
        rows.append(np.c_[ring[:, 0], np.full(25, y), ring[:, 1]])
        uvs.append(np.stack([ring[:, 0] * 6 + .5, np.full(25, y * 1.8)], 1))
    shop.rings('braco', rows, (True, True), np.concatenate(uvs))
    # escala, com a beira quebrada; o fim um pouco depois do último traste
    last = -fret_at(FRETS) - .0055
    edge = lambda d, z: np.array([[-half(0) + d, 0, z], [half(0) - d, 0, z], [half(last) - d, last, z], [-half(last) + d, last, z]])[[0, 3, 2, 1]]
    rings = [edge(0, under), edge(0, BOARD - .0007), edge(.0007, BOARD)]
    uv = np.concatenate([np.stack([r[:, 0] * 8 + .5, r[:, 1] * 1.5 + 1], 1) for r in rings])
    shop.rings('escala', rings, (True, True), uv)
    for n in range(1, FRETS + 1):
        y, w = -fret_at(n), half(-fret_at(n)) - .0004
        a = np.linspace(0, math.pi, 7)
        x = np.array([-w, -w + .0012, w - .0012, w])
        shop.rings('traste', [np.c_[np.full(7, t), y + np.cos(a) * .00125, BOARD - .0002 + np.sin(a) * (.0012 if 0 < i < 3 else .0002)] for i, t in enumerate(x)], around=False)
    # capotraste de osso, com os sulcos das cordas
    w = half(0) + .0001
    shop.slab('osso', [[-w, -.0002], [w, -.0002], [w, .0044], [-w, .0044]], under, .0012, .0009)
    for s in data['strings']:
        shop.box('fenda', (s['nut'][0], .0021, .00125), (s['radius'] * 1.1, .0036, .0001), 0, None, 1, 0)
    return half


MARKS = (3, 5, 7, 9, 12, 15, 17, 19, 21)
def marks(shop, style, half, mat='perola'):
    z = BOARD + .00016
    for n in ((1, *MARKS) if style == 'blocos' else MARKS):
        a, b = -fret_at(n - 1), -fret_at(n)
        y, gap = (a + b) / 2, a - b
        if style == 'trapezios':
            w, t = half(y) * .78, min(gap * .36, .0085)
            shop.slab(mat, [[-w, y - t], [w * .97, y - t * .82], [w * .97, y + t * .82], [-w, y + t]], z - .0002, z, .00008, steps=1)
        elif style == 'blocos':
            w, t = half(y) * .72, min(gap * .34, .0085)
            shop.slab(mat, rounded(2 * w, 2 * t, .0008) + [0, y], z - .0002, z, .00008, steps=1)
        elif style == 'lascas':                  # triângulos na beira grave
            w, t = half(y), min(gap * .4, .010)
            shop.slab(mat, [[-w * .9, y - t], [-w * .9 + (2.0 if n == 12 else 1.0) * w * .8, y - t], [-w * .9, y + t]], z - .0002, z, .00008, steps=1)
        else:
            r = .0031 if style == 'pontos' else .0024
            for x in ((-half(y) * .5, half(y) * .5) if n == 12 else (0,)):
                shop.lathe(mat, [(r, z - .0002), (r, z)], (x, y, 0), 24)
        for x in ((-.0028, .0028) if n == 12 else (0,)):                      # as marcas do lado, para quem toca
            shop.lathe('marca', [(.0011, 0), (.0011, .00015)], (-half(y) - .00002, y + x, BOARD - .0028), 10, [[0, 0, -1], [0, 1, 0], [1, 0, 0]])


# ---------------------------------------------------------------- paleta e tarraxas
def tilt(q, slope, drop=0.):
    """Deita a paleta para trás a partir do capotraste."""
    q = np.asarray(q, float)
    y = q[:, 1]
    q = q.copy()
    q[:, 2] += -slope * np.maximum(0, y) - drop * smooth(y / .022)
    return q


def headstock(shop, outline, slope, drop, front, thick=.0135, binding=False):
    p = resample(ccw(curve(outline, 200)), 160)
    top = BOARD - .0038
    ring = lambda d, z: tilt(np.c_[inset(p, d) if d else p, np.full(len(p), z)], slope, drop)
    side = [ring(.0015, top - thick), ring(0, top - thick + .0015), ring(0, top - (.003 if binding else .0006))]
    uv = np.concatenate([np.stack([r[:, 0] * 6 + .5, r[:, 1] * 1.8], 1) for r in side])
    shop.rings('braco', side, (True, False), uv)
    if binding:
        shop.rings('friso', [ring(0, top - .003), ring(0, top - .0004), ring(.0004, top), ring(.0018, top)])
        face = ring(.0018, top)
    else:
        face = ring(.0006, top)
        shop.rings(front, [ring(0, top - .0006), face], uv=np.concatenate([np.stack([r[:, 0] * 6 + .5, r[:, 1] * 1.8], 1) for r in (ring(0, top), face)]))
    shop.add(front, face, [tuple(range(len(face)))], np.stack([face[:, 0] * 6 + .5, face[:, 1] * 1.8], 1))
    return lambda x, y, lift=0.: tilt([[x, y, top + lift]], slope, drop)[0]


def tuner(shop, face, x, y, side, reach, slope, thick=.0135, metal='cromado', button='creme', style='rim'):
    """Uma tarraxa: bucha e pino na frente, caixa atrás, botão para fora. -> altura em que a corda se enrola."""
    a = math.atan(slope)
    lean = np.array([[1, 0, 0], [0, math.cos(a), math.sin(a)], [0, -math.sin(a), math.cos(a)]])
    at = face(x, y)
    if style == 'moderna':
        shop.lathe(metal, [(.0068, -.0002), (.0068, .0012), (.0058, .0022), (.0040, .0024)], at, 6, lean)
    shop.lathe(metal, [(.0058, -.0002), (.0058, .0010), (.0050, .0019), (.0036, .0021)], at, 28, lean)
    shop.lathe(metal, [(.0032, .0010), (.0032, .0052), (.0027, .0062), (.0027, .0080), (.0033, .0088), (.0033, .0102), (.0026, .0110)], at, 22, lean)
    back = at + lean @ np.array([0, 0, -thick])
    shop.box(metal, back + lean @ np.array([side * .001, 0, -.0045]), (.0165, .0135, .0092), .0026, lean, 3, .0045)
    shop.screw(back + lean @ np.array([-side * .010, .0, -.0008]), .0018, metal, lean @ np.diag([1, -1, -1.]))
    # eixo e botão, com o eixo no meio da caixa
    out = np.array([[0, 0, side], [0, 1, 0], [-side, 0, 0]], float)
    edge = back + lean @ np.array([side * .009, 0, -.0045])
    long = max(.003, reach)
    shop.lathe(metal, [(.0032, 0), (.0032, .002), (.0021, .0028), (.0021, long)], edge, 16, lean @ out)
    tip = edge + lean @ np.array([side * long, 0, 0])
    flat = lean @ out
    if style == 'moderna':
        shape = curve(mm([[0, -5], [7, -8.5], [15, -8], [18, 0], [15, 8], [7, 8.5], [0, 5]]), 40)
        t = .0062
    elif style == 'tulipa':
        shape = curve(mm([[0, -4], [4, -8], [11, -10.5], [17, -8], [18.5, -3], [17, 0], [18.5, 3], [17, 8], [11, 10.5], [4, 8], [0, 4]]), 48)
        t = .0068
    else:
        shape = curve(mm([[0, -4], [5, -8.5], [13, -11], [19, -9.5], [20.5, 0], [19, 9.5], [13, 11], [5, 8.5], [0, 4]]), 44)
        t = .0064
    p = ccw(shape)
    turn = np.array([[side, 0, 0], [0, math.cos(.5), -math.sin(.5) * side], [0, math.sin(.5) * side, math.cos(.5)]])
    rows = [(.0022, -t / 2), (.0007, -t / 2 + .0007), (0, -t / 6), (0, t / 6), (.0007, t / 2 - .0007), (.0022, t / 2)]
    rings = [place(np.c_[inset(p, d) if d else p, np.full(len(p), z)], tip, lean @ turn) for d, z in rows]
    if np.linalg.det(turn) < 0:
        rings = [r[::-1] for r in rings]
    shop.rings(button, rings, (True, True))
    return [round(float(c), 5) for c in at + lean @ np.array([0, 0, .0071])]


# ---------------------------------------------------------------- captadores
def humbucker(shop, body, y, strings, top, cover='cromado', ring='creme', poles=1, slant=0.):
    x = [s['nut'][0] + (s['bridge'][0] - s['nut'][0]) * (-y / SCALE) for s in strings]
    c = (x[0] + x[-1]) / 2
    base = body.height([[c, y]])[0]
    if ring:
        shop.slab(ring, rounded(.0905, .0455, .004) + [c, y], base - .004, min(top - .0022, base + .0055), .0012)
        for sx in (-1, 1):
            for sy in (-1, 1):
                shop.screw((c + sx * .0415, y + sy * .0190, min(top - .0022, base + .0055)), .0016, turn=sx * .7 + sy)
    w, h = .0692, .0372
    if cover == 'bobinas':                       # duas bobinas à mostra
        shop.slab('preto', rounded(w, h, .003) + [c, y], base - .003, top - .0030, .0006)
        for k, n in ((-1, 'preto'), (1, 'preto')):
            shop.slab(n, rounded(w - .0015, h / 2 - .0009, .0082) + [c, y + k * h / 4], base, top - .0006, .0012, steps=4)
            for px in x:
                if k > 0:
                    shop.lathe('cromado', [(.0024, -.001), (.0024, .0003), (.0020, .0006)], (px, y + k * h / 4, top - .0006), 16)
                else:
                    shop.lathe('cromado', [(.0026, -.001), (.0026, .0004), (.0022, .0007)], (px, y + k * h / 4, top - .0006), 6)
        return
    shop.slab(cover, rounded(w, h, .0032) + [c, y], base - .003, top - .0004, .0016, steps=5)
    side = -1 if poles > 0 else 1
    for i, px in enumerate(x):
        shop.screw((px, y + side * h * .27, top - .0004), .0023, 'cromado', turn=.4 + i * 1.3)


def single(shop, body, y, strings, top, slant=0., cover='capa'):
    x = np.array([s['nut'][0] + (s['bridge'][0] - s['nut'][0]) * (-y / SCALE) for s in strings])
    c = (x[0] + x[-1]) / 2
    base = body.height([[c, y]])[0]
    m = np.array(Matrix.Rotation(slant, 3, 'Z'))
    at = np.array([c, y, 0])
    shop.slab(cover, rounded(.0695, .0178, .0089, 9), base, top - .0008, .0018, at, m, 5)
    for sx in (-1, 1):
        shop.screw(at + m @ [sx * .0392, 0, base + .0016], .0018, turn=sx, cross=True)
    for px in x:
        shop.lathe('ima', [(.0024, 0), (.0024, .0006), (.0021, .0008)], at + m @ [(px - c) / math.cos(slant), 0, top - .0008], 16)


# ---------------------------------------------------------------- pontes
def tom_bridge(shop, body, strings, metal='cromado'):
    """Ponte de seis carrinhos e o cordal, com as alturas certas das cordas."""
    y = -SCALE
    z = strings[0]['bridge'][2]
    base = body.height([[0, y]])[0]
    bar = rounded(.0925, .0118, .0058, 9) + [0, y]
    shop.slab(metal, bar, z - .0072, z - .0014, .0013, steps=4, bottom=True)
    for s in strings:
        x = s['bridge'][0]
        shop.box('fenda', (x, y, z - .00135), (.0078, .0072, .0003), .0001, None, 1, .0008)
        ridge = [np.array([[x + k, y - .0034, z - .0018], [x + k, y - .0004, z + .0000], [x + k, y + .0004, z + .0000], [x + k, y + .0034, z - .0018]]) for k in (.0032, -.0032)]
        shop.rings('niquel', ridge, (True, True), around=False)
        shop.lathe('cromado', [(.0013, 0), (.0013, .0022), (.0008, .0025)], (x, y + .0058, z - .0040), 10, [[1, 0, 0], [0, 0, 1], [0, -1, 0]])
    for sx in (-1, 1):
        shop.lathe(metal, [(.0036, 0), (.0036, .004), (.0092, .0042), (.0092, .0062), (.0036, .0064), (.0036, .008)], (sx * .0395, y, base - .0005), 28, wave=lambda a, i: 1 + (.025 * np.sign(np.sin(a * 14)) if i in (2, 3) else 0))
        shop.screw((sx * .0395, y, z - .0012), .0030, metal, turn=sx)
    # cordal
    ty = strings[0]['tail'][1]
    tb = body.height([[0, ty]])[0]
    t = max(z - .0052, tb + .0085)
    shape = curve(mm([[-52, 0], [-49, 7.5], [-40, 8], [-28, 6.8], [28, 6.8], [40, 8], [49, 7.5], [52, 0], [49, -7.5], [40, -8], [-40, -8], [-49, -7.5]]), 72) + [0, ty]
    shop.slab(metal, shape, t - .0085, t + .0012, .0034, steps=5, bottom=True)
    for sx in (-1, 1):
        shop.lathe(metal, [(.0070, -.001), (.0070, .0005), (.0064, .0010)], (sx * .0425, ty, tb), 28)
        shop.lathe(metal, [(.0058, 0), (.0058, .0016), (.0050, .0024), (.0001, .0026)], (sx * .0425, ty, t + .0010), 28)
        shop.box('fenda', (sx * .0425, ty, t + .0037), (.0095, .0015, .0006), .0001, np.array(Matrix.Rotation(sx * .5, 3, 'Z')), 1, 0)
    return t - .003


def trem_bridge(shop, body, strings, metal='cromado', arm=True):
    """Ponte com alavanca: chapa, seis carrinhos dobrados e parafusos."""
    y, z = -SCALE, strings[0]['bridge'][2]
    base = body.height([[0, y]])[0]
    shop.slab(metal, rounded(.0850, .0400, .002) + [0, y - .0095], base + .0016, base + .0036, .0006, bottom=True)
    for i in range(6):
        shop.screw((-.0355 + i * .0142, y + .0075, base + .0036), .0024, metal, turn=i * .9, cross=True)
    for s in strings:
        x = s['bridge'][0]
        shop.box(metal, (x, y - .0125, z - .0032), (.0098, .0225, .0026), .0008, None, 3, .001)
        shop.box(metal, (x, y - .0008, z - .0016), (.0098, .0030, .0033), .0013, None, 4, .001)
        shop.box('fenda', (x, y - .0125, z - .0018), (.0030, .0100, .0002), .00005, None, 1, .0014)
        for k in (-.0033, .0033):
            shop.lathe('niquel', [(.0013, -.004), (.0013, .0012), (.0009, .0014)], (x + k, y - .0055, z - .0022), 6)
        shop.lathe('niquel', [(.0010, 0), (.0010, .010)], (x, y - .0235, z - .0034), 8, [[1, 0, 0], [0, 0, -1], [0, 1, 0]])
    shop.box(metal, (0, y - .0282, base + .0060), (.0850, .0022, .0080), .0008, None, 2, .0004)
    if arm:
        a = np.array([.0400, y - .015, base + .004])
        path = curve([a, a + [.002, -.002, .008], a + [.008, -.012, .014], a + [.022, -.05, .019], a + [.038, -.115, .020]], 26, False)
        shop.tube('cromado', path, .0024, 12)
        shop.tube('capa', path[-1] + (path[-1] - path[-2]) / np.linalg.norm(path[-1] - path[-2]) * np.array([[0], [.0015], [.020], [.0225]]), [.0028, .0036, .0044, .002], 16)


def lock_bridge(shop, body, strings, metal='grafite'):
    """Ponte flutuante de travas, com afinadores finos."""
    y, z = -SCALE, strings[0]['bridge'][2]
    base = body.height([[0, y]])[0]
    shop.slab('fenda', rounded(.0980, .0780, .004) + [0, y - .025], base - .0002, base + .0003, .0001, steps=1)
    shop.slab(metal, curve(mm([[-46, 9], [-40, 11], [40, 11], [46, 9], [44, -14], [40, -20], [40, -42], [-40, -42], [-40, -20], [-44, -14]]), 90) + [0, y], base + .0012, base + .0040, .0010, bottom=True)
    for sx in (-1, 1):
        shop.lathe(metal, [(.0052, 0), (.0052, .0052), (.0042, .0062)], (sx * .0372, y + .0110, base), 6)
    for i, s in enumerate(strings):
        x = s['bridge'][0]
        shop.box(metal, (x, y - .0075, z - .0030), (.0104, .0190, .0052), .0012, None, 3, .0012)
        shop.box('niquel', (x, y - .0005, z - .0014), (.0078, .0044, .0028), .0013, None, 3, .001)
        shop.lathe('niquel', [(.0020, 0), (.0020, .012), (.0014, .0125)], (x, y - .0170, z - .0030), 6, [[1, 0, 0], [0, 0, -1], [0, 1, 0]])
        shop.lathe(metal, [(.0036, -.004), (.0040, -.003), (.0040, .0035), (.0034, .0045), (.0001, .0046)], (x, y - .0375, base + .0100), 24, wave=lambda a, k: 1 + (.05 * np.sin(a * 12) if k in (1, 2) else 0))
    shop.box(metal, (0, y - .0375, base + .0052), (.0800, .0085, .0040), .001, None, 2, .001)
    a = np.array([.0425, y - .012, base + .004])
    path = curve([a, a + [.002, -.002, .009], a + [.008, -.012, .015], a + [.020, -.05, .020], a + [.034, -.120, .021]], 26, False)
    shop.tube(metal, path, .0027, 12)
    shop.lathe(metal, [(.0055, 0), (.0055, .0045), (.0046, .0055)], a - [0, 0, .001], 24, wave=lambda t, k: 1 + .04 * np.sin(t * 16))


def flat_bridge(shop, body, strings, wood='escala'):
    """Cavalete de violão: madeira, rastilho de osso e seis pinos."""
    y, z = -SCALE, strings[0]['bridge'][2]
    t = body.top
    shape = curve(mm([[-82, 3], [-60, 6], [-42, 14], [-20, 15.5], [20, 15.5], [42, 14], [60, 6], [82, 3], [83, -6], [60, -10], [42, -20], [0, -22], [-42, -20], [-60, -10], [-83, -6]]), 110) + [0, y - .006]
    p = ccw(shape)
    lift = lambda q: t + .0028 + .0052 * smooth((.066 - np.abs(q[:, 0])) / .026)
    rings = [np.c_[p, np.full(len(p), t - .0003)], np.c_[p, lift(p) - .001], np.c_[inset(p, .001), lift(p)], np.c_[inset(p, .0024), lift(p) + .0003]]
    uv = np.concatenate([np.stack([r[:, 1] * 6 + .5, r[:, 0] * 2 + .5], 1) for r in rings])
    shop.rings(wood, rings, (False, True), uv)
    slope = lambda x: -.0026 * (x / .036)
    shop.rings('osso', [np.array([[x, y - .0016 + slope(x), t + .004], [x, y - .0014 + slope(x), z - .0008], [x, y + slope(x), z], [x, y + .0014 + slope(x), z - .0008], [x, y + .0016 + slope(x), t + .004]]) for x in np.linspace(.037, -.037, 14)], (True, True), around=False)
    for s in strings:
        x = s['tail'][0]
        shop.lathe('osso', [(.0028, 0), (.0040, .0006), (.0044, .0022), (.0038, .0038), (.0018, .0048), (.0001, .0049)], (x, s['tail'][1], t + .0082), 20)
        shop.lathe('marca', [(.0011, 0), (.0010, .00025)], (x, s['tail'][1], t + .0130), 12)
    return t


# ---------------------------------------------------------------- botões e o resto
def knob(shop, at, style='cartola', value=8., word=None, basis=None):
    """Botão de volume ou tom, torneado, com os números de verdade em volta."""
    at = np.asarray(at, float)
    lift = lambda h: at + (np.array(basis) @ [0, 0, h] if basis is not None else np.array([0, 0, h]))
    turn = lambda v: math.radians(228 - v * 27.6)
    face = -turn(value) + math.pi / 2             # o número em `value` fica no alto
    if style == 'cartola':                       # dourado, de saia larga, com o disco refletor e o ponteiro
        shop.lathe('ouro', [(.0136, -.0012), (.0136, .0010), (.0132, .0014), (.0118, .0022), (.0098, .0036), (.0086, .0050), (.0080, .0062)], at, 64, basis)
        flutes = lambda a, i: 1 + (.022 * np.sin(a * 36) if 1 <= i <= 4 else 0)
        shop.lathe('ouro', [(.0080, .0060), (.0080, .0068), (.0079, .0104), (.0077, .0132), (.0073, .0141), (.0066, .0145)], at, 144, basis, flutes)
        shop.lathe('refletor', [(.0064, .0145), (.0062, .0142), (.0001, .0140)], at, 48, basis)
        for i in range(11):
            a = turn(i) + face
            r = .0112
            slope = Matrix.Rotation(a - math.pi / 2, 3, 'Z') @ Matrix.Rotation(-.62, 3, 'X')
            m = np.array(slope) if basis is None else np.array(basis) @ np.array(slope)
            shop.text('letra', str(i), lift(0) + (np.array(basis) if basis is not None else np.eye(3)) @ [math.cos(a) * r, math.sin(a) * r, .00315], .0030, m)
        shop.slab('niquel', mm([[-1.5, 0], [1.5, 0], [.5, 17.5], [-.5, 17.5]]), .0002, .0007, 0, at, basis)
    elif style == 'saia':                        # plástico, de saia com números
        shop.lathe('capa', [(.0122, .0002), (.0122, .0012), (.0116, .0021), (.0088, .0032), (.0074, .0046)], at, 64, basis)
        shop.lathe('capa', [(.0074, .0044), (.0072, .0060), (.0066, .0126), (.0062, .0138), (.0054, .0143), (.0001, .0144)], at, 120, basis, lambda a, i: 1 + (.030 * np.sin(a * 20) if 1 <= i <= 2 else 0))
        for i in range(1, 11):
            a = turn(i) + face
            m = np.array(Matrix.Rotation(a - math.pi / 2, 3, 'Z') @ Matrix.Rotation(-.36, 3, 'X'))
            shop.text('tinta', str(i), at + [math.cos(a) * .0102, math.sin(a) * .0102, .00285], .0024, m if basis is None else np.array(basis) @ m)
        if word:
            shop.text('tinta', word, lift(.0146), .0026, basis)
    elif style == 'preta':                       # cartola preta com refletor prateado
        shop.lathe('preto', [(.0134, -.0012), (.0134, .0011), (.0128, .0016), (.0112, .0026), (.0094, .0040), (.0084, .0054), (.0080, .0062)], at, 64, basis)
        shop.lathe('preto', [(.0080, .0060), (.0080, .0068), (.0078, .0106), (.0076, .0132), (.0072, .0140), (.0064, .0143)], at, 144, basis, lambda a, i: 1 + (.022 * np.sin(a * 36) if 1 <= i <= 4 else 0))
        shop.lathe('niquel', [(.0063, .0143), (.0060, .0147), (.0001, .0148)], at, 48, basis)
        for i in range(11):
            a = turn(i) + face
            m = np.array(Matrix.Rotation(a - math.pi / 2, 3, 'Z') @ Matrix.Rotation(-.6, 3, 'X'))
            shop.text('osso', str(i), at + (np.eye(3) if basis is None else np.array(basis)) @ [math.cos(a) * .0108, math.sin(a) * .0108, .00345], .0029, m if basis is None else np.array(basis) @ m)
    else:                                        # metal recartilhado
        shop.lathe('grafite', [(.0094, -.0012), (.0096, .0010), (.0096, .0120), (.0090, .0134), (.0078, .0142), (.0001, .0148)], at, 180, basis, lambda a, i: 1 + (.020 * np.sign(np.sin(a * 45)) if 1 <= i <= 2 else 0))
        a = turn(value)
        t = np.eye(3) if basis is None else np.array(basis)
        shop.box('osso', at + t @ [math.cos(a) * .0062, math.sin(a) * .0062, .0143], (.0050, .0010, .0006), .0001, t @ np.array(Matrix.Rotation(a, 3, 'Z')), 1, .0004)


def toggle(shop, at, plate=None, tip='creme', tilt_to=.35, basis=None):
    """Chave de três posições."""
    at, m = np.asarray(at, float), np.eye(3) if basis is None else np.asarray(basis, float)
    if plate:
        shop.lathe(plate, [(.0178, -.0030), (.0178, .0009), (.0172, .0014), (.0075, .0014)], at, 56, m)
        shop.text('letra', 'GRAVE', at + m @ [-.0002, .0125, .0016], .0030, m)
        shop.text('letra', 'AGUDO', at + m @ [-.0002, -.0125, .0016], .0030, m)
    shop.lathe('cromado', [(.0062, -.0020), (.0066, .0016), (.0066, .0034), (.0056, .0042), (.0036, .0044), (.0030, .0032)], at, 36, m, lambda a, i: 1 + (.03 * np.sin(a * 18) if i in (1, 2) else 0))
    d = m @ [0, math.sin(tilt_to), math.cos(tilt_to)]
    p = at + m @ [0, 0, .003]
    shop.tube('cromado', [p, p + d * .012], .0014, 10)
    shop.tube(tip, p + d * np.array([[.010], [.0115], [.0165], [.0200], [.0212]]), [.0021, .0032, .0036, .0028, .0009], 18)


def blade(shop, at, turn=0.):
    """Chave de cinco posições."""
    m = np.array(Matrix.Rotation(turn, 3, 'Z'))
    shop.box('fenda', np.asarray(at) + [0, 0, .0002], (.0028, .030, .0004), .0001, m, 1, .001)
    p = np.asarray(at, float)
    shop.box('cromado', p + m @ [0, -.006, .004], (.0014, .0050, .010), .0003, m, 1, .0002)
    shop.box('capa', p + m @ [0, -.006, .0125], (.0062, .0105, .0115), .0022, m, 4, .0022)
    for k in (-.0205, .0205):
        shop.screw(p + m @ [0, k, .0002], .0020, turn=k * 40, cross=True)


def strap(shop, at, out, metal='cromado'):
    """Pino da correia, virado para `out`."""
    o = np.asarray(out, float) / np.linalg.norm(out)
    s = np.cross([0, 0, 1], o)
    basis = np.stack([s, np.cross(o, s), o], 1)
    shop.lathe(metal, [(.0062, -.0024), (.0062, .0008), (.0034, .0026), (.0030, .0070), (.0056, .0096), (.0064, .0112), (.0052, .0124), (.0001, .0128)], at, 28, basis)


def jack(shop, at, out, metal='cromado', plate=True):
    o = np.asarray(out, float) / np.linalg.norm(out)
    s = np.cross([0, 0, 1], o)
    basis = np.stack([s, np.cross(o, s), o], 1)
    if plate:
        shop.slab(metal, rounded(.031, .031, .004), -.0050, .0012, .0006, at, basis)
        for a in (-1, 1):
            for b in (-1, 1):
                shop.screw(np.asarray(at) + basis @ [a * .0118, b * .0118, .0012], .0017, metal, basis, cross=True)
    shop.lathe(metal, [(.0078, .0008), (.0078, .0030), (.0066, .0036)], at, 6, basis)
    shop.lathe(metal, [(.0052, .0030), (.0052, .0052), (.0046, .0056), (.0033, .0056), (.0033, .0010)], at, 28, basis, close=(False, False))
    shop.lathe('fenda', [(.0034, .0020)], at, 20, basis)


# ---------------------------------------------------------------- entrega
def deliver(shop, materials, path, name):
    """Junta as gavetas numa malha só, um material por gaveta, e grava o GLB."""
    objects = []
    for mat, parts in shop.parts.items():
        v, f, uv, n, given = [], [], [], 0, []
        for p, faces, u, normals in parts:
            v.append(p)
            given.append(np.zeros((len(p), 3)) if normals is None else normals)
            f += [tuple(i + n for i in t) for t in faces]
            uv.append(np.asarray(u, float) if u is not None else np.zeros((len(p), 2)))
            n += len(p)
        v, uv = np.concatenate(v), np.concatenate(uv)
        me = bpy.data.meshes.new(mat)
        me.from_pydata(np.c_[v[:, 0], -v[:, 2], v[:, 1]].tolist(), [], f)
        me.materials.append(materials[mat])
        layer = me.uv_layers.new(name='uv')
        index = np.empty(len(me.loops), int)
        me.loops.foreach_get('vertex_index', index)
        layer.data.foreach_set('uv', uv[index].astype(np.float32).ravel())
        me.validate()
        o = bpy.data.objects.new(mat, me)
        bpy.context.scene.collection.objects.link(o)
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        me.shade_smooth()
        me.set_sharp_from_angle(angle=.62)
        m = o.modifiers.new('n', 'WEIGHTED_NORMAL')
        m.keep_sharp = True
        bpy.ops.object.modifier_apply(modifier='n')
        given = np.concatenate(given)
        if given.any():
            index = np.empty(len(me.loops), int)
            me.loops.foreach_get('vertex_index', index)
            now = np.array([c.vector[:] for c in me.corner_normals])
            g = given[index]
            has = g.any(1)
            now[has] = np.c_[g[:, 0], -g[:, 2], g[:, 1]][has]
            me.normals_split_custom_set(now.tolist())
        objects.append(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = name
    count = sum(len(p.vertices) - 2 for p in o.data.polygons)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True, export_image_format='JPEG', export_jpeg_quality=86, export_yup=True, export_animations=False)
    print('@', name, count, 'triângulos', path.stat().st_size // 1024, 'KB', len(shop.parts), 'materiais')
