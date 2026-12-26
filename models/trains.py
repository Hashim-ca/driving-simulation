"""Train models for SoMa Drive: a two-section light rail car and a two-level commuter trainset. All geometry is original.
Usage: python3 trains.py        writes trains/train_lrv.glb and trains/train_emu.glb

Author frame: x right, f forward, h up, metres, h=0 on top of the rail. Written as (x, h, -f), so models face -z.
One light rail section is modelled, from the joint (f=0) to its cab. trains.js draws it twice per car, the second time
turned round, so the body bends at the joint. Moving things (door leaves, trucks, gangway folds, pantograph bars) are
separate parts placed by trains.js. Vertex colours are linear; in the glass parts alpha is the opacity.

SOURCED (Siemens data sheet for the San Francisco car): 22.86 m over couplers, 2.65 m wide, 3.505 m high with the
pantograph down, 864 mm entrance height, 1.9 m truck wheelbase, three trucks. SFMTA: blue double seats facing the ends on
one side, red seats facing the aisle on the other. ASSUMED: door and window positions, truck centres, paint edges,
all shades; the commuter car's proportions apart from its 3.0 m width and about 26 m length.
"""
import os, json, struct, math
import numpy as np
from shapely.geometry import Polygon, box as sbox
from shapely.ops import unary_union
import bpy
from mathutils.geometry import delaunay_2d_cdt
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.environ.get('TRAINS_OUT', os.path.join(HERE, 'trains')); os.makedirs(OUT, exist_ok=True)

def lin(h, a=1.):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; return np.array([((v + .055) / 1.055) ** 2.4 if v > .04045 else v / 12.92 for v in c] + [a], float)
def dim(c, k): return np.array([c[0] * k, c[1] * k, c[2] * k, c[3]])
SIL, SIL2, RED, RUB, DARK, STEEL = lin('#b4b8bc'), lin('#9da2a6'), lin('#b8182a'), lin('#141517'), lin('#26292c'), lin('#a9adb0')
IRON, RUST, DISC = lin('#3b3632'), lin('#54453a'), lin('#8d8b88')
PANEL, PANEL2, CEIL, FLOOR, FLOOR2 = lin('#cfd1cf'), lin('#aeb2b2'), lin('#e6e7e4'), lin('#5b5f64'), lin('#484c51')
BLUE, SEATR, INOX, YEL = lin('#2a5ca6'), lin('#b32a30'), lin('#c3c7c9'), lin('#e2b22c')

class Mesh:
    def __init__(s): s.p = {}
    def tris(s, part, P, C, smooth=40, N=None):
        P = np.asarray(P, float).reshape(-1, 3, 3); C = np.asarray(C, float)
        if not len(P): return
        C = np.broadcast_to(C[None, None] if C.ndim == 1 else C[:, None] if C.ndim == 2 else C, (len(P), 3, 4)).copy(); fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); ar = np.linalg.norm(fn, axis=1); ok = ar > 1e-8; P, C, fn, ar = P[ok], C[ok], fn[ok], ar[ok]
        n = fn / ar[:, None]
        if N is None:
            N = np.repeat(n[:, None], 3, 1).reshape(-1, 3)
            if smooth:
                _, ix = np.unique(np.round(P.reshape(-1, 3) * 1e4).astype(np.int64), axis=0, return_inverse=True); ix = ix.ravel(); o = np.argsort(ix); co = math.cos(math.radians(smooth))
                for g in np.split(o, np.flatnonzero(np.diff(ix[o])) + 1):
                    if len(g) > 1: t = g // 3; a = ((n[t] @ n[t].T) > co) @ fn[t]; N[g] = a / np.maximum(np.linalg.norm(a, axis=1), 1e-12)[:, None]
            N = N.reshape(-1, 3, 3)
        else: N = np.asarray(N, float).reshape(-1, 3, 3)[ok]
        s.p.setdefault(part, []).append((P, N, C))
    def quads(s, part, Q, C, smooth=40):
        Q = np.asarray(Q, float).reshape(-1, 4, 3); C = np.asarray(C, float); s.tris(part, np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]), np.concatenate([C, C]) if C.ndim > 1 else C, smooth)
    def turn(s, part=None):
        """Add a copy turned half round about the upright axis."""
        for k in list(s.p):
            if part is None or k in part: s.p[k] += [(P * [-1, -1, 1], N * [-1, -1, 1], C) for P, N, C in list(s.p[k])]
    def merge(s, o):
        for k, L in o.p.items(): s.p.setdefault(k, []).extend(L)
    def move(s, d):
        for k in s.p: s.p[k] = [(P + np.asarray(d, float), N, C) for P, N, C in s.p[k]]
        return s
def cbox(m, part, c, s, col, b=0, skip=''):
    """Box, optionally with bevelled long edges. skip lists faces to leave out: x X f F h H (small = negative side)."""
    x, f, h = np.array(c, float); a, d, e = np.array(s, float) / 2; V = lambda i, j, k: (x + i * a, f + j * d, h + k * e); Q = {'x': [(-1, 1, -1), (-1, -1, -1), (-1, -1, 1), (-1, 1, 1)], 'X': [(1, -1, -1), (1, 1, -1), (1, 1, 1), (1, -1, 1)], 'f': [(-1, -1, -1), (1, -1, -1), (1, -1, 1), (-1, -1, 1)], 'F': [(1, 1, -1), (-1, 1, -1), (-1, 1, 1), (1, 1, 1)], 'h': [(-1, 1, -1), (1, 1, -1), (1, -1, -1), (-1, -1, -1)], 'H': [(-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)]}
    m.quads(part, [[V(*p) for p in q] for k, q in Q.items() if k not in skip], col, 0)
def tube(m, part, pts, r, col, n=6, caps=False):
    P = np.array(pts, float); R = np.broadcast_to(np.asarray(r, float), (len(P),)); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; ref = np.array([1., 0, 0]) if abs(T[0][0]) < .9 else np.array([0, 0, 1.]); G = []
    for p, t, q in zip(P, T, R): a = np.cross(t, ref); a /= np.linalg.norm(a); b = np.cross(t, a); th = np.linspace(0, 2 * np.pi, n, endpoint=False); G.append(p + q * (np.cos(th)[:, None] * a + np.sin(th)[:, None] * b))
    m.quads(part, [[A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]] for A, B in zip(G, G[1:]) for i in range(n)], col, 70)
    if caps: A, B = G[0], G[-1]; m.tris(part, [[A[0], A[i + 1], A[i]] for i in range(1, n - 1)] + [[B[0], B[i], B[i + 1]] for i in range(1, n - 1)], col, 0)
