"""Refaz o rig dos braços: esqueleto anatômico e pesos de pele novos.

    python tools/rig_hands.py            # gera assets/braco-{esquerdo,direito}.glb

Lê a malha dos arquivos *_original.glb em E:/Sax/Braco (o rig deles é descartado) e:
  1. acha a linha central de cada dedo pelos anéis de distância a partir da ponta;
  2. põe DIP e PIP onde o dedo dobra (medido na curvatura, tabela BENDS) e o nó da
     mão atrás da membrana, pelo comprimento das falanges;
  3. dá a cada osso um eixo útil: +Y ao longo do osso, +X a dobradiça (girar em +X
     fecha o dedo) e +Z para o lado da polpa;
  4. junta ossos auxiliares: `*_h` gira metade da junta (a dobra não afina) e
     `forearm_a` / `forearm_b` distribuem a torção do antebraço;
  5. calcula os pesos por plano de junta e os difunde na superfície.
O site move os auxiliares em src/hands/hand-placement.ts (_followHelpers).
"""
import json
import struct
import sys
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix, diags, identity
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.sparse.linalg import splu

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT.parent / 'Braco'
FILES = {'L': 'braco-esquerdo', 'R': 'braco-direito'}
LONG = ('index', 'middle', 'ring', 'pinky')
HAND_SIZE = {'L': 0.80, 'R': 0.74}  # as mãos da malha são grandes para o braço, e a direita maior que a esquerda

# Onde o dedo dobra, medido da ponta (unidade: punho -> nó do médio do rig antigo),
# e quanto o nó recua além da estimativa pelas falanges.
BENDS = {
    'L': {'index': (.39, .70, .04), 'middle': (.41, .79, .0), 'ring': (.41, .79, .0), 'pinky': (.36, .68, .0)},
    'R': {'index': (.31, .57, .10), 'middle': (.32, .655, .10), 'ring': (.32, .61, .10), 'pinky': (.28, .53, .0)},
}
# Falange proximal / média, e proximal / (média + distal): médias anatômicas.
PHALANX = {'index': (1.78, .945), 'middle': (1.70, .937), 'ring': (1.61, .883), 'pinky': (1.81, .867)}
# Polegar: última junta e junta do meio (da ponta); base = punho + (frente, lado do indicador, palma).
THUMB = {'L': (.42, .82, (.17, .27, .10)), 'R': (.39, .78, (.16, .23, .10))}
# Lado da polpa do polegar no osso antigo, medido olhando a unha.
OLD_THUMB_PAD = {'L': (-.74, -.01, -.67), 'R': (-.98, -.12, .15)}

DTYPE = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
unit = lambda v: v / np.linalg.norm(v)
smooth = lambda t: (lambda c: c * c * (3 - 2 * c))(np.clip(t, 0, 1))


class Glb:
    def __init__(self, path):
        data = path.read_bytes()
        length = struct.unpack_from('<I', data, 12)[0]
        self.json = json.loads(data[20:20 + length])
        self.bin = data[28 + length:]

    def view(self, i):
        v = self.json['bufferViews'][i]
        return self.bin[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]

    def read(self, i):
        a = self.json['accessors'][i]
        n = WIDTH[a['type']]
        return np.frombuffer(self.view(a['bufferView']), DTYPE[a['componentType']], a['count'] * n, a.get('byteOffset', 0)).reshape(-1, n)


