"""Gera assets/sax-mechanism.glb (+ key-parts.json) a partir de assets/sax-parts.glb.

O modelo original e' estatico: cada malha junta varias pecas soltas. Aqui elas
sao separadas em ilhas (pecas fisicas), agrupadas por conjunto movel e postas
sob um no cuja origem fica NO EIXO da dobradica. Cada no "asm:<id>" leva em
extras: axis (eixo unitario), rest e act (radianos). Angulo 0 = pose modelada,
que tem todos os copos fechados. Quem decide o que mexe e' src/sax/sax-linkage.ts.

uso: python tools/build_mechanism.py      (precisa de numpy e node; uns 20 segundos, CPU)
"""
import json, struct, subprocess, sys
from pathlib import Path
import numpy as np

ASSETS = Path(__file__).resolve().parent.parent / 'assets'
SRC, OUT = ASSETS / 'sax-parts.glb', ASSETS / 'sax-mechanism.glb'
MM = 415.6 / 700.0              # unidades do modelo por mm (sax alto = 700 mm)
CT = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
Y = (0, 1, 0)


# ------------------------------------------------------------------ leitura
def read_glb(path):
    b = path.read_bytes()
    n = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20 + n]), b[28 + n:]


def accessor(g, blob, i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]
    t = np.dtype(CT[a['componentType']]); c = NC[a['type']]
    o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride', 0) or t.itemsize * c
    raw = np.frombuffer(blob, np.uint8, offset=o, count=s * (a['count'] - 1) + t.itemsize * c)
    ix = np.arange(a['count'])[:, None] * s + np.arange(t.itemsize * c)[None]
    return raw[ix].copy().view(t).reshape(-1, c)


def components(faces, n):
    p = np.arange(n)
    e = np.r_[faces[:, :2], faces[:, 1:]]
    while True:                                   # propagacao de rotulo minimo
        q = p.copy()
        np.minimum.at(q, e[:, 0], p[e[:, 1]]); np.minimum.at(q, e[:, 1], p[e[:, 0]])
        q = q[q]
        if (q == p).all(): return p
        p = q


class Island:
    pass


def load_islands(g, blob):
    out = []
    for ni, node in enumerate(g['nodes']):
        pr = g['meshes'][node['mesh']]['primitives'][0]
        attrs = {k: accessor(g, blob, a) for k, a in pr['attributes'].items()}
        v = attrs['POSITION'].astype(float)
        f = accessor(g, blob, pr['indices']).reshape(-1, 3).astype(int)
        _, inv = np.unique(np.round(v / 0.01).astype(int), axis=0, return_inverse=True)
        w = inv.ravel()[f]
        # triangulos degenerados (heranca de triangle strips) colavam pecas soltas
        ok = (w[:, 0] != w[:, 1]) & (w[:, 1] != w[:, 2]) & (w[:, 0] != w[:, 2])
        f, w = f[ok], w[ok]
        lab = components(w, inv.max() + 1)[w[:, 0]]
        for k in np.unique(lab):
            I = Island(); I.id = len(out); I.node = ni; I.src = node['extras']['sourceName']
            I.mat = pr['material']; I.f = f[lab == k]; I.attrs = attrs
            I.display = node['extras'].get('displayName', I.src)
            p = v[I.f.ravel()]; I.c = (p.min(0) + p.max(0)) / 2; I.p = p
            out.append(I)
    return out


# ------------------------------------------------------------------ pecas novas
def tube(path, r0, r1=None, sides=12, steps=6):
    """Haste curva: spline Catmull-Rom com secao circular e pontas arredondadas."""
    P = np.array(path, float); r1 = r0 if r1 is None else r1
    if len(P) > 2:
        E = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); Q = []
        for i in range(1, len(E) - 2):
            a, b, c, d = E[i - 1:i + 3]
            for t in np.arange(steps) / steps:
                Q.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        P = np.array(Q + [P[-1]])
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    R = np.linspace(r0, r1, len(P))
    k = .35 * R[0], .35 * R[-1]                   # chanfro das pontas
    P = np.vstack([P[0] - T[0] * k[0], P, P[-1] + T[-1] * k[1]]); T = np.vstack([T[0], T, T[-1]]); R = np.r_[R[0] * .6, R, R[-1] * .6]
    u = np.cross(T[0], (0, 1, 0) if abs(T[0][1]) < .9 else (1, 0, 0)); V, N = [], []
    ang = np.arange(sides) / sides * 2 * np.pi
    for p, t, r in zip(P, T, R):
        u = u - t * (u @ t); u /= np.linalg.norm(u); w = np.cross(t, u)
        d = np.cos(ang)[:, None] * u + np.sin(ang)[:, None] * w
        V.append(p + r * d); N.append(d)
    n = len(P); V = np.vstack(V + [P[:1], P[-1:]]); N = np.vstack(N + [-T[:1], T[-1:]]); F = []
    for i in range(n - 1):
        for j in range(sides):
            a, b = i * sides + j, i * sides + (j + 1) % sides
            F += [(a, b, b + sides), (a, b + sides, a + sides)]
    for j in range(sides):
        a, b = j, (j + 1) % sides
        F += [(n * sides, b, a), (n * sides + 1, (n - 1) * sides + a, (n - 1) * sides + b)]
    return V, N, np.array(F)