def lathe(m, part, prof, n, cols, at=(0, 0, 0)):
    """Spin (x, radius) pairs about the x axis; going along +x gives an outward face."""
    a = np.linspace(0, 2 * np.pi, n + 1); g = lambda x, r, t: np.array(at) + (x, r * math.sin(t), r * math.cos(t)); Q, C = [], []
    for k, ((x0, r0), (x1, r1)) in enumerate(zip(prof, prof[1:])):
        for i in range(n): Q.append([g(x0, r0, a[i]), g(x1, r1, a[i]), g(x1, r1, a[i + 1]), g(x0, r0, a[i + 1])]); C.append(cols[k] if isinstance(cols, list) else cols)
    m.quads(part, Q, np.array(C), 35)
def cdt(poly):
    """Triangles filling a polygon with holes."""
    V, F = [], []
    for r in [poly.exterior, *poly.interiors]:
        c = list(r.coords)[:-1]; F.append(list(range(len(V), len(V) + len(c)))); V += [tuple(p[:2]) for p in c]
    E = [(f[i], f[(i + 1) % len(f)]) for f in F for i in range(len(f))]; v, _, T, *_ = delaunay_2d_cdt(V, E, [], 0, 1e-6); v = np.array([tuple(p) for p in v]); out = []
    from shapely.geometry import Point; from shapely.prepared import prep; pp = prep(poly.buffer(1e-7))
    for t in T:
        q = v[list(t)]
        if pp.contains(Point(q.mean(0))): ar = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]); out.append(q if ar > 0 else q[::-1])
    return out
def polys(g): return [] if g.is_empty else [g] if g.geom_type == 'Polygon' else [q for p in getattr(g, 'geoms', []) for q in polys(p)]
def skin(m, part, fn, region, col, us=(), vs=(), flip=False, wear=None):
    """Lay a drawing in (u,v) on the surface fn(u,v), split along the grid lines us, vs so that it bends."""
    if region.is_empty: return
    u0, v0, u1, v1 = region.bounds; U = [u0, *[u for u in us if u0 + 1e-6 < u < u1 - 1e-6], u1]; V = [v0, *[v for v in vs if v0 + 1e-6 < v < v1 - 1e-6], v1]; T, NN, C = [], [], []
    def nrm(u, v): e = 1e-3; a = fn(u + e, v) - fn(u - e, v); b = fn(u, v + e) - fn(u, v - e); n = np.cross(a, b); n /= max(np.linalg.norm(n), 1e-12); return -n if flip else n
    for a, b in zip(U, U[1:]):
        for c, d in zip(V, V[1:]):
            for q in polys(region.intersection(sbox(a, c, b, d))):
                if q.area < 1e-7: continue
                for t in cdt(q):
                    t = t[::-1] if flip else t; T.append([fn(*p) for p in t]); NN.append([nrm(*p) for p in t]); C.append([wear(col, *p) if wear else col for p in t])
    if T: m.tris(part, T, np.array(C), N=NN)
def rr(a, b, c, d, r=.09, n=3):
    """Rounded rectangle, u from a to b, v from c to d."""
    P = [];
    for cx, cy, s in ((b - r, d - r, 0), (a + r, d - r, 1), (a + r, c + r, 2), (b - r, c + r, 3)): P += [(cx + r * math.cos((s + i / n) * math.pi / 2), cy + r * math.sin((s + i / n) * math.pi / 2)) for i in range(n + 1)]
    return Polygon(P)
def soup(m, p): return [np.concatenate([a[i] for a in m.p[p]]) for i in range(3)]
def bake(m, parts, amount=.7, reach=.6, rays=20, ground=True):
    """Shade corners and undersides by how much each sees within reach."""
    S = {p: soup(m, p) for p in m.p}; V = np.concatenate([S[p][0] for p in m.p if 'glass' not in p]).reshape(-1, 3); k = len(V); F = [(i, i + 1, i + 2) for i in range(0, k, 3)]
    if ground: V = np.concatenate([V, [[-9, -40, 0], [9, -40, 0], [9, 40, 0], [-9, 40, 0]]]); F += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
    tree = BVHTree.FromPolygons([tuple(v) for v in V], F); rg = np.random.default_rng(3); d = rg.normal(size=(rays, 3)); d /= np.linalg.norm(d, axis=1)[:, None]
    for p in parts:
        P, N, C = S[p]; key = np.concatenate([np.round(P.reshape(-1, 3) * 500), np.round(N.reshape(-1, 3) * 3)], 1); _, fi, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); o = np.zeros(len(fi))
        for i, j in enumerate(fi):
            x, n = P.reshape(-1, 3)[j], N.reshape(-1, 3)[j]; w = n + d; w /= np.maximum(np.linalg.norm(w, axis=1), 1e-6)[:, None]; q = tuple(x + n * .008); hit = 0
            for z in w:
                h = tree.ray_cast(q, tuple(z), reach)
                if h[0] is not None: hit += 1 - (h[3] / reach) * .7
            o[i] = hit / rays
        C = C.copy(); C[..., :3] *= (1 - amount * o[inv.ravel()]).reshape(-1, 3, 1); m.p[p] = [(P, N, C)]
