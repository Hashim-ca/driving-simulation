"""The driver's hands: the CC0 MakeHuman hand (models/mh), reshaped by anatomy, posed by joint angles within a person's limits, and closed on the wheel and the selector.
cabin.py calls it. Everything here is the right hand; the left one is its mirror with a grip of its own."""
import os, json, math
import numpy as np
from scipy.ndimage import gaussian_filter1d
MH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'mh') + '/'
def unit(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def rot(ax, a): ax = unit(ax); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K
def ss(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
FING = [f'finger{i}-{j}' for i in range(1, 6) for j in (1, 2, 3)]; BONES = ['palm'] + FING + ['fore', 'upper']; PALM, FORE, UPPER = 0, 16, 17
def cut(targets, out=MH + 'arm.npz'):
    """The right arm of a man of 25 with some muscle, out of the MakeHuman body and its shape targets (get_makehuman.py), as a small file of its own"""
    SK = json.load(open(MH + 'default.mhskel')); WT = json.load(open(MH + 'default_weights.mhw'))['weights']; Z = np.load(targets); V, F, g = [], [], None
    for l in open(MH + 'base.obj'):
        if l[:2] == 'g ': g = l[2:].strip()
        elif l[:2] == 'v ': V.append([float(x) for x in l.split()[1:4]])
        elif l[:2] == 'f ' and g == 'body': F.append([int(x.split('/')[0]) - 1 for x in l.split()[1:]])
    V = np.array(V); add = lambda n, k: V.__setitem__(Z[f'targets/{n}.index'], V[Z[f'targets/{n}.index']] + Z[f'targets/{n}.vector'] * 1e-3 * k)
    for e in ('caucasian', 'asian', 'african'): add(f'macrodetails/{e}-male-young', 1 / 3)
    for m, a in (('averagemuscle', .45), ('maxmuscle', .55)):
        for w, b in (('averageweight', .65), ('minweight', .35)): add(f'macrodetails/universal-male-young-{m}-{w}', a * b)
    add('macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions', .35)
    V = V * [-.1, .1, -.1]; jt = lambda b, e: V[SK['joints'][SK['bones'][b + '.R'][e]]].mean(0); W = np.zeros((len(V), len(BONES)))
    src = {b: b for b in FING}; src.update({'wrist': 'palm', **{f'metacarpal{i}': 'palm' for i in (1, 2, 3, 4)}, 'lowerarm01': 'fore', 'lowerarm02': 'fore', 'upperarm01': 'upper', 'upperarm02': 'upper'})
    for b, t in src.items():
        for v, w in WT.get(b + '.R', []): W[v, BONES.index(t)] += w
    keep = W.sum(1) > .5; fs = [f for f in F if keep[f].all()]; ids = np.array(sorted({v for f in fs for v in f})); m = {v: k for k, v in enumerate(ids)}; names = FING + ['wrist', 'lowerarm01', 'upperarm01']
    np.savez_compressed(out, V=V[ids].astype('f4'), W=W[ids].astype('f4'), F=np.array([[m[v] for v in (f + f[-1:])[:4]] for f in fs], 'i2'), J=np.array([jt(b, 'head') for b in names], 'f4'), T=np.array([jt(b, 'tail') for b in FING], 'f4')); print('arm', len(ids), 'points', os.path.getsize(out) // 1024, 'KB')
def finer(V, F, A):
    """One step of Catmull and Clark: points, faces, and shares A that go along"""
    F = [list(f) for f in F]; n = len(V); X = np.c_[V, A]; C = np.array([X[f].mean(0) for f in F]); E, ed = {}, []
    for i, f in enumerate(F):
        for a, b in zip(f, f[1:] + f[:1]): E.setdefault((min(a, b), max(a, b)), []).append(i)
    keys = list(E); at = {k: n + len(F) + i for i, k in enumerate(keys)}; mid = np.array([(X[a] + X[b]) / 2 for a, b in keys]); full = np.array([len(E[k]) == 2 for k in keys]); nb = np.array([(E[k] + E[k])[:2] for k in keys]); ep = np.where(full[:, None], (mid + C[nb].mean(1)) / 2, mid); K = np.array(keys)
    cnt = np.zeros(n); R = np.zeros_like(X); Q = np.zeros_like(X); fc = np.zeros(n); rim = np.zeros(n, bool); [np.add.at(R, K[:, j], mid) for j in (0, 1)]; [np.add.at(cnt, K[:, j], 1) for j in (0, 1)]
    for i, f in enumerate(F): Q[f] += C[i]; fc[f] += 1
    rim[K[~full].ravel()] = True; k = np.maximum(cnt, 1)[:, None]; P = (Q / np.maximum(fc, 1)[:, None] + 2 * R / k + (k - 3) * X) / k; Rb = np.zeros_like(X); [np.add.at(Rb, K[~full][:, j], mid[~full]) for j in (0, 1)]; P[rim] = (X[rim] * 2 + Rb[rim]) / 4
    G = [[v, at[(min(v, f[(j + 1) % len(f)]), max(v, f[(j + 1) % len(f)]))], n + i, at[(min(v, f[j - 1]), max(v, f[j - 1]))]] for i, f in enumerate(F) for j, v in enumerate(f)]; O = np.concatenate([P, C, ep]); return O[:, :3], G, O[:, 3:]
def base():
    """Metres, the wrist in the origin. The hand's length from the wrist's crease to the middle finger's tip becomes 191 mm; half of all men have a longer one (ANSUR II: 193).
    The body's mesh is refitted to measured hands: the knuckle joints sit 20 mm behind the web of the fingers, where the bones really meet, and everything is as broad as a man's: hand 87 mm, wrist 60 by 43, forearm 280 round"""
    Z = np.load(MH + 'arm.npz'); names = FING + ['wrist', 'elbow', 'shoulder']; o = Z['J'][15].astype(float); K = HANDK; q = lambda P: (P.astype(float) - o) * K; W = Z['W'].astype(float); W /= W.sum(1, keepdims=True); J = dict(zip(names, q(Z['J']))); TL = dict(zip(FING, q(Z['T'])))
    V, F, W = finer(q(Z['V']), [[*map(int, f)] if f[3] != f[2] else [*map(int, f[:3])] for f in Z['F']], W); W = np.clip(W, 0, 1); W /= W.sum(1, keepdims=True); T = np.array([[f[0], f[i], f[i + 1]] for f in F for i in (1, 2)]); N = normals(V, T); N *= np.sign((N * (V - V.mean(0))).sum())
    m = unit(J['finger3-1']); k = J['finger2-1'] - J['finger5-1']; n = unit(np.cross(unit(k), m)); k = np.cross(m, n); arm = unit(J['elbow'])
    # the long bones' heads: along each finger's ray, further back
    for i, back in zip((2, 3, 4, 5), (.0165, .0185, .0170, .0145)): a = f'finger{i}-1'; d = unit(J[f'finger{i}-2'] - J[a]); J[a] = J[a] - unit(d * .75 + m * .25) * back; J[a] -= n * (J[a] @ n - np.interp(i, (2, 3, 4, 5), (-.0010, -.0020, -.0015, .0005)) - J[f'finger{i}-2'] @ n * .35)
    J['finger1-1'] = m * .024 + k * .015 + n * .009
    # who moves with what round the knuckles: on the back the skin folds at the joint, in the palm at the crease in front of the fingers' web
    lat, sh = [], []
    for i in (2, 3, 4, 5):
        c = J[f'finger{i}-1']; d = unit(J[f'finger{i}-2'] - c); ax = unit(np.cross(d, n)); r = V - c; x = r @ d; pal = ss(-.004, .009, r @ n - .006); lat.append(np.abs(r @ ax - x * 0)); sh.append(ss(-.008 + .009 * pal, .010 + .016 * pal, x))
    lat, sh = np.array(lat), np.array(sh); own = np.exp(-(lat / .0075) ** 2); own = own / np.maximum(own.sum(0), 1e-9); own = own * np.exp(-(lat / .0125) ** 4) + 0; rest = W[:, PALM].copy()
    first = [1 + FING.index(f'finger{i}-1') for i in (2, 3, 4, 5)]; far = W[:, [c for i in (2, 3, 4, 5) for c in (1 + FING.index(f'finger{i}-2'), 1 + FING.index(f'finger{i}-3'))]].sum(1); th = W[:, 1:4].sum(1)
    for j, c in enumerate(first): g = np.maximum(W[:, c], own[j] * sh[j] * (1 - th) * (1 - far) * (W[:, FORE] < .01)); W[:, c] = g
    s4 = W[:, first].sum(1) + far; over = np.maximum(s4 + th + W[:, FORE:].sum(1), 1e-9); W[:, 1:] /= np.maximum(over, 1)[:, None]; W[:, PALM] = 1 - W[:, 1:].sum(1)
    W[:, 1:16] *= ss(-.024, -.038, V @ arm)[:, None]; W[:, PALM] = 1 - W[:, 1:].sum(1)          # no finger's bone moves the wrist
    # breadth
    fg = W[:, 1:16].sum(1); hand = 1 - W[:, FORE:].sum(1); V = V + N * (fg * .0011 + W[:, [3, 6, 9, 12, 15]].sum(1) * -.0004 + W[:, 1:4].sum(1) * .0004)[:, None]; V = V + k * ((V @ k) * .085 * hand * ss(-.01, .04, V @ m))[:, None]
    for b in FING: J[b] = J[b] + k * (J[b] @ k) * .085; TL[b] = TL[b] + k * (TL[b] @ k) * .085
    d = V @ arm; e = unit(k - arm * (k @ arm)); u = np.cross(arm, e); ax = lambda D: np.stack([np.interp(D, X_, M_[:, 0]), np.interp(D, X_, M_[:, 1])], 1); X_ = np.arange(0, .185, .01); fa = fg < .3; P = np.stack([V @ e, V @ u], 1)
    ed = np.array([(f[i - 1], f[i]) for f in F for i in range(4)]); ed = ed[(fg[ed].max(1) < .3) & (d[ed].max(1) > -.02)]; t = np.linspace(0, 1, 9)[:, None]; Dq = (d[ed[:, 0]] * (1 - t) + d[ed[:, 1]] * t).ravel(); Pq = (P[ed[:, 0]] * (1 - t[..., None]) + P[ed[:, 1]] * t[..., None]).reshape(-1, 2); box_ = [(lambda q: (q.min(0), q.max(0)))(Pq[np.abs(Dq - x) < .005]) for x in X_]
    M_ = gaussian_filter1d(np.array([(a + b) / 2 for a, b in box_]), 1., axis=0); half = gaussian_filter1d(np.array([(b - a) / 2 for a, b in box_]), 1., axis=0)          # the forearm ring by ring: half breadth towards the thumb and half depth, as they are and as they shall be
    want = np.stack([np.interp(X_, (0, .02, .05, .10, .15, .20, .24), (30., 29.5, 29.5, 34, 40, 44, 46)), np.interp(X_, (0, .02, .05, .10, .15, .20, .24), (21.5, 21., 22.5, 30, 38, 43, 45))], 1) * 1e-3; g = np.clip(want / half, .8, 1.35); on = ss(-.055, -.006, d) * ss(.300, .215, d) * (1 - fg); c = ax(d); g = 1 + (np.stack([np.interp(d, X_, g[:, 0]), np.interp(d, X_, g[:, 1])], 1) - 1) * on[:, None]; Q = c + (P - c) * g; V = V + e * (Q - P)[:, :1] + u * (Q - P)[:, 1:]
    u0 = unit(J['shoulder'] - J['elbow']); hi = (V - J['elbow']) @ u0 * UPLEN / np.linalg.norm(J['shoulder'] - J['elbow']) > HEM + .045; F = [f for f in F if not hi[f].all()]; ids = np.unique(F); back = np.full(len(V), -1); back[ids] = np.arange(len(ids))          # what the sleeve hides is left out
    return dict(V=V[ids], W=W[ids], F=[[int(back[v]) for v in f] for f in F], J=J, TL=TL, arm=arm)
HANDK, UPLEN, FOLEN, HEM = .955, .295, .255, .115

# ---------------------------------------------------------------- the skeleton: every joint bends about its own axis, no further than a person's does
CH = {i: [f'finger{i}-{j}' for j in (1, 2, 3)] for i in range(1, 6)}
class Hand:
    def __init__(s):
        s.__dict__.update(base()); J, TL = s.J, s.TL; s.k = unit(J['finger2-1'] - J['finger5-1']); s.m = unit(J['finger3-1']); s.n = unit(np.cross(s.k, s.m)); s.k = np.cross(s.m, s.n)        # towards the thumb, along the hand, out of the palm
        s.d, s.pal, s.ax = {}, {}, {}
        for i in range(1, 6):
            for j, b in enumerate(CH[i]):
                d = unit(TL[b] - J[b]); s.d[b] = d
                if i > 1: p = rot(s.m, math.radians((0, 0, 5, 0, -6, -13)[i])) @ s.n
                else:           # the thumb looks sideways: the thin direction of its last joint is where the nail is
                    e = CH[1][2]; r = s.V[s.W[:, BONES.index(e)] > .7] - J[e]; dd = unit(TL[e] - J[e]); r = r - np.outer(r @ dd, dd); r -= r.mean(0); p = np.linalg.eigh(r.T @ r)[1][:, 1]; p = p * np.sign(p @ s.n - .6 * p @ s.k + 1e-9)
                p = unit(p - d * (p @ d)); s.pal[b] = p; s.ax[b] = np.cross(d, p)
        s.len = {b: float(np.linalg.norm(TL[b] - J[b])) for b in FING}
    def fk(s, a):
        """a: degrees, five fingers with (bend, spread, bend, bend); the thumb's first joint also rolls: (bend, spread, roll, bend, bend). Returns rotation and place of each bone in the hand's own frame"""
        R, H, o = {}, {}, 0; q = np.radians(a)
        for i in range(1, 6):
            b1, b2, b3 = CH[i]; x = q[o:o + (5 if i == 1 else 4)]; o += len(x); R[b1] = rot(s.ax[b1], x[0]) @ rot(s.pal[b1], x[1] * (1 if i > 1 else 1))
            if i == 1: R[b1] = R[b1] @ rot(s.d[b1], x[2]); x = x[1:]
            H[b1] = s.J[b1]; R[b2] = R[b1] @ rot(s.ax[b2], x[2]); H[b2] = H[b1] + R[b1] @ (s.J[b2] - s.J[b1]); R[b3] = R[b2] @ rot(s.ax[b3], x[3]); H[b3] = H[b2] + R[b2] @ (s.J[b3] - s.J[b2])
        return R, H
    def lbs(s, a, V=None, W=None):
        V = s.V if V is None else V; W = s.W if W is None else W; R, H = s.fk(a); P = V * (W[:, :1] + W[:, FORE:].sum(1, keepdims=True))
        for i, b in enumerate(FING): w = W[:, i + 1]; k = w > 0; P[k] += w[k, None] * ((V[k] - s.J[b]) @ R[b].T + H[b])
        return P
#           thumb: bend spread roll bend bend | index ... little: bend spread bend bend
LO = np.array([-25, -34, -30, 4, 15] + [-15, -14, 0, 0] * 4, float); HI = np.array([45, 35, 30, 40, 36] + [88, 14, 105, 65] * 4, float)
REST = np.array([0, 0, 0, 8, 10] + [16, 0, 20, 10] + [18, 0, 24, 12] + [20, 0, 26, 13] + [22, 0, 26, 13], float)
# ---------------------------------------------------------------- what is held: signed distances, metres
def box(P, o, r, u, n, half, rad=.002): q = np.stack([(P - o) @ r, (P - o) @ u, (P - o) @ n], 1); q = np.abs(q) - np.asarray(half) + rad; return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - rad
class Wheel:
    def __init__(s, hub, r, u, n, R): s.hub, s.r, s.u, s.n, s.R = hub, r, u, n, R
    def local(s, P): q = P - s.hub; return q @ s.r, q @ s.u, q @ s.n
    def at(s, t, a, d):
        """The point d from the middle of the rim at angle t; a: 0 outside, 90 degrees towards the driver, 180 inside"""
        e = np.cos(t) * s.r + np.sin(t) * s.u; return s.hub + e * (s.R + np.cos(a) * d) + s.n * np.sin(a) * d
    def rim(s, P):
        x, y, z = s.local(P); t = np.arctan2(y, x); q = np.hypot(x, y) - s.R; g = np.exp(-((t - math.radians(33)) / math.radians(11)) ** 2); c = np.hypot(q, z) + 1e-9; ca, sa = q / c, z / c; ar = .0146 + .0034 * g * (ca < .3) - .0008 * np.exp(-(t / math.radians(16)) ** 2); an = .0172 + .0016 * g * (sa > 0) - .0010 * (sa < 0); return c - ((np.abs(ca) / ar) ** 2.3 + (np.abs(sa) / an) ** 2.3) ** (-1 / 2.3)
    def __call__(s, P): return np.minimum(s.rim(P), np.minimum(box(P, s.hub + s.r * .103 + s.u * .0015 - s.n * .001, s.r, s.u, s.n, (.056, .024, .0085)), box(P, s.hub + s.r * .098 + s.u * .042 - s.n * .035, s.r, s.u, s.n, (.038, .040, .0025))))
class Lever:
    def __init__(s, o, r, u, n): s.o, s.r, s.u, s.n = o, r, u, n; c, q = math.cos(math.radians(-12)), math.sin(math.radians(-12)); s.u2 = c * u + q * n; s.n2 = c * n - q * u; s.c = o + u * .004 + n * .017
    def knob(s, P): return box(P, s.c, s.r, s.u2, s.n2, (.0155, .0295, .0165), .009)
    def deck(s, P): q = P - s.o; y = q @ s.n; z = q @ s.u; return y - .004 - np.maximum(z - .078, 0) * .10     # the console rises towards the front
    def __call__(s, P): q = P - s.o; dial = np.maximum(np.hypot(q @ s.r - .072, q @ s.u + .015) - .027, q @ s.n - .022); return np.minimum(np.minimum(s.knob(P), s.deck(P)), dial)

def pads(H, b, t=.55):
    """The skin on the inner side of a finger bone, near t of its length, a few points"""
    if b == 'palm': return np.argsort(np.linalg.norm(np.cross(H.V - H.J['finger3-1'] * t, H.n), axis=1) - (H.V @ H.n) * .5)[:5]
    x = H.V - H.J[b]; q = np.abs(x @ H.d[b] / H.len[b] - t) * H.len[b] + np.abs(x @ H.ax[b]) * 1.0 - (x @ H.pal[b]) * 1.2 + (H.W[:, BONES.index(b)] < .6) * 1.; return np.argsort(q)[:4]
def place(H, w): return rot(w[:3], float(np.linalg.norm(w[:3])) + 1e-12), w[3:6]
def solve(H, G0, T0, thing, touch, comfy, want=(), wst=.02, slack=.0012, wrist=None, free=1., soft=(6, 5, 4, 9, 9) + (11, 5, 11, 7) * 4, seed=None, lock=()):
    """Joint angles and the place of the wrist, so that the skin named in touch lies on the thing and nothing goes into it.
    touch: (bone, along, weight); want: (bone, along, point, weight). G0, T0: where the hand starts; free: how far the wrist may leave that"""
    from scipy.optimize import least_squares
    tp = [(pads(H, b, t), w) for b, t, w in touch]; wp = [(pads(H, b, t), np.asarray(p), w) for b, t, p, w in want]; skin = np.flatnonzero(H.W[:, FORE:].sum(1) < .3); comfy = np.asarray(comfy, float); soft = np.asarray(soft, float); few = np.unique(np.concatenate([skin[::3]] + [i for i, _ in tp] + [i for i, _, _ in wp])); full = skin; back = np.full(len(H.V), -1); back[few] = np.arange(len(few)); tp = [(back[i], w) for i, w in tp]; wp = [(back[i], p, w) for i, p, w in wp]; V, W = H.V[few], H.W[few]; skin = slice(None)
    def at(x, V=V, W=W): R, t = place(H, x); return H.lbs(x[6:], V, W) @ (R @ G0).T + T0 + t
    def res(x):
        P = at(x); d = thing(P[skin]); r = [np.minimum(d + slack, 0) * 700, (x[6:] - comfy) / soft * .10, x[:3] / (.10 * free) * .5, x[3:6] / (.006 * free) * .4]
        r += [np.array([thing(P[i]).mean() + slack * .7]) * 260 * w for i, w in tp]; r += [(P[i].mean(0) - p) * 200 * w for i, p, w in wp]
        a = x[6:]; r.append(np.array([(a[k + 3] - .55 * a[k + 2]) / 12 * .10 for k in (5, 9, 13, 17)]))         # the last joint goes along with the middle one
        if wrist is not None: r.append(wrist(place(H, x)[0] @ G0))
        return np.concatenate(r)
    x = np.r_[np.zeros(6), np.clip(comfy, LO + .1, HI - .1)] if seed is None else seed; lo, hi = np.r_[-np.ones(3) * 1.2, -np.ones(3) * .12, LO], np.r_[np.ones(3) * 1.2, np.ones(3) * .12, HI]
    for _ in range(2): x = least_squares(res, x, bounds=(lo, hi), x_scale=np.r_[np.ones(3) * .1, np.ones(3) * .01, np.ones(21) * 10], max_nfev=40).x
    P = at(x); touch_ = [round(float(thing(P[i]).mean()) * 1000, 1) for i, _ in tp]; d = thing(at(x, H.V[full], H.W[full])); R, t = place(H, x); return dict(a=x[6:], G=R @ G0, T=T0 + t, x=x, deep=float(-d.min()), touch=touch_, who=BONES[int(np.argmax(H.W[full[np.argmin(d)]]))])

# ---------------------------------------------------------------- the skin: finer than the file, only its result goes into the game
def quat(R):
    R = np.asarray(R, float); w = math.sqrt(max(0, 1 + R[0, 0] + R[1, 1] + R[2, 2])) / 2
    if w > 1e-3: q = np.array([(R[2, 1] - R[1, 2]) / (4 * w), (R[0, 2] - R[2, 0]) / (4 * w), (R[1, 0] - R[0, 1]) / (4 * w), w])
    else: q = np.r_[np.linalg.eigh(R + R.T)[1][:, -1], 0]
    return q / np.linalg.norm(q)
def qmul(a, b): a, b = np.broadcast_arrays(a, b); x, y, z, w = np.moveaxis(a, -1, 0); X, Y, Z, W = np.moveaxis(b, -1, 0); return np.stack([w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W, w * W - x * X - y * Y - z * Z], -1)
def bend(V, N, W, Q, T):
    """Dual quaternions, as the game's shader has it: W holds the shares of the 15 finger bones, what is missing to one stays with the palm. Q, T: turn and shift of every finger bone"""
    D = qmul(np.c_[T, np.zeros(len(T))], Q) * .5; w0 = 1 - W.sum(1, keepdims=True); r = W @ Q + w0 * [0, 0, 0, 1]; d = W @ D; l = np.linalg.norm(r, axis=1, keepdims=True); r, d = r / l, d / l
    turn = lambda v: v + 2 * np.cross(r[:, :3], np.cross(r[:, :3], v) + r[:, 3:] * v); return turn(V) + 2 * (r[:, 3:] * d[:, :3] - d[:, 3:] * r[:, :3] + np.cross(r[:, :3], d[:, :3])), turn(N) if N is not None else None
def bones(H, a): R, P = H.fk(a); Q = np.array([quat(R[b]) for b in FING]); Q *= np.where(Q[:, 3:] < 0, -1, 1); return Q, np.array([P[b] - R[b] @ H.J[b] for b in FING])

# ---------------------------------------------------------------- the arm behind the hand: shoulder, elbow, wrist. cabin.js has the same reckoning (reach)
def reach(w, S, sg=1, out=0.):
    """The elbow for a wrist at w and a shoulder at S: it hangs down and a little outwards (sg 1: to the right), out: radians further out. Too far away, the shoulder comes along"""
    v = S - w; d = float(np.linalg.norm(v)); m = .985 * (UPLEN + FOLEN); S = w + v * min(1, m / d); d = min(d, m); u = (S - w) / d; t = (d * d + FOLEN ** 2 - UPLEN ** 2) / (2 * d); h = math.sqrt(max(FOLEN ** 2 - t * t, 0)); p = np.array([.25 * sg, -1, .10]); p = rot(u, -out * sg) @ unit(p - u * (p @ u)); return w + u * t + p * h, S

def frame(a, b): h = unit(np.cross(a, b)); return np.stack([a, h, np.cross(a, h)], 1)
def twist(q, ax): a = 2 * math.atan2(float(np.dot(q[:3], ax)), float(q[3])); return math.atan2(math.sin(a), math.cos(a))
class Arm:
    """Forearm and upper arm behind a hand that is held by G and T: where the file has them. The forearm's skin turns with the hand at the wrist and stays with the elbow at its other end"""
    def __init__(s, H, G, T, S):
        s.H, s.G, s.T = H, G, T; s.E, s.S = reach(T, S); J = H.J; s.a0 = H.arm; s.u0 = unit(J['shoulder'] - J['elbow']); s.a1, s.u1 = unit(s.E - T), unit(s.S - s.E); s.Re = frame(s.a1, s.u1) @ frame(s.a0, s.u0).T; s.Ru = frame(s.u1, np.cross(s.a1, s.u1)) @ frame(s.u0, np.cross(s.a0, s.u0)).T; s.th = twist(quat(s.Re.T @ G), s.a0)
    @staticmethod
    def shares(H, P):
        """Of points as the body has them: how much they go with the hand, how much of the forearm's twist they take, how much they go with the upper arm"""
        d = P @ H.arm; u0 = unit(H.J['shoulder'] - H.J['elbow']); e = P - H.J['elbow']; b = unit(H.arm + u0) ; return 1 - np.clip((d + .030) / .064, 0, 1), 1 - np.clip((d - .004) / .215, 0, 1), np.clip(.5 + (e @ b) / .07, 0, 1)
    def place(s, P, palm=None):
        H = s.H; w, t, u = s.shares(H, P); w = w if palm is None else palm; w, u = w * w * (3 - 2 * w), u * u * (3 - 2 * u); r = P @ s.a0; ax = np.outer(r, s.a0); q = P - ax; c, n = np.cos(s.th * t)[:, None], np.sin(s.th * t)[:, None]; F = (ax + q * c + np.cross(s.a0, q) * n) @ s.Re.T + s.T; e = P - H.J['elbow']; k = UPLEN / np.linalg.norm(H.J['shoulder'] - H.J['elbow']); e = e + np.outer(np.maximum(e @ s.u0, 0) * (k - 1), s.u0); U = e @ s.Ru.T + s.E; B = P @ s.G.T + s.T; w, u = w[:, None], u[:, None]; return B * w + (F * (1 - u) + U * u) * (1 - w)

def ease(a):
    """How a driver spares the wrist when the hand has gone up the rim by a (radians, down: negative): the grip turns a little on the rim, and the elbow comes out as the hand goes down, in as it goes up. Fitted by least effort: no more than 55 degrees back and 27 sideways anywhere"""
    return -.08 * a, -.63 * a + .165 * (math.hypot(a, .21) - .21)
def on_rim(A, X, a):
    """Turn of the hand, place of its wrist and the elbow's way out when the wheel's hold has gone round by a about the axis. X: the file's hub, axis, rim"""
    n, H0, w0, sg = np.array(X['axis']), np.array(X['hub']), np.array(A['wrist']), A['side']; r = np.array([1., 0, 0]); u = np.cross(n, r); t = math.radians(5); e = r * math.cos(t) * sg + u * math.sin(t); ta = -r * math.sin(t) * sg + u * math.cos(t); c = H0 + e * X['rim']; psi, out = ease(a * sg); R = rot(n, a) @ rot(ta, psi * sg); return quat(R), rot(n, a) @ (c - H0) + H0 + R @ (w0 - c), out
def follow(A, P, bw, tw, up, q, w1, bent=None, out=0.):
    """Where points of the file go when the hand is turned by q and its wrist lies at w1: the same reckoning as in cabin.js. A: one entry of the file's arms. bent: the points with their fingers in another pose"""
    qv = lambda q, v: v + 2 * np.cross(q[:3], np.cross(q[:3], v) + q[3] * v); w0, e0, s0 = (np.array(A[k], float) for k in ('wrist', 'elbow', 'shoulder')); e1, s1 = reach(w1, s0, 1 if A['side'] > 0 else -1, out); d0, u0, d1, u1 = unit(e0 - w0), unit(np.array(A['upper'])), unit(e1 - w1), unit(s1 - e1)
    Rf = frame(d1, u1) @ frame(d0, u0).T; Ru = frame(u1, np.cross(d1, u1)) @ frame(u0, np.cross(d0, u0)).T; th = twist(qmul(quat(Rf.T), q), d0); x = P - w0; a = np.outer(x @ d0, d0); t = th * np.asarray(tw); T = a + (x - a) * np.cos(t)[:, None] + np.cross(d0, x - a) * np.sin(t)[:, None]
    F = T @ Rf.T + w1; U = (P - e0) @ Ru.T + e1; B = qv(q, (P if bent is None else bent) - w0) + w1; b, u = np.asarray(bw), np.asarray(up); b, u = (b * b * (3 - 2 * b))[:, None], (u * u * (3 - 2 * u))[:, None]; return B * b + (F * (1 - u) + U * u) * (1 - b), dict(twist=th, elbow=e1, shoulder=s1, d=d1)

def noise3(P, sc, seed):
    q = P * sc + seed * 7.13; i = np.floor(q).astype(int); f = q - i; f = f * f * (3 - 2 * f); r = 0; h = lambda a, b, c: np.abs(np.sin(a * 127.1 + b * 311.7 + c * 74.7 + seed) * 43758.5453) % 1
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): r = r + h(i[:, 0] + a, i[:, 1] + b, i[:, 2] + c) * (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if c else 1 - f[:, 2])
    return r * 2 - 1
def cells3(P, sc, seed):
    """Fields between the fine lines of the skin: how near the border between two of them, 0 on it, 1 inside; every field a little different"""
    q = P * sc + seed * 3.7; i = np.floor(q).astype(int); best = np.full((3, len(P)), 9.); h = lambda c, k: np.abs(np.sin(c[:, 0] * 127.1 + c[:, 1] * 311.7 + c[:, 2] * 74.7 + k * 17.3 + seed) * 43758.5453) % 1
    for o in np.ndindex(3, 3, 3): c = i + np.array(o) - 1; d = np.linalg.norm(c + np.stack([h(c, k) for k in (1, 2, 3)], 1) - q, axis=1); far = d > best[0]; best[1] = np.where(far, np.minimum(best[1], d), best[0]); best[0] = np.where(far, best[0], d)
    return np.clip((best[1] - best[0]) / .30, 0, 1)
def path(P, line, r):
    """Nearness to a line through some points, 1 on it, with radius r; and how far along"""
    best, at = np.full(len(P), 9.), np.zeros(len(P)); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
    for j, (a, b) in enumerate(zip(line, line[1:])): ab = b - a; t = np.clip((P - a) @ ab / (ab @ ab), 0, 1); d = np.linalg.norm(P - a - t[:, None] * ab, axis=1); k = d < best; best = np.where(k, d, best); at = np.where(k, (L[j] + t * (L[j + 1] - L[j])) / L[-1], at)
    return np.exp(-(best / r) ** 2), at
def curve(Q, n=8):
    """A smooth line through points"""
    Q = np.asarray(Q, float); K = np.concatenate([2 * Q[:1] - Q[1:2], Q, 2 * Q[-1:] - Q[-2:-1]]); t = np.linspace(0, 1, n, endpoint=False)[:, None]; return np.concatenate([.5 * (2 * K[i + 1] + (K[i + 2] - K[i]) * t + (2 * K[i] - 5 * K[i + 1] + 4 * K[i + 2] - K[i + 3]) * t ** 2 + (3 * K[i + 1] - K[i] - 3 * K[i + 2] + K[i + 3]) * t ** 3) for i in range(len(Q) - 1)] + [Q[-1:]])
class Skin:
    """Every feature is told in the frame of the bone it sits on, in metres: x along the bone, y across, z up from its back. On the forearm: d from the wrist to the elbow,
    f the way round it in degrees: 0 on the thumb's side, 90 on the back, 180 at the little finger, -90 inside"""
    NAIL = {1: (.0150, .0150), 2: (.0118, .0118), 3: (.0124, .0122), 4: (.0118, .0114), 5: (.0096, .0092)}
    # veins of the back of the hand (along, across in mm from the wrist), and of the forearm (d mm, f degrees), radius mm, how clear
    VH = (([(12, -10), (30, -6), (47, -9), (62, -13), (78, -15)], 1.9, 1.), ([(30, -6), (46, 3), (62, 9), (76, 12)], 1.7, .9), ([(14, 14), (30, 15), (46, 12), (62, 9)], 1.7, .8), ([(47, -9), (56, -22), (70, -27)], 1.5, .7), ([(62, 9), (72, 2), (80, 1)], 1.3, .6))
    VF = (([(-22, 32), (-6, 24), (14, 20), (40, 27), (70, 22), (105, 31), (140, 26), (180, 14), (225, -8)], 2.2, 1.), ([(40, 27), (62, 46), (92, 58), (125, 54), (160, 63)], 1.7, .75), ([(-10, 105), (20, 100), (55, 108), (90, 96), (125, 104), (170, 122)], 1.9, .7), ([(92, 58), (108, 78), (125, 104)], 1.4, .55), ([(70, 22), (95, 4), (130, -12), (170, -22)], 1.6, .6))
    def __init__(s, H):
        s.H = H; s.tip = {i: float(((H.V - H.J[CH[i][2]]) @ H.d[CH[i][2]])[H.W[:, BONES.index(CH[i][2])] > .8].max()) for i in CH}; s.fe = unit(H.k - H.arm * (H.k @ H.arm)); s.fu = np.cross(s.fe, H.arm); s.fu = s.fu * np.sign(s.fu @ -H.n)
        D = np.arange(-.03, .245, .01); q = H.W[:, 1:16].sum(1) < .1; V = H.V[q]; d = V @ H.arm; s.mid = (D, gaussian_filter1d(np.array([(lambda r: (r.max(0) + r.min(0)) / 2)(np.stack([V @ s.fe, V @ s.fu], 1)[np.abs(d - np.clip(x, 0, .2)) < .013]) for x in D]), 1.5, axis=0))
    def loc(s, P, b, c=None): H = s.H; c = H.J[b] if c is None else c; r = P - c; return r @ H.d[b], r @ H.ax[b], -(r @ H.pal[b])
    def arm(s, P):
        d = P @ s.H.arm; x = P @ s.fe - np.interp(d, s.mid[0], s.mid[1][:, 0]); y = P @ s.fu - np.interp(d, s.mid[0], s.mid[1][:, 1]); return d, np.degrees(np.arctan2(y, x)), np.hypot(x, y)
    def nail(s, P, i):
        """Along (0 root, 1 free edge) and across (-1 to 1) on the nail of finger i, and how far inside its outline, 1 in the middle"""
        x, y, z = s.loc(P, CH[i][2]); L, w = s.NAIL[i]; hw = np.maximum(np.hypot(y, z), 1e-4); lat = np.arctan2(y, z) * hw; u = (x - (s.tip[i] - (.0022 if i == 1 else .0016) - L)) / L; v = lat / (w / 2); k = np.where(u < .5, (np.maximum(.5 - u, 0) / .5) ** 2.6, (np.maximum(u - .5, 0) / .5) ** 4.) + np.abs(v) ** 3.2; return u, v, 1 - k
    def veins(s, P):
        """How much of a vein is under each point: one that wanders, divides and joins"""
        H = s.H; g = np.zeros(len(P)); w = np.stack([noise3(P, 85, 11 + i) for i in range(3)], 1) * .0021; Q = P + w; back = ss(.15, .75, -(s.N @ H.n)); flat = Q - np.outer(Q @ H.n, H.n); d, f, r = s.arm(Q); th = s.W[:, 1:4].sum(1)
        for line, rad, a in s.VH: L = curve(line) * 1e-3; k, _ = path(flat, L[:, :1] * H.m + L[:, 1:] * H.k, rad * 1e-3); g = np.maximum(g, k * a * back * (1 - th))
        on = ss(-.032, -.018, d) * ss(.250, .225, d)
        for line, rad, a in s.VF:
            L = curve(line); f0 = np.interp(d * 1000, L[:, 0], L[:, 1]); sl = np.interp(d * 1000, L[:, 0], np.gradient(L[:, 1], L[:, 0])) * np.pi / 180 * r * 1000; k = np.exp(-(((f - f0 + 180) % 360 - 180) * np.pi / 180 * r / np.sqrt(1 + sl ** 2) / (rad * 1e-3)) ** 2) * ss(L[0, 0] - 3, L[0, 0] + 5, d * 1000) * ss(L[-1, 0] + 3, L[-1, 0] - 8, d * 1000); g = np.maximum(g, k * a * on)
        return g * (.75 + .35 * noise3(P, 60, 15))
    def shape(s, P, N, W):
        """What the mesh itself carries: knuckles, sinews, muscles and bones that show, flat nails"""
        H = s.H; h = np.zeros(len(P)); back = ss(.1, .75, -(N @ H.n)); s.N, s.W = N, W
        for i in range(2, 6):
            b = CH[i][0]; k = H.J[b]; r = P - k; r = r - np.outer(r @ H.n, H.n); a = r @ H.d[b]; l = r @ H.k; h += (.0023, .0027, .0022, .0019)[i - 2] * np.exp(-((a - .001) / .0095) ** 2 - (l / .0070) ** 2) * back           # heads of the long bones
            o = H.m * .016 + H.k * (.004 - .003 * (i - 2)); ab = k - o; t = np.clip((P - o) @ ab / (ab @ ab), 0, 1); q = P - o - t[:, None] * ab; q = q - np.outer(q @ H.n, H.n); h += .0019 * np.exp(-(np.linalg.norm(q, axis=1) / .0030) ** 2) * ss(.10, .6, t) * ss(1.02, .86, t) * back          # sinews
            if i < 5: g = (k + H.J[CH[i + 1][0]]) / 2 - H.m * .004; r = P - g; r = r - np.outer(r @ H.n, H.n); h -= .0021 * np.exp(-((r @ H.m) / .014) ** 2 - ((r @ H.k) / .0050) ** 2) * back          # hollows between them
            x, y, z = s.loc(P, CH[i][1]); h += .0009 * np.exp(-(x / .0075) ** 2 - (y / .0060) ** 2) * ss(0, .006, z)
            x, y, z = s.loc(P, CH[i][2]); h += .0004 * np.exp(-(x / .0050) ** 2 - (y / .0055) ** 2) * ss(0, .005, z)
        x, y, z = s.loc(P, CH[1][1]); on = W[:, 1:4].sum(1) > .3; h += (.0016 * np.exp(-(x / .010) ** 2 - (y / .010) ** 2) * ss(0, .008, z) - .0008 * np.exp(-((x - .017) / .009) ** 2)) * on; x, y, z = s.loc(P, CH[1][2]); h += .0010 * np.exp(-(x / .0075) ** 2 - (np.abs(y) / .012) ** 4) * on * ss(-.006, .002, z) - .0004 * np.exp(-((x - .008) / .005) ** 2) * on * ss(.004, -.002, np.abs(y) - .006)
        c = (H.J[CH[1][1]] * .45 + H.J[CH[2][0]] * .55) - H.m * .016; h += .0026 * np.exp(-(np.linalg.norm(P - c - H.n * ((P - c) @ H.n)[:, None], axis=1) / .0135) ** 2) * back          # the muscle between thumb and forefinger
        # the two sinews of the thumb and the hollow between them at its root
        d, f, r = s.arm(P); w = H.J['finger1-1']; up = lambda m, k, n: H.m * m + H.k * k - H.n * n; e = H.J[CH[1][1]] - H.pal[CH[1][1]] * .010
        for q, a_, r_ in ((up(-.012, .024, .004), .0011, .0026), (up(-.008, .008, .018), .0014, .0027)): g, t = path(P, np.array([q, (q + e) / 2 + unit(-H.pal[CH[1][0]]) * .004, e]), .0062 + r_); h += a_ * np.maximum(g - .45, 0) / .55 * ss(0, .15, t) * ss(1, .75, t)
        g = np.linalg.norm(P - up(.010, .024, .010), axis=1); h -= .0012 * np.exp(-(g / .0085) ** 2)
        fw = lambda f0, wd: np.exp(-(((f - f0 + 180) % 360 - 180) / wd) ** 2); on = (W[:, 1:16].sum(1) < .2); l = lambda a, b, c, e_: ss(a, b, d) * ss(e_, c, d)
        h += on * (.0034 * np.exp(-((d - .010) / .0095) ** 2) * fw(128, 21) + .0012 * np.exp(-((d - .002) / .010) ** 2) * fw(2, 24)                                                          # ends of the two forearm bones
            + .0032 * l(.075, .150, .215, .262) * fw(34 - 60 * (d - .15), 24) - .0016 * l(.080, .150, .200, .250) * fw(70, 11) + .0016 * l(.05, .12, .20, .25) * fw(102, 17) - .0013 * l(.045, .10, .20, .245) * fw(136, 9) - .0015 * l(.03, .09, .20, .25) * fw(172, 10)          # muscles of the forearm and the furrows between them
            + .0010 * l(-.012, .004, .035, .095) * (fw(-78, 7) + .8 * fw(-55, 7)) + .0006 * l(-.01, .01, .03, .08) * (fw(72, 8) + fw(100, 8)))          # sinews at the wrist
        h += .00095 * s.veins(P)
        for i in CH:
            on = W[:, 1 + FING.index(CH[i][2])] > .5; u, v, k = s.nail(P, i); x, y, z = s.loc(P, CH[i][2]); m = ss(-.05, .35, k) * on * (z > 0); h -= m * (.0004 + .0006 * (1 - np.minimum(v * v, 1)))
        return h
    def relief(s, P, N, W):
        """What the picture carries: height in metres, lightness, blood (1) or vein (-1) under the skin, how much of it is nail"""
        H = s.H; s.N, s.W = N, W; n = len(P); h, li, re, na = np.zeros(n), np.ones(n), np.zeros(n), np.zeros(n); wob = noise3(P, 420, 3) * .0005 + noise3(P, 150, 4) * .0004; j2 = noise3(P, 900, 5); back = -(N @ H.n)
        def lines(b, at, half, depth, dark, pal=False, bow=0., sig=.00042):         # creases across a joint, each a little crooked, fading to the sides
            nonlocal h, li, re; x, y, z = s.loc(P, b); on = W[:, [0, *(1 + FING.index(c) for c in CH[int(b[6])])]].sum(1) * (W[:, 1 + FING.index(b)] + (W[:, FING.index(b)] if b[-1] != '1' else W[:, 0]) > .5); side = ss(-.001, .003, -z if pal else z)
            for q, (a, k) in enumerate(at): d = x + wob * (1 + (q % 3) * .5) - a - bow * (np.sign(a) if a else 0) * -(y / half) ** 2 * .0016; g = np.exp(-(d / (sig * (1 if q % 2 else 1.25))) ** 2) * ss(half * (1.05 - .1 * (q % 3)), half * .45, np.abs(y + .0008 * ((q * 37) % 5 - 2))) * side * on * k * (.75 + .35 * j2); h -= depth * 1.6 * g; li *= 1 - dark * 1.45 * g; re += .45 * g
        for i in range(2, 6):
            sc = (0, 0, 1, 1.05, 1, .85)[i]; lines(CH[i][1], [(a * sc, k) for a, k in ((-.0066, .45), (-.0044, .75), (-.0024, .9), (-.0005, 1.), (.0014, .95), (.0034, .8), (.0056, .5))], .0092 * sc, .00020, .20, bow=1.); lines(CH[i][2], [(a * sc, k) for a, k in ((-.0030, .5), (-.0013, .9), (.0004, 1), (.0022, .6))], .0074 * sc, .00015, .17, bow=.6)
            lines(CH[i][1], [(-.0014, 1), (.0012, .8)], .0104 * sc, .00030, .24, True, sig=.0006); lines(CH[i][2], [(0, 1)], .0090 * sc, .00028, .22, True, sig=.0006); lines(CH[i][0], [(.022 * sc, .9), (.025 * sc, .6)], .0115 * sc, .00032, .22, True, sig=.0006)
            x, y, z = s.loc(P, CH[i][0]); on = (W[:, 0] + W[:, 1 + FING.index(CH[i][0])] > .7); g = np.exp(-(x / .011) ** 2 - (y / .010) ** 2) * ss(0, .004, z) * on; h -= .00005 * g * (1 + np.sin((x + wob * 2.5 + .35 * np.abs(y)) / .0019 * 6.283 / 1.6)) * (.6 + .6 * j2)
        lines(CH[1][2], [(a, k) for a, k in ((-.0072, .4), (-.0050, .7), (-.0030, .85), (-.0011, 1.), (.0008, 1.), (.0028, .85), (.0050, .5))], .0108, .00026, .19, bow=1.); lines(CH[1][1], [(-.0062, .35), (-.0030, .5), (.0002, .55), (.0036, .5), (.0070, .3)], .0115, .00016, .10, bow=.7); lines(CH[1][2], [(0, 1), (.0022, .5)], .0105, .00030, .20, True, sig=.0006); lines(CH[1][1], [(0, .8), (.003, .6)], .0110, .00030, .20, True, sig=.0006)
        # folds of the wrist: the back of it is bent up on the wheel, inside two fine lines run round it
        d, f, r = s.arm(P); noF = W[:, 1:16].sum(1) < .25; bk = ss(20, 62, f) * ss(160, 120, f)
        for q, (a, k) in enumerate(((-.0165, .45), (-.0128, .8), (-.0092, 1.), (-.0060, .7), (-.0030, .9), (.0004, .55), (.0040, .3))): x = d + wob * 2.2 - a - .004 * ((f - 90) / 60) ** 2 * (1 if q % 2 else .5) - .0012 * np.sin(f / 23 + q * 2.1); g = np.exp(-(x / (.00055 + .0002 * (q % 2))) ** 2) * bk * noF * k * (.55 + .5 * noise3(P, 130, 30 + q)); h -= .00036 * np.maximum(g, 0); li *= 1 - .10 * np.maximum(g, 0); re += .25 * np.maximum(g, 0)
        for a, k in ((-.002, 1.), (.006, .7)): g = np.exp(-((d + wob * 2 - a) / .0007) ** 2) * ss(-8, -35, f) * ss(-172, -150, f) * noF * k; h -= .00036 * g; li *= 1 - .16 * g; re += .3 * g
        v = s.veins(P); h += .00045 * v; li *= 1 - .070 * v; re -= .85 * v
        # fields between fine lines, longer across the arm than along; larger where the skin is loose
        dor = ss(-.3, .3, back) * (W[:, 1:16].sum(1) < .5) + ss(-150, -120, f) * ss(-10, 20, f) * (d > .01); c = cells3(P @ np.stack([H.k * .8, H.n * .8, H.m * 1.25]).T, 620, 2); h += .000040 * c * (.35 + .65 * np.clip(dor, 0, 1)); li *= .975 + .035 * c
        # colour: no two spots alike, a few freckles, one mole
        mo = noise3(P, 48, 20); m1 = noise3(P, 130, 22); li *= 1 + .050 * noise3(P, 260, 21) + .045 * m1 + .040 * noise3(P, 620, 23) + .03 * mo; re += .20 * noise3(P, 90, 24) + .16 * noise3(P, 240, 25)
        vis = np.flatnonzero((back > .3) | (d > .02)); rg = np.random.default_rng(5)
        for q in rg.choice(vis, 60): c0 = P[q]; rr = .00035 + .0005 * rg.random() ** 2; li *= 1 - (.07 + .13 * rg.random()) * np.exp(-(np.linalg.norm(P - c0, axis=1) / rr) ** 2)
        for dd, ff, rr, k in ((.088, 48, .0011, .55), (.132, 112, .0008, .4), (.061, 142, .0007, .35)): x = ((f - ff + 180) % 360 - 180) * np.pi / 180 * r; li *= 1 - k * np.exp(-((d - dd) ** 2 + x ** 2) / rr ** 2)
        # hair of the forearm, only a hint: thin streaks that lie towards the little finger's side, none inside and at the wrist
        x = f * np.pi / 180 * .036; al, ac = d * .82 + x * .57, -d * .57 + x * .82; den = ss(.012, .055, d) * ss(-15, 40, f) * ss(215, 150, np.where(f < -100, f + 360, f)) * ss(.02, .10, W[:, FORE] + W[:, UPPER]); den = np.maximum(den, .45 * ss(.25, .75, back) * noF * ss(-.080, -.045, d)); q = np.zeros(n)
        for sd, fr in ((1, 1050), (2, 830), (3, 940)): b = al + .003 * noise3(np.stack([al, ac, d * 0], 1), 90, 40 + sd); g = noise3(np.stack([ac * fr + 3 * noise3(np.stack([al, ac, d * 0], 1), 110, 50 + sd), b * 105, d * 0 + sd * 9.1], 1), 1, 60 + sd); q = np.maximum(q, ss(.46, .80, g))
        li *= 1 - .36 * q * den; h += .000035 * q * den
        for i in CH:
            on = (W[:, 1 + FING.index(CH[i][2])] > .5); x, y, z = s.loc(P, CH[i][2]); u, v, k = s.nail(P, i); on = on & (z > -.002); m = ss(-.02, .06, k) * on; rim = np.exp(-((k + .10) / .13) ** 2) * on * (u < 1.0) * (1 - m); na = np.maximum(na, m)
            h += rim * .00036 - m * .00020 * ss(.22, 0., k); lun = np.exp(-(((u - .04) / .17) ** 2 + (v / .52) ** 2)) * m; free = ss(.885, .925, u + .045 * v * v) * m; li = li * (1 - .30 * np.exp(-((k - .015) / .075) ** 2) * on * (u < .97)) * (1 + .10 * lun + .30 * free + .12 * m); re = re * (1 - m) + m * (.42 - .30 * lun - .75 * free + .15 * ss(.8, .88, u) * (1 - free)); re += .35 * rim
            h += m * (.000014 * np.sin(v * 21 + noise3(P, 300, i) * 1.5))
        return h, li, np.clip(re, -1, 1), na
    def tone(s, P, N, W):
        """The slow changes of colour, which the points of the mesh carry: linear colour. Redder over the knuckles, at the fingertips and round the ball of the thumb, paler inside, browner on the outside of the forearm"""
        H = s.H; J = H.J; red = np.zeros(len(P)); near = lambda c, r: np.exp(-(np.linalg.norm(P - c, axis=1) / r) ** 2); d, f, r = s.arm(P)
        for i in range(1, 6): b = CH[i]; red += (.50 if i > 1 else .42) * near(J[b[1]] - H.pal[b[1]] * .008, .0095) + (.36 if i > 1 else .42) * near(J[b[2]] - H.pal[b[2]] * .007, .0080) + .50 * ss(.45, 1.05, ((P - J[b[2]]) @ H.d[b[2]]) / H.len[b[2]]) * (W[:, 1 + FING.index(b[2])] > .5) + (.42 * near(J[b[0]] - H.n * .012, .0120) if i > 1 else 0)
        pal = ss(-.2, .6, N @ H.n) * ss(.10, -.02, d) + ss(-20, -70, f) * ss(-175, -140, f) * ss(-.02, .06, d); red += rnd(P, 45, 7) * .13 + rnd(P, 22, 8) * .10 + .06 + .12 * pal; out = ss(10, 60, f) * ss(.01, .07, d); red = np.clip(red - .10 * out, -.2, 1.)
        c = SKIN[None] * (1 + rnd(P, 70, 1) * .035 + rnd(P, 18, 2) * .035)[:, None]; return c * (1 - red[:, None] * np.array([.07, .40, .40])) * (1 + pal[:, None] * np.array([.10, .08, .08])) * (1 - out[:, None] * np.array([.10, .13, .16]))
rnd = noise3; SKIN = np.array([.440, .262, .178])

# ---------------------------------------------------------------- the mesh: subdivided, shaped, flattened out, thinned to what the game can afford
ATLAS = 512; TILES = 11; SLOPE = .35          # the picture of the arm; the grain of the skin repeats TILES times across it; the T-shirt's sleeve ends HEM metres above the elbow (at the top of this file)
def _obj(name, V, F, at={}):
    import bpy
    me = bpy.data.meshes.new(name); me.from_pydata(np.asarray(V).tolist(), [], [list(map(int, f)) for f in F]); [me.attributes.new(k, 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.asarray(a, 'f4').ravel()) for k, a in at.items()]; ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob
def _read(ob, names, tri=True):
    import bpy
    dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg).to_mesh(); n = len(ev.vertices); X = np.zeros(n * 3, 'f4'); ev.vertices.foreach_get('co', X); A = {}
    for k in names: a = np.zeros(n * 3, 'f4'); ev.attributes[k].data.foreach_get('vector', a); A[k] = a.reshape(-1, 3).astype(float)
    L = np.zeros(len(ev.loops), 'i4'); ev.loops.foreach_get('vertex_index', L); U = np.zeros(len(ev.loops) * 2, 'f4'); ev.uv_layers['u'].data.foreach_get('uv', U)
    if tri: ev.calc_loop_triangles(); T = np.zeros(len(ev.loop_triangles) * 3, 'i4'); ev.loop_triangles.foreach_get('loops', T); T = T.reshape(-1, 3)
    else: T = [list(p.loop_indices) for p in ev.polygons]
    return X.reshape(-1, 3).astype(float), A, L, U.reshape(-1, 2).astype(float), T
def unwrap(H, eye):
    """Four sheets: the back of the hand with the outsides of the fingers, the side of the forearm that the driver sees (eye: where from, in the forearm's own frame), and the other side of both, small. uv of every corner, in shares of the picture"""
    import bpy, cv2
    V, F = H.V, H.F; Nf = np.array([unit(np.cross(V[f[2]] - V[f[0]], V[f[3]] - V[f[1]])) for f in F]); Nf *= np.sign((Nf * (np.array([V[f].mean(0) for f in F]) - V.mean(0))).sum()); Wf = np.array([H.W[f].mean(0) for f in F]); cf = np.array([V[f].mean(0) for f in F]); d = cf @ H.arm; S = Skin(H); fa = d > -.004; fa &= Wf[:, 1:16].sum(1) < .05
    pl = np.array([H.n if q[1:16].max() < .5 else H.pal[FING[q[1:16].argmax()]] for q in Wf]); fing = Wf[:, 1:16].sum(1) > .5; s = (Nf * pl).sum(1); th = Wf[:, 2:4].sum(1) > .5; s -= .32 * fing + .22 * (Wf[:, 1:4].sum(1) > .5) - .32 * th; s -= .55 * ss(-.005, .025, cf @ H.k) * (Wf[:, 4:16].sum(1) < .5); ed = {}          # the seam stays where the driver does not look
    _, f, _ = S.arm(cf); fe = np.degrees(math.atan2(eye @ S.fu, eye @ S.fe)); s = np.where(fa, ss(80, 110, np.abs((f - fe + 180) % 360 - 180)) - .5, s)
    for i, g in enumerate(F):
        for a, b in zip(g, g[1:] + g[:1]): ed.setdefault((min(a, b), max(a, b)), []).append(i)
    nb = [[] for _ in F]; [(nb[q[0]].append(q[1]), nb[q[1]].append(q[0])) for q in ed.values() if len(q) == 2]; nb = [[k for k in n if fa[k] == fa[i]] for i, n in enumerate(nb)]
    for _ in range(6): s = np.array([.5 * s[i] + .5 * np.mean(s[nb[i]]) if nb[i] else s[i] for i in range(len(F))])
    side = s > 0
    for _ in range(12): side = np.array([(np.mean(side[nb[i]]) > .5) if nb[i] and np.mean(side[nb[i]]) != .5 else side[i] for i in range(len(F))])
    lab = side * 1 + fa * 2; far = fa & ~side & (d > .185)            # 0 back of the hand, 1 inside of the hand, 2 forearm as seen, 3 its other side, 4 elbow and upper arm, 5 the thumb
    for want in (1, 0, 3, 2, 1, 0):          # one piece each
        seen = np.zeros(len(F), bool); best = []
        for i in np.flatnonzero(lab == want):
            if seen[i]: continue
            st, comp = [i], []; seen[i] = True
            while st:
                j = st.pop(); comp.append(j); [(seen.__setitem__(k, True), st.append(k)) for k in nb[j] if lab[k] == want and not seen[k]]
            if len(comp) > len(best): lab[best] = want ^ 1; best = comp
            else: lab[comp] = want ^ 1
    lab[(lab == 2) & far] = 4; lab[(lab == 0) & th] = 5; UV = [None] * len(F); BIG = {0: 1., 1: .45, 2: .70, 3: .22, 4: .24, 5: 1.12}
    for want in range(6):
        ids = np.flatnonzero(lab == want); ob = _obj('u', V, [F[i] for i in ids]); bpy.context.view_layer.objects.active = ob; bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); ob.data.uv_layers.new(name='u'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0); bpy.ops.object.mode_set(mode='OBJECT')
        U = np.zeros(len(ob.data.loops) * 2, 'f4'); ob.data.uv_layers['u'].data.foreach_get('uv', U); U = U.reshape(-1, 4, 2).astype(float); q = V[np.array([F[i] for i in ids])]; a3 = np.linalg.norm(np.cross(q[:, 2] - q[:, 0], q[:, 3] - q[:, 1]), axis=1).sum(); e1, e2 = U[:, 2] - U[:, 0], U[:, 3] - U[:, 1]; k = math.sqrt(a3 / np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum()); mid = U.mean((0, 1))
        for i, u in zip(ids, U): UV[i] = (u - mid) * k * BIG[want]            # metres now, the unseen sides smaller
        bpy.data.objects.remove(ob)
    n2 = ATLAS // 2
    def laid(k):            # points a metre: does it all fit? Tried at half the size
        k = k / 2
        full = np.zeros((n2, n2), 'u1'); full[:2] = full[-2:] = full[:, :2] = full[:, -2:] = 1; out = {}
        for want in (0, 2, 5, 1, 4, 3):
            ids = np.flatnonzero(lab == want); Q = np.array([UV[i] for i in ids]); fit = None
            for a in np.linspace(0, 2 * math.pi, 24 if want else 48, endpoint=False):
                c, z = math.cos(a), math.sin(a); T = Q @ np.array([[c, -z], [z, c]]); o = T.min((0, 1)); m = np.ptp(T.reshape(-1, 2), 0) * k + 3
                if m.max() > n2 - 5: continue
                im = np.zeros((int(m[1]) + 2, int(m[0]) + 2), 'u1'); [cv2.fillPoly(im, [np.round((q - o) * k + 1).astype(int)], 1) for q in T]; im = cv2.dilate(im, np.ones((3, 3), 'u1')); r = cv2.matchTemplate(full.astype('f4'), im.astype('f4'), cv2.TM_CCORR); ys, xs = np.nonzero(r < .5)
                if len(ys):         # the place that leaves the most room: furthest into a corner
                    e_ = np.maximum(ys + im.shape[0], xs + im.shape[1]) + .15 * (ys + xs + sum(im.shape)); j = int(np.argmin(e_)); sc = e_[j]
                    if fit is None or sc < fit[0]: fit = (sc, T, o, xs[j], ys[j], im)
            if fit is None: return None
            _, T, o, x, y, im = fit; full[y:y + im.shape[0], x:x + im.shape[1]] |= im; full = full; out.update({i: ((q - o) * k + 1 + [x, y]) / n2 for i, q in zip(ids, T)})
        return out
    lo, hi = 1000., 3600.
    for _ in range(7):
        m = math.sqrt(lo * hi); o = laid(m)
        if o: lo, best = m, o
        else: hi = m
    print('picture of the arm: %.2f mm a point on the hand, %.2f on the forearm' % (1000 / lo, 1000 / lo / BIG[2]), flush=True); H.lab = lab; H.big = BIG; return [best[i] for i in range(len(F))], ATLAS / lo
