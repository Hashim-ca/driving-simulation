"""The people of the pavements on two wheels: takes a finished person (people/pN.glb), bends it on to a bicycle, a scooter or a moped, and hands it to street_vehicles.py as plain
triangles with a colour at each corner, so that a rider is drawn with the vehicle, in the same draw, and needs no bones and no picture.

rider(m, 'p2', hip, lean, hands, feet, ...) adds one to the mesh m. Space as in street_vehicles.py: metres, x to the right, y forward, z up.
The bending is that of pseat.py (two bones and a hint for each limb); the skin follows the bones as in the game."""
import io, math, os, numpy as np
from PIL import Image
import pseat
from pseat import ex, Rx, Ry, unit, frame, between, ik, quat, rot
HERE = os.path.dirname(os.path.abspath(__file__)); GLB = {}
def lin(c): return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
to = lambda v: np.array([-v[0], v[2], v[1]], float)                             # from the vehicle's frame to the person's: x = the person's left, y up, z forward
back = lambda P: np.stack([-P[..., 0], P[..., 2], P[..., 1]], -1)
# Whoever pedals has legs that turn in the vertex shader (wear.js: wrPedal). Which part of the leg a corner belongs to stands in its alpha, a number from 0 to 3: 0 the seat, 1 the thigh, 2 the shin,
# 3 the foot and the pedal under it, between them the bends of hip, knee and ankle, in quarters. 51 and 53 are left out, they mean something else there. CRANK: what goes round with the pedals
CODE = np.array([0, 44, 45, 46, 47, 48, 49, 50, 52, 54, 55, 56, 57]) / 255; CRANK = 58 / 255
code = lambda t: CODE[np.clip(np.round(np.asarray(t) * 4), 0, 12).astype(int)]
LIMB = {'thigh.L': 1, 'thigh.R': 1, 'shin.L': 2, 'shin.R': 2, 'foot.L': 3, 'foot.R': 3, 'toe.L': 3, 'toe.R': 3}
class Person:
    def __init__(s, name):
        G = s.G = pseat.Glb(f'{HERE}/people/{name}.glb'); g = G.g; nd = g['nodes']; s.idx = {n['name']: i for i, n in enumerate(nd)}
        s.par = {nd[c]['name']: n['name'] for n in nd for c in n.get('children', []) if 'mesh' not in nd[c]}; s.par.pop('hips', None); s.order = ['hips']
        for n in s.order: s.order += [nd[c]['name'] for c in nd[s.idx[n]].get('children', [])]
        s.J = {}
        for n in s.order: s.J[n] = (s.J[s.par[n]] if n in s.par else 0) + ex(*nd[s.idx[n]].get('translation', (0, 0, 0)))
        J = s.J; s.hm = (J['thigh.L'] + J['thigh.R']) / 2; s.jn = [nd[i]['name'] for i in g['skins'][0]['joints']]; s.ibm = G.get(g['skins'][0]['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)      # the bodies are stored in steps of a box from -1 to 1: these matrices know its size
        s.leg = {k: (np.linalg.norm(J['shin.' + k] - J['thigh.' + k]), np.linalg.norm(J['foot.' + k] - J['shin.' + k])) for k in 'LR'}; s.arm = {k: (np.linalg.norm(J['forearm.' + k] - J['arm.' + k]), np.linalg.norm(J['hand.' + k] - J['forearm.' + k])) for k in 'LR'}
        s.pics = []
        for i in g['images']: v = g['bufferViews'][i['bufferView']]; o = v.get('byteOffset', 0); s.pics.append(np.asarray(Image.open(io.BytesIO(bytes(G.bin[o:o + v['byteLength']]))).convert('RGBA')).astype(float) / 255)
    def prims(s, mesh):                                                       # [(corners' places, normals, colours, joints, weights, triangles, is it hair)]
        out = []
        for p in s.G.g['meshes'][mesh]['primitives']:
            a = {k: s.G.get(i) for k, i in p['attributes'].items()}; mt = s.G.g['materials'][p['material']]; t = mt['pbrMetallicRoughness']['baseColorTexture']; im = s.pics[s.G.g['textures'][t['index']].get('source', s.G.g['textures'][t['index']].get('extensions', {}).get('EXT_texture_webp', {}).get('source', 0))]
            sc = t.get('extensions', {}).get('KHR_texture_transform', {}).get('scale', [1, 1]); uv = a['TEXCOORD_0'] * sc; h, w = im.shape[:2]; c = im[np.clip((uv[:, 1] % 1 * h).astype(int), 0, h - 1), np.clip((uv[:, 0] % 1 * w).astype(int), 0, w - 1)]
            if mt['name'] == 'hair': c = np.concatenate([np.broadcast_to((im[..., :3] * im[..., 3:]).sum((0, 1)) / max(im[..., 3].sum(), 1), (len(uv), 3)), c[:, 3:]], 1)     # one colour of the strands: their holes have none
            out.append((a['POSITION'], a['NORMAL'], np.c_[lin(c[:, :3]) * a['COLOR_0'][:, :3], np.zeros(len(uv))], a['JOINTS_0'], a['WEIGHTS_0'], s.G.get(p['indices']).reshape(-1, 3), mt['name'] == 'hair'))
        return out
    def place(s, D, root):
        P = {}
        for n in s.order: P[n] = P[s.par[n]] + D[s.par[n]] @ (s.J[n] - s.J[s.par[n]]) if n in s.par else root + D['hips'] @ (s.J['hips'] - s.hm)
        return P
def rider(m, part, who, hip, lean, hands, feet, near=True, look=6., toes=12., knees=.18, elbows=.55, helmet=None, turn=0., pedal=None):
    """hip: the middle between the joints of the thighs; lean: degrees the back leans forward; hands, feet: right then left, the middle of the grip and the top of the pedal. pedal: a list, if the legs shall turn; hip, knee and ankle of the right leg and the left one go into it"""
    S = GLB.setdefault(who, None) or GLB.__setitem__(who, Person(who)) or GLB[who]; J, par = S.J, S.par; root = to(hip); D = {n: np.eye(3) for n in S.order}
    D['hips'] = Rx(lean * .62 - 6); D['spine'] = D['hips'] @ Rx(lean * .16 + 3); D['chest'] = D['spine'] @ Rx(lean * .22 + 3); D['neck'] = D['chest'] @ Rx(-lean * .30); D['head'] = Ry(turn) @ Rx(look); D['lids'] = D['head'] @ Rx(3); D['eyes'] = D['head']; D['shoulder.L'] = D['shoulder.R'] = D['chest']
    for s, sg, h, f in (('R', -1, hands[0], feet[0]), ('L', 1, hands[1], feet[1])):
        f = to(f); an = f + Rx(toes) @ ex(0, .088, -.115); hj = root + D['hips'] @ (J['thigh.' + s] - S.hm); d = an - hj; L = sum(S.leg[s]) * .992
        if np.linalg.norm(d) > L: an = hj + unit(d) * L
        kn = ik(hj, an, *S.leg[s], ex(sg * knees, .35, 1)); side = ex(1, 0, 0)
        for n, a, b, ja, jb in (('thigh.', hj, kn, 'thigh.', 'shin.'), ('shin.', kn, an, 'shin.', 'foot.')): D[n + s] = frame(b - a, side) @ frame(J[jb + s] - J[ja + s], side).T
        D['foot.' + s] = Rx(toes); D['toe.' + s] = D['foot.' + s] @ Rx(-4)
        if pedal is not None: pedal.append([back(q) for q in (hj, kn, an)])
    P = S.place(D, root)
    for s, sg, h in (('R', -1, hands[0]), ('L', 1, hands[1])):
        g = to(h); A = P['arm.' + s]; u = unit(ex(-sg * .10, -.30, 1)); tg = g - u * .078 + ex(0, .030, 0); rest = unit(J['hand.' + s] - J['forearm.' + s]); d = tg - A; L = sum(S.arm[s]) * .985
        if np.linalg.norm(d) > L: tg = A + unit(d) * L
        E = ik(A, tg, *S.arm[s], ex(sg * elbows, -1, -.35)); D['arm.' + s] = between(J['forearm.' + s] - J['arm.' + s], E - A); B = between(D['arm.' + s] @ (J['hand.' + s] - J['forearm.' + s]), tg - E) @ D['arm.' + s]
        R = frame(u, ex(0, -1, -.25)) @ frame(rest, ex(-sg, 0, 0)).T; ax = unit(tg - E); M = quat(R @ B.T); tw = (2 * math.degrees(math.atan2(M[:3] @ ax, M[3])) + 180) % 360 - 180
        D['forearm.' + s] = rot(ax, tw * .7) @ B; D['hand.' + s] = R; D['arm.' + s] = rot(E - A, tw * .1) @ D['arm.' + s]
    P = S.place(D, root); top = None; mesh = next(i for i, q in enumerate(S.G.g['meshes']) if (q.get('name') == 'lod') != near)
    for V, N, C, JJ, WW, I, hair in S.prims(mesh):
        o, q = np.zeros_like(V, float), np.zeros_like(V, float); prop = np.zeros(len(V), bool); head = np.zeros(len(V)); limb = np.zeros(len(V))
        for k in range(4):
            for j in np.unique(JJ[:, k]): t = JJ[:, k] == j; n = S.jn[j]; w = WW[t, k:k + 1]; M = S.ibm[j]; o[t] += w * ((V[t] @ M[:3, :3].T + M[:3, 3]) @ D[n].T + P[n]); q[t] += w * (N[t] @ np.linalg.inv(M[:3, :3]) @ D[n].T); prop[t] |= (n == 'prop') & (w[:, 0] > .3); head[t] += w[:, 0] * (n in ('head', 'lids', 'eyes')); limb[t] += w[:, 0] * LIMB.get(n, 0)
        keep = ~prop[I].any(1)                                               # a cup or a telephone stays at home
        H = (o - P['head']) @ D['head']                                       # the head as it stands on its neck
        if not hair: h = H[head > .95]; top = ex(0, h[:, 1].max(), (h[:, 2].min() + h[:, 2].max() - .02) / 2)
        elif helmet is not None: keep &= H[I][..., 1].max(1) < top[1] - .075      # hair that a helmet covers
        q /= np.maximum(np.linalg.norm(q, axis=1), 1e-9)[:, None]; C = np.clip(C, 0, 1)
        if pedal is not None: C = np.c_[C[:, :3], code(np.where(limb < 1.2, np.minimum(limb, np.abs(o[:, 0]) / .05), limb))]      # between the thighs, which move against each other, the cloth stays with the seat
        m.add(part, back(o[I[keep]]), back(q[I[keep]]), C[I[keep]])
    if helmet is not None:                                                    # on top of the head, half way between nose and nape
        T = D['head']; helmet(m, back(P['head'] + T @ top), lambda Q: back((np.stack([-Q[..., 0], Q[..., 2], Q[..., 1]], -1)) @ T.T))