def write(m, path):
    J = dict(asset=dict(version='2.0', generator='SoMa Drive trains.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[]); B = bytearray(); st = {}
    def acc(a, ct, ty, target, stride=None, **k):
        while len(B) % 4: B.append(0)
        v = dict(buffer=0, byteOffset=len(B), byteLength=a.nbytes, target=target)
        if stride: v['byteStride'] = stride
        B.extend(a.tobytes()); J['bufferViews'].append(v); J['accessors'].append(dict(bufferView=len(J['bufferViews']) - 1, componentType=ct, count=a.size if ty == 'SCALAR' else len(a), type=ty, **k)); return len(J['accessors']) - 1
    for part in m.p:
        P, N, C = soup(m, part); g = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1).reshape(-1, 3); p, n = g(P), g(N); c = np.round(np.clip(C, 0, 1).reshape(-1, 4) * 255).astype(int); n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        _, fi, inv = np.unique(np.concatenate([np.round(p * 2000), np.round(n * 24), np.round(c / 3)], 1).astype(np.int64), axis=0, return_index=True, return_inverse=True); I = inv.reshape(-1, 3); I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])].reshape(-1)
        pp = p[fi].astype('<f4'); nb = np.zeros((len(fi), 4), 'i1'); nb[:, :3] = np.round(n[fi] * 127); big = len(fi) > 65535
        pa = acc(pp, 5126, 'VEC3', 34962, min=[float(x) for x in pp.min(0)], max=[float(x) for x in pp.max(0)]); na = acc(nb, 5120, 'VEC3', 34962, 4, normalized=True); ca = acc(c[fi].astype('u1'), 5121, 'VEC4', 34962, normalized=True); ia = acc(I.astype('<u4' if big else '<u2'), 5125 if big else 5123, 'SCALAR', 34963)
        i = len(J['nodes']); J['materials'].append(dict(name=part)); J['meshes'].append(dict(name=part, primitives=[dict(attributes=dict(POSITION=pa, NORMAL=na, COLOR_0=ca), indices=ia, material=i)])); J['nodes'].append(dict(mesh=i, name=part)); J['scenes'][0]['nodes'].append(i); st[part] = len(I) // 3
    while len(B) % 4: B.append(0)
    J['buffers'] = [dict(byteLength=len(B))]; j = json.dumps(J, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<4sIIII', b'glTF', 2, 28 + len(j) + len(B), len(j), 0x4E4F534A) + j + struct.pack('<II', len(B), 0x004E4942) + B)
    print(os.path.basename(path), st, sum(st.values()), 'tris', os.path.getsize(path) // 1024, 'KB', flush=True)

# ---------------------------------------------------------------- light rail section
FL, W, END = .88, 1.325, .46                  # floor height, half width, where the body starts beside the joint
DOORS = [(2.35, 3.75), (7.00, 8.40)]; TRUCK = 7.70
WIN = [(.78, 2.02), (4.06, 5.32), (5.44, 6.70)]; WH = (1.70, 2.68)
s01 = lambda t: min(1., max(0., t))
def hw(f, h): return W - .055 * s01((h - 1.6) / 1.4) ** 2 - .035 * s01((.8 - h) / .44) ** 2 - .15 * s01((f - 9.4) / 1.5) ** 2
CURVE, FOOT = .62, .17                         # how far the front falls back towards its corners; the skirt ends this high above the rail
F0 = lambda h: np.interp(h, [FOOT, .36, .7, 1.1, 1.5, 1.62, 2.80, 3.02, 3.16, 3.27, 3.34], [10.86, 10.98, 11.10, 11.15, 11.12, 11.09, 10.80, 10.70, 10.52, 10.22, 9.80]) + .045 * math.sin(math.pi * s01((h - 1.55) / 1.15))     # the windscreen bulges a little: the sun then makes a spot on it, not a bar from top to bottom
def side(sg, off=0.): return lambda f, h: np.array([sg * (hw(f, h) - off), f, h])
def nose(b, h): f = F0(h) - CURVE * abs(b) ** 2.4; top = 1 - .55 * s01((h - 3.0) / .34) ** 2; return np.array([b * hw(f, min(h, 3.0)) * top, f, h])
def dust(c, f, h):
    """Road dust low on the body, thinning out by the floor line."""
    k = s01((1.05 - h) / .7) ** 1.4 * (.42 + .1 * math.sin(f * 2.3) + .06 * math.sin(f * 5.1)); d = lin('#6f675b'); return np.array([*(c[:3] * (1 - k) + d[:3] * k), c[3]])
def ring(m, part, fn, poly, off, col, flip=False):
    """The thickness of the wall round an opening."""
    P = list(poly.exterior.coords)[:-1]
    if not poly.exterior.is_ccw: P = P[::-1]
    A = [fn(0)(*p) for p in P]; B = [fn(off)(*p) for p in P]; n = len(P); Q = [[A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]] for i in range(n)]; m.quads(part, [q[::-1] for q in Q] if flip else Q, col, 50)
def seat(m, x, f, yaw, col, w=.43):
    """Moulded shell seat, hips at (x,f), facing yaw (0 = forward, 90 = toward +x)."""
    h = FL + .43; prof = [(.23, h - .05), (.24, h + .005), (.05, h - .015), (-.13, h + .005), (-.19, h + .07), (-.25, h + .44), (-.285, h + .46), (-.30, h + .42), (-.235, h - .02), (-.19, h - .07)]; c, s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw)); R = lambda a, b, z: (x + a * c + b * s, f - a * s + b * c, z)
    n = len(prof); L = [R(-w / 2, *p) for p in prof]; K = [R(w / 2, *p) for p in prof]; m.quads('inside', [[K[i], K[(i + 1) % n], L[(i + 1) % n], L[i]][::-1] for i in range(n)], col, 50)
    for q, r in ((L, 1), (K, -1)): T = cdt(Polygon(prof)); g = -w / 2 if r > 0 else w / 2; m.tris('inside', [[R(g, *p) for p in (t if r < 0 else t[::-1])] for t in T], dim(col, .8), 0)