def lathe(c, n, profile, sides=72, facing=None):
    """Peca torneada: perfil de (raio, altura) em volta do eixo n; ou funcao(direcoes) -> raios e alturas por direcao.
    facing: (linha do perfil, 1 ou -1): ali a normal aponta para fora ou para o eixo."""
    n = np.array(n, float); u = np.cross(n, Y if abs(n[1]) < .99 else (0, 0, 1)); u /= np.linalg.norm(u); w = np.cross(n, u); a = np.arange(sides) / sides * 2 * np.pi
    d = np.cos(a)[:, None] * u + np.sin(a)[:, None] * w
    R, H = profile(d) if callable(profile) else [np.repeat(np.array(profile)[:, k:k + 1], sides, 1) for k in (0, 1)]
    V = c + R[..., None] * d + H[..., None] * n; m = len(R); T = np.gradient(V, axis=0); S = np.roll(V, -1, 1) - np.roll(V, 1, 1)
    N = np.cross(T, S); z = np.linalg.norm(N, axis=2)[..., None]; N = np.where(z > 1e-9, N / np.maximum(z, 1e-9), n)
    if ((N[m // 2:] * d).sum() if facing is None else (N[facing[0]] * d).sum() * facing[1]) < 0: N = np.where(z > 1e-9, -N, N)
    i, j = np.meshgrid(np.arange(m - 1), np.arange(sides), indexing='ij'); i, j = i.ravel() * sides, j.ravel(); k = (j + 1) % sides
    F = np.r_[np.c_[i + j, i + sides + j, i + k], np.c_[i + k, i + sides + j, i + sides + k]]; V, N = V.reshape(-1, 3), N.reshape(-1, 3)
    t = V[F]; g = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); ok = np.linalg.norm(g, axis=1) > 1e-9
    flip = (g * N[F].sum(1)).sum(1) < 0; F[flip] = F[flip][:, ::-1]
    return V, N, F[ok]


def thumb_base(d, c, n, foot, rb, seat):
    """Aro que abraca o botao, cintura e pe' que se abre sobre a curva do tubo."""
    RF = 5.3; one = np.ones(len(d)); hf = foot(c + RF * d)       # o furo do Do' lateral comeca a 5.7 do eixo
    R, H = [one * (rb - .5), one * (rb - .1), one * rb, one * rb, one * (rb - .12)], [one * seat, one * seat, one * (seat - .12), one * (seat - .75), one * (seat - .9)]
    h0 = seat - .95; r0 = rb - .5
    for t in np.linspace(0, 1, 16):
        R.append(one * ((1 - t) ** 2 * r0 + 2 * t * (1 - t) * 3.3 + t * t * RF)); H.append((1 - t) ** 2 * h0 + 2 * t * (1 - t) * (.25 * h0 - .75 * hf) - t * t * hf)
    return np.array(R), np.array(H)


def ruby(island, outward):
    """Troca o botao liso por um rubi lapidado (coroa de brilhante) no mesmo lugar e tamanho."""
    p = island.p; c = (p.min(0) + p.max(0)) / 2; q = p - p.mean(0)
    n = np.linalg.eigh(q.T @ q)[1][:, 0]; n = n * np.sign(n @ outward)
    u = np.cross(n, Y if abs(n[1]) < .9 else (1, 0, 0)); u /= np.linalg.norm(u); w = np.cross(n, u)
    flat = np.c_[q @ u, q @ w]; ang = np.linalg.eigh(flat.T @ flat)[1]                     # eixos do contorno (a do Sol# e' comprida)
    u, w = ang[0, 1] * u + ang[1, 1] * w, ang[0, 0] * u + ang[1, 0] * w; w = np.cross(n, u)
    a, b = np.ptp(p @ u) / 2, np.ptp(p @ w) / 2; c = c + n * (((p - c) @ n).max() - .15); H = .34 * min(a, b)
    at = lambda deg, r, h: c + r * (a * np.cos(np.radians(deg)) * u + b * np.sin(np.radians(deg)) * w) + h * H * n
    table = [at(45 * i, .56, 1) for i in range(8)]; mid = [at(45 * i + 22.5, .82, .62) for i in range(8)]
    girdle = [at(22.5 * i, 1, 0) for i in range(16)]; top = at(0, 0, 1)
    tris, tone = [], []
    def face(*v, t): tris.append(v); tone.append(t)
    for i in range(8):
        j, g0, g1, g2 = (i + 1) % 8, girdle[2 * i], girdle[2 * i + 1], girdle[(2 * i + 2) % 16]
        m = (table[i] + table[j]) / 2                                                       # reflexos internos: triangulos claros e escuros na mesa
        face(top, table[i], m, t=(.95, .42)[i % 2]); face(top, m, table[j], t=(.5, .8)[i % 2])
        face(table[i], mid[i], table[j], t=.7)
        face(table[i], g0, mid[i], t=1.); face(table[j], mid[i], g2, t=.45)
        face(mid[i], g0, g1, t=.38); face(mid[i], g1, g2, t=.85)
    set_gem(island, tris, tone, n)


def ruby_shaped(island, outward, facets=20):
    """Rubi lapidado no contorno da propria moldura (a tecla do Fa# agudo e' um bumerangue)."""
    p = island.p; c = (p.min(0) + p.max(0)) / 2; q = p - p.mean(0); n = np.linalg.eigh(q.T @ q)[1][:, 0]; n = n * np.sign(n @ outward)
    u = np.cross(n, Y); u /= np.linalg.norm(u); w = np.cross(n, u); base = ((p - c) @ n).max() - .15; H = 1.
    U, inv = np.unique(np.round(p / .01).astype(int), axis=0, return_inverse=True); f = inv.reshape(-1, 3)
    e = np.sort(np.r_[f[:, :2], f[:, 1:], f[:, [2, 0]]], 1); E, k = np.unique(e, axis=0, return_counts=True); link = {}
    for a, b in E[k == 1]: link.setdefault(a, []).append(b); link.setdefault(b, []).append(a)
    loop = [next(iter(link))]; loop.append(link[loop[0]][0])                                 # borda livre, em ordem
    while len(loop) < len(link): a, b = link[loop[-1]]; loop.append(a if b == loop[-2] else b)
    B = np.c_[(U[loop] * .01 - c) @ u, (U[loop] * .01 - c) @ w]
    if (B[:, 0] * np.roll(B[:, 1], -1) - np.roll(B[:, 0], -1) * B[:, 1]).sum() < 0: B = B[::-1]
    C = np.vstack([B, B[:1]]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    at = lambda t: np.c_[np.interp(t % s[-1], s, C[:, 0]), np.interp(t % s[-1], s, C[:, 1])]
    spine = []                                  # espinha: meio da pedra, de ponta a ponta
    for y in np.linspace(B[:, 1].min() + 2.6, B[:, 1].max() - 2.6, 7):
        k = (C[:-1, 1] < y) != (C[1:, 1] < y); a, b = C[:-1][k], C[1:][k]; x = a[:, 0] + (b[:, 0] - a[:, 0]) * (y - a[:, 1]) / (b[:, 1] - a[:, 1]); spine.append((x.mean(), y))
    spine = np.array(spine)
    def near(z):                                # ponto da espinha (linha) mais perto de cada ponto
        a, d = spine[:-1], np.diff(spine, axis=0); k = np.clip(((z[:, None] - a) * d).sum(2) / (d * d).sum(1), 0, 1); q = a + k[..., None] * d
        return q[np.arange(len(z)), ((z[:, None] - q) ** 2).sum(2).argmin(1)]
    solid = lambda z, h: c + z[:, :1] * u + z[:, 1:] * w + (base + h * H) * n
    ring = lambda t, k, h: solid(at(t) + k * (near(at(t)) - at(t)), h)                       # contorno encolhido para a espinha
    t = np.arange(facets) / facets * s[-1]; step = s[-1] / facets
    table, mid, girdle = ring(t, .5, 1), ring(t + step / 2, .22, .62), ring(np.arange(2 * facets) / 2 / facets * s[-1], 0, 0)
    core = ((at(t + step / 2)[:, None] - spine) ** 2).sum(2).argmin(1); spine = solid(spine, 1)
    tris, tone = [], []
    def face(*v, t): tris.append(v); tone.append(t)
    for i in range(facets):
        j, g0, g1, g2 = (i + 1) % facets, girdle[2 * i], girdle[2 * i + 1], girdle[(2 * i + 2) % (2 * facets)]; m = (table[i] + table[j]) / 2
        o = spine[core[i]]; face(o, table[i], m, t=(.95, .42)[i % 2]); face(o, m, table[j], t=(.5, .8)[i % 2]); d = np.sign(core[j] - core[i])
        for k in range(core[i], core[j], d or 1): face(table[j], spine[k + d], spine[k], t=(.62, .88)[k % 2])
        face(table[i], mid[i], table[j], t=.7)
        face(table[i], g0, mid[i], t=1.); face(table[j], mid[i], g2, t=.45)
        face(mid[i], g0, g1, t=.38); face(mid[i], g1, g2, t=.85)
    set_gem(island, tris, tone, n)


def set_gem(island, tris, tone, n):
    V = np.array(tris).reshape(-1, 3); T = V.reshape(-1, 3, 3)
    N = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); flip = N @ n < 0; T[flip] = T[flip][:, ::-1]; N[flip] *= -1
    N /= np.linalg.norm(N, axis=1)[:, None]
    island.attrs = {'POSITION': T.reshape(-1, 3).astype(np.float32), 'NORMAL': np.repeat(N, 3, 0).astype(np.float32),
                    'COLOR_0': np.repeat(np.array(tone, np.float32), 9).reshape(-1, 3)}
    island.f = np.arange(len(V)).reshape(-1, 3); island.p = T.reshape(-1, 3).copy(); island.c = (island.p.min(0) + island.p.max(0)) / 2


def new_part(isl, name, geo, mat):
    V, N, F = geo
    I = Island(); I.id = f'new:{name}'; I.src = name; I.display = name; I.mat = mat; I.f = F; I.node = None
    I.attrs = {'POSITION': V.astype(np.float32), 'NORMAL': N.astype(np.float32)}
    p = V[F.ravel()]; I.c = (p.min(0) + p.max(0)) / 2; I.p = p
    isl[I.id] = I
    return I.id


def slice_at(island, y):
    """Corta uma peca na altura y: ela fica com o que esta' abaixo; devolve o resto."""
    A = {k: a.astype(float) for k, a in island.attrs.items()}; n = len(A['POSITION']); new = {k: [] for k in A}; low, high = [], []
    h = A['POSITION'][:, 1] - y; m = h[island.f] >= 0; k = m.sum(1)
    for t in island.f[(k > 0) & (k < 3)]:
        for up, bag in ((True, high), (False, low)):
            ring = []
            for a, b in zip(t, np.roll(t, -1)):
                if (h[a] >= 0) == up: ring.append(a)
                if (h[a] >= 0) != (h[b] >= 0):
                    s = h[a] / (h[a] - h[b])
                    for q in A: new[q].append(A[q][a] + (A[q][b] - A[q][a]) * s)
                    ring.append(n); n += 1
            bag += [(ring[0], ring[j - 1], ring[j]) for j in range(2, len(ring))]
    A = {q: np.concatenate([A[q], np.array(new[q])]).astype(np.float32) for q in A}
    top = Island(); top.__dict__.update(island.__dict__)
    for i, f in ((island, np.concatenate([island.f[k == 0], low])), (top, np.concatenate([island.f[k == 3], high]))):
        i.attrs = A; i.f = f.astype(int); i.p = A['POSITION'][i.f.ravel()].astype(float); i.c = (i.p.min(0) + i.p.max(0)) / 2
    return top


def reach(P, n, T, start=-4):
    """Quanto cada ponto anda por -n, a partir de start, ate' o primeiro dos triangulos T (inf: nao encontra)."""
    a = T[:, 0]; e, f = T[:, 1] - a, T[:, 2] - a; m = np.cross(e, f); det = m @ n; ok = abs(det) > 1e-9
    a, e, f, m, det = a[ok], e[ok], f[ok], m[ok], det[ok]; mm = (m * m).sum(1); U, V = np.cross(f, m) / mm[:, None], np.cross(m, e) / mm[:, None]; out = np.full(len(P), np.inf)
    for i in range(0, len(P), 256):
        p = P[i:i + 256]; t = (p @ m.T - (a * m).sum(1)) / det
        u, v = p @ U.T - (a * U).sum(1) - t * (U @ n), p @ V.T - (a * V).sum(1) - t * (V @ n)
        out[i:i + 256] = np.where((u > -1e-6) & (v > -1e-6) & (u + v < 1 + 1e-6) & (t > start), t, np.inf).min(1)
    return out


def land(P, n, T):
    """Quanto cada ponto anda por -n ate' pousar no tubo."""
    out = reach(P, n, T)
    lost = ~np.isfinite(out); assert lost.mean() < .4, f"pe' fora do tubo: {lost.sum()} de {len(P)}"
    for i in np.flatnonzero(lost): out[i] = out[~lost][np.linalg.norm(P[~lost] - P[i], axis=1).argmin()]     # sobre um furo da chapa: vale o vizinho
    return out


def drill(island, c, n, poly, reach=3.):
    """Abre na chapa um furo com o contorno convexo poly (pontos no plano de n, em sentido anti-horario)."""
    u = np.cross(n, Y if abs(n[1]) < .99 else (0, 0, 1)); u /= np.linalg.norm(u); w = np.cross(n, u)
    names = list(island.attrs); size = [island.attrs[k].shape[1] for k in names]
    A = np.concatenate([island.attrs[k].astype(float) for k in names], 1); at = sum(size[:names.index('POSITION')])
    poly = np.array(poly, float); side = np.roll(poly, -1, 0) - poly; E = np.c_[side[:, 1], -side[:, 0]]; E /= np.linalg.norm(E, axis=1)[:, None]; lim = (E * poly).sum(1)
    flat = lambda t: np.c_[(t[..., at:at + 3] - c) @ u, (t[..., at:at + 3] - c) @ w]
    T = A[island.f]; q = T[:, :, at:at + 3] - c; k = np.stack([q @ u, q @ w], -1) @ E.T - lim
    near = (abs(q @ n).min(1) < reach) & ~(k > 0).all(1).any(1); fan = []; cut = 0
    for t in T[near]:
        inside = t; keep = []
        for e, l in zip(E, lim):
            d = flat(inside) @ e - l; ins, out = [], []
            for i in range(len(inside)):
                j = (i + 1) % len(inside); (ins if d[i] <= 0 else out).append(inside[i])
                if (d[i] <= 0) != (d[j] <= 0): m = inside[i] + (inside[j] - inside[i]) * d[i] / (d[i] - d[j]); ins.append(m); out.append(m)
            if len(out) > 2: keep.append(out)
            inside = np.array(ins)
            if len(ins) < 3: keep = [t]; break
        else: cut += 1
        fan += [np.stack([o[0], o[i], o[i + 1]]) for o in keep for i in range(1, len(o) - 1)]
    assert cut, 'o furo nao achou a chapa'
    n0 = len(A); A = np.concatenate([A, np.array(fan).reshape(-1, A.shape[1])]).astype(np.float32); cols = np.cumsum(size)[:-1]
    island.attrs = dict(zip(names, np.split(A, cols, 1))); island.f = np.concatenate([island.f[~near], np.arange(n0, len(A)).reshape(-1, 3)])
    island.p = island.attrs['POSITION'][island.f.ravel()].astype(float)


# ------------------------------------------------------------------ interior do tubo
class Bore:
    """Forro interno: tubo liso, do labio da campana ate' o alto do corpo, medido na
    propria parede. A parede original e' uma casca unica, furada nas chamines, e por
    ela se viam as pecas de fora."""
    STEP, SIDES, GAP = 2.0, 96, .35             # passo, lados e folga ate' a parede

    def __init__(self, wall):
        self.t = wall.reshape(-1, 3, 3); self.mid = self.t.mean(1); self.at = None
        c, n, r = np.array([80., -28, 0]), -np.array([.585, .811, 0]), 31.   # boca da campana, para dentro
        c = c + n * 2.5; C, N, R = [], [], []
        while not (c[0] < 10 and c[1] > 112):
            c, r = self._circle(c, n, r)
            c[2] = 0; C.append(c); N.append(n); R.append(r)
            if len(C) > 4:                      # o plano de corte acompanha a curva
                d = C[-1] - C[-5]; n = n + .5 * (d / np.linalg.norm(d) - n)
            n = n / np.linalg.norm(n); c = c + n * self.STEP
        C, N, R = np.array(C), np.array(N), np.array(R); mouth = N[0]; k = np.clip((np.arange(len(C)) - 2) / 8, 0, 1)[:, None]
        for _ in range(3):                      # refina: planos perpendiculares ao eixo ja' suavizado
            for _ in range(4): C[1:-1] = (C[:-2] + 2 * C[1:-1] + C[2:]) / 4
            T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
            N = mouth * (1 - k) + T * k; N /= np.linalg.norm(N, axis=1)[:, None]
            for i in range(len(C)): C[i], R[i] = self._circle(C[i], N[i], R[i]); C[i, 2] = 0
        self.c, self.n = C, N
        self.u = np.cross(self.n, (0, 0, 1.)); self.w = np.cross(self.n, self.u)
        self.r = self._radii(R) - np.interp(np.arange(len(C)), (0, 3, 14), (.05, .09, self.GAP))[:, None]

        body = np.flatnonzero((self.c[:, 0] < 10) & (self.c[:, 1] > -160))[0]                       # corpo reto: aneis mais espacados
        self.rows = np.unique(np.r_[np.arange(body), np.arange(body, len(C), 3), len(C) - 1])

    def _cut(self, c, n):
        if self.at is None or np.linalg.norm(c - self.at) > 8:      # so' os triangulos por perto
            self.at = c.copy(); self.close = self.t[np.linalg.norm(self.mid - c, axis=1) < 48]
        t = self.close; d = (t - c) @ n; k = (d.min(1) < 0) & (d.max(1) > 0); T, d = t[k], d[k]; ends = []
        for i, j in ((0, 1), (1, 2), (2, 0)):
            f = d[:, i] / np.where(d[:, i] == d[:, j], 1, d[:, i] - d[:, j])
            ends.append(np.where(((d[:, i] < 0) != (d[:, j] < 0))[:, None], T[:, i] + (T[:, j] - T[:, i]) * f[:, None], np.nan))
        return np.array(ends)

    def _circle(self, c, n, r):
        P = self._cut(c, n).reshape(-1, 3); P = P[~np.isnan(P[:, 0])]; P = P[abs(np.linalg.norm(P - c, axis=1) - r) < max(2.2, r * .22)]
        u = np.cross(n, (0, 0, 1.)); w = np.cross(n, u); q = np.c_[(P - c) @ u, (P - c) @ w]
        for _ in range(6):                      # circulo, largando pontos fora dele (aneis, bordas de furo)
            a = np.linalg.lstsq(np.c_[2 * q, np.ones(len(q))], (q ** 2).sum(1), rcond=None)[0]; R = np.sqrt(a[2] + a[0] ** 2 + a[1] ** 2)
            e = abs(np.linalg.norm(q - a[:2], axis=1) - R); q = q[e < max(.08, 2.5 * np.median(e))]
        return c + a[0] * u + a[1] * w, R

    def _radii(self, R):
        """Distancia real do eixo 'a parede em cada direcao; onde ha' furo, continua a superficie."""
        ang = np.arange(self.SIDES) / self.SIDES * 2 * np.pi; out = np.full((len(R), self.SIDES), np.nan)
        for i, (c, n, u, w) in enumerate(zip(self.c, self.n, self.u, self.w)):
            E = self._cut(c, n) - c; q = np.stack([E @ u, E @ w], -1)
            seg = [np.concatenate(z) for z in zip(*[(q[a], q[b]) for a, b in ((0, 1), (1, 2), (2, 0))])]
            ok = ~np.isnan(seg[0][:, 0] + seg[1][:, 0]); a, b = seg[0][ok], seg[1][ok]
            for j, t in enumerate(ang):
                d = np.array([np.cos(t), np.sin(t)]); m = np.array([-d[1], d[0]]); sa, sb = a @ m, b @ m; k = (sa <= 0) != (sb <= 0)
                f = sa[k] / (sa[k] - sb[k]); h = (a[k] + (b[k] - a[k]) * f[:, None]) @ d; h = h[abs(h - R[i]) < 2.5]
                if len(h): out[i, j] = h.min()
        dev = out - R[:, None]; hole = np.isnan(dev)
        pad = np.pad(hole, 1, mode='edge'); pad[:, 0], pad[:, -1] = pad[:, -2], pad[:, 1]           # a borda do furo tambem nao serve
        near = pad[1:-1, 1:-1] | pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]
        v = np.where(near, 0, dev)
        for _ in range(1500):                   # membrana esticada sobre os furos
            e = np.vstack([v[:1], v, v[-1:]]); v = np.where(near, (e[:-2] + e[2:] + np.roll(v, 1, 1) + np.roll(v, -1, 1)) / 4, v)
        r = R[:, None] + v; e = np.vstack([r[:1], r[:1], r, r[-1:], r[-1:]]); trend = R.copy()
        for _ in range(12): trend[1:-1] = (trend[:-2] + 2 * trend[1:-1] + trend[2:]) / 4
        r = np.minimum(r, np.median([e[k:len(e) - 4 + k] for k in range(5)], axis=0))               # sem os frisos das emendas
        z = r - trend[:, None]; e = np.vstack([z[:1], z, z[-1:]]); low = np.minimum(np.minimum(e[:-2], e[2:]), z)     # degrau entre dois aneis: vale o lado de dentro
        r = np.r_[r[:12], (trend[:, None] + low)[12:]]
        for _ in range(2):
            e = np.vstack([r[:1], r, r[-1:]]); r = np.minimum(r, (e[:-2] + 2 * r + e[2:]) / 4) * .5 + .5 * (np.roll(r, 1, 1) + 2 * r + np.roll(r, -1, 1)) / 4
        return r

    def depth(self, P):
        """Quanto cada ponto passa do forro para dentro (negativo: do lado de fora) e a direcao de saida."""
        out, way = np.full(len(P), -99.), np.zeros((len(P), 3))
        for a in range(0, len(P), 4000):
            p = P[a:a + 4000]; d = ((p[:, None] - self.c) ** 2).sum(2); i = d.argmin(1)
            along = ((p - self.c[i]) * self.n[i]).sum(1); j = np.clip(i + np.sign(along).astype(int), 0, len(self.c) - 1)
            f = np.clip(abs(along) / self.STEP, 0, 1)[:, None] * (j != i)[:, None]
            c, u = self.c[i] * (1 - f) + self.c[j] * f, self.u[i] * (1 - f) + self.u[j] * f
            q = p - c; x, z = (q * u).sum(1), (q * self.w[i]).sum(1); th = np.arctan2(z, x) / (2 * np.pi) * self.SIDES
            k = np.floor(th).astype(int); g = th - k; R = lambda m: self.r[m, k % self.SIDES] * (1 - g) + self.r[m, (k + 1) % self.SIDES] * g
            r = R(i) * (1 - f[:, 0]) + R(j) * f[:, 0]; h = np.hypot(x, z)
            end = (j == i) & (abs(along) > .3)
            out[a:a + 4000] = np.where(end, -99, r - h); way[a:a + 4000] = (x[:, None] * u + z[:, None] * self.w[i]) / np.maximum(h, 1e-6)[:, None]
        return out, way

    def geometry(self):
        ang = np.arange(self.SIDES) / self.SIDES * 2 * np.pi; o = self.rows; m, k = len(o), self.SIDES
        V = self.c[o, None] + self.r[o][..., None] * (np.cos(ang)[None, :, None] * self.u[o, None] + np.sin(ang)[None, :, None] * self.w[o, None])
        a = np.roll(V, -1, 1) - np.roll(V, 1, 1); b = np.gradient(V, axis=0); N = np.cross(a, b); N /= np.linalg.norm(N, axis=2)[..., None]
        N *= np.sign(((self.c[o, None] - V) * N).sum(2))[..., None]                                 # para o eixo
        i, j = np.meshgrid(np.arange(m - 1), np.arange(k), indexing='ij'); i, j = i.ravel(), j.ravel(); n = (j + 1) % k
        F = np.r_[np.c_[i * k + j, i * k + k + j, i * k + n], np.c_[i * k + n, i * k + k + j, i * k + k + n]]
        T = V.reshape(-1, 3)[F]; flip = (np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]) * N.reshape(-1, 3)[F[:, 0]]).sum(1) < 0; F[flip] = F[flip][:, ::-1]
        return V.reshape(-1, 3), N.reshape(-1, 3), F

    def shade(self):
        """Luz que chega la' dentro pela boca: cheia na borda, quase nada depois da curva."""
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(self.c, axis=0), axis=1))] / 40
        return np.repeat((.04 + .96 / (1 + (s / 2.1) ** 2.2))[self.rows][:, None], self.SIDES, 1).ravel()