def build(H, uv, wide, pose, A, tris, seen):
    """The finished mesh, where the file has it: bent as pose says, on the arm A. seen(P, N, W, X) tells what the driver may see, that part gets more of the triangles"""
    import bpy
    from mathutils.bvhtree import BVHTree
    X, Fq, Wt = finer(H.V, H.F, H.W); Wt = np.clip(Wt, 0, 1); Wt /= Wt.sum(1, keepdims=True); n0, U = len(H.V), []
    for q in uv: c = q.mean(0); U += [np.stack([q[j], (q[j] + q[(j + 1) % 4]) / 2, c, (q[j] + q[j - 1]) / 2]) for j in range(4)]
    U = np.concatenate(U); tri = np.arange(len(U)).reshape(-1, 4)[:, [[0, 1, 2], [0, 2, 3]]].reshape(-1, 3); L = np.concatenate([np.array(f) for f in Fq]); Ft = L[tri]; N = normals(X, Ft)
    if (N * (X - X.mean(0))).sum() < 0: N = -N; Ft = Ft[:, ::-1]; tri = tri[:, ::-1]
    S = Skin(H); X = X + N * S.shape(X, N, Wt)[:, None]; N = normals(X, Ft); w, tw, up = Arm.shares(H, X); palm = np.maximum(w, Wt[:, 1:16].sum(1)); B = A.place(H.lbs(pose, X, Wt), palm); NB = normals(B, Ft)
    ok = np.ones(len(Ft), bool)
    x3 = np.stack([palm, tw, up], 1); at = {'b': B, 'n': NB, 'r': X, 'x': x3, 'o': N}; nw = 6; at.update({f'w{i}': Wt[:, 3 * i:3 * i + 3] for i in range(nw)}); ob = _obj('d', B, Ft[ok], at); ob.data.uv_layers.new(name='u').data.foreach_set('uv', U[tri[ok]].astype('f4').ravel()); g = ob.vertex_groups.new(name='s'); v = seen(B, NB, Wt, X); [g.add([i], float(1 - .85 * x), 'REPLACE') for i, x in enumerate(v)]
    md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = tris / ok.sum(); md.vertex_group = 's'; md.vertex_group_factor = 1.
    for _ in range(4): _, Q, L2, U2, T2 = _read(ob, at); md.ratio *= min(1, (tris / len(T2)) ** 1.0)
    bpy.data.objects.remove(ob); F = L2[T2]; key = np.round(np.c_[L2, U2 * 1e5]).astype(np.int64); _, fi, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); vi = L2[fi]; W = np.clip(np.concatenate([Q[f'w{i}'] for i in range(nw)], 1), 0, 1); x3 = np.clip(Q['x'], 0, 1)
    tr = BVHTree.FromPolygons(X.tolist(), Ft.tolist()); th = []
    for q, m in zip(Q['r'], unit(Q['o'])): r = [tr.ray_cast(tuple(q - m * .0008), tuple(-unit(m + d)), .06)[3] or .06 for d in ((0, 0, 0), (.35, 0, 0), (-.35, 0, 0), (0, .35, 0), (0, -.35, 0))]; th.append(np.median(r))
    thin = np.exp(-np.maximum(np.array(th) - .004, 0) / .013)
    return dict(thin=thin[vi], P=Q['b'][vi], N=unit(Q['n'][vi]), R=Q['r'][vi], O=unit(Q['o'][vi]), F=inv.ravel()[T2], U=U2[fi], W=W[vi], palm=x3[vi, 0], twist=x3[vi, 1], up=x3[vi, 2], vi=vi), dict(X=X, N=N, W=Wt, U=U, T=tri, F=Ft)