def section():
    m = Mesh(); outl = lambda h0, h1, f0=END: Polygon([(f0, h0)] + [(F0(h) - CURVE, h) for h in np.linspace(h0, h1, 9)] + [(f0, h1)])
    dors = [sbox(a, FL - .03, b, 2.86) for a, b in DOORS]; cut = unary_union(dors + [sbox(6.2, 0, 9.2, .66), sbox(0, 0, 1.55, .66)])
    wins = [rr(a, b, *WH) for a, b in WIN] + [rr(8.74, 9.30, *WH, .08)]; cabw = Polygon([(9.62, 1.60), (10.44, 1.60), (10.30, 2.66), (9.62, 2.66)]).buffer(.05); glass = unary_union(wins + [cabw]); all_ = unary_union([outl(.36, 2.98), outl(FOOT, .60, 9.25)]); low = sbox(9.2, 0, 12, .60)
    band = unary_union([sbox(END, 1.62, 9.42, 2.76), Polygon([(9.42, 1.50), (12, 1.50), (12, 2.76), (9.42, 2.76)])]); red = unary_union([Polygon([(12, .3), (12, 1.50), (9.95, 1.50), (9.35, 1.18), (8.95, .95), (8.62, .3)]), sbox(END, 1.00, 9.2, 1.13)])
    us, vs = (9.4, 9.8, 10.15), (.36, .62, .9, 1.3, 1.62, 1.95, 2.2, 2.45, 2.76)
    for sg in (1, -1):
        S = side(sg); fl = sg > 0; k = lambda reg, c, w=dust: skin(m, 'shell', S, reg, c, us, vs, not fl, w); f_ = lambda off: side(sg, off)
        body = all_.difference(cut).difference(glass); k(body.intersection(band), RUB, None); k(body.difference(band).intersection(red).difference(low), RED); k(body.difference(band).difference(red).difference(low), SIL); k(body.intersection(low), DARK)
        for a, b in ((4.02, 4.045), (6.75, 6.775), (2.18, 2.2)): skin(m, 'shell', side(sg, -.002), sbox(a, .66, b, 1.0), dim(SIL, .35), (), vs, not fl)     # panel joints
        for w in wins + [cabw]: ring(m, 'shell', f_, w, .075, RUB, not fl); skin(m, 'glass', side(sg, .022), w, np.array([.045, .06, .06, .30 if w is not cabw else .55]), us, (), not fl)
        for a, b in DOORS:
            d = sbox(a, FL - .03, b, 2.86); ring(m, 'shell', f_, d, .085, dim(SIL, .55), not fl); skin(m, 'shell', side(sg, -.004), sbox(a - .05, 2.86, b + .05, 2.90).union(sbox(a - .05, FL - .03, a, 2.86)).union(sbox(b, FL - .03, b + .05, 2.86)), RUB, (), vs, not fl)
            cbox(m, 'shell', (sg * 1.29, (a + b) / 2, FL - .05), (.13, b - a, .05), YEL, skip='h'); cbox(m, 'shell', (sg * 1.333, b + .16, 1.42), (.014, .10, .17), dim(STEEL, .8))
        # roof edge: gutter then curve
        prof = [(hw(3, 2.98), 2.98), (1.235, 3.09), (1.12, 3.20), (.86, 3.285), (.45, 3.33), (0, 3.34)]; fs = [END, 9.2, 9.8]
        m.quads('shell', [[(sg * a, f0, p), (sg * a, f1, p), (sg * b, f1, q), (sg * b, f0, q)][::sg] for (a, p), (b, q) in zip(prof, prof[1:]) for f0, f1 in ((END, 9.8),)], np.array([dim(SIL, .92)] * 5), 60)
    # rounded front of the roof, down to the top of the nose, and the nose itself
    prof = [(-1.27, 2.98), (-1.235, 3.09), (-1.12, 3.20), (-.86, 3.285), (-.45, 3.33), (0, 3.34), (.45, 3.33), (.86, 3.285), (1.12, 3.20), (1.235, 3.09), (1.27, 2.98)]; R0 = np.array([(a, 9.8, h) for a, h in prof]); bs = np.interp([a for a, _ in prof], [-1.27, 1.27], [-1, 1]); R1 = np.array([nose(b, 2.98) for b in bs]); rows = [R0 * [1, 0, 0] + 0]
    rows = [np.stack([R0[:, 0] * (1 - t) + R1[:, 0] * t, R0[:, 1] * (1 - t) + R1[:, 1] * t, 2.98 + (R0[:, 2] - 2.98) * math.sqrt(1 - t * t)], 1) for t in (0, .45, .75, .93, 1)]; m.quads('shell', [[A[i], A[i + 1], B[i + 1], B[i]] for A, B in zip(rows, rows[1:]) for i in range(10)], dim(SIL, .92), 60)
    N = Polygon([(-1, FOOT), (1, FOOT), (1, 2.98), (-1, 2.98)]); scr = Polygon([(-.93, 1.62), (.93, 1.62), (.91, 2.62), (-.91, 2.62)]).buffer(.03); led = sbox(-.62, 2.72, .62, 2.98); gb, gh = (-.94, -.84, -.70, -.5, -.25, 0, .25, .5, .70, .84, .94), (.36, .62, .9, 1.3, 1.5, 1.72, 1.95, 2.2, 2.45, 2.72, 2.98); mask = Polygon([(-1, 1.50), (1, 1.50), (1, 3.4), (-1, 3.4)])
    lamps = [Polygon([(s * .56, 1.16), (s * .90, 1.22), (s * .90, 1.40), (s * .56, 1.32)]).buffer(0) for s in (1, -1)]; L = unary_union(lamps); wr = lambda c, b, h: dust(c, b * 1.3, h)
    skin(m, 'shell', nose, N.intersection(mask).difference(scr), RUB, gb, gh, True); skin(m, 'shell', nose, N.difference(mask).difference(L).difference(sbox(-1, .1, 1, .60)), RED, gb, gh, True, wr); skin(m, 'shell', nose, N.intersection(sbox(-1, .1, 1, .60)), DARK, gb, gh, True, wr); deep = lambda d: lambda b, h: nose(b, h) - np.array([0, d, 0])
    for q in lamps: skin(m, 'shell', deep(.045), q, lin('#0c0d0f'), gb, (), True); ring(m, 'shell', deep, q, .045, lin('#17191c'), True)      # the lamps sit in a hollow
    skin(m, 'glass', nose, scr, np.array([.03, .04, .045, .55]), gb, gh, True); off = lambda d: lambda b, h: nose(b, h) + np.array([0, d, 0])
    glow = lambda at, rad: lambda c, b, h: np.array([*(c[:3] * max(.16, 1 - .84 * (math.hypot((b - at[0]) * W, h - at[1]) / rad) ** 2)), c[3]])                                  # bright in the middle, dull at the rim
    for s in (1, -1):
        for x, h, rad, lit, rear in ((.655, 1.262, .052, '#fff6e4', '#ff1c12'), (.800, 1.300, .052, '#fff6e4', '#7a0c08')):
            for part, c in (('head', lit), ('tail', rear)):
                g = glow((s * x, h), rad); P = [(s * x + rad / W * math.cos(a), h + rad * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 13)[:-1]]; c0 = lin(c)
                m.tris(part, [[deep(.03)(s * x, h), deep(.03)(*P[i]), deep(.03)(*P[(i + 1) % 12])][::-1] for i in range(12)], np.array([[g(c0, s * x, h), g(c0, *P[i]), g(c0, *P[(i + 1) % 12])][::-1] for i in range(12)]), 0)
        skin(m, 'head', deep(.012), sbox(min(s * .60, s * .87), 1.352, max(s * .60, s * .87), 1.368), lin('#ffffff'), (), (), True)
        for x0, x1, a in ((.10, .52, 1),): tube(m, 'shell', [nose(s * .12, 1.60) + [0, .03, 0], nose(s * .50, 2.30) + [0, .035, 0]], .012, RUB, 4); skin(m, 'shell', off(.03), Polygon([(s * .47, 1.86), (s * .49, 1.86), (s * .53, 2.50), (s * .51, 2.50)][::s]), RUB, (), (), True)
        tube(m, 'shell', [(s * 1.20, 10.35, 2.62), (s * 1.42, 10.50, 2.60)], .014, RUB, 4); cbox(m, 'shell', (s * 1.46, 10.50, 2.44), (.13, .06, .30), RUB)           # camera or mirror arm
    cbox(m, 'shell', (0, 11.10, .40), (.34, .56, .17), dim(DARK, .8), .05)                                                                                           # the coupler, folded in under its cover
    for b in (-.30, .30): skin(m, 'shell', off(.003), sbox(b - .006, .24, b + .006, .60), lin('#0a0b0c'), (), (.36,), True)                                         # joints of the hatch round it
    m.quads('shell', [[(1.22, 9.30, .05), (-1.22, 9.30, .05), (-1.22, 9.30, .62), (1.22, 9.30, .62)], [(1.22, 9.30, .30), (-1.22, 9.30, .30), (-.80, 10.60, .30), (.80, 10.60, .30)]], lin('#08090a'), 0)   # guard before the wheels and a floor: no daylight under the front
    # end wall at the joint, underside gear, roof equipment behind side fairings
    way = sbox(-.80, FL, .80, 2.92); E = Polygon([(-1.32, .66), (1.32, .66), *[(a, h) for a, h in prof[::-1]]]); E = Polygon([(-1.32, .66), (1.32, .66), (1.27, 2.98), (1.12, 3.20), (.45, 3.33), (-.45, 3.33), (-1.12, 3.20), (-1.27, 2.98)]); skin(m, 'shell', lambda a, h: np.array([a, END, h]), E.difference(way), RUB)
    for f, l, h in ((2.0, .8, .40), (3.0, 1.1, .44), (4.6, 1.6, .38), (5.7, .6, .46)): cbox(m, 'shell', (0, f, .82 - h / 2), (2.1, l, h), dim(DARK, .8), skip='H')
    cbox(m, 'shell', (0, 5.2, .80), (2.5, 9.4, .10), dim(DARK, .6), skip='H')
    for f, l, w in ((8.0, 2.5, 1.7), (3.1, 2.3, 1.7)):
        cbox(m, 'shell', (0, f, 3.41), (w, l, .19), dim(SIL2, .9), skip='h'); [cbox(m, 'shell', (x, f + g, 3.512), (.55, .55, .012), DARK, skip='h') for x in (-.42, .42) for g in (-.5, .5)]
    for s in (1, -1): m.quads('shell', [[(s * 1.13, .7, 3.18), (s * 1.13, 9.5, 3.18), (s * 1.05, 9.35, 3.45), (s * 1.05, .85, 3.45)][::s], [(s * 1.05, .85, 3.45), (s * 1.05, 9.35, 3.45), (s * 1.02, 9.35, 3.20), (s * 1.02, .85, 3.20)][::s]], dim(SIL, .88), 0)
    # ---- inside
    I = 'inside'; ow = unary_union(dors + wins)
    for sg in (1, -1):
        S = side(sg, .078); wall = sbox(END, FL, 9.5, 2.74).difference(ow); skin(m, I, S, wall.intersection(sbox(0, 0, 12, 1.30)), PANEL2, (), (1.3,), sg > 0); skin(m, I, S, wall.intersection(sbox(0, 1.30, 12, 3)), PANEL, (), (2.1,), sg > 0)
        cv = [(1.205, 2.74), (1.10, 2.90), (.86, 2.965), (0, 2.985)]; m.quads(I, [[(sg * a, f0, p), (sg * b, f0, q), (sg * b, f1, q), (sg * a, f1, p)][::sg] for (a, p), (b, q) in zip(cv, cv[1:]) for f0, f1 in ((END, 5.0), (5.0, 9.5))], CEIL, 60)
        for part in ('head', 'tail'): m.quads(part, [[(sg * .80, .7, 2.955), (sg * .66, .7, 2.958), (sg * .66, 9.3, 2.958), (sg * .80, 9.3, 2.955)][::sg]], lin('#fff3dc'), 0)
        for a, b in DOORS:   # stanchions, draught screens, header box with lamp
            cbox(m, I, (sg * 1.19, (a + b) / 2, 2.80), (.14, b - a + .1, .13), PANEL2, skip='H'); cbox(m, I, (sg * 1.118, (a + b) / 2, 2.80), (.006, .16, .05), RED)
            for f in (a - .10, b + .10): tube(m, I, [(sg * .80, f, FL), (sg * .80, f, 2.96)], .017, INOX, 6); cbox(m, I, (sg * 1.02, f, FL + .16), (.38, .02, .04), INOX); cbox(m, I, (sg * 1.02, f, FL + 1.02), (.38, .02, .03), INOX); m.quads('glass', [[(sg * .82, f, FL + .18), (sg * 1.22, f, FL + .18), (sg * 1.22, f, FL + 1.0), (sg * .82, f, FL + 1.0)]], np.array([.35, .42, .42, .30]), 0)
        rail = [(sg * .56, .75, 2.70), (sg * .56, 9.2, 2.70)]; tube(m, I, rail, .016, INOX, 6); [tube(m, I, [(sg * .56, f, 2.70), (sg * .56, f, 2.97)], .010, INOX, 4) for f in (.95, 3.05, 5.0, 7.7, 9.0)]
        for f in np.concatenate([np.arange(1.2, 2.3, .5), np.arange(4.2, 6.8, .52)]):    # hanging straps
            x = sg * .56; cbox(m, I, (x, f, 2.60), (.012, .032, .20), DARK); G = [(x, f - .075, 2.50), (x, f + .075, 2.50), (x, f + .055, 2.40), (x, f - .055, 2.40)]; [tube(m, I, [G[i], G[(i + 1) % 4]], .009, RED, 3) for i in range(4)]
    rg = np.random.default_rng(5); fs = np.linspace(END, 9.5, 13)
    for a, b in zip(fs, fs[1:]): m.quads(I, [[(-1.25, a, FL), (1.25, a, FL), (1.25, b, FL), (-1.25, b, FL)]], dim(FLOOR, rg.uniform(.93, 1.05)), 0)
    for a, b in DOORS: [m.quads(I, [[(x0, a, FL + .003), (x1, a, FL + .003), (x1, b, FL + .003), (x0, b, FL + .003)]], YEL, 0) for x0, x1 in ((1.13, 1.25), (-1.25, -1.13))]; m.quads(I, [[(-1.12, a, FL + .002), (1.12, a, FL + .002), (1.12, b, FL + .002), (-1.12, b, FL + .002)]], FLOOR2, 0)
    a = np.linspace(-np.pi / 2, np.pi / 2, 11); m.tris(I, [[(0, .47, FL + .001), (.86 * math.sin(t1), .47 - .60 * math.cos(t1), FL + .001), (.86 * math.sin(t0), .47 - .60 * math.cos(t0), FL + .001)] for t0, t1 in zip(a, a[1:])], dim(FLOOR2, 1.2), 0)       # turntable
    for w in polys(sbox(-1.25, FL, 1.25, 2.98).difference(way)): skin(m, I, lambda a, h: np.array([a, END + .012, h]), w, PANEL2, flip=True)
    for f in (4.62, 5.42, 6.22, 1.30):
        for x in (.965, .53): seat(m, x, f, 0, BLUE)
        cbox(m, I, (.76, f, FL + .20), (.50, .10, .40), DARK, skip='hH'); tube(m, I, [(.345, f - .28, FL + .62), (.33, f - .30, FL + .95), (.50, f - .31, FL + .97)], .014, INOX, 5); tube(m, I, [(.335, f - .30, FL + .9), (.335, f - .30, 2.96)], .015, INOX, 6)
    for f in (4.32, 4.80, 5.28, 5.76, 6.24, 1.15, 1.63): seat(m, -.95, f, 90, SEATR)
    for a, b in ((4.08, 6.48), (.91, 1.87)): cbox(m, I, (-1.02, (a + b) / 2, FL + .19), (.30, b - a, .38), DARK, skip='xh')
    for f in (4.06, 5.04, 6.52): tube(m, I, [(-.72, f, FL + .43), (-.70, f, FL + 1.0), (-.70, f, 2.96)], .015, INOX, 6)
    seat(m, .97, 8.98, -90, BLUE); seat(m, -.97, 8.98, 90, SEATR)
    P = sbox(-1.25, FL, 1.25, 2.98); dr = sbox(-.40, FL + .02, .40, 2.72); pane = rr(-.28, .28, 1.75, 2.5, .05); back = lambda a, h: np.array([a, 9.5, h]); skin(m, I, back, P.difference(dr), PANEL2); skin(m, I, back, dr.difference(pane), dim(PANEL2, .82)); skin(m, I, back, pane, lin('#15191c')); cbox(m, I, (.33, 9.48, 1.75), (.03, .04, .14), INOX)
    cbox(m, I, (0, 10.35, 1.42), (1.9, .55, .30), DARK); m.quads(I, [[(-.95, 10.08, 1.57), (.95, 10.08, 1.57), (.80, 10.62, 1.72), (-.80, 10.62, 1.72)]], lin('#33383c'), 0); m.quads(I, [[(-.30, 10.28, 1.64), (.30, 10.28, 1.64), (.30, 10.50, 1.80), (-.30, 10.50, 1.80)]], lin('#2d6f8f'), 0); cbox(m, I, (0, 9.62, 1.62), (.46, .10, .66), DARK); cbox(m, I, (0, 9.85, 1.32), (.46, .46, .10), DARK)
    m.quads(I, [[(-1.2, 9.5, FL), (1.2, 9.5, FL), (.95, 10.35, FL), (-.95, 10.35, FL)]], DARK, 0); m.quads(I, [[(-1.2, 10.7, 2.80), (1.2, 10.7, 2.80), (1.2, 9.5, 2.80), (-1.2, 9.5, 2.80)]], DARK, 0)
    m.quads(I, [[(1.2, 9.52, FL), (-1.2, 9.52, FL), (-1.2, 9.52, 2.9), (1.2, 9.52, 2.9)]], DARK, 0)
    bake(m, ['shell'], .62, .7, 18); bake(m, ['inside'], .55, .55, 18, False); return m