class Surface:
    """Malha soldada: mesmas posições, sem os cortes de UV."""

    def __init__(self, position, faces):
        _, first, self.weld = np.unique(np.round(position, 5), axis=0, return_index=True, return_inverse=True)
        self.weld = self.weld.ravel()
        self.v = position[first]
        f = self.weld[faces]
        self.f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
        e = np.vstack([self.f[:, [0, 1]], self.f[:, [1, 2]], self.f[:, [2, 0]]])
        n = len(self.v)
        self.edges = coo_matrix((np.linalg.norm(self.v[e[:, 0]] - self.v[e[:, 1]], axis=1), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
        c = np.cross(self.v[self.f[:, 1]] - self.v[self.f[:, 0]], self.v[self.f[:, 2]] - self.v[self.f[:, 0]])
        normal = np.zeros((n, 3))
        for k in range(3):
            np.add.at(normal, self.f[:, k], c)
        self.n = normal / (np.linalg.norm(normal, axis=1, keepdims=True) + 1e-15)

    def distance(self, vertex):
        return dijkstra(self.edges, False, int(vertex))

    def diffuse(self, w, radius):
        """Um passo implícito de calor: espalha cada coluna por ~radius na pele."""
        n = len(self.v)
        area = np.zeros(n)
        rows, cols, vals = [], [], []
        for a, b, c in ((0, 1, 2), (1, 2, 0), (2, 0, 1)):
            i, j, k = self.f[:, a], self.f[:, b], self.f[:, c]
            p, q = self.v[i] - self.v[k], self.v[j] - self.v[k]
            cross = np.linalg.norm(np.cross(p, q), axis=1) + 1e-15
            cot = np.maximum((p * q).sum(1) / cross, 0.02) / 2
            rows += [i, j]; cols += [j, i]; vals += [cot, cot]
            np.add.at(area, i, cross / 6)
        lap = coo_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), shape=(n, n)).tocsr()
        lap = diags(np.asarray(lap.sum(1)).ravel()) - lap
        mass = diags(np.maximum(area, 1e-12))
        return splu((mass + radius ** 2 * lap).tocsc()).solve(mass @ w)

    def ring(self, distance, t, near):
        """Centro e perímetro do anel `distance == t` mais próximo de `near`."""
        inside = distance[self.f] < t
        points, index, edges = [], {}, []
        for tri in self.f[(inside.sum(1) == 1) | (inside.sum(1) == 2)]:
            pair = []
            for a, b in ((tri[0], tri[1]), (tri[1], tri[2]), (tri[2], tri[0])):
                if (distance[a] < t) == (distance[b] < t):
                    continue
                key = (min(a, b), max(a, b))
                if key not in index:
                    index[key] = len(points)
                    points.append(self.v[a] + (self.v[b] - self.v[a]) * (t - distance[a]) / (distance[b] - distance[a]))
                pair.append(index[key])
            edges.append(pair)
        points, edges = np.array(points), np.array(edges)
        label = connected_components(coo_matrix((np.ones(len(edges)), edges.T), shape=(len(points),) * 2), False)[1]
        length = np.linalg.norm(points[edges[:, 0]] - points[edges[:, 1]], axis=1)
        middle = points[edges].mean(1)
        rings = []
        for k in range(label.max() + 1):
            s = label[edges[:, 0]] == k
            centre = (middle[s] * length[s, None]).sum(0) / length[s].sum()
            rings.append((np.linalg.norm(centre - near), centre, length[s].sum()))
        return min(rings, key=lambda r: r[0])[1:]


class Finger:
    def __init__(self, skin, last, before, U):
        axis = unit(last - before)
        near = np.nonzero(np.linalg.norm(skin.v - last, axis=1) < .45 * U)[0]
        start = skin.distance(np.argmin(np.linalg.norm(skin.v - last, axis=1)))
        near = near[start[near] < .45 * U]
        tip = near[np.argmax((skin.v[near] - last) @ axis)]
        self.tip, self.U = skin.v[tip], U
        self.d = skin.distance(tip)
        rings, centre = [], self.tip
        for t in np.arange(.04, 1.25, .02) * U:
            centre, size = skin.ring(self.d, t, centre)
            rings.append((*centre, size))
            if len(rings) > 12 and size > 1.45 * np.median([r[3] for r in rings[6:-1]]):
                break
        rings = np.array(rings)
        self.free = self.d < (len(rings) - 1) * .02 * U      # pele do dedo solto, sem a palma
        self.path = rings[:-2, :3]
        self.s = .04 * U + np.r_[0, np.cumsum(np.linalg.norm(np.diff(self.path, axis=0), axis=1))]
        self.radius = np.median(rings[4:-2, 3]) / 2 / np.pi

    def at(self, t):
        return np.array([np.interp(t * self.U, self.s, self.path[:, k]) for k in range(3)])

    @property
    def end(self):
        return self.s[-1] / self.U