def normals(P, F): n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros_like(P); [np.add.at(N, F[:, k], n) for k in range(3)]; return unit(N)
def picture(H, fine, wide, up=3):
    """Slope of the skin in x and y, lightness, and what is under it: .075 vein, .375 skin, .675 blood, above .85 nail: ATLAS x ATLAS x 4. wide: metres across"""
    import cv2
    n = ATLAS * up; X, N, W, U, T, F = (fine[k] for k in 'XNWUTF'); idx = np.full(n * n, -1); bc = np.zeros((n * n, 3)); Up = U[T] * n - .5
    for t, q in enumerate(Up):
        lo, hi = np.maximum(np.floor(q.min(0) - 1.2), 0).astype(int), np.minimum(np.ceil(q.max(0) + 1.2), n - 1).astype(int); e0, e1 = q[1] - q[0], q[2] - q[0]; d = e0[0] * e1[1] - e0[1] * e1[0]
        if abs(d) < 1e-9 or (hi < lo).any(): continue
        x, y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1)); p = np.stack([x.ravel(), y.ravel()], 1) - q[0]; b1 = (p[:, 0] * e1[1] - p[:, 1] * e1[0]) / d; b2 = (e0[0] * p[:, 1] - e0[1] * p[:, 0]) / d; b = np.stack([1 - b1 - b2, b1, b2], 1); mg = b.min(1); k = (y * n + x).ravel(); ok = (mg > -.35) & ((mg >= 0) | (idx[k] < 0)); idx[k[ok]] = t; bc[k[ok]] = b[ok]
    m = idx >= 0; q = F[idx[m]]; f = lambda A: (A[q] * bc[m][..., None]).sum(1); h, li, re, na = Skin(H).relief(f(X), unit(f(N)), f(W)); im = np.zeros((n * n, 4)); im[:, 1] = 1; im[m] = np.stack([h, li, re, na], 1); im = im.reshape(n, n, 4); M = m.reshape(n, n)
    dist, lab = cv2.distanceTransformWithLabels((~M).astype('u1'), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); ys, xs = np.nonzero(M); src = np.zeros(lab.max() + 1, int); src[lab[ys, xs]] = ys * n + xs; im = im.reshape(-1, 4)[src[lab.ravel()]].reshape(n, n, 4)       # the edge runs on, so that small mip levels stay clean
    sc = np.zeros(n * n); sc[m] = np.array([H.big[i] for i in np.repeat(H.lab, 8)])[idx[m]]; sc = sc[src[lab.ravel()]].reshape(n, n); px = wide / n / sc; h = cv2.GaussianBlur(im[..., 0], (0, 0), .8); sx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px); sy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px); o = np.stack([-sx, -sy, im[..., 1], im[..., 2] * (1 - im[..., 3]) * .30 + .375 + (im[..., 3] ** 2) * (.625 + .10 * im[..., 2] - .06)], -1); o = o.reshape(ATLAS, up, ATLAS, up, 4).mean((1, 3)); return o