def moving():
    m = Mesh()
    # one door leaf: hinge line at y=0 going +f for .70 m, outer face toward +x at x=0; origin at the threshold
    w, h0, h1 = .695, -.015, 1.965; prof = lambda off: lambda f, h: np.array([-off - .055 * s01((h + FL - 1.6) / 1.4) ** 2, f, h]); pane = rr(.10, w - .08, .55, 1.80, .06); full = sbox(0, h0, w, h1)
    skin(m, 'leaf', prof(0), full.difference(pane).difference(sbox(0, 0, .02, 3)), RED, (), (.7, 1.3), False, lambda c, f, h: dust(c, f, h + FL)); skin(m, 'leaf', prof(-.001), sbox(0, h0, .022, h1), RUB, (), (.7, 1.3)); skin(m, 'leaf', prof(.045), full.difference(pane), PANEL2, (), (.7, 1.3), True); ring(m, 'leaf', prof, pane, .045, RUB); ring(m, 'leaf', prof, full, .045, RUB, True)
    tube(m, 'leaf', [(-.085, .06, .85), (-.085, .06, 1.30)], .012, INOX, 5); skin(m, 'leafglass', prof(.02), pane, np.array([.045, .06, .06, .30]), (), (1.3,))
    # truck
    for f in (-.95, .95):
        for s in (1, -1):
            pr = [(-.065, .30), (-.06, .352), (.045, .345), (.05, .375 - .0), (.07, .375), (.07, .30), (.035, .26), (.02, .0)]; pr = [(-.07, .0), (-.045, .24), (-.07, .30), (-.066, .353), (.05, .357), (.052, .378), (.075, .378), (.075, .30), (.03, .24), (.03, 0)]
            P = [(-x, r) for x, r in pr][::-1] if s > 0 else pr; lathe(m, 'truck', P, 11, [IRON, IRON, RUST, STEEL, STEEL, STEEL, IRON, IRON, IRON], (s * .7525, f, .355))
        tube(m, 'truck', [(-.75, f, .355), (.75, f, .355)], .075, IRON, 7); [lathe(m, 'truck', [(-.03, .0), (-.03, .23), (.03, .23), (.03, 0)], 8, DISC, (x, f, .355)) for x in (.38, -.38)]
    for s in (1, -1):
        cbox(m, 'truck', (s * .98, 0, .50), (.14, 2.3, .16), IRON); [cbox(m, 'truck', (s * .98, f, .36), (.20, .30, .26), dim(IRON, .85)) for f in (-.95, .95)]; tube(m, 'truck', [(s * .98, 0, .50), (s * .98, 0, .80)], .17, RUB, 8); cbox(m, 'truck', (s * .90, 0, .125), (.09, .9, .07), RUST)
    cbox(m, 'truck', (0, 0, .50), (1.9, .50, .20), IRON); bake(m, ['truck'], .6, .5, 14)
    # one fold of the gangway, open in the middle
    O = [(-1.21, .92), (1.21, .92), (1.21, 2.96), (1.05, 3.16), (-1.05, 3.16), (-1.21, 2.96)]; K = [(-.84, FL), (.84, FL), (.84, 2.9), (.74, 2.96), (-.74, 2.96), (-.84, 2.9)]; n = 6; d = .072; c, c2 = lin('#2a2c2f'), lin('#5d6163')
    for i in range(n):
        j = (i + 1) % n; a, b = O[i], O[j]; k = lambda p, f, q=1: ((p[0] * q), f, 2.0 + (p[1] - 2.0) * q); m.quads('fold', [[k(a, -d, .955), k(b, -d, .955), k(b, 0), k(a, 0)][::-1], [k(a, 0), k(b, 0), k(b, d, .955), k(a, d, .955)][::-1]], c, 0); a, b = K[i], K[j]
        if i: m.quads('fold', [[k(a, -d, 1.05), k(b, -d, 1.05), k(b, 0), k(a, 0)], [k(a, 0), k(b, 0), k(b, d, 1.05), k(a, d, 1.05)]], c2, 0)
    # a bar one metre long toward +f, one metre across: scaled into the pantograph's arms, head and base
    lathe_n = 6; a = np.linspace(0, 2 * np.pi, lathe_n + 1); g = lambda f, t: (.5 * math.cos(t), f, .5 * math.sin(t)); m.quads('bar', [[g(0, a[i]), g(0, a[i + 1]), g(1, a[i + 1]), g(1, a[i])][::-1] for i in range(lathe_n)], lin('#4a4f54'), 80); m.tris('bar', [[g(1, a[0]), g(1, a[i]), g(1, a[i + 1])][::-1] for i in range(1, 5)] + [[g(0, a[0]), g(0, a[i]), g(0, a[i + 1])] for i in range(1, 5)], lin('#4a4f54'), 0)
    return m