def skeleton(side, skin, old):
    U = np.linalg.norm(old['middle_1'][:3, 3] - old['hand'][:3, 3])
    at = {k: m[:3, 3] for k, m in old.items()}
    across = unit(at['ring_1'] - at['index_1'])
    ahead = at['middle_1'] - at['hand']
    ahead = unit(ahead - across * (ahead @ across))
    palm = np.cross(across, ahead) * (1 if side == 'L' else -1)
    fingers = {f: Finger(skin, at[f'{f}_3'], at[f'{f}_2'], U) for f in LONG}
    fingers['thumb'] = Finger(skin, at['thumb_2'], at['thumb_1'], U)

    joints = {}
    for name, (dip, pip, back) in BENDS[side].items():
        f = fingers[name]
        r1, r2 = PHALANX[name]
        proximal = ((pip - dip) * r1 + pip * r2) / 2 + back
        p2 = f.at(pip)
        along = unit(f.at(min(pip + .75 * proximal, f.end - .06)) - p2)
        p1 = p2 + along * proximal * U
        # o centro da junta fica a um raio da pele do dorso
        e = skin.v - p1
        lateral = np.linalg.norm(e - np.outer(e @ palm, palm), axis=1)
        dorsal = (e @ palm)[(lateral < .12 * U) & (skin.n @ palm < -.3)].min()
        joints[name] = [p1 + palm * (dorsal + 1.05 * f.radius), p2, f.at(dip), f.tip]
    ip, mcp, (fore, side_, deep) = THUMB[side]
    base = at['hand'] + (ahead * fore - across * side_ + palm * deep) * U
    start = fingers['thumb'].at(min(fingers['thumb'].end - .04, .62))
    middle = start + unit(base - start) * max(0, mcp - .62) * U
    joints['thumb'] = [base, middle, fingers['thumb'].at(ip), fingers['thumb'].tip]

    frame = {}
    for name, p in joints.items():
        dirs = [unit(b - a) for a, b in zip(p, p[1:])]
        if name == 'thumb':
            pad = old['thumb_2'][:3, :3] @ np.array(OLD_THUMB_PAD[side])
            hinge = unit(np.cross(dirs[2], pad))
        else:
            hinge = unit(np.cross(dirs[0], dirs[1]) + np.cross(dirs[1], dirs[2]))
        for i, d in enumerate(dirs):
            x = unit(hinge - d * (hinge @ d))
            m = np.eye(4)
            m[:3, :3] = np.c_[x, d, np.cross(x, d)]
            m[:3, 3] = p[i]
            frame[f'{name}_{i if name == "thumb" else i + 1}'] = m
    for b in ('upperarm', 'forearm', 'hand'):
        m = old[b].copy()
        m[:3, :3] /= np.linalg.norm(m[:3, :3], axis=0)
        frame[b] = m
    return U, palm, fingers, joints, frame