def pierce(V, N, F, S, holes, sides=96):
    """Abre os furos no forro (corte exato no contorno) e poe a parede interna de cada um. S: luz por vertice."""
    A = np.c_[V, N, S]; tris = A[F]; extra = []
    for H in holes.values():
        c, n, R = H['c'], H['n'], H['r']; u = np.cross(n, Y); u /= np.linalg.norm(u); w = np.cross(n, u)
        q = tris[:, :, :3] - c; h = q @ n; x = np.stack([q @ u, q @ w], -1)
        near = (h.max(1) > -H['deep'] - 3) & (h.min(1) < 1) & (tris[:, :, 3:6].mean(1) @ n < 0) & (x.min(1) < R).all(1) & (x.max(1) > -R).all(1)
        ang = (np.arange(sides) + .5) / sides * 2 * np.pi; E = np.c_[np.cos(ang), np.sin(ang)]; lim = R * np.cos(np.pi / sides); keep, low = [], []
        for t, xt in zip(tris[near], x[near]):
            poly = t; k = xt @ E.T - lim        # so' interessam os lados do contorno que este triangulo cruza
            if (k.min(0) >= 0).any(): keep.append(poly); continue
            k = k.max(0)
            for e in E[[i for i in (-k).argsort() if k[i] > 1e-9]]:     # tira do poligono o que esta' alem de cada um
                p = poly[:, :3] - c; d = np.c_[p @ u, p @ w] @ e - lim
                if (d <= 1e-9).all(): continue
                if (d >= -1e-9).all(): keep.append(poly); poly = None; break
                ins, out = [], []
                for i in range(len(poly)):
                    j = (i + 1) % len(poly); (ins if d[i] <= 0 else out).append(poly[i])
                    if (d[i] <= 0) != (d[j] <= 0): m = poly[i] + (poly[j] - poly[i]) * d[i] / (d[i] - d[j]); ins.append(m); out.append(m)
                keep.append(np.array(out)); poly = np.array(ins)
            if poly is not None: low.append(poly)
        fan = [np.stack([o[0], o[i], o[i + 1]]) for o in keep for i in range(1, len(o) - 1)]
        tris = np.concatenate([tris[~near], np.array(fan)]) if fan else tris[~near]
        # parede do furo: do contorno cortado ate' a borda da chamine
        L = np.concatenate(low); p = L[:, :3] - c; xy, hh = np.c_[p @ u, p @ w], p @ n
        a = np.arange(sides) / sides * 2 * np.pi; D = np.c_[np.cos(a), np.sin(a)]; ring = D * R
        i = ((ring[:, None] - xy[None]) ** 2).sum(2).argsort(1)[:, :3]; g = 1 / (1e-4 + np.take_along_axis(((ring[:, None] - xy[None]) ** 2).sum(2), i, 1)); g /= g.sum(1)[:, None]
        foot, lum = (hh[i] * g).sum(1) - .04, (L[i, 6] * g).sum(1); d3 = D[:, :1] * u + D[:, 1:] * w; rows = []
        for f in np.linspace(0, 1, 5): rows.append(np.c_[c + ring[:, :1] * u + ring[:, 1:] * w + (foot * (1 - f) - .01 * f)[:, None] * n, -d3, lum * (1 - f) + H['rim'] * f])
        for lo, hi in zip(rows, rows[1:]):
            lo1, hi1 = np.roll(lo, -1, 0), np.roll(hi, -1, 0); extra += [np.stack([lo, lo1, hi], 1), np.stack([hi, lo1, hi1], 1)]
    # anel virado para fora em volta de cada furo (a solda): fecha a fresta entre o pe' da chamine e a chapa
    ring = np.zeros(len(tris), bool); m = tris[:, :, :3].mean(1); inward = tris[:, :, 3:6].mean(1)
    for H in holes.values():
        q = m - H['c']; h = q @ H['n']; ring |= (np.linalg.norm(q - h[:, None] * H['n'], axis=1) < H['out'] + 2.5) & (h > -H['deep'] - 3) & (h < 1) & (inward @ H['n'] < 0)
    back = tris[ring].copy(); back[:, :, 3:6] *= -1; back[:, :, 6] = .8
    T = np.concatenate([tris, back, *extra]); g = np.cross(T[:, 1, :3] - T[:, 0, :3], T[:, 2, :3] - T[:, 0, :3]); T = T[np.linalg.norm(g, axis=1) > 1e-7]
    g = np.cross(T[:, 1, :3] - T[:, 0, :3], T[:, 2, :3] - T[:, 0, :3]); flip = (g * T[:, :, 3:6].sum(1)).sum(1) < 0; T[flip] = T[flip][:, ::-1]
    U, inv = np.unique(T.reshape(-1, 7).round(5), axis=0, return_inverse=True)
    return U[:, :3], U[:, 3:6] / np.linalg.norm(U[:, 3:6], axis=1)[:, None], inv.reshape(-1, 3), U[:, 6]


