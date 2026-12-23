"""The driver's hands: the CC0 MakeHuman hand (models/mh), reshaped by anatomy, posed by joint angles within a person's limits, and closed on the wheel and the selector.
cabin.py calls it. Everything here is the right hand; the left one is its mirror with a grip of its own."""
import os, json, math
import numpy as np
MH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'mh') + '/'
def unit(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def rot(ax, a): ax = unit(ax); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K
def ss(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
FING = [f'finger{i}-{j}' for i in range(1, 6) for j in (1, 2, 3)]; BONES = ['palm'] + FING + ['fore']
def base():
    SK = json.load(open(MH + 'default.mhskel')); WT = json.load(open(MH + 'default_weights.mhw'))['weights']; V, FV, FT, VT, g = [], [], [], [], None
    for l in open(MH + 'base.obj'):
        if l[:2] == 'g ': g = l[2:].strip()
        elif l[:2] == 'v ': V.append([float(x) for x in l.split()[1:4]])
        elif l[:3] == 'vt ': VT.append([float(x) for x in l.split()[1:3]])
        elif l[:2] == 'f ' and g == 'body': q = [x.split('/') for x in l.split()[1:]]; FV.append([int(a[0]) - 1 for a in q]); FT.append([int(a[1]) - 1 for a in q])
    V = np.array(V) * [-.1, .1, -.1]; VT = np.array(VT); jt = lambda b, e: V[SK['joints'][SK['bones'][b + '.R'][e]]].mean(0)
    J = {b: jt(b, 'head') for b in FING + ['wrist', 'lowerarm01', 'lowerarm02']}; TL = {b: jt(b, 'tail') for b in FING}; W = np.zeros((len(V), len(BONES)))
    src = {b: b for b in FING}; src.update({'wrist': 'palm', **{f'metacarpal{i}': 'palm' for i in (1, 2, 3, 4)}, 'lowerarm01': 'fore', 'lowerarm02': 'fore'})
    for b, t in src.items():
        for v, w in WT.get(b + '.R', []): W[v, BONES.index(t)] += w
    o = J['wrist']; arm = unit(J['lowerarm01'] - o); keep = (W.sum(1) > .5) & ((V - o) @ arm < .052); fs = [i for i, f in enumerate(FV) if keep[f].all()]; ids = np.array(sorted({v for i in fs for v in FV[i]})); m = {v: k for k, v in enumerate(ids)}
    W = W[ids]; W /= W.sum(1, keepdims=True); K = 1.06
    return dict(V=(V[ids] - o) * K, W=W, F=[[m[v] for v in FV[i]] for i in fs], T=[[VT[t] for t in FT[i]] for i in fs], J={b: (p - o) * K for b, p in J.items()}, TL={b: (p - o) * K for b, p in TL.items()}, arm=arm)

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
        V = s.V if V is None else V; W = s.W if W is None else W; R, H = s.fk(a); P = V * (W[:, :1] + W[:, -1:])
        for i, b in enumerate(FING): w = W[:, i + 1]; k = w > 0; P[k] += w[k, None] * ((V[k] - s.J[b]) @ R[b].T + H[b])
        return P
#           thumb: bend spread roll bend bend | index ... little: bend spread bend bend
LO = np.array([-25, -30, -20, 0, 4] + [-15, -14, 0, 0] * 4, float); HI = np.array([35, 30, 20, 55, 70] + [88, 14, 105, 65] * 4, float)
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
    tp = [(pads(H, b, t), w) for b, t, w in touch]; wp = [(pads(H, b, t), np.asarray(p), w) for b, t, p, w in want]; skin = np.flatnonzero(H.W[:, -1] < .3); comfy = np.asarray(comfy, float); soft = np.asarray(soft, float); V, W = H.V, H.W
    def at(x): R, t = place(H, x); return H.lbs(x[6:]) @ (R @ G0).T + T0 + t
    def res(x):
        P = at(x); d = thing(P[skin]); r = [np.minimum(d + slack, 0) * 700, (x[6:] - comfy) / soft * .10, x[:3] / (.10 * free) * .5, x[3:6] / (.006 * free) * .4]
        r += [np.array([thing(P[i]).mean() + slack * .7]) * 260 * w for i, w in tp]; r += [(P[i].mean(0) - p) * 200 * w for i, p, w in wp]
        a = x[6:]; r.append(np.array([(a[k + 3] - .55 * a[k + 2]) / 12 * .10 for k in (5, 9, 13, 17)]))         # the last joint goes along with the middle one
        if wrist is not None: r.append(wrist(place(H, x)[0] @ G0))
        return np.concatenate(r)
    x = np.r_[np.zeros(6), np.clip(comfy, LO + .1, HI - .1)] if seed is None else seed; lo, hi = np.r_[-np.ones(3) * 1.2, -np.ones(3) * .12, LO], np.r_[np.ones(3) * 1.2, np.ones(3) * .12, HI]
    for _ in range(2): x = least_squares(res, x, bounds=(lo, hi), x_scale=np.r_[np.ones(3) * .1, np.ones(3) * .01, np.ones(21) * 10], max_nfev=40).x
    P = at(x); d = thing(P[skin]); R, t = place(H, x); return dict(a=x[6:], G=R @ G0, T=T0 + t, x=x, deep=float(-d.min()), touch=[round(float(thing(P[i]).mean()) * 1000, 1) for i, _ in tp], who=BONES[int(np.argmax(H.W[skin[np.argmin(d)]]))])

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

def noise3(P, sc, seed):
    q = P * sc + seed * 7.13; i = np.floor(q).astype(int); f = q - i; f = f * f * (3 - 2 * f); r = 0; h = lambda a, b, c: np.abs(np.sin(a * 127.1 + b * 311.7 + c * 74.7 + seed) * 43758.5453) % 1
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): r = r + h(i[:, 0] + a, i[:, 1] + b, i[:, 2] + c) * (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if c else 1 - f[:, 2])
    return r * 2 - 1
class Skin:
    """Every feature is told in the frame of the bone it sits on, in metres: x along the bone, y across, z up from its back"""
    NAIL = {1: (.0132, .0122), 2: (.0110, .0106), 3: (.0116, .0110), 4: (.0110, .0104), 5: (.0090, .0084)}
    def __init__(s, H):
        s.H = H; s.tip = {i: float(((H.V - H.J[CH[i][2]]) @ H.d[CH[i][2]])[H.W[:, BONES.index(CH[i][2])] > .8].max()) for i in CH}
    def loc(s, P, b, c=None): H = s.H; c = H.J[b] if c is None else c; r = P - c; return r @ H.d[b], r @ H.ax[b], -(r @ H.pal[b])
    def nail(s, P, i):
        """Along (0 root, 1 free edge) and across (-1 to 1) on the nail of finger i, and how far inside its outline, 1 in the middle"""
        x, y, z = s.loc(P, CH[i][2]); L, w = s.NAIL[i]; hw = np.maximum(np.hypot(y, z), 1e-4); lat = np.arctan2(y, z) * hw; u = (x - (s.tip[i] - (.0042 if i == 1 else .0020) - L)) / L; v = lat / (w / 2); k = np.where(u < .5, (np.maximum(.5 - u, 0) / .5) ** 2.2, (np.maximum(u - .5, 0) / .5) ** 4.) + np.abs(v) ** 2.8; return u, v, 1 - k
    def shape(s, P, N, W):
        """What the mesh itself carries: knuckles, sinews, the muscle between thumb and forefinger, flat nails"""
        H = s.H; h = np.zeros(len(P)); back = ss(.1, .75, -(N @ H.n))
        for i in range(2, 6):
            b = CH[i][0]; k = H.J[b]; r = P - k + H.n * 0; r = r - np.outer(r @ H.n, H.n); a = r @ H.d[b]; l = r @ H.k; h += (.0021, .0024, .0019, .0017)[i - 2] * np.exp(-(a / .0095) ** 2 - (l / .0068) ** 2) * back           # heads of the long bones
            o = H.m * .018 + H.k * (.004 - .003 * (i - 2)); ab = k - o; t = np.clip((P - o) @ ab / (ab @ ab), 0, 1); q = P - o - t[:, None] * ab; q = q - np.outer(q @ H.n, H.n); h += .0011 * np.exp(-(np.linalg.norm(q, axis=1) / .0032) ** 2) * ss(.12, .6, t) * ss(1.02, .86, t) * back          # sinews
            if i < 5: g = (k + H.J[CH[i + 1][0]]) / 2 - H.m * .006; r = P - g; r = r - np.outer(r @ H.n, H.n); h -= .0012 * np.exp(-((r @ H.m) / .013) ** 2 - ((r @ H.k) / .0048) ** 2) * back          # hollows between them
            x, y, z = s.loc(P, CH[i][1]); h += .0008 * np.exp(-(x / .0075) ** 2 - (y / .0060) ** 2) * ss(0, .006, z)
            x, y, z = s.loc(P, CH[i][2]); h += .0004 * np.exp(-(x / .0050) ** 2 - (y / .0055) ** 2) * ss(0, .005, z)
        x, y, z = s.loc(P, CH[1][1]); h += .0012 * np.exp(-(x / .010) ** 2 - (y / .009) ** 2) * ss(0, .008, z); x, y, z = s.loc(P, CH[1][2]); h += .0008 * np.exp(-(x / .008) ** 2 - (y / .0075) ** 2) * ss(0, .006, z); c = (H.J[CH[1][1]] + H.J[CH[2][0]]) / 2 - H.m * .010; h += .0018 * np.exp(-(np.linalg.norm(P - c - H.n * ((P - c) @ H.n)[:, None], axis=1) / .013) ** 2) * back
        for i in CH:
            on = W[:, 1 + FING.index(CH[i][2])] > .5; u, v, k = s.nail(P, i); x, y, z = s.loc(P, CH[i][2]); m = ss(-.05, .35, k) * on * (z > 0); h -= m * (.0004 + .0005 * (1 - np.minimum(v * v, 1)))
        return h
    def relief(s, P, N, W):
        """What the picture carries: height in metres, lightness, how much of it is nail"""
        H = s.H; n = len(P); h, li, na = np.zeros(n), np.ones(n), np.zeros(n); wob = noise3(P, 420, 3) * .0006; j2 = noise3(P, 900, 5); back = -(N @ H.n)
        def lines(b, at, half, depth, dark, pal=False, bow=0., sig=.00042):         # creases across a joint, each a little crooked, fading to the sides
            nonlocal h, li; x, y, z = s.loc(P, b); on = W[:, [0, *(1 + FING.index(c) for c in CH[int(b[6])])]].sum(1) * (W[:, 1 + FING.index(b)] + (W[:, FING.index(b)] if b[-1] != '1' else W[:, 0]) > .5); side = ss(-.001, .003, -z if pal else z)
            for q, (a, k) in enumerate(at): d = x + wob * (1 + (q % 3) * .5) - a - bow * (np.sign(a) if a else 0) * -(y / half) ** 2 * .0016; g = np.exp(-(d / (sig * (1 if q % 2 else 1.25))) ** 2) * ss(half * (1.05 - .1 * (q % 3)), half * .45, np.abs(y + .0008 * ((q * 37) % 5 - 2))) * side * on * k * (.75 + .35 * j2); h -= depth * 1.35 * g; li *= 1 - dark * 1.25 * g
        for i in range(2, 6):
            sc = (0, 0, 1, 1.05, 1, .85)[i]; lines(CH[i][1], [(a * sc, k) for a, k in ((-.0066, .45), (-.0044, .75), (-.0024, .9), (-.0005, 1.), (.0014, .95), (.0034, .8), (.0056, .5))], .0088 * sc, .00020, .20, bow=1.); lines(CH[i][2], [(a * sc, k) for a, k in ((-.0030, .5), (-.0013, .9), (.0004, 1), (.0022, .6))], .0070 * sc, .00015, .17, bow=.6)
            lines(CH[i][1], [(-.0014, 1), (.0012, .8)], .0100 * sc, .00030, .24, True, sig=.0006); lines(CH[i][2], [(0, 1)], .0085 * sc, .00028, .22, True, sig=.0006); lines(CH[i][0], [(.020 * sc, .9), (.023 * sc, .6)], .0110 * sc, .00032, .22, True, sig=.0006)
            x, y, z = s.loc(P, CH[i][0]); on = (W[:, 0] + W[:, 1 + FING.index(CH[i][0])] > .7); g = np.exp(-(x / .011) ** 2 - (y / .010) ** 2) * ss(0, .004, z) * on; h -= .00004 * g * (1 + np.sin((x + wob * 3.5 + .35 * np.abs(y)) / .0019 * 6.283 / 1.6)) * (.6 + .6 * j2)
        lines(CH[1][2], [(a, k) for a, k in ((-.0058, .5), (-.0034, .8), (-.0012, 1.), (.0010, .95), (.0032, .75), (.0052, .4))], .0095, .00021, .20, bow=.8); lines(CH[1][1], [(-.004, .4), (0, .5), (.0045, .4)], .0100, .00013, .12); lines(CH[1][2], [(0, 1)], .0095, .00026, .20, True, sig=.0006); lines(CH[1][1], [(0, .8), (.003, .6)], .0100, .00026, .20, True, sig=.0006)
        # veins on the back of the hand: three that wander and join
        o = H.m * .030; K3 = lambda m_, k_: H.m * m_ + H.k * k_; 
        for line, r_, a_ in ((((.020, -.012), (.045, -.004), (.066, -.012), (.088, -.020)), .0027, 1.), (((.045, -.004), (.064, .008), (.084, .013)), .0023, .8), (((.022, .016), (.044, .017), (.064, .008)), .0022, .7)):
            q = P - np.outer(P @ H.n, H.n); best = np.full(n, 9.); w2 = np.stack([noise3(P, 95, 11), noise3(P, 95, 12)], 1) * .0022; q = q + w2[:, :1] * H.k + w2[:, 1:] * H.m
            for a, b in zip(line, line[1:]): a, b = K3(*a), K3(*b); ab = b - a; t = np.clip((q - a) @ ab / (ab @ ab), 0, 1); best = np.minimum(best, np.linalg.norm(q - a - t[:, None] * ab, axis=1))
            g = np.exp(-(best / r_) ** 2) * ss(.35, .8, back) * a_; h += .00022 * g; li *= 1 - .03 * g
        li *= 1 + .055 * noise3(P, 260, 21) + .045 * noise3(P, 120, 22) + .035 * noise3(P, 700, 23)            # no two spots the same; a few freckles
        for q in np.random.default_rng(5).choice(np.flatnonzero(back > .5), 16): c = P[q]; r = .0005 + .0004 * ((q * 7) % 10) / 10; li *= 1 - (.10 + .10 * ((q * 3) % 10) / 10) * np.exp(-(np.linalg.norm(P - c, axis=1) / r) ** 2)
        for i in CH:
            on = (W[:, 1 + FING.index(CH[i][2])] > .5); x, y, z = s.loc(P, CH[i][2]); u, v, k = s.nail(P, i); on = on & (z > -.002); m = ss(-.02, .07, k) * on; rim = np.exp(-((k + .10) / .13) ** 2) * on * (u < 1.0) * (1 - m); na = np.maximum(na, m)
            h += rim * .00034 - m * .00016 * ss(.25, 0., k); lun = np.exp(-(((u - .06) / .16) ** 2 + (v / .55) ** 2)) * m; free = ss(.86, .91, u + .05 * v * v) * m; li = li * (1 - .34 * np.exp(-((k - .02) / .10) ** 2) * on * (u < .97)) * (1 + .13 * lun + .34 * free + .17 * m)
            h += m * .000012 * np.sin(v * 21 + noise3(P, 300, i) * 1.5)
        return h, li, na

# ---------------------------------------------------------------- the mesh: subdivided, shaped, flattened out, thinned to what the game can afford
ATLAS = 256; TILES = 8; SLOPE = .35          # the picture of the hand is one layer of the game's detail tiles; the grain of the skin repeats TILES times across it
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
def unwrap(H):
    """Two sheets: the back of the hand with the outsides of the fingers, large, and the inside, small. uv of every corner, in shares of the picture"""
    import bpy
    V, F = H.V, H.F; Nf = np.array([unit(np.cross(V[f[2]] - V[f[0]], V[f[3 % len(f)]] - V[f[1]])) for f in F]); 
    if np.mean([Nf[i] @ (V[f].mean(0) - V.mean(0)) for i, f in enumerate(F)]) < 0: Nf = -Nf
    Wf = np.array([H.W[f].mean(0) for f in F]); pl = np.array([H.n if q.argmax() in (0, 16) else H.pal[FING[q.argmax() - 1]] for q in Wf]); s = (Nf * pl).sum(1); s -= .32 * (Wf.argmax(1) > 0) + .22 * np.isin(Wf.argmax(1), (1, 2, 3)); cf = np.array([V[f].mean(0) for f in F]); s -= .55 * ss(-.005, .025, cf @ H.k) * np.isin(Wf.argmax(1), (0, 1, 16)); ed = {}          # the seam stays where the driver does not look
    for i, f in enumerate(F):
        for a, b in zip(f, f[1:] + f[:1]): ed.setdefault((min(a, b), max(a, b)), []).append(i)
    nb = [[] for _ in F]; [(nb[q[0]].append(q[1]), nb[q[1]].append(q[0])) for q in ed.values() if len(q) == 2]
    for _ in range(3): s = np.array([.5 * s[i] + .5 * np.mean(s[nb[i]]) if nb[i] else s[i] for i in range(len(F))])
    side = s > 0
    for _ in range(12): side = np.array([(np.mean(side[nb[i]]) > .5) if nb[i] and np.mean(side[nb[i]]) != .5 else side[i] for i in range(len(F))])
    for want in (True, False):          # one piece each
        seen = np.zeros(len(F), bool); best = []
        for i in np.flatnonzero(side == want):
            if seen[i]: continue
            st, comp = [i], []; seen[i] = True
            while st:
                j = st.pop(); comp.append(j); [(seen.__setitem__(k, True), st.append(k)) for k in nb[j] if side[k] == want and not seen[k]]
            if len(comp) > len(best): side[best] = not want; best = comp
            else: side[comp] = not want
    UV = [None] * len(F)
    for want in (False, True):
        ids = np.flatnonzero(side == want); ob = _obj('u', V, [F[i] for i in ids]); bpy.context.view_layer.objects.active = ob; bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); ob.data.uv_layers.new(name='u'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='MINIMUM_STRETCH' if want is None else 'ANGLE_BASED', margin=0); bpy.ops.object.mode_set(mode='OBJECT')
        U = np.zeros(len(ob.data.loops) * 2, 'f4'); ob.data.uv_layers['u'].data.foreach_get('uv', U); U = U.reshape(-1, 2).astype(float); k = 0; a3 = a2 = 0
        for i in ids: m = len(F[i]); u = U[k:k + m]; UV[i] = u; k += m; q = V[F[i]]; a3 += np.linalg.norm(np.cross(q[2] - q[0], q[-1] - q[1])) / 2; e1, e2 = u[2] - u[0], u[-1] - u[1]; a2 += abs(e1[0] * e2[1] - e1[1] * e2[0]) / 2
        k = math.sqrt(a3 / a2); mid = U.mean(0)
        for i in ids: UV[i] = (UV[i] - mid) * k            # metres now
        bpy.data.objects.remove(ob)
    # laid out: the back as large as it goes, the inside smaller in a corner that is left
    import cv2
    def turned(ids, a, sc=1.): c, q = math.cos(a), math.sin(a); return {i: UV[i] @ np.array([[c, -q], [q, c]]) * sc for i in ids}
    def mask(T, n, k, o): im = np.zeros((n, n), 'u1'); [cv2.fillPoly(im, [np.round((q - o) * k).astype(int)], 1) for q in T.values()]; return im
    A, Bk = np.flatnonzero(~side), np.flatnonzero(side); w, a = min((max(np.ptp(np.concatenate(list(turned(A, a).values())), 0)), a) for a in np.linspace(0, math.pi, 91)); T = turned(A, a); k = (ATLAS - 6) / w; o = np.concatenate(list(T.values())).min(0) - 3 / k; full = cv2.dilate(mask(T, ATLAS, k, o), np.ones((5, 5), 'u1')); out = {i: (q - o) * k / ATLAS for i, q in T.items()}; full[:2] = full[-2:] = full[:, :2] = full[:, -2:] = 1
    for sc in np.arange(.60, .15, -.02):
        fit = None
        for a in np.linspace(0, 2 * math.pi, 48, endpoint=False):
            T = turned(Bk, a, sc); q = np.concatenate(list(T.values())); o = q.min(0); m = np.ptp(q, 0) * k + 2
            if m.max() > ATLAS - 6: continue
            im = mask(T, int(m.max()) + 1, k, o)[:int(m[1]) + 1, :int(m[0]) + 1]; r = cv2.matchTemplate(full.astype('f4'), im.astype('f4'), cv2.TM_CCORR); y, x = np.unravel_index(r.argmin(), r.shape)
            if r[y, x] < .5: fit = (T, o, x, y); break
        if fit: break
    T, o, x, y = fit; out.update({i: ((q - o) * k + [x, y]) / ATLAS for i, q in T.items()}); print('hand picture: %.2f mm a point on the back, %.2f inside' % (1000 / k, 1000 / k / sc)); H.inside = sc; return [out[i] for i in range(len(F))], 1 / k * ATLAS