def weights(side, skin, U, palm, fingers, joints, frame):
    v = skin.v
    n = len(v)
    out = {}

    def add(name, w):
        out[name] = out.get(name, 0) + w

    def joint(parent, child, helper, share, b):
        """b vai de 0 (pai) a 1 (filho); no meio manda o osso de meia rotação."""
        add(parent, share * np.maximum(0, 1 - 2 * b))
        add(helper, share * (1 - np.abs(2 * b - 1)))
        return share * np.maximum(0, 2 * b - 1)   # sobra para o filho

    def plane(p, before, after, width):
        return smooth(((v - p) @ unit(before + after)) / width / 2 + .5)

    # --- quanto cada ponto pertence a cada dedo (o resto é palma)
    share = {}
    for name in LONG:
        p = joints[name]
        f = fingers[name]
        d = unit(p[1] - p[0])
        length = np.linalg.norm(p[1] - p[0])
        t = (v - p[0]) @ d
        off = v - p[0] - np.outer(t, d)
        off -= np.outer(off @ palm, palm) * .45       # dorso e palma acompanham mais que os lados
        near = 1 - smooth((np.linalg.norm(off, axis=1) / f.radius - .85) / .95)
        turn = smooth((t / f.radius + 1.0) / 2.0)
        reach = f.d < (length + np.linalg.norm(p[2] - p[1]) + np.linalg.norm(p[3] - p[2])) * 1.35
        share[name] = np.where(f.free, np.maximum(turn, 0), turn * near * reach)
    p = joints['thumb']
    f = fingers['thumb']
    d = unit(p[1] - p[0])
    length = np.linalg.norm(p[1] - p[0])
    t = (v - p[0]) @ d
    off = np.linalg.norm(v - p[0] - np.outer(np.clip(t, 0, length * 1.1), d), axis=1)
    # a eminência tenar inteira acompanha o metacarpo; perto do pulso, quase nada
    thenar = smooth((t / length + .15) / .75) * (1 - smooth((off / f.radius - 1.0) / 1.5))
    share['thumb'] = np.where(f.free, 1, thenar)

    table = np.array([share[k] for k in (*LONG, 'thumb')]).T
    free = np.array([fingers[k].free for k in (*LONG, 'thumb')]).T
    owned = free.any(1)
    table[owned] *= free[owned]                       # um dedo nunca puxa a pele de outro
    table = np.clip(skin.diffuse(table, .05 * U), 0, 1)
    table[owned] *= free[owned]
    table /= np.maximum(table.sum(1), 1)[:, None]

    hand = 1 - table.sum(1)
    for k, name in enumerate((*LONG, 'thumb')):
        p = joints[name]
        f = fingers[name]
        s = table[:, k]
        dirs = [unit(b - a) for a, b in zip(p, p[1:])]
        chain = [f'{name}_{i}' for i in ((0, 1, 2) if name == 'thumb' else (1, 2, 3))]
        spans = [np.linalg.norm(b - a) for a, b in zip(p, p[1:])]
        if name == 'thumb':
            add(chain[0], 0)
            rest = s
        else:
            # o meio do caminho entre palma e dedo é do auxiliar do nó
            whole = s
            add('hand', whole * 0)
            half = 1 - np.abs(2 * whole - 1)
            other = 1 - whole
            shift = np.minimum(half / 2, np.minimum(hand, whole))
            add(f'{name}_1_h', 2 * shift)
            hand = hand - shift
            rest = whole - shift
        for i in (1, 2):
            width = f.radius * (1.5 if name == 'thumb' and i == 1 else .85)
            b = plane(p[i], dirs[i - 1], dirs[i], width)
            b = b * (f.d < sum(spans[i:]) + 2.4 * f.radius)
            rest = joint(chain[i - 1], chain[i], f'{chain[i]}_h', rest, b)
        add(chain[2], rest)

    # --- punho, antebraço e cotovelo
    wrist, elbow, shoulder = (frame[b][:3, 3] for b in ('hand', 'forearm', 'upperarm'))
    fore = unit(wrist - elbow)
    reach = np.linalg.norm(wrist - elbow)
    b = smooth(((v - wrist) @ fore) / (.62 * U) + .5)
    fingers_only = 1 - hand
    b = np.maximum(b, smooth(fingers_only * 3))
    arm = joint('__fore', 'hand', 'hand_h', hand, b)
    add('hand', arm)
    fore_w = out.pop('__fore')
    upper = unit(elbow - shoulder)
    size = np.sqrt(np.median(np.sum(np.cross(v[np.abs((v - elbow) @ fore - reach * .3) < reach * .08] - elbow, fore) ** 2, axis=1)))
    e = plane(elbow, upper, fore, size * 1.1)
    rest = joint('upperarm', 'forearm', 'forearm_h', fore_w, e)
    along = np.clip(((v - elbow) @ fore) / reach, 0, 1)
    twist = smooth((along - .12) / .8)
    add('forearm_a', rest * np.maximum(0, 1 - 2 * twist))
    add('forearm_b', rest * (1 - np.abs(2 * twist - 1)))
    add('forearm', rest * np.maximum(0, 2 * twist - 1))

    names = list(out)
    w = np.array([np.broadcast_to(out[k], n) for k in names]).T
    w = np.clip(skin.diffuse(w, .035 * U), 0, None)
    # depois de difundir, a pele do dedo solto continua só dele
    for k, name in enumerate((*LONG, 'thumb')):
        mine = np.array([x.startswith(name) or x == 'hand' for x in names])
        w[np.ix_(fingers[name].free, ~mine)] = 0
    order = np.argsort(-w, axis=1)
    np.put_along_axis(w, order[:, 4:], 0, axis=1)
    return names, w / w.sum(1, keepdims=True)