def far():
    """The same section from a distance: under 700 triangles, windows glowing a little."""
    m = Mesh(); p = 'lo'; hs = [.42, .95, 1.14, 1.62, 2.76, 2.98]; wc = [lin('#4b4a42'), lin('#5a574b'), lin('#3f4040')]
    for sg in (1, -1):
        S = side(sg); T = side(sg, -.012); q = lambda fn, a, b, c, d, col: m.quads(p, [[fn(a, c), fn(b, c), fn(b, d), fn(a, d)][::sg]], col, 0)
        for (c, d), col in zip(zip(hs, hs[1:]), (dust(SIL, 3, .6), SIL, SIL, RUB, SIL)):
            q(S, END, 9.0, c, d, col); q(S, 9.0, 9.9, c, d, RUB if col is RUB else RED if c < 1.6 else SIL); q(S, 9.9, F0(c) - CURVE, c, d, RUB if c > 1.6 else RED)
        q(S, 9.25, F0(.36) - CURVE, FOOT, .60, DARK); q(T, END, 9.1, 1.00, 1.13, RED)
        for i, (a, b) in enumerate(WIN + [(8.74, 9.3)]): q(T, a, b, *WH, wc[i % 3])
        for a, b in DOORS: [q(T, a, b, c, d, RED) for c, d in ((.86, 1.14), (1.14, 1.62), (1.62, 2.76), (2.76, 2.86))]; [q(side(sg, -.024), u, u + .52, c, d, wc[1]) for u in (a + .10, a + .78) for c, d in ((1.43, 1.62), (1.62, 2.68))]
        prof = [(1.27, 2.98), (1.12, 3.20), (.45, 3.33), (0, 3.34)]; m.quads(p, [[(sg * a, END, k), (sg * a, 10.0, k), (sg * b, 10.0, l), (sg * b, END, l)][::sg] for (a, k), (b, l) in zip(prof, prof[1:])], dim(SIL, .9), 60)
        for f in (6.75, 8.65, .95): lathe(m, p, [(-.05, 0), (-.05, .355), (.05, .355), (.05, 0)], 8, IRON, (sg * .75, f, .355))
    bs = np.linspace(-1, 1, 9); hh = [FOOT, .60, 1.12, 1.50, 2.72, 2.98, 3.16]
    for (c, d), col in zip(zip(hh, hh[1:]), (DARK, dust(RED, 1, .7), RED, RUB, RUB, SIL)): m.quads(p, [[nose(a, c), nose(b, c), nose(b, d), nose(a, d)][::-1] for a, b in zip(bs, bs[1:])], col, 50)
    m.quads(p, [[nose(a, 3.16), nose(b, 3.16), (b * 1.0, 10.0, 3.33), (a * 1.0, 10.0, 3.33)][::-1] for a, b in zip(bs, bs[1:])], SIL, 0)
    cbox(m, p, (0, 5.4, .62), (2.2, 9.6, .36), dim(DARK, .6), skip='H'); [cbox(m, p, (0, f, 3.42), (1.9, l, .2), dim(SIL2, .85), skip='h') for f, l in ((8.0, 2.5), (3.1, 2.3))]; cbox(m, p, (0, 0, 2.0), (2.3, .95, 2.2), RUB, skip='h'); return m