def build(H, uv, wide, pose, fore, tris, seen):
    """The finished mesh in the hand's own frame, bent as pose says, the forearm turned by the matrix fore. seen(P, N) tells what the driver may see, that part gets more of the triangles"""
    import bpy
    nw = 6; W = np.c_[H.W[:, 1:16], H.W[:, 16], H.W[:, 0], np.zeros(len(H.V))]; at = {'r': H.V}; at.update({f'w{i}': W[:, 3 * i:3 * i + 3] for i in range(nw)}); ob = _obj('h', H.V, H.F, at); ob.data.uv_layers.new(name='u').data.foreach_set('uv', np.concatenate(uv).astype('f4').ravel()); md = ob.modifiers.new('s', 'SUBSURF'); md.levels = 2; X, A, L, U, T = _read(ob, at, False); bpy.data.objects.remove(ob)
    Fq = [L[t] for t in T]; Wt = np.concatenate([A[f'w{i}'] for i in range(nw)], 1); fg, fo = Wt[:, :15], Wt[:, 15]; W17 = np.c_[1 - fg.sum(1) - fo, fg, fo]; tri = np.array([[t[0], t[i], t[i + 1]] for t in T for i in (1, 2)]); Ft = L[tri]; N = normals(X, Ft)
    if (N * (X - X.mean(0))).sum(1).mean() < 0: N = -N; Ft = Ft[:, ::-1]; tri = tri[:, ::-1]; Fq = [f[::-1] for f in Fq]; T = [t[::-1] for t in T]
    S = Skin(H); X = X + N * S.shape(X, N, W17)[:, None]; N = normals(X, Ft); W16 = np.c_[fg, fo]; qf, zero = quat(fore), np.zeros((1, 3)); Q, D = bones(H, pose); B, _ = bend(X, None, W16, np.r_[Q, qf[None]], np.r_[D, zero]); NB = normals(B, Ft); Qh, Dh = bones(H, pose * .55); half, _ = bend(X, None, W16, np.r_[Qh, qf[None]], np.r_[Dh, zero])
    at = {'b': B, 'n': NB, 'r': X}; at.update({f'w{i}': Wt[:, 3 * i:3 * i + 3] for i in range(nw)}); ob = _obj('d', half, Fq, at); ob.data.uv_layers.new(name='u').data.foreach_set('uv', U[np.concatenate(T)].astype('f4').ravel()); g = ob.vertex_groups.new(name='s'); v = seen(B, NB, W17, X); [g.add([i], float(1 - .8 * x), 'REPLACE') for i, x in enumerate(v)]
    md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = tris / (2 * len(Fq)); md.vertex_group = 's'; md.vertex_group_factor = 1.
    for _ in range(4): _, A, L2, U2, T2 = _read(ob, at); md.ratio *= min(1, (tris / len(T2)) ** 1.0)
    bpy.data.objects.remove(ob); F = L2[T2]; key = np.round(np.c_[L2, U2 * 1e5]).astype(np.int64); _, fi, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); vi = L2[fi]; Wt = np.concatenate([A[f'w{i}'] for i in range(nw)], 1)[vi]
    from mathutils.bvhtree import BVHTree
    tr = BVHTree.FromPolygons(X.tolist(), Ft.tolist()); th = []
    for q, m in zip(A['r'], unit(normals(A['r'], F))): r = [tr.ray_cast(tuple(q - m * .0008), tuple(-unit(m + d)), .06)[3] or .06 for d in ((0, 0, 0), (.35, 0, 0), (-.35, 0, 0), (0, .35, 0), (0, -.35, 0))]; th.append(np.median(r))
    thin = np.exp(-np.maximum(np.array(th) - .004, 0) / .013)[vi]
    return dict(thin=thin, P=A['b'][vi], N=unit(A['n'][vi]), R=A['r'][vi], F=inv.ravel()[T2], U=U2[fi], W=np.clip(Wt[:, :15], 0, 1), fore=np.clip(Wt[:, 15], 0, 1), welded=F, vi=vi), dict(X=X, N=N, W=W17, U=U, T=tri, F=Ft)