def parent_of(name):
    if name == 'upperarm':
        return None
    if name.startswith('forearm'):
        return 'upperarm'
    if name.startswith('hand'):
        return 'forearm'
    finger, i, *_ = name.split('_')
    first = 0 if finger == 'thumb' else 1
    return 'hand' if int(i) == first else f'{finger}_{int(i) - 1}'


def build(side):
    glb = Glb(SOURCE / f'{FILES[side]}_original.glb')
    j = glb.json
    prim = j['meshes'][0]['primitives'][0]
    attr = {k: glb.read(i) for k, i in prim['attributes'].items()}
    faces = glb.read(prim['indices']).reshape(-1, 3).astype(int)
    inverse = glb.read(j['skins'][0]['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float)
    old = {j['nodes'][i]['name'][2:]: np.linalg.inv(m) for i, m in zip(j['skins'][0]['joints'], inverse)}
    skin = Surface(attr['POSITION'].astype(float), faces)
    U, palm, fingers, joints, frame = skeleton(side, skin, old)
    names, w = weights(side, skin, U, palm, fingers, joints, frame)

    for k in names:
        if k.endswith('_h'):
            frame[k] = frame[k[:-2]].copy()
    frame['forearm_a'] = frame['forearm'].copy()
    frame['forearm_b'] = frame['forearm'].copy()

    # mão no tamanho certo para o braço, já na malha
    wrist = frame['hand'][:3, 3].copy()
    inside = np.array([0 if k.startswith(('upperarm', 'forearm')) else .5 if k == 'hand_h' else 1 for k in names])
    scale = 1 - (1 - HAND_SIZE[side]) * (w @ inside)
    v = wrist + (skin.v - wrist) * scale[:, None]
    for k in frame:
        if not k.startswith(('upperarm', 'forearm')):
            frame[k][:3, 3] = wrist + (frame[k][:3, 3] - wrist) * HAND_SIZE[side]
    return dict(side=side, glb=glb, attr=attr, faces=faces, skin=skin, v=v, names=names, w=w, frame=frame, joints=joints)


def quaternion(m):
    from math import sqrt
    t = np.trace(m)
    if t > 0:
        s = 2 * sqrt(t + 1)
        q = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, s / 4]
    else:
        i = int(np.argmax(np.diag(m)))
        a, b = (i + 1) % 3, (i + 2) % 3
        s = 2 * sqrt(1 + m[i, i] - m[a, a] - m[b, b])
        q = [0, 0, 0, (m[b, a] - m[a, b]) / s]
        q[i], q[a], q[b] = s / 4, (m[a, i] + m[i, a]) / s, (m[b, i] + m[i, b]) / s
    return [float(x) for x in np.array(q) / np.linalg.norm(q)]


def export(rig, path):
    side, glb, weld = rig['side'], rig['glb'], rig['skin'].weld
    j = glb.json
    names = sorted(rig['frame'], key=lambda k: (k.count('_h') > 0, k))
    column = {k: i for i, k in enumerate(rig['names'])}
    w = np.zeros((len(rig['w']), len(names)))
    for i, k in enumerate(names):
        if k in column:
            w[:, i] = rig['w'][:, column[k]]
    order = np.argsort(-w, axis=1)[:, :4]
    top = np.take_along_axis(w, order, 1)
    order = np.where(top > 0, order, 0)

    blob, views, accessors = bytearray(), [], []

    def add_view(data, target=None):
        while len(blob) % 4:
            blob.append(0)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), **({'target': target} if target else {})})
        blob.extend(data)
        return len(views) - 1

    def add(array, kind, component, target=None, **extra):
        view = add_view(np.ascontiguousarray(array).tobytes(), target)
        accessors.append({'bufferView': view, 'componentType': component, 'count': len(array), 'type': kind, **extra})
        return len(accessors) - 1

    position = rig['v'][weld].astype('<f4')
    attributes = {
        'POSITION': add(position, 'VEC3', 5126, 34962, min=position.min(0).tolist(), max=position.max(0).tolist()),
        'NORMAL': add(rig['attr']['NORMAL'].astype('<f4'), 'VEC3', 5126, 34962),
        'TEXCOORD_0': add(rig['attr']['TEXCOORD_0'].astype('<f4'), 'VEC2', 5126, 34962),
        'JOINTS_0': add(order[weld].astype(np.uint8), 'VEC4', 5121, 34962),
        'WEIGHTS_0': add(top[weld].astype('<f4'), 'VEC4', 5126, 34962),
    }
    indices = add(rig['faces'].reshape(-1, 1).astype('<u2'), 'SCALAR', 5123, 34963)
    frame = rig['frame']
    inverse = np.array([np.linalg.inv(frame[k]).T for k in names]).astype('<f4')
    inverse[:, :3, 3], inverse[:, 3, 3] = 0, 1
    bind = add(inverse.reshape(-1, 16), 'MAT4', 5126)

    nodes = []
    for k in names:
        up = parent_of(k)
        local = np.linalg.inv(frame[up]) @ frame[k] if up else frame[k]
        nodes.append({'name': f'{side}_{k}', 'translation': local[:3, 3].tolist(), 'rotation': quaternion(local[:3, :3])})
    for i, k in enumerate(names):
        if parent_of(k):
            nodes[names.index(parent_of(k))].setdefault('children', []).append(i)
    n = len(names)
    nodes += [{'name': f'Braco{side}', 'mesh': 0, 'skin': 0},
              {'name': f'Hand{side}Root', 'children': [names.index('upperarm'), n]}]
    for image in j['images']:
        image['bufferView'] = add_view(glb.view(image['bufferView']))
    j.update(nodes=nodes, scene=0, scenes=[{'nodes': [n + 1]}],
             meshes=[{'name': f'Braco{side}', 'primitives': [{'attributes': attributes, 'indices': indices, 'material': 0}]}],
             skins=[{'name': f'Rig{side}', 'joints': list(range(n)), 'inverseBindMatrices': bind, 'skeleton': names.index('upperarm')}],
             accessors=accessors, bufferViews=views, buffers=[{'byteLength': len(blob)}])
    head = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode()
    head += b' ' * (-len(head) % 4)
    blob += b'\0' * (-len(blob) % 4)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(head) + len(blob)) + struct.pack('<I4s', len(head), b'JSON') + head
                     + struct.pack('<I4s', len(blob), b'BIN\0') + blob)


if __name__ == '__main__':
    for s in (sys.argv[1:] or 'LR'):
        rig = build(s)
        export(rig, ROOT / 'assets' / f'{FILES[s]}.glb')
        size = {k: '/'.join(f'{np.linalg.norm(b - a) * 1000 * 1.55 * HAND_SIZE[s]:.0f}' for a, b in zip(p, p[1:])) for k, p in rig['joints'].items()}
        print(FILES[s], 'falanges em mm:', size)