# ------------------------------------------------------------------ construcao
def build():
    g, blob = read_glb(SRC)
    isl = {i.id: i for i in load_islands(g, blob)}
    assert len(isl) == 291, f'modelo de origem mudou: {len(isl)} ilhas'
    mats = {m['name']: i for i, m in enumerate(g['materials'])}
    BRASS, ROD = mats['brass'], mats['brass.001']
    g['materials'] += [
        {'name': 'pad_leather', 'pbrMetallicRoughness': {'baseColorFactor': [.30, .15, .07, 1], 'metallicFactor': 0, 'roughnessFactor': .85}},
        {'name': 'ruby', 'pbrMetallicRoughness': {'baseColorFactor': [.68, .008, .04, 1], 'metallicFactor': 0, 'roughnessFactor': .05}, 'emissiveFactor': [.13, 0, .012],
         'extensions': {'KHR_materials_ior': {'ior': 1.77}, 'KHR_materials_clearcoat': {'clearcoatFactor': 1, 'clearcoatRoughnessFactor': .02}}},
    ]
    PAD, RUBY = (len(g['materials']) - k for k in (2, 1))
    g['extensionsUsed'] = sorted({*g.get('extensionsUsed', []), 'KHR_materials_ior', 'KHR_materials_clearcoat'})
    rod = lambda k: np.array([isl[k].c[0], 0, isl[k].c[2]])

    # --- sapatilhas de couro com ressonador, apoiadas na borda do furo quando fechadas
    lids = {k: i for k, i in isl.items() if i.src.startswith('valve lids')}
    chim = [i for i in isl.values() if i.src.startswith('valves_')]
    lid_n, pad_of, holes = {}, {}, {}
    for k, lid in list(lids.items()):
        q = lid.p - lid.p.mean(0); n = np.linalg.eigh(q.T @ q)[1][:, 0]
        ch = min(chim, key=lambda c: np.linalg.norm(c.c - lid.c)); n *= np.sign(n @ (lid.c - ch.c)); lid_n[k] = n
        off = lambda P, c: np.linalg.norm((P - c) - ((P - c) @ n)[:, None] * n, axis=1)
        h = (ch.p - lid.c) @ n; top = h.max(); rim = ch.p[h > top - .05]; mid = (rim.min(0) + rim.max(0)) / 2
        for t in (np.cross(n, Y), np.cross(n, np.cross(n, Y))):      # centro exato da boca
            q = (rim - mid) @ t; mid = mid + t * (q.max() + q.min()) / 2 / (t @ t)
        inner = off(rim, mid).min(); holes[k] = dict(c=mid, n=n, r=inner * .985, deep=h.max() - h.min())
        rl = off(lid.p, lid.c).max(); rp = min(max(rl * .93, inner + .35), rl * .985); base = lid.c + n * (top + .01); thick = max(.35, ((lid.p - lid.c) @ n).min() - top + .15); rr = .42 * inner
        holes[k].update(out=off(rim, mid).max(), back=(base + n * thick) @ n, axis=lid.c, rp=rp)
        pad_of[k] = [new_part(isl, f'sapatilha {k}', lathe(base, -n, [(0, 0), (rp * .5, 0), (rp - .35, 0), (rp - .12, -.07), (rp, -.25), (rp, -.25 - thick)], 48), PAD),
                     new_part(isl, f'ressonador {k}', lathe(base, -n, [(0, .3), (rr * .45, .27), (rr * .8, .18), (rr, .05), (rr, -.05)], 36), BRASS)]

    # --- correcoes do modelo ------------------------------------------------
    # 1. B grave/Bb grave: o braco do copo Bb saia da haste do C#. Puxa a raiz
    #    dele para a haste da tecla Bb (135), que terminava sem comandar nada.
    smooth = lambda t: (lambda q: q * q * (3 - 2 * q))(np.clip(t, 0, 1))

    def morph(k, fn):
        """Desloca os vertices da ilha k: fn(posicoes) -> deslocamento (N,3)."""
        i = isl[k]; pos = i.attrs['POSITION']; ids = np.unique(i.f); q = pos[ids].astype(float)
        pos[ids] = q + fn(q); i.p = pos[i.f.ravel()].astype(float); i.c = (i.p.min(0) + i.p.max(0)) / 2

    morph(137, lambda q: (1 - smooth((q[:, 0] - rod(138)[0]) / 14))[:, None] * (rod(135) - rod(138)))
    # 1b. Guardas dos graves: as chapas ficavam a ~3-6 mm dos copos fechados e o
    #     copo batia nelas ao abrir. Afasta a chapa (pes no lugar) e alonga o
    #     feltro para dentro, que e' o batente de verdade.
    for gd, lid, felts, plate, stop_, h0 in ((226, 24, ((227, 222),), 2.3, 0., 0.), (228, 32, ((229, 223),), 3.2, .5, 0.), (230, 44, ((231, 224), (232, 225)), 4.8, 3.4, -2.8)):
        n = lid_n[lid]; c0 = isl[lid].c.copy()
        morph(gd, lambda q: plate * smooth(((q - c0) @ n - h0) / 3.3)[:, None] * n)
        for ring_, face_ in felts:
            m0 = isl[ring_].c.copy()
            morph(ring_, lambda q: np.where((q - m0) @ n > 0, plate, stop_)[:, None] * n)
            morph(face_, lambda q: np.ones((len(q), 1)) * plate * n)
    # 1c. Folgas: parado e fechado nada encostava, mas em movimento sim.
    for k, lid, b in ((117, 29, .45), (118, 28, .5), (119, 30, 1.1)):      # bracos F/E/D sob as hastes dos graves
        n = lid_n[lid]; e = rod(136) - isl[lid].c * (1, 0, 1); e -= n * (e @ n); e /= np.linalg.norm(e); c0 = isl[lid].c.copy()
        morph(k, lambda q: -b * (smooth(((q - c0) @ e - 7) / 2.5) * smooth((16.5 - (q - c0) @ e) / 3) * smooth(((q - c0) @ n + .8) / 1.2))[:, None] * n)
    morph(98, lambda q: -.55 * smooth(1.8 - abs(q[:, 0] - .3) / 1.8)[:, None] * np.array([0, 0, 1.]))   # braco do bis sob a haste superior
    morph(191, lambda q: np.c_[0 * q[:, 0], -(q[:, 1] + 30.2) * .4, 0 * q[:, 0]])                        # alavanca do G# ao lado do copo Sol
    morph(253, lambda q: np.c_[(16 - q[:, 0]) * .45, 0 * q[:, :2]])                                      # batente do G# longe do tubo
    out_ = np.array([-.18, 0, .98])                                                                      # teclas laterais mais altas: curso real
    for k, y0, y1 in ((160, 1, 0), (159, 1, 0), (158, 1, 0), (83, -58, -64), (90, -60, -80), (93, -70, -95)):
        morph(k, lambda q: (4.0 if k in (93, 158) else 3.0) * (np.ones(len(q)) if y0 == 1 else smooth((q[:, 1] - y0) / (y1 - y0)))[:, None] * out_)
    for k in (69, 67, 82):
        morph(k, lambda q: 1.8 * (np.ones(len(q)) if k != 82 else smooth((q[:, 0] + 12) / 6))[:, None] * np.array([-.21, 0, .98]))
    for k in (127, 128, 129, 130):                                                                       # pes de F#/F/E/D nao entram no tubo
        morph(k, lambda q: np.c_[np.clip(17.5 - q[:, 0], 0, None) * .7, 0 * q[:, :2]])
    for k in (46, 115):                                                                                  # palma do Re': curso ate' o tubo
        morph(k, lambda q: 1.1 * (np.ones(len(q)) if k == 46 else smooth((63 - q[:, 1]) / 9))[:, None] * np.array([.7, 0, -.71]))
    for k in (247, 245, 170):                                                                            # tecla Mib: nivel do Do' em repouso, livre do copo Re'
        morph(k, lambda q: 1.8 * (np.ones(len(q)) if k != 170 else smooth((q[:, 0] + 12) / 3))[:, None] * np.array([-.71, 0, .71]))
    rad_ = np.array([-.86, 0, .51])                                                                      # rabo dos balancins laterais afastado do tubo
    for arm, foot, yp in ((79, 154, 31.4), (74, 152, -11.9)):
        morph(arm, lambda q: 1.5 * smooth((yp - 2 - q[:, 1]) / 9)[:, None] * rad_)
        del isl[foot]                                                                                    # (era so' o apoio do pino antigo)
    tab = np.array([.935, 0, -.354])                                                                     # mesa: G# e C# no nivel das teclas B/Bb em repouso
    for k, z0, z1 in ((257, 1, 0), (251, 1, 0), (132, 7, -1), (256, 1, 0), (248, 1, 0), (253, 1, 0), (126, 9, 0)):
        morph(k, lambda q: 2.8 * (np.ones(len(q)) if z0 == 1 else smooth((q[:, 2] - z0) / (z1 - z0)))[:, None] * tab)
    # 2. C# grave: par de alavancas com pino entre a haste da tecla (138) e a do copo (141)
    yl = -141.0; A, B = rod(138), rod(141); mid = A + .6 * (B - A) + (-.5, 0, .5)   # pino mais perto do copo: curso curto na tecla
    at = lambda p, y: (p[0], y, p[2])
    d = (B - A) / np.linalg.norm(B - A)
    cs_t = new_part(isl, 'Alavanca do C♯ grave (tecla)', tube([at(A - d * 1.2, yl), at(mid + d * .6, yl)], 1.25, .8), BRASS)
    cs_c = new_part(isl, 'Alavanca do C♯ grave (copo)', tube([at(B + d * 1.2, yl - 2.2), at(mid - d * .6, yl - 2.2)], 1.25, .8), BRASS)
    cs_p = new_part(isl, 'Pino do C♯ grave', tube([at(mid, yl + .9), at(mid, yl - 3.1)], .45), ROD)
    pin_cs = np.array(at(mid, yl))
    # 3. Bb e Do' laterais: as alavancas empurravam o balancim quase de lado
    #    (a do Bb, alem disso, estava na haste do Mi agudo; a da propria tecla,
    #    101, nao comandava nada). Alavancas novas apertam o pe' do balancim de fora.
    h = rod(101); yb = -23.7
    bb = new_part(isl, 'Alavanca do B♭ lateral', tube([(h[0], yb, h[2]), (-5.1, yb, 18.1), (-7.1, yb, 21.1), (-10.2, yb, 21.7), (-13.6, yb, 18.9), (-15.8, yb - .2, 14.2), (-16.0, yb - .6, 9.8)], .95, .55), BRASS)
    h = rod(97); yc = 18.6
    sc = new_part(isl, 'Alavanca do Dó lateral', tube([(h[0], yc, h[2]), (-9.4, yc, 12.9), (-12.4, yc, 14.4), (-14.9, yc - .1, 13.6), (-16.0, yc - .8, 9.8)], .95, .55), BRASS)
    # 4. F# agudo: a haste da tecla (94) acabava ao lado do copo sem toca-lo.
    #    Braco novo passa por baixo da haste do empilhamento ate' o copo.
    h = rod(94)
    hf = new_part(isl, 'Braço do copo F♯ agudo', tube([(h[0], 102.2, h[2]), (-6.4, 102.2, 14.7), (-3, 102.2, 13.7), (.5, 102.3, 13.5), (3.6, 103.0, 13.3), (5.5, 105.2, 12.3), (7.5, 109.2, 10.6)], 1.0, .55), BRASS)
    for k in (110, 151, 153, 84, 86): del isl[k]
    # 5. F frontal: dedo sob a barra do F de palma
    y6 = 82.2; h = rod(124)
    PF_LIFT = 4.5 * MM
    # 6. Oitava: extensao da tecla do polegar + balancim na haste 77 + ouvido do corpo
    t0, sw = rod(78), rod(77)
    oct_e = new_part(isl, 'Extensão da tecla de oitava', tube([(-13.6, 97.9, .9), (-15.6, 97.9, 2.6), (-15.9, 97.9, 5.2), (-15.4, 97.9, 8.1)], .8, .6), BRASS)
    swiv = new_part(isl, 'Balancim da oitava', tube([(sw[0], 97.9, sw[2] - 1.0), (sw[0], 97.9, sw[2] + 1.2), (-14.0, 97.9, 8.2)], 1.25, .65), BRASS)

    # 7. Botoes brancos (perolas das teclas e tarraxas das guardas) viram rubis
    white = [i for i in isl.values() if i.mat == mats['black plastic']]
    for i in white:
        near = min(lids, key=lambda k: np.linalg.norm(isl[k].c - i.c))
        cut_ = ruby_shaped if i.id == 67 else ruby                    # 67: Fa# agudo, moldura curva
        cut_(i, lid_n[near] if 'protectors' in i.src else i.c * (1, 0, 1) - (.4, 0, 0)); i.mat = RUBY
    print(f'  rubis: {len(white)} (' + ', '.join(str(i.id) for i in white) + ')')

    # 8. Interior: forro liso, e nada de fora passa dele para dentro
    wall = next(i for i in isl.values() if i.src.startswith('alto sax') and i.p[:, 0].max() > 100)
    bore = Bore(wall.p); GOLD = wall.mat; cut = []
    axis_of = {min(chim, key=lambda c: np.linalg.norm(c.c - isl[k].c)).id: n for k, n in lid_n.items()}
    for k, i in isl.items():
        if i.src.startswith(('alto sax', 'sapatilha', 'ressonador')): continue
        pos = i.attrs['POSITION']; ids = np.unique(i.f); q = pos[ids].astype(float); d, way = bore.depth(q); m = d > -.12
        if k in axis_of: m &= q @ axis_of[k] < (q @ axis_of[k]).max() - .05                         # a borda da chamine nao se mexe
        if not m.any(): continue
        cut.append((k, i.src, d.max()))
        w = axis_of.get(k)                      # sobe reto, pelo eixo da chamine (ou do pe'): por fora nada muda
        if w is None:                           # suporte entre os dois tubos: cada ponta sai para o seu lado
            side = way[m] @ way[m][0] > 0; w = np.where(side[:, None], way[m][side].sum(0), way[m][~side].sum(0)); w = w / np.linalg.norm(w, axis=1)[:, None]
        inside = lambda t: bore.depth(q[m] + t[:, None] * w)[0] > -.15
        lo = np.zeros(m.sum()); on = lo == 0
        for t in np.arange(0, 32, 1.):          # ate' a primeira saida (adiante pode estar o outro tubo)
            on &= inside(lo * 0 + t); lo = np.where(on, t, lo)
            if not on.any(): break
        hi = lo + 1.
        for _ in range(10): t = (lo + hi) / 2; k_ = inside(t); lo, hi = np.where(k_, t, lo), np.where(k_, hi, t)
        if k in axis_of: hi = np.minimum(hi, (q @ w).max() - .03 - q[m] @ w)
        q[m] += hi[:, None] * w
        pos = i.attrs['POSITION'] = pos.copy(); pos[ids] = q; i.p = pos[i.f.ravel()].astype(float)
    print(f'  interior: {len(cut)} pecas aparadas, a mais funda entrava {max(c[2] for c in cut) / MM:.1f} mm')
    open_ = {38, 35, 36, 40, 39, 31, 29, 28, 30, 32, 44, 45}                                         # copos abertos em repouso deixam entrar luz
    V, N, F = bore.geometry(); S = np.maximum(bore.shade(), .1)
    for k, H in holes.items():
        H['rim'] = .9 if k in open_ else .3
        if k in open_: S = S + (1 - S) * .45 * np.exp(-(((V - H['c'] + H['n'] * H['deep'] / 2) ** 2).sum(1) / (1.3 * H['r']) ** 2))
    for H in holes.values():                    # onde a chamine quase nao sai do tubo, o forro passa por baixo da borda
        h = (V - H['c']) @ H['n']; ro = np.linalg.norm(V - H['c'] - h[:, None] * H['n'], axis=1); m = (h > -.06) & (h < 2) & (ro < H['out'] + 3) & (N @ H['n'] < 0)
        V[m] -= ((h[m] + .06) * np.clip((H['out'] + 3 - ro[m]) / 2.5, 0, 1))[:, None] * H['n']
    V, N, F, S = pierce(V, N, F, S, holes)
    lin = isl[new_part(isl, 'Interior do tubo', (V, N, F), GOLD)]; lin.one_sided = True              # o verso apareceria rente 'a borda
    uv = wall.attrs['TEXCOORD_0'][np.unique(wall.f)]; wp = wall.attrs['POSITION'][np.unique(wall.f)]
    lin.attrs['TEXCOORD_0'] = np.tile(np.median(uv[wp[:, 0] > 60], 0), (len(V), 1)).astype(np.float32)
    lin.attrs['COLOR_0'] = np.repeat(S[:, None], 3, 1).astype(np.float32)
    print(f'  furos: {len(holes)} abertos no forro, {len(F)} triangulos')

    # 9. Apoio do polegar esquerdo: era branco, facetado e solto no ar por um pino.
    #    Botao preto brilhante (o preto da boquilha) numa base de latao que abre ate' o tubo.
    b = isl[270]; q = b.p - b.p.mean(0); n = np.linalg.eigh(q.T @ q)[1][:, 0]; n = n * np.sign(n @ (-1, 0, 0))
    h = (b.p - b.c) @ n; top = h.max(); u = np.cross(n, Y); u /= np.linalg.norm(u); w = np.cross(n, u)
    for t in (u, w): b.c = b.c + t * ((((b.p - b.c) @ t).max() + ((b.p - b.c) @ t).min()) / 2)
    rd = np.linalg.norm(b.p - b.c - h[:, None] * n, axis=1); rb = rd.max(); low = h[rd > rb - .4].min()
    f = np.linspace(0, np.pi / 2, 7); e = min(.9, (top - low) / 2)                                  # quina arredondada
    face = [(0, top)] + [(x, top - .12 * (x / (rb - e)) ** 2) for x in np.linspace(.2, 1, 6) * (rb - e)] + [(rb - e + e * np.sin(a), top - .12 - e + e * np.cos(a)) for a in f[1:]]
    V, N, F = lathe(b.c, n, face + [(rb, low), (rb - .35, low - .12), (rb - .35, low - .5)])
    b.attrs = {'POSITION': V.astype(np.float32), 'NORMAL': N.astype(np.float32)}; b.f = F; b.p = V[F.ravel()]; b.mat = mats['black plastic.001']; seat = low - .12
    def foot(P):                                # desce de P ate' encostar na parede, passando .1 dela
        lo, hi = np.zeros(len(P)), np.full(len(P), 14.)
        for _ in range(30):
            m = (lo + hi) / 2; k = bore.depth(P - m[:, None] * n)[0] > .1 - bore.GAP; hi = np.where(k, m, hi); lo = np.where(k, lo, m)
        return hi
    new_part(isl, 'Base do apoio do polegar', lathe(b.c, n, lambda d: thumb_base(d, b.c, n, foot, rb, seat)), BRASS)

    # 10. Roletes das teclas dos mindinhos: o material 'black rubber' veio sem cor (branco)
    for i in isl.values():
        if i.mat == mats['black rubber']: i.mat = mats['black plastic.001']

    # 11. Tudel: vinha fundido no corpo. Separa no sulco da junta e ganha o que faltava para
    #     sair de verdade: a espiga que entra no corpo, o encaixe que a recebe e a cortica da boquilha.
    def piece(name, geo, mat):
        i = isl.pop(new_part(isl, name, geo, mat)); i.id += f' {len(isl)}'; i.node = -1; isl[i.id] = i      # malha com o proprio nome; pecas de mesmo nome se juntam
    seam = 134.35; neck = slice_at(wall, seam); neck.id = 'new:Tudel'; neck.src = neck.display = 'Tudel'; isl[neck.id] = neck
    tip = next(i for i in isl.values() if i.src.startswith('alto sax') and i is not wall); tip.src = tip.display = 'Tudel'
    e = neck.p[neck.p[:, 1] < seam + .01]; mid = (e.min(0) + e.max(0)) / 2; R = np.linalg.norm((e - mid)[:, [0, 2]], axis=1).max()
    # ombro, parede de fora, borda arredondada e a parede de dentro, que sobe pelo tudel
    piece('Espiga do tudel', lathe(mid, Y, [(R, 0), (R - .1, -.06), (R - .55, -.1), (R - .6, -.2), (R - .6, -1.1), (R - .75, -1.25), (R - .75, -1.6), (R - .6, -1.75),
                                            (R - .6, -14.3), (R - .68, -14.75), (R - .85, -14.95), (R - 1.02, -14.75), (R - 1.1, -14.3), (R - 1.1, -1), (R - 1.0, 5)], 128, (8, 1)), BRASS)
    piece('Encaixe do tudel', lathe(mid, Y, [(R, -.02), (R - .1, 0), (R - .36, 0), (R - .46, -.12), (R - .46, -1), (R - .46, -15.6), (R - .3, -21)], 128, (5, -1)), BRASS)
    q = tip.p - tip.p.mean(0); n = np.linalg.eigh(q.T @ q)[1][:, 2]; n = n * np.sign(n[0]); c = tip.p.mean(0); s = (tip.p - c) @ n; end = s.min()
    g['materials'].append({'name': 'cork', 'pbrMetallicRoughness': {'baseColorFactor': [.47, .27, .12, 1], 'metallicFactor': 0, 'roughnessFactor': .92}})
    piece('Cortiça do tudel', lathe(c, n, [(3.1, end + 1.3), (4.7, end + 1.2), (5.05, end + 1.5), (5.15, end + 2.2), (5.15, 18.2), (5.08, 18.7), (4.6, 18.9)], 96, (4, 1)), len(g['materials']) - 1)

    # 12. Ferragens da junta e da oitava: estavam so' encostadas no tubo curvo, e os ouvidos de oitava eram macicos.
    near = lambda i, c, r: (lambda T: T[np.linalg.norm(T.mean(1) - c, axis=1) < r])(i.p.reshape(-1, 3, 3))
    turn = np.arange(32) / 32 * 2 * np.pi; ring = lambda r: np.c_[np.cos(turn), np.sin(turn)] * r
    HOLE, PADT = .75, .32                       # furo de 2,5 mm

    def pip(name, c, n, sheets):
        """Ouvido de oitava: canudinho soldado no tubo e furado ate' dentro; c = face da tampa, onde a sapatilha encosta."""
        T = near(sheets[0], c, 9)
        def shape(d):
            foot = lambda r: -land(c + r * d, n, T); one = np.ones(len(d)); a = np.linspace(0, np.pi / 2, 7)
            rows = [(HOLE, foot(HOLE) - .2), (HOLE, -PADT - .3), (HOLE + .05, -PADT - .12), (HOLE + .18, -PADT - .02), (1.3, -PADT), (1.52, -PADT - .06), (1.65, -PADT - .25),
                    (1.65, -PADT - .75), (1.5, -PADT - .9)]
            rows += [(r, foot(r) + h) for r, h in zip(1.5 + 1.1 * (1 - np.cos(a)), .12 + .8 * (1 - np.sin(a)))] + [(2.66, foot(2.66) - .15)]
            return np.array([one * r for r, _ in rows]), np.array([one * h for _, h in rows])
        piece(name, lathe(c, n, shape, 64, (7, 1)), BRASS)
        for s in sheets: drill(s, c, n, ring(HOLE), 4.5)

    flat_pad = lambda r: [(0, -PADT), (r * .6, -PADT), (r - .1, -PADT), (r, -PADT + .08), (r, .05)]
    cap = isl[285]; q = cap.p - cap.p.mean(0); up = np.linalg.eigh(q.T @ q)[1][:, 0]; up = up * np.sign(up[1]); at = cap.c + up * ((cap.p - cap.c) @ up).min()
    pip('Furo de oitava do tudel', at, up, [neck]); del isl[284]
    pad_neck = new_part(isl, 'sapatilha da oitava do tudel', lathe(at, up, flat_pad(2.1), 48), PAD)
    west = np.array([-1., 0, 0]); face = np.array([isl[279].p[:, 0].max(), isl[279].c[1], isl[279].c[2]])
    pip('Furo de oitava do corpo', face, west, [wall, lin])
    pad_body = new_part(isl, 'sapatilha da oitava do corpo', lathe(face, west, flat_pad(1.45), 48), PAD)

    # suportes da chave do tudel: a base desce ate' o tubo e ganha uma chapinha curva soldada
    box = lambda d, a, b, ea, eb: (abs(d @ a / ea) ** 5 + abs(d @ b / eb) ** 5) ** -.2                  # retangulo de cantos redondos
    HOLD = 'Suportes da chave de oitava'
    for k in (207, 208):
        i = isl[k]; Z = np.array([0, 0, 1.]); q = i.p - i.p.mean(0); E = np.linalg.eigh(q.T @ q)[1]; n = E[:, 2]; n = n * np.sign(n[1]); along = np.cross(Z, n); along /= np.linalg.norm(along)
        T = near(neck, i.c, 11); pos = i.attrs['POSITION'].copy(); ids = np.unique(i.f); q = pos[ids].astype(float); h = (q - i.c) @ n; low = h < h.min() + .3
        gap = land(q[low], n, T); q[low] -= np.maximum(gap + .05, 0)[:, None] * n; pos[ids] = q; i.attrs['POSITION'] = pos; i.p = pos[i.f.ravel()].astype(float); i.src = i.display = HOLD; i.node = -1
        print(f'  suporte {k}: a base ficava ate {gap.max() / MM:.1f} mm longe do tubo')
        def plate(d):
            s = box(d, along, Z, 2.2, 2.9); one = np.ones(len(d)); R = [s * f for f in (0, .3, .6, .85, .95, 1, 1.01)]
            return np.array(R), np.array([t - land(i.c + r[:, None] * d, n, T) for r, t in zip(R, (.28, .28, .28, .28, .24, .1, -.15))])
        piece(HOLD, lathe(i.c, n, plate, 64, (5, 1)), BRASS)
        if k == 207:                            # aqui a chave gira: eixo atravessando os dois lados do suporte
            q = np.concatenate([isl[286].p, isl[287].p]); s = q[abs((q - i.c) @ along) < .6]; h = (s - i.c) @ n; s = s[h < 9]; h = h[h < 9]
            top = ((i.p - i.c) @ n).max(); print('  chave no suporte: altura', h.min().round(2), h.max().round(2), 'z', s[:, 2].min().round(2), s[:, 2].max().round(2), 'suporte ate', top.round(2))
            hinge = i.c + n * min(h.mean(), top - .75); hinge[2] = 0; half = abs(i.p[:, 2]).max()
            piece(HOLD, lathe(hinge, Z, [(0, half + .42), (.45, half + .4), (.62, half + .28), (.66, half + .1), (.66, half - .1), (.4, half - .12), (.4, -half - .15), (.3, -half - .3), (0, -half - .32)], 32, (3, 1)), BRASS)

    # parafuso da junta: duas orelhas soldadas no corpo, uma de cada lado da fenda que ele aperta
    b = isl[275]; q = b.p - b.p.mean(0); w = np.linalg.eigh(q.T @ q)[1][:, 2]; w = w * (1, 0, 1); w /= np.linalg.norm(w); o = np.cross(w, Y); o = o * np.sign(o @ (b.c - mid)); T = near(wall, b.c, 12)
    b_mid = b.c + w * ((mid - b.c) @ w)
    for s in (-1, 1):
        c = b_mid + w * s * 1.2
        def lug(d):                             # abraca o parafuso e afina ate' o pe'
            e = lambda b, a=.85: box(d, w, Y, a, b); foot = lambda r: -land(c + r[:, None] * d, o, T); one = np.ones(len(d)); a = np.linspace(0, np.pi / 2, 5)
            R = [e(2.4) * .01, e(2.0, .5), e(2.3, .78), e(2.4), e(2.4)] + [e(1.9 + .1 * (1 - np.cos(x)), .85 + .3 * (1 - np.cos(x))) for x in a] + [e(2.02, 1.17)]
            return np.array(R), np.array([one * 2.45, one * 2.45, one * 2.38, one * 2.1, one * -.6] + [foot(r) + .4 * (1 - np.sin(x)) + .05 for r, x in zip(R[5:], a)] + [foot(R[-1]) - .15])
        piece('Orelhas do parafuso do tudel', lathe(c, o, lug, 64, (4, 1)), BRASS)
    u = np.cross(o, Y); u /= np.linalg.norm(u); v = np.cross(o, u); hy = np.sign(v[1])
    slot = np.array([(-.17, 128.6 - b_mid[1]), (.17, 128.6 - b_mid[1]), (.17, 4), (-.17, 4)]) * (1, hy); slot = slot if hy > 0 else slot[::-1]
    for i in (wall, next(i for i in isl.values() if i.src == 'Encaixe do tudel')): drill(i, b_mid, o, slot, 4.5)

    # 13. Pes dos suportes: a base era reta e so' um canto tocava o tubo. Agora ela segue a curva, com uma chapinha soldada.
    ON_TUBE = len(wall.p) // 3
    SKIN = np.concatenate([i.p.reshape(-1, 3, 3) for i in (wall, *(i for i in isl.values() if i.src.startswith('valves_')))])      # onde um pe' pode pousar
    m = np.cross(SKIN[:, 1] - SKIN[:, 0], SKIN[:, 2] - SKIN[:, 0]); s = np.linalg.norm(m, axis=1); TUBE = (np.arange(len(SKIN)) < ON_TUBE)[s > 1e-9]; SKIN, m = SKIN[s > 1e-9], (m / np.maximum(s, 1e-12)[:, None])[s > 1e-9]
    SKIN_N = m * np.where((m * bore.depth(SKIN.mean(1))[1]).sum(1) < 0, -1, 1)[:, None]
    def seat(k, thin=False):
        i = isl[k]; pos = i.attrs['POSITION'].copy(); ids = np.unique(i.f); q = pos[ids].astype(float)
        near_ = (SKIN.max(1) > q.min(0) - 7).all(1) & (SKIN.min(1) < q.max(0) + 7).all(1); T, W, OUT = SKIN[near_], SKIN[near_ & TUBE], SKIN_N[near_ & TUBE]
        S = np.concatenate([W.mean(1), W.reshape(-1, 3)]); d = np.linalg.norm(q[:, None] - S[None], axis=2); a, b_ = np.unravel_index(d.argmin(), d.shape)
        n0 = OUT[b_ if b_ < len(W) else (b_ - len(W)) // 3]
        F = i.p.reshape(-1, 3, 3); fn = np.cross(F[:, 1] - F[:, 0], F[:, 2] - F[:, 0]); area = np.linalg.norm(fn, axis=1); fn = fn / np.maximum(area, 1e-12)[:, None]; fn = fn * np.where(fn @ n0 > 0, -1, 1)[:, None]
        depth = F.mean(1) @ n0; m = (fn @ n0 < -.75) & (depth < depth.min() + 1.6)      # as faces da base
        n = -(fn[m] * area[m][:, None]).sum(0); n /= np.linalg.norm(n); h = (q - i.c) @ n; low = h < h.min() + .3
        if thin:                                # chapa que ja' e' curva: so' a face de baixo desce
            low = np.isfinite(reach(q, -n, F, .05)); d = reach(q, n, T); low &= d < 1.6; gap = d[low]; q[low] -= np.maximum(gap + .06, 0)[:, None] * n
        else: gap = land(q[low] - (h[low] - h.min())[:, None] * n, n, T); q[low] -= (gap + .06)[:, None] * n
        pos[ids] = q; i.attrs['POSITION'] = pos; i.p = pos[i.f.ravel()].astype(float)
        if not thin:
            x = np.cross(Y, n); x /= np.linalg.norm(x); y = np.cross(n, x); L = q[h < h.min() + .1] - i.c; ex, ey = L @ x, L @ y
            c = i.c + x * (ex.max() + ex.min()) / 2 + y * (ey.max() + ey.min()) / 2 + n * h.min(); sx, sy = np.ptp(ex) / 2 + .45, np.ptp(ey) / 2 + .45
            def sheet(d):
                s = box(d, x, y, sx, sy); R = [s * f for f in (0, .35, .7, .9, .97, 1, 1.01)]
                return np.array(R), np.array([up_ - land(c + r[:, None] * d, n, T) for r, up_ in zip(R, (.24, .24, .24, .24, .19, .06, -.15))])
            piece('Bases dos suportes', lathe(c, n, sheet, 48, (5, 1)), BRASS)
        return np.ptp(gap)
    FEET = [*range(147, 151), 155, 156, 157, 161, *range(164, 168), 169, 171, 172, *range(174, 182), 183, 184, 185, 187, 188, 189, 193, 195, *range(197, 207), *range(209, 213)]
    gaps = {k: seat(k) for k in FEET} | {k: seat(k, True) for k in (144, 145, *range(233, 244))}
    print(f'  pes: {len(gaps)} assentados na curva; ficavam ate {max(gaps.values()) / MM:.1f} mm no ar (peca {max(gaps, key=gaps.get)})')
    # a ponte entre as hastes do Do# grave ficava solta: presa na travessa logo atras
    piece('Bases dos suportes', tube([(20.4, -155.9, 4.2), (21.5, -155.9, 8.4)], 1.15), BRASS)

    # 14. Tubos de articulacao: botao e copo da mesma chave giram juntos no eixo, mas nada ligava um ao outro.
    def sleeve(name, top, low, r=1.5):
        x, z = rod(111)[[0, 2]]; y = [(isl[k].p[np.hypot(isl[k].p[:, 0] - x, isl[k].p[:, 2] - z) < 2.2][:, 1]) for k in (top, low)]
        a, b = y[0].min() + .3, y[1].max() - .3
        return new_part(isl, name, lathe(np.array([x, 0, z]), Y, [(1.0, a), (r - .1, a), (r, a - .1), (r, (a + b) / 2), (r, b + .1), (r - .1, b), (1.0, b)], 32, (3, 1)), ROD)
    tube_g, tube_gs = sleeve('Tubo da chave do Sol', 102, 105), sleeve('Tubo da chave do Sol♯', 190, 104)
    # o do La' cruzaria o do Sol: vai por fora, numa barra paralela, do lado mais livre
    x, z = rod(111)[[0, 2]]; off = 3.05; ys = 23.9, 2.9; best = (-1, 0)
    Q = np.concatenate([np.concatenate([j.p, j.p.reshape(-1, 3, 3).mean(1)]) for k, j in isl.items() if k not in (103, 106, 111, 65, 60, 40, *pad_of[40])])
    rods = [isl[k].c[[0, 2]] for k in (94, 96, 97, 100, 101)]; Q = Q[(Q[:, 1] > 1) & (Q[:, 1] < 26)][:, [0, 2]]
    for a in np.arange(0, 2 * np.pi, .05):
        p = np.array([x + off * np.cos(a), z + off * np.sin(a)]); best = max(best, (min(np.linalg.norm(Q - p, axis=1).min(), min(np.linalg.norm(r - p) - 1.1 for r in rods)), a))
    a = best[1]; at = lambda r, y: (x + r * np.cos(a), y, z + r * np.sin(a)); print(f'  barra do La: folga de {(best[0] - .7) / MM:.1f} mm a {np.degrees(a):.0f} graus')
    bar_a = [new_part(isl, f'Barra da chave do Lá {n}', tube(p, r), ROD) for n, p, r in
             ((1, [at(off, ys[0] + .3), at(off, ys[1] - .3)], .7), (2, [at(1.2, ys[0]), at(off, ys[0])], .75), (3, [at(1.2, ys[1]), at(off, ys[1])], .75))]

    # --- conjuntos ----------------------------------------------------------
    ASM = {}

    def asm(id, label, parts, pivot, axis=Y, rest=0., act=0., touch=()):
        ax = np.array(axis, float); ax /= np.linalg.norm(ax)
        ASM[id] = dict(id=id, label=label, parts=list(parts), pivot=np.array(pivot, float), axis=ax, rest=rest, act=act, touch=list(touch))
        return ASM[id]

    def vel(a, p): return np.cross(a['axis'], np.array(p, float) - a['pivot'])

    def cup(id, label, lid, parts, pivot, mm, opened, axis=Y, touch=(), stop=None):
        """opened=True: aberto em repouso, tecla fecha. False: a mola fecha, tecla abre."""
        a = asm(id, label, [lid, *pad_of[lid], *parts], pivot, axis, touch=touch); a['lid'] = lid
        ang = mm * MM / (vel(a, isl[lid].c) @ lid_n[lid])
        if stop is not None:                       # feltro da guarda limita a abertura
            n = lid_n[lid]; b = isl[stop]; face = ((b.p - isl[lid].c) @ n).min()
            q = isl[lid].p; near = q[np.linalg.norm((q - b.c) - ((q - b.c) @ n)[:, None] * n, axis=1) < 5.5]
            gap = face - ((near - isl[lid].c) @ n).max(); v = vel(a, b.c) @ n
            lim = gap / abs(v)
            print(f'  {id}: feltro permite {lim * abs(vel(a, isl[lid].c) @ n) / MM:.1f} mm (pedido {mm})')
            ang = np.sign(ang) * min(abs(ang), lim)
        a['rest' if opened else 'act'] = ang; a['mm'] = abs(ang) * abs(vel(a, isl[lid].c) @ lid_n[lid]) / MM; a['open'] = opened
        return a

    def follow(driver, dkey, target, tkey, pin):
        """Angulo do acionador para o pino acompanhar o conjunto acionado."""
        v = vel(target, pin); n = v / np.linalg.norm(v)
        driver[dkey] = target[tkey] * (v @ n) / (vel(driver, pin) @ n)

    S = rod(111)                                   # eixo comum do empilhamento superior
    cup('C_SMALL', 'Copo pequeno (dó médio)', 38, [108], S, 5, True)
    cup('B', 'Si', 35, [107, 63, 58], S, 6, True, touch=[63, 58])
    cup('BIS', 'Bis (Si♭)', 36, [98, 99, 100, 64, 59], rod(100), 5.5, True, touch=[64, 59])
    cup('A', 'Lá', 40, [106, 103, 65, 60, *bar_a], S, 6, True, touch=[65, 60])
    cup('G', 'Sol', 39, [105, 102, 66, 61, tube_g], S, 6, True, touch=[66, 61])
    gs = cup('GS_CUP', 'Copo do Sol♯', 33, [104, 190, tube_gs], S, 4.8, False)
    gt = asm('GS_TOUCH', 'Tecla Sol♯', [134, 126, 256, 248, 253, 191, 112], rod(134), touch=[256, 248])
    follow(gt, 'act', gs, 'act', isl[112].c)
    K = rod(136)                                   # eixo comum do empilhamento inferior
    cup('FS', 'Copo F♯ (auxiliar)', 31, [116, 49, 50, 127, 133], K, 6, True)
    cup('F', 'Fá', 29, [117, 130, 54, 51], K, 6.5, True, touch=[54, 51])
    cup('E', 'Mi', 28, [118, 129, 56, 53], K, 6.5, True, touch=[56, 53])
    cup('D', 'Ré', 30, [119, 128, 55, 52], K, 6, True, touch=[55, 52])
    cup('LOW_EB', 'Mi♭ grave', 24, [71, 81, 170, 247, 245], rod(81), 6, False, touch=[247], stop=227)
    cup('LOW_C', 'Dó grave', 32, [92, 91, 168, 246, 244], rod(91), 9, True, touch=[246], stop=229)
    cc = cup('LOW_CS_CUP', 'Copo do Dó♯ grave', 43, [142, 141, 143, cs_c], rod(141), 7, False)
    ct = asm('LOW_CS_TOUCH', 'Tecla Dó♯ grave', [138, 132, 257, 251, cs_t, cs_p], rod(138), touch=[257])
    follow(ct, 'act', cc, 'act', pin_cs)
    cup('LOW_B', 'Si grave', 44, [140, 139, 125, 255, 250], rod(139), 8, True, touch=[255], stop=231)
    cup('LOW_BB', 'Si♭ grave', 45, [137, 135, 131, 254, 249, 252], rod(135), 8, True, touch=[254], stop=232)
    cup('ALT_FS', 'Fá♯ cromático', 23, [72, 85, 87, 70, 68], rod(85), 5.5, False, touch=[70, 68])
    hc = cup('HIGH_FS_CUP', 'Copo do Fá♯ agudo', 34, [hf, 94, 163], rod(94), 4.2, False)
    ht = asm('HIGH_FS_TOUCH', 'Tecla Fá♯ agudo', [80, 82, 69, 67, 162, 89], rod(80), touch=[69, 67])
    follow(ht, 'act', hc, 'act', isl[89].c)
    cup('SIDE_E', 'Mi agudo lateral', 27, [95, 96, 83, 160], rod(96), 5, False, touch=[160])
    for id, name, lid, arm, axle, r, stem, tch, lev in (
            ('SIDE_C', 'Dó lateral', 26, 79, 75, 97, 90, 159, sc),
            ('SIDE_BB', 'Si♭ lateral', 25, 74, 73, 101, 93, 158, bb)):
        q = isl[axle].p; ax = np.linalg.eigh((q - q.mean(0)).T @ (q - q.mean(0)))[1][:, 2]
        c_ = cup(id + '_CUP', 'Copo do ' + name, lid, [arm, axle], isl[axle].c, 3.8, False, axis=ax)
        t_ = asm(id + '_TOUCH', name, [r, stem, tch, lev], rod(r), touch=[tch])
        follow(t_, 'act', c_, 'act', (-15.4, isl[arm].p[:, 1].min() + .8, 9.5))
    for id, name, lid, bar, tch, axle in (('PALM_D', 'Ré de palma', 37, 115, 46, 113), ('PALM_EB', 'Mi♭ de palma', 41, 120, 47, 122), ('PALM_F', 'Fá de palma', 42, 123, 48, 121)):
        q = isl[axle].p; ax = np.linalg.eigh((q - q.mean(0)).T @ (q - q.mean(0)))[1][:, 2]
        cup(id, name, lid, [bar, tch, axle], isl[axle].c, 4 if id == 'PALM_D' else 4.5, False, axis=ax, touch=[tch])
    # F frontal: a perola (62) empurra o copo Si e, pelo pino 114, a alavanca 173/124,
    # cujo dedo levanta a barra do F de palma. Pose modelada = apertada.
    pf = ASM['PALM_F']; h = rod(124)
    fl = asm('FRONT_F_LEVER', 'Alavanca do Fá frontal', [124, 173], h)
    tip = np.array([10.75, y6, -2.9]); lift = vel(pf, tip) * pf['act']
    fl['parts'].append(new_part(isl, 'Dedo do Fá frontal', tube([(h[0], y6, h[2]), (11.2, y6, -.9), tuple(tip + lift * .8 - (0, lift[1] * .8, 0))], .8, .35), BRASS))
    n = lift / np.linalg.norm(lift); fl['rest'] = -np.linalg.norm(lift) / (vel(fl, tip) @ n)
    ff = asm('FRONT_F', 'Fá frontal', [62, 57, 109, 114], S, touch=[62, 57])
    follow(ff, 'rest', fl, 'rest', isl[114].c)
    # Oitava
    th = asm('OCT_THUMB', 'Tecla de oitava', [269, 78, 280, oct_e], t0, act=.13, touch=[269])
    sv = asm('OCT_SWIVEL', 'Balancim da oitava', [swiv], sw)
    pin = np.array([-14.4, 97.9, 7.9]); sv['act'] = th['act'] * vel(th, pin)[0] / vel(sv, pin)[0]
    asm('OCT_BODY', 'Ouvido de oitava do corpo', [278, 279, pad_body], sw, act=sv['act'])
    np_ = asm('OCT_NECK_PIN', 'Pino da oitava do tudel', [76, 281, 146, 88], sw, act=sv['act'])
    nk = asm('OCT_NECK', 'Chave de oitava do tudel', [286, 287, 285, pad_neck], hinge, (0, 0, 1))
    ring = np.array([-10.8, 137., -1.3]); nk['act'] = np_['act'] * vel(np_, ring)[0] / vel(nk, ring)[0]

    # braco de copo que atravessava a sapatilha: a ponta para dentro do copo
    for a in ASM.values():
        H = holes.get(a.get('lid'))
        for k in a['parts'] if H else ():
            if k == a['lid'] or k in pad_of[a['lid']]: continue
            i = isl[k]; pos = i.attrs['POSITION'].copy(); ids = np.unique(i.f); q = pos[ids].astype(float); h = q @ H['n'] - H['back']
            m = (h < 0) & (h > -6) & (np.linalg.norm(q - H['axis'] - ((q - H['axis']) @ H['n'])[:, None] * H['n'], axis=1) < H['rp'])
            if m.any(): print(f"  {a['id']}: braco {k} entrava {-h[m].min() / MM:.1f} mm na sapatilha"); q[m] -= h[m][:, None] * H['n']; pos[ids] = q; i.attrs['POSITION'] = pos; i.p = pos[i.f.ravel()].astype(float)

    used = [p for a in ASM.values() for p in a['parts']]
    assert len(used) == len(set(used)), 'peca em dois conjuntos'
    assert open_ == {a['lid'] for a in ASM.values() if a.get('open')}, 'copos abertos mudaram'
    return g, blob, isl, ASM


# ------------------------------------------------------------------ escrita
KEY_TOUCH = {'OCT': 'OCT_THUMB', 'L1': 'B', 'BIS': 'BIS', 'L2': 'A', 'L3': 'G', 'FRONT_F': 'FRONT_F', 'G#': 'GS_TOUCH',
             'LPC': 'LOW_CS_TOUCH', 'LPB': 'LOW_B', 'LPBb': 'LOW_BB', 'PALM_D': 'PALM_D', 'PALM_Eb': 'PALM_EB', 'PALM_F': 'PALM_F',
             'R1': 'F', 'R2': 'E', 'R3': 'D', 'RPEb': 'LOW_EB', 'RPC': 'LOW_C', 'SIDE_E': 'SIDE_E', 'SIDE_C': 'SIDE_C_TOUCH',
             'SIDE_Bb': 'SIDE_BB_TOUCH', 'ALT_F#': 'ALT_FS', 'HIGH_F#': 'HIGH_FS_TOUCH'}


def write(g, blob, isl, ASM):
    out = {k: g[k] for k in ('asset', 'extensionsUsed', 'materials', 'textures', 'images', 'samplers') if k in g}
    data, views, accs, meshes, nodes, roots = bytearray(), [], [], [], [], []

    def view(b):
        while len(data) % 4: data.append(0)
        views.append({'buffer': 0, 'byteOffset': len(data), 'byteLength': len(b)}); data.extend(b); return len(views) - 1

    for im in out.get('images', []):
        v = g['bufferViews'][im['bufferView']]; o = v.get('byteOffset', 0); im['bufferView'] = view(blob[o:o + v['byteLength']])

    def acc(a, typ):
        a = np.ascontiguousarray(a)
        d = {'bufferView': view(a.tobytes()), 'componentType': 5125 if a.dtype == np.uint32 else 5126, 'count': len(a), 'type': typ}
        if typ == 'VEC3': d['min'] = a.min(0).tolist(); d['max'] = a.max(0).tolist()
        accs.append(d); return len(accs) - 1

    def mesh_node(parts, off, extras):
        P0 = parts[0]; keys = [k for k in P0.attrs if all(k in p.attrs for p in parts)]
        buf = {k: [] for k in keys}; idx = []; n = 0
        for p in parts:
            u, inv = np.unique(p.f, return_inverse=True)
            for k in keys: buf[k].append(p.attrs[k][u])
            idx.append(inv.reshape(-1) + n); n += len(u)
        at = {}
        for k in keys:
            a = np.concatenate(buf[k]).astype(np.float32)
            if k == 'POSITION': a = a - np.asarray(off, np.float32)
            at[k] = acc(a, {2: 'VEC2', 3: 'VEC3', 4: 'VEC4'}[a.shape[1]])
        meshes.append({'primitives': [{'attributes': at, 'indices': acc(np.concatenate(idx).astype(np.uint32), 'SCALAR'), 'material': P0.mat, 'mode': 4}]})
        nodes.append({'name': extras['displayName'], 'mesh': len(meshes) - 1, 'extras': extras}); return len(nodes) - 1

    owner = {p: a['id'] for a in ASM.values() for p in a['parts']}
    groups = {}
    for k, i in isl.items(): groups.setdefault((owner.get(k), k in (ASM[owner[k]]['touch'] if k in owner else ()), i.src if i.node is not None else ('novo', i.mat)), []).append(i)
    kids = {}; part_names = {}
    FIXED = {'valves_Material.001_0': 'Chaminés (furos) do corpo', 'BezierCurve': 'Chave de oitava do tudel', 'Cylinder.011_black rubber_0': 'Apoio do polegar esquerdo'}
    for (a, touch, src), parts in groups.items():
        base = src if isinstance(src, str) else ('peças novas ' + g['materials'][src[1]]['name'])
        name = f'{base} [{a}{"·toque" if touch else ""}]' if a else base
        if a: disp = ('Toque: ' if touch else 'Mecanismo: ') + ASM[a]['label'] + ('' if len(parts) > 1 or parts[0].node is not None else f' — {parts[0].display}')
        else: disp = FIXED.get(src, parts[0].display) if isinstance(src, str) or len(parts) == 1 else base
        off = ASM[a]['pivot'] if a else (0, 0, 0)
        n = mesh_node(parts, off, {'sourceName': name, 'displayName': disp, **({'assembly': a} if a else {}), **({'oneSided': True} if getattr(parts[0], 'one_sided', False) else {})})
        (kids.setdefault(a, []) if a else roots).append(n)
        if a and touch: part_names.setdefault(a, []).append(name)
    for a in ASM.values():
        half = a['rest'] / 2                       # o GLB abre ja' na posicao de repouso
        nodes.append({'name': 'asm:' + a['id'], 'translation': a['pivot'].tolist(), 'rotation': [*(a['axis'] * np.sin(half)).tolist(), float(np.cos(half))], 'children': kids[a['id']],
                      'extras': {'assembly': a['id'], 'label': a['label'], 'axis': a['axis'].round(6).tolist(), 'rest': round(float(a['rest']), 5), 'act': round(float(a['act']), 5)}})
        roots.append(len(nodes) - 1)
    while len(data) % 4: data.append(0)
    out.update(scene=0, scenes=[{'nodes': roots}], nodes=nodes, meshes=meshes, accessors=accs, bufferViews=views, buffers=[{'byteLength': len(data)}])
    js = json.dumps(out, ensure_ascii=False, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    OUT.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(data)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(data), b'BIN\0') + data)
    (ASSETS / 'key-parts.json').write_text(json.dumps({k: part_names[v] for k, v in KEY_TOUCH.items()}, ensure_ascii=False, indent=2), encoding='utf-8')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    r = build()
    for a in r[3].values(): print(f"{a['id']:15s} repouso {np.degrees(a['rest']):6.1f}°  acionado {np.degrees(a['act']):6.1f}°" + (f"  copo {a['mm']:.1f} mm {'aberto' if a['open'] else 'fechado'} em repouso" if 'mm' in a else ''))
    write(*r)
    subprocess.run(['node', str(Path(__file__).with_name('build_animations.mjs'))], check=True)   # um clipe por nota
    print(OUT, OUT.stat().st_size)