def normals(P, F): n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros_like(P); [np.add.at(N, F[:, k], n) for k in range(3)]; return unit(N)
def picture(H, fine, wide, up=3):
    """Slope of the skin in x and y, lightness, nail: bytes, ATLAS x ATLAS x 4. wide: metres across"""
    import cv2
    n = ATLAS * up; X, N, W, U, T, F = (fine[k] for k in 'XNWUTF'); idx = np.full(n * n, -1); bc = np.zeros((n * n, 3)); Up = U[T] * n - .5
    for t, q in enumerate(Up):
        lo, hi = np.maximum(np.floor(q.min(0) - 1.2), 0).astype(int), np.minimum(np.ceil(q.max(0) + 1.2), n - 1).astype(int); e0, e1 = q[1] - q[0], q[2] - q[0]; d = e0[0] * e1[1] - e0[1] * e1[0]
        if abs(d) < 1e-9 or (hi < lo).any(): continue
        x, y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1)); p = np.stack([x.ravel(), y.ravel()], 1) - q[0]; b1 = (p[:, 0] * e1[1] - p[:, 1] * e1[0]) / d; b2 = (e0[0] * p[:, 1] - e0[1] * p[:, 0]) / d; b = np.stack([1 - b1 - b2, b1, b2], 1); mg = b.min(1); k = (y * n + x).ravel(); ok = (mg > -.35) & ((mg >= 0) | (idx[k] < 0)); idx[k[ok]] = t; bc[k[ok]] = b[ok]
    m = idx >= 0; q = F[idx[m]]; f = lambda A: (A[q] * bc[m][..., None]).sum(1); h, li, na = Skin(H).relief(f(X), unit(f(N)), f(W)); im = np.zeros((n * n, 3)); im[:, 1] = 1; im[m] = np.stack([h, li, na], 1); im = im.reshape(n, n, 3); M = m.reshape(n, n)
    dist, lab = cv2.distanceTransformWithLabels((~M).astype('u1'), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); ys, xs = np.nonzero(M); src = np.zeros(lab.max() + 1, int); src[lab[ys, xs]] = ys * n + xs; im = im.reshape(-1, 3)[src[lab.ravel()]].reshape(n, n, 3)       # the edge runs on, so that small mip levels stay clean
    px = wide / n; h = cv2.GaussianBlur(im[..., 0], (0, 0), .8); sx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px); sy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px); o = np.stack([-sx, -sy, im[..., 1], im[..., 2]], -1); o = o.reshape(ATLAS, up, ATLAS, up, 4).mean((1, 3)); return o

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
    q = [4, -3, -8, 14, 16]; f = [45, 3, 50, 25] + [45, 0, 45, 20] + [45, -2, 45, 20] + [48, -5, 45, 20]; ends = ((15, 215), (7, 212), (-1, 215), (-10, 225))
    right = rim(5, 38, 18, (29, 108), q + f, ends); left = rim(7, 30, 18, (30, 101), [6, -3, -6, 20, 26] + f, ends)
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