# ---------------------------------------------------------------- two-level commuter car
def emu(cab):
    """One car, centred on f=0, 26 m over couplers; the cab car's cab is at +f."""
    m = Mesh(); p = 'cab' if cab else 'mid'; L = 12.75; HW = 1.5; T = 4.62; WHT, REDC, GRY, GL, GL2 = lin('#e9ebec'), lin('#c01f2e'), lin('#5c6166'), lin('#1b2126'), lin('#4c4a40'); f1 = 9.6 if cab else L
    S = lambda sg, o=0: lambda f, h: np.array([sg * (HW + o - .10 * s01((h - 3.6) / .6) ** 2), f, h])
    for sg in (1, -1):
        def q(a, b, c, d, col, o=0): fn = S(sg, o); m.quads(p, [[fn(a, c), fn(b, c), fn(b, d), fn(a, d)][::sg]], col, 0)
        for c, d, col in ((.32, .62, dim(GRY, .8)), (.62, 1.05, dust(WHT, 3, .75)), (1.05, 3.6, WHT), (3.6, 3.95, WHT)): q(-L, f1, c, d, col)
        q(-L, f1, 2.28, 2.62, REDC, .006); q(-L, f1, .62, .72, REDC, .006)
        for i in range(6): a = -5.55 + i * 1.88; q(a, a + 1.62, 1.22, 2.02, GL if i % 3 else GL2, .012); q(a, a + 1.62, 2.86, 3.62, GL2 if i % 3 == 1 else GL, .012)
        for a in ((-8.6, 6.9) if cab else (-8.6, 7.2)):
            q(a - .06, a + 1.46, .60, 2.78, RUB, .010); q(a, a + .69, .62, 2.72, REDC, .02); q(a + .71, a + 1.4, .62, 2.72, REDC, .02); [q(a + g, a + g + .45, 1.35, 2.5, GL, .03) for g in (.12, .83)]
        for a, b in ((-11.6, -10.3), (-10.1, -9.0)) + (() if cab else ((9.1, 10.3), (10.5, 11.7))): q(a, b, 1.95, 2.85, GL, .012)
        pr = [(1.46, 3.95), (1.32, 4.28), (.95, 4.52), (0, T)]; m.quads(p, [[(sg * a, -L, k), (sg * a, f1, k), (sg * b, f1, l), (sg * b, -L, l)][::sg] for (a, k), (b, l) in zip(pr, pr[1:])], dim(WHT, .8), 60)
        for f in ((-9.9, 9.0) if cab else (-9.9, 9.9)):
            for g in (-1.25, 1.25): lathe(m, p, [(-.06, 0), (-.06, .46), (.06, .46), (.06, 0)], 10, IRON, (sg * .75, f + g, .46))
            cbox(m, p, (sg * 1.05, f, .55), (.18, 3.2, .24), IRON)
    prof = lambda s: [(s * 1.5, .32), (s * 1.5, 3.6), (s * 1.46, 3.95), (s * 1.32, 4.28), (s * .95, 4.52)]; E = Polygon(prof(1) + [(0, T)] + prof(-1)[::-1]); skin(m, p, lambda a, h: np.array([a, -L, h]), E, GRY); cbox(m, p, (0, -L - .13, 2.0), (1.6, .3, 2.6), RUB)
    if not cab: skin(m, p, lambda a, h: np.array([a, L, h]), E, GRY, flip=True); cbox(m, p, (0, L + .13, 2.0), (1.6, .3, 2.6), RUB)
    else:   # raked, rounded nose with a deep dark windscreen
        FF = lambda h: np.interp(h, [.32, .8, 1.5, 1.9, 3.5, 4.1, 4.5, T], [12.35, 12.62, 12.72, 12.62, 11.55, 10.9, 10.1, 9.6]); X = lambda h: np.interp(h, [.32, 3.6, 3.95, 4.28, 4.52, T], [1.5, 1.5, 1.46, 1.32, .95, .5]); N = lambda b, h: np.array([b * X(h) * (1 - .10 * s01((h - .3) / 9)), FF(h) - (.95 if h < 3.6 else .95 * s01((T - h) / 1.0)) * abs(b) ** 3, h])
        hs = [.32, .72, 1.25, 1.72, 2.3, 2.9, 3.5, 3.95, 4.28, 4.52, T]; bs = np.linspace(-1, 1, 9)
        for c, d in zip(hs, hs[1:]):
            for i, (a, b) in enumerate(zip(bs, bs[1:])): mid = 1 <= i <= 6; col = GRY if d <= .72 else GL if mid and 1.72 <= c < 3.5 else RUB if 1.72 <= c < 3.95 else REDC if c < 1.72 else WHT; m.quads(p, [[N(a, c), N(b, c), N(b, d), N(a, d)][::-1]], col, 0)
            for sg in (1, -1): m.quads(p, [[(sg * X(c), f1, c), N(sg, c), N(sg, d), (sg * X(d), f1, d)][::sg]], GRY if d <= .72 else REDC if c < 2.9 else WHT, 0)
        for sg in (1, -1): m.quads(p, [[N(sg * .55, 1.36) + [0, .03, 0], N(sg * .82, 1.36) + [0, .03, 0], N(sg * .82, 1.52) + [0, .03, 0], N(sg * .55, 1.52) + [0, .03, 0]][::-sg]], lin('#fff4dc'), 0)
        cbox(m, p, (0, 12.75, .75), (.36, .5, .3), DARK)
    cbox(m, p, (0, 0, .52), (2.7, 15.4, .42), dim(DARK, .7), skip='H'); [cbox(m, p, (0, f, T + .10), (2.0, 3.2, .30), dim(SIL2, .8), skip='h') for f in (-9.6, 7.4)]
    if not cab: # pantograph up to the 25 kV wire
        for s in (1, -1): tube(m, p, [(s * .5, -5.2, T + .1), (s * .35, -3.9, T + .62), (s * .25, -5.3, T + 1.12)], .035, DARK, 4)
        tube(m, p, [(-.9, -5.3, T + 1.08), (-.6, -5.3, T + 1.15), (.6, -5.3, T + 1.15), (.9, -5.3, T + 1.08)], .035, DARK, 4)
    return m
if __name__ == '__main__':
    A = section(); A.merge(moving()); A.merge(far()); write(A, f'{OUT}/train_lrv.glb'); B = emu(True); B.merge(emu(False)); bake(B, ['cab', 'mid'], .45, .6, 10); write(B, f'{OUT}/train_emu.glb')