# ---------------------------------------------------------------- the poses of the driver
OPEN = np.array([6, -2, -4, 12, 16] + [22, 3, 30, 16] + [29, 0, 37, 20] + [34, -2, 41, 22] + [38, -5, 40, 20], float)          # nothing in it: each finger a little more bent than the one before
def grips(H, W, L, elbow):
    """Right hand on the rim; the left one, told as a right hand too, holds it a little differently; the right hand on the selector; a finger of either at its paddle. elbow: from the wrist, as a direction"""
    deg = math.radians; B = np.stack([H.k, H.m, H.n], 1); fa = unit(elbow)
    def wrist(G): f = G.T @ fa; return np.array([max(0, abs(f @ H.k) - .36), max(0, abs(f @ H.n) - .55)]) * 6          # bent sideways up to 20 degrees and back up to 33 without effort
    def rim(th, psi, sl, tip, comfy, ends):
        t, psi, sl = deg(th), deg(psi), deg(sl); e = math.cos(t) * W.r + math.sin(t) * W.u; tau = -math.sin(t) * W.r + math.cos(t) * W.u; out = math.cos(psi) * e + math.sin(psi) * W.n; fwd = math.sin(psi) * e - math.cos(psi) * W.n; kk = unit(tau * math.cos(sl) - fwd * math.sin(sl)); mm = unit(fwd * math.cos(sl) + tau * math.sin(sl)); G = np.stack([kk, mm, -out], 1) @ np.linalg.inv(B); T = W.at(t, 0, 0) + out * .030 - mm * .003 - G @ ((H.J['finger3-1'] + H.J['finger4-1']) / 2)
        want = [('finger1-3', .55, W.at(deg(tip[0]), deg(tip[1]), .0170), 1.)] + [(f'finger{i}-3', .5, W.at(deg(th + q), deg(a), .0165), .5) for i, (q, a) in zip((2, 3, 4, 5), ends)]
        return solve(H, G, T, W, [('finger1-3', .5, 1.), ('finger1-2', .8, .5)] + [(f'finger{i}-{j}', .5, w) for i in (2, 3, 4, 5) for j, w in ((1, .5), (2, 1.), (3, .8))], comfy, want, wrist=wrist)
    f = [40, 4, 48, 28] + [44, 0, 48, 28] + [47, -3, 46, 26] + [50, -6, 42, 24]; ends = ((15, 215), (7, 212), (-1, 215), (-10, 225))
    right = rim(4, 46, 19, (26, 128), [8, 0, 0, 14, 28] + f, ends); left = rim(6, 41, 19, (32, 104), [2, -8, -10, 8, 18] + f, ends)
    c, u, r, n = L.c, L.u, L.r, L.n; m = unit(u * math.cos(deg(8)) + n * math.sin(deg(8))); m = unit(m * math.cos(deg(12)) - r * math.sin(deg(12))); up = unit(n - m * (n @ m)); G = np.stack([np.cross(m, -up), m, -up], 1) @ np.linalg.inv(B); at = lambda x, y, z: c + r * x + u * y + n * z
    lever = solve(H, G, c + n * .026 + u * .004 - G @ (H.J['finger3-1'] * .8), L, [('palm', .75, 1.), ('finger1-3', .5, 1.), ('finger2-1', .6, .4), ('finger3-1', .6, .4)] + [(f'finger{i}-3', .6, .6) for i in (2, 3, 4)], [8, -2, 0, 15, 15] + [42, 2, 35, 18] + [42, 0, 40, 20] + [42, -2, 42, 20] + [42, -4, 40, 20], [('finger1-3', .5, at(-.0165, .012, -.002), .8), ('finger2-3', .5, at(-.012, .040, -.002), .6), ('finger3-3', .5, at(.006, .044, -.002), .6), ('finger4-3', .5, at(.024, .034, -.006), .5), ('finger5-3', .5, at(.040, .014, -.006), .3)], free=2.)
    def pull(g):
        x = np.r_[np.zeros(6), g['a']]; s = solve(H, g['G'], g['T'], W, [], g['a'], [('finger2-3', .5, W.hub + W.r * .124 + W.u * .056 - W.n * .044, 2.), ('finger3-3', .5, W.hub + W.r * .128 + W.u * .036 - W.n * .044, 1.)], free=.02, soft=(2,) * 5 + (40, 8, 40, 30) * 2 + (4,) * 8, seed=x); return s['a']
    for k, g in (('right', right), ('left', left), ('lever', lever)): print(k, 'hand off by mm', g['touch'], 'at most %.1f mm into it' % (g['deep'] * 1000), np.round(g['a']).astype(int).tolist())
    return dict(right=right, left=left, lever=lever, pullr=pull(right), pulll=pull(left))
def joints(H, a, b, G, T):
    """How every finger bone turns against the one before it to get from pose a to pose b, in the car's frame, where a is what the file holds"""
    Ra, Pa = H.fk(a); Rb, _ = H.fk(b); out = []
    for i in CH:
        up = np.eye(3)
        for x in CH[i]: d = Rb[x] @ Ra[x].T; q = quat(G @ (up.T @ d) @ G.T); out.append(q * (1 if q[3] >= 0 else -1)); up = d
    return np.array(out), np.array([G @ Pa[x] + T for x in FING])
