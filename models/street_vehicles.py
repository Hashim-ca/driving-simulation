"""Trucks, coach, city bus, two-wheelers and their riders for SoMa Drive. Original generic designs, no maker's face, name or livery.
Usage: python3 street_vehicles.py [name ...]     writes <name>.glb, <name>_mid.glb and <name>_lo.glb into cars/ (CARS_OUT picks another folder)
Same kit, frame and colour rules as cars.py: x right, f forward, h up; wheels on h = 0; vertex alpha 1 = paint the game may tint."""
import sys, os, math, inspect, numpy as np
import cars as K
from cars import Mesh, Body, lin, dim, rot, shift, MIRX, PAINT, GLASS, GASKET, BLACK, TRIM, SILVER, DARKRIM, LAMP, DRL, BUCKET, LENS, RED, AMBER, PLATE, CHROME, rnd, circle
g, mt = 'gloss', 'matte'; Q = 2                                   # Q: 2 near, 1 middle, 0 far
WHITE, GREY, ALU, STEEL = lin('#eef0ef'), lin('#8b9095'), lin('#c3c7ca'), lin('#5b6065'); PANE = lin('#2b3740', 5 / 255); INK, RUB = lin('#1d2023', 3 / 255), lin('#1b1b1c')
hi = lambda: Q == 2
def cb(m, c, s, col, b=.012, part=g, xf=None): K.cbox(m, part, c, s, col, b if Q == 2 or (Q and b > .035) else 0, xf)
def tb(m, pts, r, col, n=8, part=mt, caps=True, ell=1.):
    R = list(np.broadcast_to(np.asarray(r, float), (len(pts),)))
    if Q == 0 and len(pts) > 2: i = len(pts) // 2 if len(pts) == 3 and n < 10 else None; k = [0, i, -1] if i else [0, -1]; pts, R = [pts[j] for j in k], [R[j] for j in k]
    K.tube(m, part, pts, R, col, {2: n, 1: max(4, n // 2), 0: 3}[Q], caps and Q == 2, 70, ell)
def bl(m, c, s, col, e=1., nu=12, nv=8, part=mt, **k): K.blob(m, part, c, s, col, e, {2: nu, 1: max(5, nu // 2), 0: 5}[Q], {2: nv, 1: max(3, nv // 2), 0: 3}[Q], **k)
def lt(m, prof, n, col, xf=None, part=mt, smooth=35): K.lathe(m, part, prof, {2: n, 1: max(8, n // 2), 0: 7}[Q], col, xf, smooth)
def ex(m, poly, x0, x1, col, part=g, smooth=30):
    """Push a closed (f,h) outline along x: walls and both ends face outward whatever way the outline is listed."""
    P = np.array(poly, float); a = (P[:, 0] * np.roll(P[:, 1], -1) - P[:, 1] * np.roll(P[:, 0], -1)).sum(); P = P if a > 0 else P[::-1]; N = np.roll(P, -1, 0); T = []
    m.quads(part, [[(x0, *q), (x1, *q), (x1, *p), (x0, *p)] for p, q in zip(P, N)], col, smooth); v, _, F, *_ = K.delaunay_2d_cdt([tuple(p) for p in P], [], [tuple(range(len(P)))], 1, 1e-6); v = np.array([tuple(q) for q in v])
    for f in F: q = v[list(f)]; q = q if (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) > (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]) else q[::-1]; T += [[(x1, *z) for z in q], [(x0, *z) for z in q[::-1]]]
    m.tris(part, T, col, 0)
def pane(m, part, q, col): m.quads(part, [q], col, 0)

# ---------------------------------------------------------------- big bodies
class Shell:
    """A Body with rectangles painted on its front, rear and sides by height."""
    def __init__(s, knots, W, rock, belt, axles, r, tum=.01, curv=.004, coarse=3.2, arch=.07):
        prof = [(n, (f, h), (f - df, h - dh), cut, rho, .4, bul) for n, f, h, df, dh, cut, rho, bul in knots]; ff, fr = knots[0][1], knots[-1][1]
        s.b = Body(prof, W=W, rock=[(ff, rock), (fr, rock)], belt=[(ff, belt), (fr, belt)], sec=[(0, .03), (.10, .002, 1), (.5, 0), (1, 0)], axles=axles, r=r, lod=1 if Q else 0, ledge=0, tum=tum, curv=curv, flare=0, arch=arch, coarse=coarse * (2.0 if Q == 2 else 5))
        s.m = s.b.m; s.W = s.b.Wr; s.H = lambda h: s.b.uh(h, 'fl', 'rm', 1); s.T = lambda h: s.b.uh(h, 'tb', 're', 1)
    def side(s, f0, f1, h0, h1, col, r=0., where=0, lo=False, part=g, depth=0.):
        if Q == 2 or lo: s.b.S([(f0, h0), (f0, h1), (f1, h1), (f1, h0)], part, col, r, lo=True, where=where, **({'depth': depth} if depth and Q == 2 else {}))
    def poly(s, P, col, r=0., where=0, lo=False, part=g, depth=0.):
        if Q == 2 or lo: s.b.S(P, part, col, r, lo=True, where=where, **({'depth': depth} if depth and Q == 2 else {}))
    def gap(s, P, where=0, w=.012, col=K.GAP, mid=False):
        if Q == 2 or mid and Q: s.b.Sgap(P, w if Q == 2 else w * 1.5, col, mt, where)       # mid: also in the middle model, a little wider there
    def end(s, h0, h1, v0, v1, col, r=0., rear=False, lo=False, mir=False, part=g, v2=None, v3=None, depth=0.):
        if not (Q == 2 or lo): return
        X = s.T if rear else s.H; a, z = X(h0), X(h1); s.b.P([(a, v0), (a, v1), (z, v3 if v3 is not None else v1), (z, v2 if v2 is not None else v0)], part, col, r, lo=True, mir=mir, **({'depth': depth} if depth and Q == 2 else {}))
    def dot(s, h, v, R, col, rear=False, n=10, depth=0., part=g):
        if Q == 2: s.b.P(circle((0, 0), 1, n) * [R, R / s.W] + [(s.T if rear else s.H)(h), v], part, col, 0, mir=True, **({'depth': depth} if depth else {}))
    def done(s, xin=.8, col=PAINT): return s.b.build(g, col, vcols=(.33, .66) if Q == 2 else (.6,), xin=xin)
def axle(m, f, x, r, w, dual=False, rim=lin('#c9ccd0'), style=3):
    q = 1 if Q == 2 else 0; W = K.wheel(r, w, q, style, rim, mt, .60)
    if Q == 2 and style == 3: W = Mesh(); lt(W, [(-w / 2, r * .7), (-w / 2, r * .93), (-w * .4, r), (w * .4, r), (w / 2, r * .93), (w / 2, r * .64), (w / 2 - .02, r * .61), (w / 2 - .03, r * .56), (w / 2 - .11, r * .44), (w / 2 - .10, r * .24), (w / 2 - .03, r * .20), (w / 2 - .02, 0)], 15, [K.TYRE] * 5 + [rim, rim, rim, dim(rim, .6), DARKRIM, rim], None, mt, 60)
    if Q == 1: W = Mesh(); lt(W, [(-w / 2, r * .8), (-w / 2, r), (w / 2, r), (w / 2, r * .62), (w / 2 - .06, r * .5), (w / 2 - .05, 0)], 22, [K.TYRE, K.TYRE, K.TYRE, rim, dim(rim, .55)], None, mt, 30)
    for s in (1, -1): m.merge(W, (lambda P, s=s: P * np.array([s, 1, 1.]) + np.array([s * x, f, r])), s < 0)
    if dual and Q == 2:
        for s in (1, -1): lt(m, [(-w / 2, 0), (-w / 2, r), (w / 2, r), (w / 2, 0)], 11, K.TYRE, shift((s * (x - w - .04), f, r)))
def tail(m, f, h, x, s=(.10, .03, .20)):                      # rear lamp cluster on a flat back
    for sg in (1, -1):
        cb(m, (sg * x, f, h), s, TRIM, .008); z = h - s[2] / 2
        for i, c in enumerate((LAMP, AMBER, RED)): cb(m, (sg * x, f - s[1] * .5, z + s[2] * (i * .32 + .18)), (s[0] * .78, .008, s[2] * .27), c, 0) if Q else None
        if Q == 0: cb(m, (sg * x, f - .02, h), (s[0], .01, s[2]), RED, 0)
def mirrors(m, x, f, h, H=.42, col=BLACK, out=.20):
    for s in (1, -1):
        if Q: tb(m, [(s * (x - .02), f - .06, h + H * .5), (s * (x + out * .6), f + .10, h + H * .55), (s * (x + out), f + .13, h + H * .3)], .014, col, 5, mt, False)
        cb(m, (s * (x + out), f + .12, h), (.20, .09, H), col, .03, mt)
        if hi(): pane(m, g, [(s * (x + out) - .08, f + .0735, h - H * .43), (s * (x + out) + .08, f + .0735, h - H * .43), (s * (x + out) + .08, f + .0735, h + H * .43), (s * (x + out) - .08, f + .0735, h + H * .43)], lin('#8093a1'))
def lampset(S, h, v, w=.16, dh=.13, two=True):               # plain rectangular headlamp unit with a light bar of our own
    S.end(h - dh, h + dh, v - w, v + w, BUCKET, .03, mir=True, lo=True); S.end(h + dh * .45, h + dh * .75, v - w * .85, v + w * .85, DRL, 0, mir=True, lo=True)
    for i in ((-.45, .45) if two else (0,)): S.dot(h - dh * .28, v + w * i, dh * .40, LENS)
    S.end(h - dh * 1.45, h - dh * 1.12, v - w * .9, v + w * .9, AMBER, 0, mir=True)
def wipers(m, S, h0, h1):
    if hi(): [K.wiper(m, S.b, S.H(h0), v0, S.H(h1), v1, 1, .018) for v0, v1 in ((.66, .08), (-.06, -.64))]

# ---------------------------------------------------------------- refuse lorry and food truck: glass one sees into, a cab with its furniture, lamps with depth
SMOKED, STAIN, CREAM, SEATG, DASHG, YELLOW = lin('#12171c', 5 / 255), lin('#9da3a7'), lin('#efe9da'), lin('#3b3d41'), lin('#232528'), lin('#d99a1c')
def eye(): return 'glass' if Q == 2 else g                     # near by a pane is glass, farther off it is drawn on (wear.js: wrPane)
def twheel(r, w, rim, deep=False):
    """A lorry's wheel, outside facing +x: tyre with shoulders, a steel disc with hand holes and nuts. deep: the outer one of a pair at the back, whose disc lies far in."""
    m = Mesh(); h = w / 2; n = {2: 22, 1: 13, 0: 8}[Q]; dk = dim(rim, .55)
    if Q == 0: lt(m, [(-h, r * .9), (-h * .8, r), (h * .8, r), (h, r * .6), (h - .04, r * .45), (h - .04, 0)], 0, [K.TYRE, K.TYRE, K.TYRE, dim(rim, .8), dk]); return m
    if Q == 1: K.lathe(m, mt, [(-h, r * .8), (-h + .02, r), (h - .03, r), (h, r * .82), (h - .012, r * .61), (h - (.12 if deep else .05), r * .52), (h - (.12 if deep else .03), r * .22), (h - .01, 0)], n, [K.TYRE] * 4 + [rim, dim(rim, .8), dk], None, 40); return m
    K.lathe(m, mt, [(-h + .012, r * .62), (-h, r * .80), (-h + .014, r * .95), (-h + .045, r), (h - .045, r), (h - .014, r * .955), (h, r * .82), (h - .012, r * .625)], n, K.TYRE, None, 45)
    face = [(h - .012, r * .625), (h - .003, r * .607), (h - .018, r * .588)] + ([(h - .150, r * .545), (h - .165, r * .40), (h - .150, r * .24), (h - .055, r * .215), (h - .035, r * .13), (h - .035, 0)] if deep else [(h - .062, r * .560), (h - .058, r * .45), (h - .026, r * .35), (h - .026, r * .215), (h + .010, r * .195), (h + .022, r * .10), (h + .022, 0)])
    K.lathe(m, mt, face, n, ([rim, rim, dim(rim, .5), dim(rim, .8), dim(rim, .9), dim(rim, .45), dim(rim, .7), dim(rim, .6)] + [dim(rim, .6)] * 4)[:len(face) - 1], None, 38)
    a0, a1 = (h - .152, h - .160) if deep else (h - .058, h - .050); T = []
    for i in range(8):                                          # hand holes: dark, and never quite round
        t = i * math.pi / 4 + .2; q = [(((a0 + a1) / 2 + .004), (r * .475 + r * .052 * math.cos(v)) * math.sin(t + .15 * math.sin(v)), (r * .475 + r * .052 * math.cos(v)) * math.cos(t + .15 * math.sin(v))) for v in np.linspace(0, 2 * np.pi, 8, endpoint=False)]; T += [[q[0], q[j], q[j + 1]] for j in range(1, 7)]
    T = np.array(T); nn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])[:, 0]; T[nn < 0] = T[nn < 0][:, ::-1]; m.tris(mt, T, lin('#060607'), 0)
    x = h - .150 if deep else h - .026
    for i in range(10): t = i * math.pi / 5; K.lathe(m, mt, [(x, .015), (x + .024, .013), (x + .024, 0)], 5, dim(rim, .5), shift((0, r * .285 * math.sin(t), r * .285 * math.cos(t))), 30)
    K.lathe(m, mt, [(-h + .03, 0), (-h + .02, r * .64)], 9, dim(BLACK, .5), None, 0); return m
def taxle(m, f, x, r, w, rim, pair=False):
    W = twheel(r, w, rim, pair)
    for s in (1, -1):
        m.merge(W, (lambda P, s=s: P * np.array([s, 1, 1.]) + np.array([s * x, f, r])), s < 0)
        if pair and Q: K.lathe(m, mt, [(-w / 2, r * .5), (-w / 2, r * .96), (-w / 2 + .03, r), (w / 2 - .03, r), (w / 2, r * .96), (w / 2, r * .6)], {2: 16, 1: 9}[Q], K.TYRE, shift((s * (x - w - .035), f, r)), 40)
def lamps3(S, h, v, w, dh):
    """Headlamp unit: a deep dark box, two round lights that lie at different depths, a light bar over them, an amber corner."""
    S.end(h - dh, h + dh, v - w, v + w, BUCKET, .03, mir=True, lo=True, depth=.035)
    if hi():
        for i, R in ((-.47, .62), (.40, .54)): S.dot(h - dh * .20, v + w * i, dh * R, lin('#878d92'), n=12, depth=.030); S.dot(h - dh * .20, v + w * i, dh * R * .84, lin('#3d444b'), n=12, depth=.055); S.dot(h - dh * .20, v + w * i, dh * R * .36, lin('#c3ccd4'), n=8, depth=.040)
        S.end(h - dh * .82, h - dh * .1, v + w * .76, v + w * .95, AMBER, .008, mir=True, depth=.018)
    S.end(h + dh * .60, h + dh * .80, v - w * .90, v + w * .90, DRL, 0, mir=True, lo=True, part='lamps', depth=.016)
def tmirrors(m, x, f, h, H=.52, out=.21, small=True):
    """Mirrors on two arms: a tall flat one, under it a small round-backed one."""
    for s in (1, -1):
        c = s * (x + out)
        if Q: [tb(m, [(s * (x - .03), f - .08, h + e), (s * (x + out * .55), f + .08, h + e * .92), (c, f + .10, h + e * .8)], .011, BLACK, 5, mt, False) for e in ((H * .62, -H * .66) if hi() else (H * .6,))]
        cb(m, (c, f + .10, h), (.215, .10, H), lin('#17181a'), .035 if hi() else 0, mt)
        if Q: pane(m, g, [(c - .088, f + .0485, h - H * .44), (c + .088, f + .0485, h - H * .44), (c + .088, f + .0485, h + H * .44), (c - .088, f + .0485, h + H * .44)], lin('#7f919e'))
        if small and (hi() or small == 'mid' and Q): cb(m, (c, f + .10, h - H * .5 - .115), (.20, .09, .17), lin('#17181a'), .03, mt); pane(m, g, [(c - .08, f + .0535, h - H * .5 - .185), (c + .08, f + .0535, h - H * .5 - .185), (c + .08, f + .0535, h - H * .5 - .045), (c - .08, f + .0535, h - H * .5 - .045)], lin('#8899a5'))
def cab_room(m, S, W, f0, f1, lo, foot, sx, sf, sh, trim=lin('#6d7073'), well=None):
    """What is seen through the panes of a cab: lining, floor, door cards, dash with its dials and wheel, two seats, the wall behind them. f0 ahead, f1 behind; foot: lower edge of the windows.
    well: a doorway on the right that stands open (from, to, how far in its step reaches): no floor and no door card there, one seat, and the lining is the caller's."""
    if Q < 2: return
    b = S.b; well or K.av_liner(m, b, b.u('cw', .04), b.uh(foot + .10, 'tb', 'rb', 1) if S.back else b.u('rm', .4), foot - .02, dim(trim, .75))
    if well: cb(m, ((well[2] - W) / 2, (f0 + f1) / 2, lo), (W + well[2], f0 - f1, .04), DASHG, 0, mt); [cb(m, ((well[2] + W) / 2, (a + z) / 2, lo), (W - well[2], a - z, .04), DASHG, 0, mt) for a, z in ((f0, well[0]), (well[1], f1))]
    else: cb(m, (0, (f0 + f1) / 2, lo), (W * 2, f0 - f1, .04), DASHG, 0, mt)
    out(m, mt, [[(W, f1, lo), (W, f1, S.top), (-W, f1, S.top), (-W, f1, lo)]], dim(trim, .55), 0, lambda c: np.array([0, 1, 0]))
    for s in (1, -1):
        for f0_, f1_ in ((f0, well[0]), (well[1], f1)) if well and s > 0 else ((f0, f1),): m.quads(mt, [[(s * W, f0_, lo), (s * W, f0_, foot), (s * W, f1_, foot), (s * W, f1_, lo)][::-s], [(s * W, f0_, foot), (s * (W + .06), f0_, foot), (s * (W + .06), f1_, foot), (s * W, f1_, foot)][::-s]], dim(trim, .7), 0)
    d = f0 - .30; cb(m, (0, d, foot - .20), (W * 2 - .04, .50, .36), DASHG, .07, mt); cb(m, (-sx, d - .20, foot + .01), (.52, .22, .13), DASHG, .045, mt); cb(m, (-sx, d - .305, foot - .005), (.40, .012, .085), lin('#1c2c37'), .004, g); cb(m, (.06, d - .255, foot - .16), (.30, .02, .16), lin('#16232c'), .006, g)
    K.torus(m, mt, (0, 0, 0), .225, .016, lin('#151617'), 18, 5, xf=lambda P: rot('x', -52)(P) + np.array([-sx, sf + .58, sh + .30])); tb(m, [(-sx, sf + .58, sh + .30), (-sx, sf + .80, sh + .02)], .03, DASHG, 6); tb(m, [(-sx - .20, sf + .58, sh + .30), (-sx + .20, sf + .58, sh + .30)], .012, lin('#151617'), 4)
    for x in (-sx,) if well else (-sx, sx):
        back = rot('x', 10, (x, sf - .22, sh)); cb(m, (x, sf, sh - .07), (.50, .50, .15), SEATG, .05, mt); K.cbox(m, mt, (x, sf - .25, sh + .30), (.48, .13, .66), SEATG, .05, back); K.cbox(m, mt, (x, sf - .25, sh + .72), (.27, .10, .18), SEATG, .04, back); cb(m, (x, sf, sh - .30), (.34, .36, .32), DASHG, .02, mt)
    [cb(m, (s * sx, f0 - .22, S.top - .20), (.44, .05, .17), dim(trim, 1.1), .02, mt) for s in (1, -1)]; cb(m, (sx * .9, d - .06, foot + .005), (.24, .20, .035), lin('#c9c7bd'), .004, mt)     # sun blinds; a round's papers on the dash
def boxloft(m, secs, col, n=4, part=g, bul=.012):
    """A long body from sections (f, half width, foot, top, radius of the upper edge): sides that swell a little, soft upper edges, closed ends."""
    n = n if Q == 2 else 2 if Q else 1; R = []
    for f, w, h0, h1, r in secs:
        a = np.linspace(0, math.pi / 2, n + 1); half = [(w - .012, h0), (w + bul, h0 + (h1 - r - h0) * .5)] + [(w - r + r * math.cos(t), h1 - r + r * math.sin(t)) for t in a] + [((w - r) * .5, h1 + .012)] * (Q > 0); R.append(np.array([(x, f, h) for x, h in half] + [(-x, f, h) for x, h in half[::-1]]))
    k = len(R[0]); out(m, part, [[A[i], A[(i + 1) % k], B[(i + 1) % k], B[i]] for A, B in zip(R, R[1:]) for i in range(k)], col, 40, lambda c: np.array([c[0], 0, c[2] - 2.1]))
    for E, s in ((R[0], 1), (R[-1], -1)): out(m, part, [[E[0], E[i], E[i + 1], E[i + 1]] for i in range(1, k - 1)], col, 0, lambda c, s=s: np.array([0, s, 0]))
def out(m, part, Q4, col, smooth, way):
    """Four-cornered faces, each turned so that it looks the way way(its middle) points."""
    r = []
    for q in Q4:
        q = [np.array(p, float) for p in q]; n = np.cross(q[1] - q[0], q[2] - q[0]); n = n if np.linalg.norm(n) > 1e-9 else np.cross(q[2] - q[0], q[3] - q[0]); r.append(q if n @ np.asarray(way(sum(q) / 4), float) > 0 else q[::-1])
    m.quads(part, r, col, smooth)
def chevrons(m, y, h0, h1, X, n, cs):
    """Slanted warning stripes on a flat back."""
    w = 2 * X / n; H = (h1 - h0) * .8
    for i in range(-1, n + 1):
        x = -X + i * w; q = [(max(-X, min(X, v)), y, z) for v, z in ((x, h0), (x + w, h0), (x + w + H, h1), (x + H, h1))]
        if q[1][0] - q[0][0] > .001 or q[2][0] - q[3][0] > .001: pane(m, g, q, cs[i % 2])
def fenders(m, f, x, r, w, col=lin('#1a1b1d'), a0=8, a1=172, flap=True):
    """A plain arc of plastic over a wheel, and a flap behind it."""
    if not Q: return
    a = np.radians(np.linspace(a0, a1, {2: 11, 1: 6}[Q])); R = r + .07; P = [(f + R * math.cos(t), r + R * math.sin(t)) for t in a]
    for s in (1, -1):
        o = [[(s * (x + w / 2), *p), (s * (x + w / 2), *q), (s * (x - w / 2), *q), (s * (x - w / 2), *p)] for p, q in zip(P, P[1:])]; up = lambda c: np.array([0, c[1] - f, c[2] - r]); out(m, mt, o, col, 60, up); out(m, mt, o, dim(col, .6), 60, lambda c: -up(c))
        out(m, mt, [[(s * (x + w / 2), *p), (s * (x + w / 2), *q), (s * (x + w / 2), q[0], q[1] - .035), (s * (x + w / 2), p[0], p[1] - .035)] for p, q in zip(P, P[1:])], col, 0, lambda c, s=s: np.array([s, 0, 0]))
        if flap: cb(m, (s * x, f - R - .02, r * .85), (w, .012, r * 1.0), lin('#151516'), 0, mt)
# ---------------------------------------------------------------- parcel van and box truck
SHEET = lin('#dfe1de')                                          # white paint of a van body: .74, no brighter (docs: house paint .60 to .75)
def lining(m, S, f1, foot, col):
    """Inside of a cab above the foot of its windows as far back as f1: roof, pillars, headers. As av_liner, but each side has its own openings."""
    b = S.b; st = b.stations(.02, .5); E = b.tab(st)[:, 2:]; E = E[(E[:, 1] > foot + .03) & (E[:, 0] > f1)]; al = lambda c: np.ones(len(c), bool); no = lambda R: [K.Reg(q.poly, None, q.col) for q in R if q.part in ('glass', None)]
    dom = np.array(K.Polygon(np.concatenate([[[E[0, 0] + .03, foot]], E, [[f1, E[-1, 1]], [f1, foot]]])).buffer(-.008).exterior.coords)[:-1]
    for sd in (1, -1): k = Mesh(); K.patch(k, b.side, [K.Reg(dom, g, col)] + no([r for w, r in b.sregs if w in (0, sd)]), [], [], seg=.4, bseg=.05, keep_=al); m.merge(k, None if sd > 0 else MIRX, sd < 0)
    a, z = b.u('cw', .04), b.uh(f1, 'rf', 'rr', 2) if not S.back else b.uh(foot + .10, 'tb', 'rb', 1); c = np.concatenate([[a], st[(st > a + .02) & (st < z - .02)], [z]]); W = b.Wr
    K.patch(m, b.strip, [K.Reg(np.concatenate([np.stack([c, np.full(len(c), W)], 1), np.stack([c[::-1], np.full(len(c), -W)], 1)]), g, col)] + no(b.pregs), [], [(q, v * W) for q in c[1:-1] for v in (-.6, 0, .6)], seg=.4, bseg=.05, keep_=al)
def disc(m, c, sgn, prof, cols, n=(16, 9, 6), part=mt, smooth=35):
    """A round thing on the front (sgn 1) or the back (-1): profile of (how far out, radius)."""
    lathe_ = K.lathe; c = np.array(c, float); lathe_(m, part, prof, n[2 - Q], cols, (lambda P: np.stack([-P[:, 1], P[:, 0], P[:, 2]], 1) + c) if sgn > 0 else (lambda P: np.stack([P[:, 1], -P[:, 0], P[:, 2]], 1) + c), smooth)
def headlamp(m, c, R, day=False):
    """Round lamp in a bright ring: a bowl that is deep and dark at its edge, glass with a pale middle. day: the light that burns by day sits in it."""
    rim, a, d, e = lin('#a4a9ad'), lin('#8f969b'), lin('#596168'), lin('#c3ccd4')
    if hi(): disc(m, c, 1, [(-.012, R * 1.17), (.016, R * 1.13), (.020, R), (-.004, R * .93), (-.030, R * .62), (-.034, R * .34), (-.018, R * .26), (-.012, 0)], [rim, rim, d, a, d, a, e], (18, 0, 0))
    else: disc(m, c, 1, [(-.012, R * 1.17), (.018, R * 1.08), (-.012, R * .90), (-.026, R * .55), (-.012, 0)] if Q else [(-.012, R * 1.17), (.014, R * 1.08), (0, 0)], [rim, d, a, d] if Q else dim(a, .75), (0, 11, 6))
    if day: disc(m, np.array(c) + [0, -.010 if hi() else .004, 0], 1, [(0, R * (.36 if hi() else .46)), (.008, 0)], DRL, (10, 6, 5), 'lamps')
def bar(m, c, d, h0, h1, col, part=g):
    """An upright post with points along it, so that it bends with the sheet beside it when something runs into it."""
    x, f = c; a, e = d[0] / 2, d[1] / 2; ring = [(x - a, f - e), (x + a, f - e), (x + a, f + e), (x - a, f + e)]; H = (h0, 1.26, 1.45, 1.80, 2.35, 2.95, h1) if hi() else (h0, h1)
    out(m, part, [[(*p, u), (*q, u), (*q, v), (*p, v)] for u, v in zip(H, H[1:]) for p, q in zip(ring, ring[1:] + ring[:1])], col, 0, lambda c_: np.array([c_[0] - x, c_[1] - f, 0]))
def rivets(m, L, X, r=.008, col=None):
    """Heads of rivets: four-sided, hardly raised. L: (f, h) on the side at X."""
    if not hi(): return
    s = np.sign(X); T = []
    for f, h in L: q = [(X, f - r, h - r), (X, f + r, h - r), (X, f + r, h + r), (X, f - r, h + r)]; t = (X + s * .004, f, h); T += [[q[i], q[(i + 1) % 4], t][::int(s)] for i in range(4)]
    m.tris(mt, T, SHEET if col is None else col, 80)
def flat(m, fn, outline, regs, lines=(), part=g, col=SHEET, seg=2.):
    """A flat wall with things painted into its own surface: nothing lies on top of anything, so nothing can flicker."""
    K.patch(m, fn, [K.Reg(outline, part, col)] + [K.Reg(P, p, c, **k) for P, p, c, k in regs], lines, [], seg=seg)
box4 = lambda a, b_, c, d: [(a, c), (b_, c), (b_, d), (a, d)]

def stepvan():
    """Walk-in parcel van of our own: a short blunt nose, a tall two-piece screen under a deep brow, round lamps one above the other, a cab one walks through.
    The door on the kerb side stands open, as they do on a round: step, floor, engine cover, seat, the bulkhead with its own door. Flat riveted sides, a roll-up back with two small panes.
    Sizes: length 7.0, width 2.11 without mirrors, height 2.95 as before (they are the car of the simulation, src/sim.js). Wheelbase 4.52 m = 178 in, a usual one of walk-in van chassis;
    tyres 225/70 R 19.5: 19.5 x 25.4 + 2 x .7 x 225 = 810 mm across, from the size itself; doorway .74 x 1.96 m, floor .92 m: ASSUMED. Wheelbase from memory, to be checked against
    californiahvip.org/wp-content/uploads/2026/05/AL-MY26-W56-Standard-178-Spec-Sheet-260522.pdf (title: 'Standard 178')."""
    k = [('fb', 3.38, .42, .18, 0, 0, .3, 0), ('fl', 3.47, .53, .18, 0, .05, .3, 0), ('fn', 3.455, 1.20, .16, .02, .08, .28, .010), ('hm', 3.30, 1.385, .10, .05, .12, .2, 0), ('cw', 3.10, 1.46, .07, .05, .08, .12, 0), ('wt', 2.90, 2.47, .08, .06, .10, .14, .018), ('rf', 2.76, 2.80, .14, .09, .14, .14, 0), ('rm', 2.38, 2.925, .1, .10, .2, .10, 0),
         ('rr', -3.36, 2.94, 0, .10, .10, .10, 0), ('tb', -3.47, 2.84, .05, .05, .06, .08, 0), ('rb', -3.49, .60, .05, 0, .04, .08, 0), ('re', -3.45, .44, .05, 0, 0, .08, 0)]
    R = .405; S = Shell(k, [(3.5, .945), (3.0, 1.015), (2.5, 1.047), (1.8, 1.055), (-3.5, 1.055)], .44, 1.42, (2.62, -1.90), R, coarse=1.5 if hi() else 3.2); S.back, S.top = False, 2.66; b = S.b; G, blk, rub, dk = eye(), lin('#131416'), lin('#b4b8ba'), lin('#24272a'); lp = 'lamps'
    # nose: two flat panes with a post between, lamps in an upright black panel, a mouth of slats, a steel bumper
    S.end(1.525, 2.475, -.935, .935, GASKET, .09, lo=True); [S.end(1.57, 2.43, *sorted((s * .016, s * .895)), SMOKED, .055, lo=True, part=G) for s in (1, -1)]
    b.P([(0, -1), (0, 1), (S.H(.73), 1), (S.H(.73), -1)], mt, TRIM, 0, lo=True); S.side(3.6, 3.10, .30, .73, TRIM, 0, lo=True, part=mt); S.end(.80, 1.25, .60, .90, lin('#101113'), .05, mir=True, lo=True, part=mt, depth=.022); Q and S.end(.812, .830, .64, .86, AMBER, 0, mir=True, lo=True, depth=.012)
    S.end(.84, 1.16, -.46, .46, lin('#0b0c0d'), .04, lo=True, part=mt, depth=.05); hi() and [S.end(h, h + .026, -.445, .445, lin('#74797d'), .006, depth=.018) for h in np.arange(.868, 1.14, .058)]
    if hi(): S.gap([(3.27, 1.40), (3.33, 1.10), (3.32, .76)], w=.006); [S.end(h, h + .012, -.50, .50, dim(PAINT, .25), .004) for h in (1.262, 1.290)]
    Q and b.Pgap([(b.u('hm', .02), -.90), (b.u('hm', .02), .90)], .008 if hi() else .012); Q == 1 and [S.end(h, h + .036, -.445, .445, lin('#74797d'), 0, lo=True) for h in (.885, .965, 1.045, 1.105)]
    # sides: a sidelight behind the post, then the door: shut on the road side, open at the kerb
    S.poly([(2.90, 1.50), (2.755, 2.37), (2.19, 2.37), (2.19, 1.50)], GASKET, .06, lo=Q > 0); S.poly([(2.85, 1.55), (2.715, 2.32), (2.24, 2.32), (2.24, 1.55)], SMOKED, .045, lo=True, part=G)
    fa, fb, h0, h1 = 2.10, 1.34, .50, 2.46
    S.side(2.04, 1.42, 1.50, 2.30, GASKET, .07, where=-1, lo=Q > 0); S.side(1.99, 1.47, 1.55, 2.25, SMOKED, .055, where=-1, lo=True, part=G); S.gap([(fa, h0), (fa, h1), (fb, h1), (fb, h0)], -1, .008, mid=True); S.side(2.05, 1.97, 1.10, 1.34, blk, .02, where=-1, lo=Q > 0, depth=.022); S.side(2.022, 1.998, 1.13, 1.31, rub, .006, where=-1, depth=.004)
    hole = [(fa, h0), (fa, h1), (fb, h1), (fb, h0)]; cave = lin('#26282b')
    if Q: b.S(hole, None, None, 0, lo=True, where=1)
    else: S.poly(hole, cave, 0, where=1, lo=True, part=mt); S.side(fa, fb, h0, .56, lin('#3b3e41'), 0, where=1, lo=True, part=mt); S.side(1.80, 1.45, 1.20, 1.95, SEATG, 0, where=1, lo=True, part=mt); S.side(1.99, 1.50, 1.60, 2.25, lin('#5d676e'), 0, where=1, lo=True)
    # our stripes, joints of the sheets
    S.poly([(1.20, 1.36), (1.20, 1.58), (-3.7, 2.30), (-3.7, 1.95)], lin('#bb842f'), 0, lo=True); S.poly([(1.20, 1.65), (1.20, 1.71), (-3.7, 2.48), (-3.7, 2.38)], lin('#e4e1d6'), 0, lo=True); seams = (1.20, .05, -1.10, -2.25)
    [S.gap([(f, .47), (f, 2.86)], w=.006, col=dim(PAINT, .20 if hi() else .34), mid=True) for f in seams]
    if hi():
        S.gap([(1.20, .99), (-3.42, .99)], w=.005, col=dim(PAINT, .25)); [S.side(1.19, -3.40, h, h + d, PAINT) for h, d in ((1.055, .03), (1.17, .05), (.70, .03), (2.60, .05))]; S.gap([(-2.66, .56), (-2.66, .90), (-3.20, .90), (-3.20, .56), (-2.68, .56)], -1, .006); [S.side(1.20 - i * .055 - .10, 1.20 - i * .055 - .135, 1.10, 1.17, blk, .006, where=-1, depth=.012) for i in range(6)]
    if Q: [b.S(q, g, lin('#24282c'), where=wh) for q, wh in K.both_sides('1173', .74, .785, .11, n=2 if hi() else 0)]
    # the back: a door that rolls up, two small panes in it, a sill
    S.end(.80, 2.52, -.775, .775, GASKET, .02, rear=True, lo=True, depth=.03); S.end(.815, 2.505, -.76, .76, dim(rub, .92), .015, rear=True, lo=True, depth=.045); [S.end(1.98, 2.24, *sorted((s * .14, s * .52)), GASKET, .035, rear=True, lo=True, depth=.04) for s in (1, -1)]; [S.end(2.01, 2.21, *sorted((s * .165, s * .495)), SMOKED, .025, rear=True, lo=True, depth=.036) for s in (1, -1)]
    if Q: [S.end(h, h + (.009 if hi() else .014), -.76, .76, dim(STEEL, .55 if hi() else .9), 0, rear=True, lo=True, depth=.050) for h in (1.05, 1.29, 1.53, 1.77, 1.95, 2.28)]
    if hi(): S.end(.89, .95, -.12, .12, blk, .01, rear=True, depth=.03)
    S.end(.44, .60, -1, 1, TRIM, 0, rear=True, lo=True, part=mt); m = S.done(.78)
    # lamps
    for s in (1, -1):
        for h, r, d in ((1.120, .083, False), (.918, .083, True)): p = b.on(S.H(h), s * .75, 0); headlamp(m, p + [0, -.006, 0], r, d)
        p = b.on(S.H(1.02), s * .905, 0); cb(m, (s * .985, p[1] - .075, 1.075), (.05, .10, .22), AMBER, .015)
        cb(m, (s * .945, -3.505, 1.20), (.135, .05, .50), lin('#17181a'), .015, mt)
        for h, c, q in ((1.365, K.REDHI, lp), (1.225, AMBER, g), (1.095, LAMP, g)):
            if Q: disc(m, (s * .945, -3.530, h), -1, [(-.004, .058), (.010, .056), (.017, .034), (.019, 0)], c, (14, 8, 0), q)
            else: cb(m, (s * .945, -3.534, h), (.095, .010, .095), c, 0, q)
        cb(m, (s * .945, -3.532, 1.005), (.08, .008, .055), RED, 0)
    amb = [(b.on(b.uh(2.80, 'wt', 'rm', 3), v, 0), AMBER) for v in (-.88, -.13, 0, .13, .88)]
    if Q: [cb(m, p + [0, .004, 0], (.10, .05, .035), c, .010, mt) for p, c in amb]; [cb(m, (v, -3.485, 2.80), (.10, .03, .035), RED, .006, mt) for v in (-.92, -.13, 0, .13, .92)]
    # rails, gutter, rivets: they stand out, but where a poster may hang (src/ads.js: 1.24 to 2.66) nothing does
    for s in (1, -1):
        for h, d in ((.66, .050), (1.02, .042), (2.735, .040)): cb(m, (s * 1.058, -1.09, h), (.034, 4.62, d), rub if h < 2 else dim(rub, .9), .008 if hi() else 0)
        if Q: cb(m, (s * 1.050, 1.15, 2.525), (.045, 1.96, .040), dim(rub, .9), .008 if hi() else 0)          # the rail the door runs in
        rivets(m, [(f + e, h) for f in seams for e in (-.028, .028) for h in np.arange(1.10, 2.68, .13)], s * 1.0545, .007, dim(PAINT, .9)); rivets(m, [(f, h) for h in (.66, 1.02, 2.735) for f in np.arange(-3.32, 1.2, .23)], s * 1.0755, .008, dim(rub, .7))
    # cab: floor over the wheels, step at the kerb, dash, engine cover, one seat and one that folds, a bulkhead with a sliding door
    lo_, W = .92, .97; f1 = 1.24; gy = lin('#92959a'); step = .52; xw = .60; at = lambda f, h: b.at(f, h); into = lambda c: np.array([0, 1.9, 1.7]) - c
    if hi():
        S.top = 2.86; lining(m, S, f1, 1.46, dim(gy, .75)); cab_room(m, S, W, 2.98, f1, lo_, 1.49, .50, 1.78, 1.32, gy, (fa, fb, xw)); [K.wiper(m, b, S.H(1.555), a, S.H(1.66), c, 1, .018) for a, c in ((.74, .10), (-.08, -.72))]; S.top = 2.66; out(m, mt, [[(-1.045, f1, 1.4), (1.045, f1, 1.4), (1.045, f1, 2.84), (-1.045, f1, 2.84)]], dim(gy, .62), 0, lambda c: np.array([0, 1, 0]))
        cb(m, (.08, 2.42, 1.12), (.62, .86, .42), lin('#2c2f32'), .08, mt); cb(m, (.10, 2.20, 1.36), (.34, .28, .10), lin('#1d1f21'), .02, mt); cb(m, (.10, 2.20, 1.415), (.20, .15, .012), lin('#cfcabd'), .003, mt)      # engine cover, a tray, the list of the round
        cb(m, (.02, f1 + .015, 1.68), (.74, .03, 1.50), dim(gy, 1.1), .01, mt); cb(m, (-.29, f1 + .04, 1.62), (.03, .03, .22), rub, .006, mt); cb(m, (.02, f1 + .035, 2.10), (.34, .012, .34), lin('#101214'), .01, g)
        cb(m, (.80, f1 + .05, 1.52), (.34, .07, .42), SEATG, .03, mt); cb(m, (.80, f1 + .06, 2.02), (.32, .08, .34), SEATG, .03, mt); tb(m, [(.985, 1.42, 1.15), (.965, 1.42, 1.20), (.965, 1.42, 2.02), (.985, 1.42, 2.07)], .014, YELLOW, 6)
    else:
        if Q: # the same room in a few faces
            for q, c in (([(-W, 3.0, lo_), (-W, f1, lo_), (-W, f1, 2.7), (-W, 3.0, 2.7)], dim(gy, .6)), ([(W, f1, step), (W, f1, 2.7), (-W, f1, 2.7), (-W, f1, step)], dim(gy, .7)), ([(W, fa + .1, step), (W, fa + .1, 2.7), (-W, fa + .1, 2.7), (-W, fa + .1, step)], dim(DASHG, .9)), ([(W, fa + .1, 2.7), (W, f1, 2.7), (-W, f1, 2.7), (-W, fa + .1, 2.7)], dim(gy, .5)), ([(xw, fa + .1, lo_), (xw, f1, lo_), (-W, f1, lo_), (-W, fa + .1, lo_)], DASHG), ([(-W + .004, 1.99, 1.55), (-W + .004, 1.47, 1.55), (-W + .004, 1.47, 2.25), (-W + .004, 1.99, 2.25)], lin('#5d676e'))): out(m, mt, [q], c, 0, into)
            cb(m, (-.50, 1.78, 1.25), (.50, .50, .15), SEATG, 0, mt); cb(m, (-.50, 1.55, 1.62), (.48, .13, .66), SEATG, 0, mt); cb(m, (-.50, 1.55, 2.04), (.27, .10, .18), SEATG, 0, mt); cb(m, (.80, f1 + .05, 1.60), (.34, .08, .60), SEATG, 0, mt)
    if Q:
        out(m, mt, [[(at(fa, h_), fa, h_), (at(fa, z), fa, z), (at(fa, z) - .07, fa, z), (at(fa, h_) - .07, fa, h_)] for h_, z in ((h0, 1.42), (1.42, h1))] + [[(at(fb, h_), fb, h_), (at(fb, z), fb, z), (at(fb, z) - .07, fb, z), (at(fb, h_) - .07, fb, h_)] for h_, z in ((h0, 1.42), (1.42, h1))] + [[(at(fa, h1), fa, h1), (at(fb, h1), fb, h1), (at(fb, h1) - .07, fb, h1), (at(fa, h1) - .07, fa, h1)]], dim(PAINT, .55), 0, into)
        well = [([(at(fa, h0), fa, step), (at(fb, h0), fb, step), (xw, fb, step), (xw, fa, step)], lin('#2e3134')), ([(xw, fa, step), (xw, fb, step), (xw, fb, lo_), (xw, fa, lo_)], lin('#3d4144')), ([(xw, fb, step), (1.05, fb, step), (1.05, fb, lo_ + .55), (xw, fb, lo_ + .55)], dim(gy, .5)), ([(xw, fa, step), (1.05, fa, step), (1.05, fa, lo_ + .57), (xw, fa, lo_ + .57)], dim(gy, .45))]
        for q, c in well: out(m, mt, [q], c, 0, lambda c_: np.array([1.0, 1.72, 1.4]) - c_)
        cb(m, (xw + .012, 1.72, lo_ - .012), (.030, .72, .030), YELLOW, 0, mt); cb(m, (1.035, 1.72, step + .004), (.035, .72, .020), rub, 0, mt); hi() and [cb(m, (x, 1.72, step + .006), (.012, .66, .010), lin('#565b5f'), 0, mt) for x in (.70, .78, .86, .94)]
        tb(m, [(1.02, fa - .035, 1.02), (.985, fa - .055, 1.06), (.985, fa - .055, 1.80), (1.02, fa - .035, 1.84)], .013, YELLOW, 6)
    tmirrors(m, 1.035, 2.80, 1.90, .46, .20, 'mid'); Q == 1 and [K.wiper(m, b, S.H(1.555), a, S.H(1.66), c, 1, .018) for a, c in ((.74, .10), (-.08, -.72))]
    rm = lin('#c8cbcb'); taxle(m, 2.62, .90, R, .235, rm); taxle(m, -1.90, .90, R, .225, rm, True)
    # under the floor, behind the wheels, on the roof, at the tail
    for s in (1, -1): cb(m, (s * .40, 0, .52), (.09, 5.6, .20), lin('#17181a'), 0, mt); Q and cb(m, (s * .90, -1.90 - R - .11, .34), (.26, .014, .36), lin('#151516'), 0, mt)
    cb(m, (0, -3.57, .52), (1.96, .20, .085), lin('#2a2c2f'), .02, mt); Q and cb(m, (0, -3.57, .566), (1.86, .15, .012), lin('#54595d'), 0, mt); Q and [cb(m, (s * v, -3.674, .52), (.24, .008, .05), c, 0, mt) for s in (1, -1) for v, c in ((.82, RED), (.56, lin('#d6d4cb')))]
    cb(m, (0, -.9, 2.965), (.62, .62, .07), dim(SHEET, .9), .02); Q and cb(m, (0, 1.55, 2.955), (.50, .50, .05), dim(SHEET, .55), .012, mt)
    if Q: K.mplate(m, 3.475, .575, 1, 1, None); K.mplate(m, -3.515, .695, -1, 1, None)
    if hi(): cb(m, (0, -3.50, 2.62), (.09, .07, .07), blk, .015, mt); K.av_lens(m, (0, -3.535, 2.61), (0, -1, -.4), .018, 2, g); [cb(m, (0, f, 2.946), (1.30, .035, .010), dim(PAINT, .85), 0) for f in (.9, .05, -1.45, -2.25, -3.0)]
    return m
def boxtruck():
    """Delivery truck of our own: a cab that tilts, over the front axle, and behind a gap a square van body of riveted sheet between rails, a door that rolls up, a folded lift and a bar against running under.
    Sizes: length 7.85, box 2.30 wide over its rails, 3.36 high as before (src/sim.js). Cab 2.06 wide, 2.32 high, front axle 1.10 behind the bumper, wheelbase 4.47 m = 176 in: the class of 14,500 lb
    low cab trucks, FROM MEMORY, to be checked against isuzucv.com/pdfs/npr-hd_gas_specs.pdf; tyres 225/70 R 19.5: 810 mm across, from the size itself. Body 18 ft outside: ASSUMED. Bar against running
    under: not above 22 in (.56 m) from the ground, 49 CFR 393.86, from memory."""
    k = [('fb', 3.85, .42, .16, 0, 0, .28, 0), ('fl', 3.935, .54, .16, 0, .05, .28, 0), ('fn', 3.945, 1.16, .16, 0, .06, .28, .012), ('cw', 3.90, 1.30, .14, 0, .08, .24, 0), ('wt', 3.60, 2.09, .12, .04, .14, .20, .022), ('rf', 3.42, 2.25, .12, .07, .14, .17, 0), ('rm', 3.10, 2.325, .1, .09, .2, .12, 0),
         ('rr', 2.24, 2.31, 0, .09, .06, .12, 0), ('tb', 2.17, 2.19, .04, .04, .06, .1, 0), ('rb', 2.14, .78, .04, 0, .04, .1, 0), ('re', 2.16, .60, .04, 0, 0, .1, 0)]
    R = .405; S = Shell(k, [(3.95, .925), (3.55, 1.005), (2.1, 1.030)], .52, 1.27, (2.83,), R, tum=.055, curv=.02, coarse=.6 if hi() else 2.0); S.back, S.top = True, 2.17; b = S.b; G, blk = eye(), lin('#131416'); red, pale, dk = lin('#a8221e'), lin('#d6d4cb'), lin('#17181a'); lp = 'lamps'; BMP = lin('#b9bcbb')
    # front: one wide pane, a dark band under it with the wipers, a slot to breathe, lamps set in the bumper
    S.end(1.315, 2.115, -.935, .935, GASKET, .085, lo=True); S.end(1.355, 2.075, -.895, .895, SMOKED, .07, lo=True, part=G); S.end(1.215, 1.295, -.95, .95, blk, .015, lo=True)
    S.end(1.015, 1.085, -.60, .60, lin('#0b0c0d'), .02, lo=True, part=mt, depth=.035); Q and S.end(1.043, 1.055 if hi() else 1.062, -.59, .59, lin('#6b7075'), .004 if hi() else 0, lo=True, depth=.012); b.P([(0, -1), (0, 1), (S.H(.945), 1), (S.H(.945), -1)], g, BMP, 0, lo=True); S.side(4.0, 3.30, .3, .70, BMP, 0, lo=True)
    S.end(.52, .665, -.46, .46, lin('#0c0d0e'), .03, lo=True, part=mt, depth=.05); Q and [S.end(h, h + .014, -.45, .45, lin('#4a4f53'), .003 if hi() else 0, lo=True, depth=.02) for h in (.558, .612)]; S.gap([(3.90, .955), (3.30, .955)], w=.007, mid=True)
    S.end(.722, .905, .545, .925, BUCKET, .03, mir=True, lo=True, depth=.03); S.end(.880, .893, .565, .905, DRL, 0, mir=True, lo=True, part=lp, depth=.012); Q and S.end(.735, .85, .888, .915, AMBER, 0, mir=True, lo=True, depth=.012); hi() and S.dot(.60, .72, .045, lin('#7e868c'), n=12, depth=.02)
    # door: a pane with a small one before it, joints, a sunk handle, a step cut into the foot ahead of the wheel
    S.poly([(3.66, 1.30), (3.43, 2.045), (2.44, 2.075), (2.44, 1.30)], GASKET, .055, lo=Q > 0); S.poly([(3.30, 1.34), (3.30, 2.015), (2.48, 2.035), (2.48, 1.34)], SMOKED, .04, lo=True, part=G); S.poly([(3.595, 1.34), (3.395, 2.005), (3.335, 2.007), (3.335, 1.34)], SMOKED, .02, lo=True, part=G)
    S.gap([(2.36, 1.05), (2.36, 2.145), (3.44, 2.115), (3.60, 1.70), (3.70, 1.28), (3.70, .72), (3.32, .72)], w=.008, mid=True); S.side(2.60, 2.45, 1.12, 1.19, blk, .014, lo=Q > 0, depth=.018); S.side(2.585, 2.465, 1.160, 1.178, lin('#6b7075'), .005, depth=.004); S.side(3.64, 3.36, .555, .665, dk, .012, lo=True, part=mt, depth=.06)
    if hi():
        S.end(1.62, 2.02, -.42, .42, GASKET, .05, rear=True); S.end(1.65, 1.99, -.39, .39, SMOKED, .035, rear=True, part=G); S.gap([(2.30, .80), (2.30, 1.16)], w=.006)
    if Q: [b.S(q, g, lin('#24282c'), where=wh) for q, wh in K.both_sides('0862', 2.98, 1.150, .075, n=2 if hi() else 0)]
    m = S.done(.74)
    if hi():
        cab_room(m, S, .93, 3.70, 2.235, .93, 1.29, .48, 2.72, 1.20, lin('#85888b')); K.wiper(m, b, S.H(1.33), .74, S.H(1.41), .02, 1, .018); K.wiper(m, b, S.H(1.33), -.02, S.H(1.41), -.74, 1, .018)
        cb(m, (0, 2.62, 1.10), (.34, .50, .26), lin('#2c2f32'), .04, mt); cb(m, (0, 2.72, 1.245), (.20, .24, .03), lin('#cfcabd'), .004, mt)
    for s in (1, -1):
        for v, d in ((.655, False), (.800, True)): headlamp(m, b.on(S.H(.800), s * v, 0) + [0, -.020 if hi() else -.004, 0], .056, d and not Q)
        cb(m, (s * .985, 3.615, 1.10), (.045, .13, .075), AMBER, .012, mt)
        if Q: tb(m, [(s * 1.005, 3.665, 1.35), (s * 1.040, 3.655, 1.38), (s * 1.010, 3.475, 1.98), (s * .975, 3.485, 2.01)], .011, dk, 5, mt, False)
    tmirrors(m, 1.005, 3.62, 1.74, .46, .285, 'mid'); Q == 1 and [K.wiper(m, b, S.H(1.33), a, S.H(1.41), c, 1, .018) for a, c in ((.74, .02), (-.02, -.74))]; Q and [cb(m, b.on(b.uh(2.27, 'wt', 'rm', 3), v, 0) + [0, .0, .006], (.095, .05, .030), AMBER, .008, mt) for v in (-.80, -.14, 0, .14, .80)]
    rm = lin('#d2d4d2'); taxle(m, 2.83, .895, R, .235, rm); taxle(m, -1.64, .915, R, .225, rm, True); fenders(m, -1.64, .80, R, .50)
    # in the gap: a pipe that breathes high up, a hose, the frame that runs on
    if Q: cb(m, (-.72, 2.03, 1.52), (.20, .13, 1.10), dk, .03, mt); cb(m, (-.72, 2.02, 2.16), (.24, .16, .24), lin('#25282b'), .03, mt)
    if hi(): [tb(m, [(x, 2.16, 1.02), (x + .03, 2.06, .92), (x, 1.93, 1.0)], .012, c, 6) for x, c in ((.12, red), (.20, lin('#27496b')), (.28, dk))]
    # the box: walls with the seams, the strip of colour and the strip that shines at night drawn into their own sheet, a nose and a frame of aluminium
    f0, f1, h0, h1, w = 1.92, -3.70, 1.02, 3.36, 1.140; alu, gap_ = lin('#aeb3b5'), dim(SHEET, .42); posts = np.linspace(f1 + .10, f0 - .10, 10); stripe = [([(1.75, 1.16), (.25, 3.24), (-.85, 3.24), (.65, 1.16)], PAINT), ([(.50, 1.16), (-1.0, 3.24), (-1.28, 3.24), (.22, 1.16)], PAINT)]
    side = [(P, g, c, {}) for P, c in stripe] + [(box4(f - e, f + e, 1.14, 3.26), g, gap_ if hi() else dim(SHEET, .60), {}) for f in posts[1:-1] for e in (.0045 if hi() else .007,) if Q] + ([(box4(a, a + .30, 1.150, 1.196), mt, red if i % 2 else pale, {}) for i, a in enumerate(np.arange(f1 + .14, f0 - .4, .52))] if Q else [])
    for s in (1, -1):
        flat(k_ := Mesh(), lambda p: np.stack([np.full(len(p), w), p[:, 0], p[:, 1]], 1), box4(f1 + .05, f0 - .05, h0 + .06, h1 - .05), side, [np.array([(f1 + .05, h), (f0 - .05, h)]) for h in ((1.26, 1.45, 1.80, 2.35, 2.95, 3.16) if hi() else (1.30, 3.12) if Q else ())]); m.merge(k_, None if s > 0 else MIRX, s < 0)
        for h, d in ((h0 + .055, .15), (h1 - .065, .09)): cb(m, (s * (w - .005), (f0 + f1) / 2, h), (.040, f0 - f1 - .02, d), alu, .008 if hi() else 0)
        for f in (f0 - .035, f1 + .035): bar(m, (s * (w - .020), f), (.066, .075), h0 + .01, h1 - .01, alu)
        rivets(m, [(f + e, h) for f in posts[1:-1] for e in (-.030, .030) for h in np.arange(1.26, 3.22, .155)], s * (w + .0002), .007); rivets(m, [(f, h) for h in (h0 + .02, h1 - .045) for f in np.arange(f1 + .15, f0 - .1, .28)], s * (w + .0152), .008, dim(alu, .8))
        Q and [cb(m, (s * (w + .010), f, h0 + .055), (.022, .10, .045), c, .005 if hi() else 0, mt) for f, c in ((f0 - .22, AMBER), (-.9, AMBER), (f1 + .20, RED))]
    roof = [(-w + .01, h1 - .035), (-w * .5, h1 + .012), (0, h1 + .024), (w * .5, h1 + .012), (w - .01, h1 - .035)]; roof = roof if Q else roof[::2]; out(m, g, [[(a[0], f0 - .02, a[1]), (b_[0], f0 - .02, b_[1]), (b_[0], f1 + .02, b_[1]), (a[0], f1 + .02, a[1])] for a, b_ in zip(roof, roof[1:])], dim(SHEET, .92), 40, lambda c: np.array([0, 0, 1])); hi() and [cb(m, (0, f, h1 + .012), (2.0, .030, .010), dim(SHEET, .8), 0) for f in np.linspace(f1 + .6, f0 - .6, 6)]
    for f, y in ((f0 - .015, 1), (f1 + .03, -1)): out(m, g, [[(-w, f, h0), (w, f, h0), (w, f, h1 - .03), (-w, f, h1 - .03)]] + [[(a[0], f, a[1]), (b_[0], f, b_[1]), (b_[0], f, h1 - .035), (a[0], f, h1 - .035)] for a, b_ in zip(roof, roof[1:])], SHEET if y > 0 else dim(alu, .9), 0, lambda c, y=y: np.array([0, y, 0]))
    out(m, mt, [[(-w, f0, h0 + .01), (w, f0, h0 + .01), (w, f1, h0 + .01), (-w, f1, h0 + .01)]], dk, 0, lambda c: np.array([0, 0, -1])); hi() and [cb(m, (0, f, h0 - .03), (2.2, .05, .08), lin('#2b2e31'), 0, mt) for f in np.arange(f1 + .3, f0 - .1, .46)]
    Q and [cb(m, (v, f0 + .004, h1 - .10), (.11, .03, .04), AMBER, .008, mt) for v in (-1.0, -.16, 0, .16, 1.0)]
    # its back: posts and header of steel, between them the door of leaves on hinges, a latch, a strap
    for s in (1, -1): bar(m, (s * (w - .055), f1 + .005), (.13, .10), h0, h1, alu)
    cb(m, (0, f1 + .005, h1 - .075), (2.05, .10, .15), alu, .012 if hi() else 0); D = dim(SHEET, .95); X, zb, zt = 1.02, 1.09, 3.215; n = 7; hs = np.linspace(zb, zt, n + 1)
    regs = [(box4(-X, X, h - .006, h + .006), mt, lin('#34383b'), {}) for h in hs[1:-1]] if Q else []; regs += [(box4(-X, X, zb, zb + .035), mt, blk, {})] if Q else []
    if hi(): regs += [(box4(v - .035, v + .035, h - .035, h + .035), mt, lin('#8d9295'), {}) for h in hs[1:-1] for v in (-.92, -.31, .31, .92)] + [(box4(-.16, .16, zb + .05, zb + .17), mt, lin('#7f8588'), {})]
    if Q: regs += [(box4(-.98 + i * .245, -.98 + i * .245 + .20, zb + .20, zb + .245), mt, red if i % 2 else pale, {}) for i in range(8)]
    flat(m, lambda p: np.stack([p[:, 0], np.full(len(p), f1 - .012), p[:, 1]], 1), box4(-X, X, zb, zt), regs, col=D)
    if hi(): cb(m, (0, f1 - .035, zb + .11), (.055, .035, .15), lin('#5b6065'), .008, mt); cb(m, (-.16, f1 - .030, zb + .135), (.24, .018, .030), lin('#9a9fa2'), .006, mt); cb(m, (.42, f1 - .022, zb + .16), (.03, .010, .24), dk, 0, mt)
    if Q: [tb(m, [(s * (w - .055), f1 - .04, 1.42), (s * (w - .055), f1 - .085, 1.46), (s * (w - .055), f1 - .085, 1.98), (s * (w - .055), f1 - .04, 2.02)], .013, lin('#8d9295'), 6) for s in (1, -1)]
    Q and [cb(m, (v, f1 - .050, h1 - .070), (.11, .02, .04), RED, .006, mt) for v in (-1.0, -.16, 0, .16, 1.0)]
    # sill with the lamps, the lift folded under it, the bar, steps
    cb(m, (0, f1 - .02, .965), (2.26, .12, .17), lin('#2a2d30'), .012, mt)
    for s in (1, -1):
        if Q: [disc(m, (s * v, f1 - .080, .965), -1, [(-.006, .052), (.010, .050), (.016, .030), (.018, 0)], c, (14, 8, 0), q) for v, c, q in ((1.03, K.REDHI, lp), (.90, AMBER, g), (.77, LAMP, g))]
        else: [cb(m, (s * v, f1 - .084, .965), (.09, .010, .09), c, 0, q) for v, c, q in ((1.03, K.REDHI, lp), (.90, AMBER, g), (.77, LAMP, g))]
        cb(m, (s * .62, -3.80, .66), (.06, .07, .36), lin('#26292c'), 0, mt); cb(m, (s * .40, -.70, .83), (.085, 5.9, .22), dk, 0, mt); Q and cb(m, (s * .99, -3.80, .50), (.26, .16, .10), lin('#3a3e42'), .01, mt)
        if hi(): tb(m, [(s * .50, -3.10, .84), (s * .50, -3.55, .70)], .035, lin('#3a3e42'), 8); tb(m, [(s * .50, -3.55, .70), (s * .50, -3.72, .66)], .020, lin('#c0c3c4'), 7)
    cb(m, (0, -3.56, .775), (1.70, .44, .055), lin('#74797c'), .008 if hi() else 0, mt); cb(m, (0, -3.835, .505), (2.16, .09, .10), lin('#26292c'), .012, mt); Q and [cb(m, (v, -3.884, .505), (.26, .008, .052), red if i % 2 else pale, 0, mt) for i, v in enumerate(np.linspace(-.92, .92, 7))]
    # under the frame: tank with its straps, box for the batteries, silencer, shaft, axles
    K.cbox(m, mt, (-.80, .75, .72), (.46, 1.05, .42), lin('#8f9597'), .09 if hi() else .05 if Q else 0); cb(m, (.80, 1.05, .74), (.40, .56, .36), lin('#2b2e31'), .025, mt)
    if Q: [cb(m, (-.80, f, .72), (.475, .045, .435), lin('#5b6065'), .09 if hi() else .05, mt) for f in (.45, 1.05)]
    if hi(): cb(m, (-.99, .92, .955), (.09, .09, .05), dk, .012, mt); cb(m, (.80, 1.05, .925), (.42, .58, .02), lin('#1d1f21'), 0, mt)
    if Q: K.lathe(m, mt, [(-.45, 0), (-.43, .12), (.43, .12), (.45, 0)], {2: 12, 1: 7}[Q], lin('#6a6d6e'), lambda P: np.stack([.72 - P[:, 1], .05 + P[:, 0], .74 + P[:, 2]], 1), 40); tb(m, [(0, 1.9, .70), (0, -1.45, .50)], .045, lin('#1b1c1e'), 7)
    for f in (-1.64, 2.83): K.lathe(m, mt, [(-.78, .05), (-.2, .065), (-.15, .16 if f < 0 else .07), (.15, .16 if f < 0 else .07), (.2, .065), (.78, .05)], {2: 8, 1: 5, 0: 3}[Q], lin('#1b1c1e'), shift((0, f, R)), 40)
    if Q: K.mplate(m, 3.955, .605, 1, 1, None); K.mplate(m, f1 - .092, .955, -1, 1, None)
    if hi(): cb(m, (0, f1 - .05, 3.27), (.09, .08, .06), dk, .012, mt); K.av_lens(m, (0, f1 - .09, 3.26), (0, -1, -.45), .018, 2, g)
    return m
def garbage():
    """Low-entry refuse lorry: a glassy cab over the front axle, a ribbed body that packs, a tailgate with its trough, rams, steps and lamps."""
    k = [('fb', 4.60, .40, .18, 0, 0, .3, 0), ('fl', 4.69, .52, .18, 0, .05, .3, 0), ('fn', 4.70, 1.14, .18, 0, .06, .3, .01), ('cw', 4.67, 1.32, .16, 0, .08, .26, 0), ('wt', 4.47, 2.46, .14, .04, .16, .22, .035), ('rf', 4.27, 2.70, .16, .07, .16, .18, 0), ('rm', 3.95, 2.77, .1, .09, .2, .12, 0),
         ('rr', 2.76, 2.75, 0, .09, .06, .12, 0), ('tb', 2.68, 2.62, .05, .04, .06, .1, 0), ('rb', 2.64, .70, .04, 0, .04, .1, 0), ('re', 2.66, .46, .04, 0, 0, .1, 0)]
    S = Shell(k, [(4.7, 1.07), (4.3, 1.145), (2.6, 1.16)], .46, 1.26, (3.42,), .48, tum=.032, curv=.012, coarse=2.0); S.back, S.top = True, 2.58; amb, blk, G = lin('#e0a02c'), lin('#131416'), eye(); red, wht = lin('#b0201c'), lin('#e9e8e2')
    # the front: a big screen in a black mask that runs down to the lamps, a grille of slats, a bumper
    S.end(1.36, 2.47, -.945, .945, GASKET, .09, lo=True); S.end(1.41, 2.42, -.905, .905, SMOKED, .075, lo=True, part=G); S.end(1.14, 1.30, -.99, .99, blk, .02, lo=True)
    S.end(.86, 1.09, -.47, .47, lin('#0b0c0d'), .03, lo=True, part=mt, depth=.05); hi() and [S.end(h, h + .022, -.455, .455, lin('#5a5f64'), .006, depth=.022) for h in np.arange(.875, 1.07, .042)]
    S.end(.42, .79, -1, 1, TRIM, 0, lo=True, part=mt); S.side(4.8, 3.42 + .57, .4, .79, TRIM, 0, lo=True, part=mt); hi() and S.end(.50, .62, .24, .50, lin('#0c0d0e'), .02, part=mt, mir=True, depth=.03); lamps3(S, .975, .735, .185, .115)
    # the door: a window with a low sill, a second pane under it as such cabs have, joints, a sunk handle
    S.poly([(4.50, 1.30), (4.30, 2.42), (2.98, 2.44), (2.98, 1.30)], GASKET, .07); S.poly([(4.45, 1.355), (4.265, 2.375), (3.035, 2.395), (3.035, 1.355)], SMOKED, .055, lo=True, part=G)
    S.poly([(4.40, 1.22), (4.40, .97), (4.02, .97), (4.02, 1.22)], GASKET, .04); S.poly([(4.37, 1.19), (4.37, 1.0), (4.05, 1.0), (4.05, 1.19)], lin('#0b0d10'), .03)
    S.gap([(2.90, .70), (2.90, 2.52), (4.18, 2.52), (4.50, 1.95), (4.57, 1.28), (4.55, .82)]); S.gap([(2.90, 1.24), (3.96, 1.24)], w=.007); S.side(3.20, 3.02, 1.10, 1.17, blk, .014, depth=.018); S.side(3.18, 3.04, 1.14, 1.16, lin('#6b7075'), .005, depth=.006)
    if hi():
        for q, wh in K.both_sides('2417', 3.55, 1.06, .13): S.b.S(q, g, lin('#24282c'), where=wh)
        S.gap([(2.72, 1.30), (2.72, 2.60)], w=.006); S.end(2.55, 2.575, -.6, .6, blk, 0)
    m = S.done(.86, wht); cab_room(m, S, 1.06, 4.42, 2.76, .99, 1.30, .56, 3.42, 1.32)
    hi() and [K.wiper(m, S.b, S.H(1.385), a, S.H(1.47), b_, 1, .020) for a, b_ in ((.78, .10), (-.04, -.70))]; tmirrors(m, 1.12, 4.44, 1.92, .54, .20)
    if Q: [tb(m, [(s * 1.165, 2.80, 1.02), (s * 1.215, 2.81, 1.06), (s * 1.215, 2.81, 1.98), (s * 1.165, 2.80, 2.02)], .015, lin('#25282b'), 5, mt, False) for s in (1, -1)]
    rm = lin('#c5c8c8'); taxle(m, 3.42, .985, .48, .29, rm); taxle(m, -1.42, 1.02, .48, .27, rm, True); taxle(m, -2.52, 1.02, .48, .27, rm, True)
    # between cab and body: stack, tank for the oil of the rams
    tb(m, [(.92, 2.55, .85), (.92, 2.55, 3.0)], .062, lin('#8f9498'), 9); hi() and tb(m, [(.92, 2.55, 2.96), (.92, 2.52, 3.10), (.92, 2.40, 3.16)], .05, lin('#7d8287'), 8); Q and cb(m, (-.55, 2.54, 1.45), (.85, .15, 1.1), lin('#4c5257'), .03, mt)
    # the body: swelling sides between square ribs, rails along foot and head
    w = 1.15; boxloft(m, [(2.42, w - .03, 1.04, 3.06, .10), (2.30, w, 1.02, 3.18, .12), (-2.62, w, 1.02, 3.27, .12), (-2.72, w - .01, 1.02, 3.27, .12)], PAINT, 3)
    F = np.linspace(-2.50, 2.18, 7)
    for s in (1, -1):
        if Q: [ch(m, [(f - .045, 1.10), (f + .045, 1.10), (f + .045, 3.02), (f - .045, 3.02)], .034, .012 if hi() else 0, PAINT, g, s * (w + .022)) for f in F]
        for h, d in ((1.075, .13), (3.055, .08)): cb(m, (s * (w + .022), -.15, h), (.075, 5.02, d), PAINT, .016)
        if Q: # a band of plain colour between the ribs, on the sheet
            for a, z in zip(F, F[1:]): flank(m, s * (w + .016), [(a + .05, 1.30), (z - .05, 1.30), (z - .05, 1.56), (a + .05, 1.56)], amb, g)
        if hi():
            [cb(m, (s * (w + .062), f, 1.075), (.008, .16, .045), red if i % 2 else lin('#ddd9cc'), 0, g) for i, f in enumerate(np.linspace(-2.45, 2.2, 14))]; [cb(m, (s * (w + .064), f, 1.075), (.014, .10, .045), AMBER, .004) for f in (2.28, -.15, -2.58)]
            flank(m, s * (w + .018), [(F[5] + .10, 2.10), (F[6] - .10, 2.10), (F[6] - .10, 2.72), (F[5] + .10, 2.72)], dim(PAINT, .86), g); [cb(m, (s * (w + .022), f, h), (.012, .022, .022), dim(PAINT, .55), 0) for f in (F[5] + .14, F[6] - .14) for h in (2.14, 2.68)]
    if hi(): [cb(m, (0, f, 3.26 + (.02 if f < 1 else -.03)), (2.0, .07, .05), PAINT, .012) for f in F[1:-1]]; cb(m, (0, 1.9, 3.20), (1.1, .55, .09), dim(PAINT, .8), .03)
    # the tailgate: two cheeks, a curved back between them, under it the trough with the blade
    side = [(-2.76, 1.00), (-2.76, 3.24), (-3.18, 3.31), (-3.62, 3.17), (-4.08, 2.74), (-4.42, 1.98), (-4.56, 1.46), (-4.54, 1.02), (-4.30, .78), (-3.55, .70), (-3.05, .82)]; X = w - .045; tint = dim(PAINT, .94); mid = np.array([0, -3.4, 1.9])
    for s in (1, -1): ch(m, side, .042, .014 if hi() else 0, tint, g, s * X)
    top = side[1:6]; back = [tuple(p) for p in (K.spl(top, {2: 12, 1: 6}[Q]) if Q else np.array(top))]
    out(m, g, [[(X - .03, *a), (X - .03, *b_), (-X + .03, *b_), (-X + .03, *a)] for a, b_ in zip(back, back[1:])], tint, 60, lambda c: c - mid)
    worn, dark = lin('#54575a'), lin('#1b1c1e'); mouth = np.array([0, -4.35, 1.5]); inn = [back[-1], (-4.20, 1.99), (-3.86, 1.78), (-3.50, 1.42), (-3.46, 1.04), (-3.72, .86), (-4.22, .90), (-4.50, 1.06), (-4.545, 1.02), (-4.30, .78), (-3.55, .70)]; tones = [dim(tint, .5), dark, dark, worn, worn, worn, worn, dim(worn, 1.3), tint, dark]
    for i, (a, b_) in enumerate(zip(inn, inn[1:])): out(m, mt if i < 8 else g, [[(X - .04, *a), (X - .04, *b_), (-X + .04, *b_), (-X + .04, *a)]], tones[i], 0, (lambda c: mouth - c) if i < 7 else (lambda c: c - mid))
    for s in (1, -1):
        if Q: # cheek seen from inside; a ram to lift the whole: barrel, bright rod, eyes
            out(m, mt, [[(s * (X - .043), *p) for p in ((-3.46, .84), (-4.50, .95), (-4.46, 1.95), (-3.50, 1.80))]], dim(worn, .6), 0, lambda c, s=s: np.array([-s, 0, 0]))
            a, b_, c = np.array([s * (w + .035), -2.62, 3.00]), np.array([s * (w + .045), -3.25, 2.18]), np.array([s * (w + .045), -3.74, 1.62]); tb(m, [a, b_], .050, lin('#3a3e42'), 9); tb(m, [b_, c], .027, lin('#c9cccd'), 7); hi() and [K.lathe(m, mt, [(-.05, 0), (-.05, .06), (.05, .06), (.05, 0)], 9, STEEL, shift(p), 30) for p in (a, c)]
        # rear lamps: a cluster low on a bracket, a pair high up; grab rail, step
        cb(m, (s * .985, -4.60, .66), (.22, .09, .26), lin('#17181a'), .02, mt); lp = 'lamps'
        for c, h, q in ((K.REDHI, .725, lp), (AMBER, .655, g), (LAMP, .595, g)): cb(m, (s * .985, -4.648, h), (.18, .012, .055), c, .004 if hi() else 0, q)
        cb(m, (s * 1.0, -4.30, 2.38), (.15, .10, .15), lin('#17181a'), .02, mt); cb(m, (s * 1.0, -4.355, 2.412), (.12, .012, .055), K.REDHI, 0, lp); cb(m, (s * 1.0, -4.355, 2.344), (.12, .012, .050), AMBER, 0)
        if Q: tb(m, [(s * (w + .01), -3.95, 1.24), (s * (w + .070), -3.98, 1.28), (s * (w + .070), -4.06, 2.05), (s * (w + .01), -4.02, 2.10)], .016, YELLOW, 6); cb(m, (s * 1.0, -4.02, .46), (.40, .46, .035), lin('#2a2c2e'), .008, mt); tb(m, [(s * 1.14, -3.85, .74), (s * 1.14, -3.85, .47)], .014, lin('#2a2c2e'), 5)
        if hi(): [cb(m, (s * 1.0, -4.02 + e, .481), (.36, .018, .010), lin('#55595c'), 0, mt) for e in np.linspace(-.18, .18, 7)]
        cb(m, (s * .42, -.05, .86), (.09, 6.9, .26), lin('#17181a'), 0, mt)
    if Q: # under the frame: tank, boxes, air bottles, axles
        K.lathe(m, mt, [(-.52, 0), (-.50, .27), (.50, .27), (.52, 0)], {2: 16, 1: 9}[Q], lin('#a4a9ac'), lambda P: np.stack([.86 - P[:, 1], 1.42 + P[:, 0], .66 + P[:, 2]], 1), 40)
        cb(m, (-.88, 1.55, .66), (.46, .82, .44), lin('#2b2e31'), .03, mt); cb(m, (.88, .28, .68), (.44, .66, .40), lin('#3a3e42'), .03, mt); [K.lathe(m, mt, [(-.34, 0), (-.32, .115), (.32, .115), (.34, 0)], {2: 12, 1: 7}[Q], lin('#24272a'), lambda P, h=h: np.stack([-.92 - P[:, 1], .55 + P[:, 0], h + P[:, 2]], 1), 40) for h in (.56, .80)]
        for f in (-1.42, -2.52): K.lathe(m, mt, [(-.80, .055), (-.2, .07), (-.16, .17), (.16, .17), (.2, .07), (.80, .055)], 8, lin('#1b1c1e'), shift((0, f, .48)), 40)
        cb(m, (0, 3.42, .46), (1.6, .12, .10), lin('#1b1c1e'), 0, mt)
    fenders(m, -1.42, 1.02, .48, .32, flap=False); fenders(m, -2.52, 1.02, .48, .32)
    cb(m, (0, -4.575, .80), (1.72, .08, .13), lin('#26292c'), .015, mt); Q and chevrons(m, -4.618, .742, .858, .85, 12, (amb, lin('#17181a')))
    for f, z, b_ in ((4.10, 2.775, .60), (-3.16, 3.32, .40)): cb(m, (0, f, z + .02), (b_, .15, .04), blk, .012, mt); cb(m, (0, f, z + .075), (b_ - .04, .12, .075), lin('#d77c12'), .025 if hi() else 0)     # beacons
    if hi(): cb(m, (0, -4.14, 2.72), (.10, .09, .08), blk, .02); K.av_lens(m, (0, -4.19, 2.71), (0, -1, -.35), .022, 2, g); K.mplate(m, 4.712, .62, 1, 1, None); K.mplate(m, -4.625, .61, -1, 1, None)
    return m
def foodtruck():
    """A kitchen on a walk-in van's frame: two-piece screen, cab one sees into, on the kerb side a hatch with somebody at work behind it, awning, shelf, menu; bottles of gas and a door at the back."""
    k = [('fb', 3.34, .40, .20, 0, 0, .3, 0), ('fl', 3.45, .50, .20, 0, .05, .3, 0), ('fn', 3.42, 1.12, .20, .03, .10, .3, .012), ('hm', 3.14, 1.31, .11, .05, .14, .2, 0), ('cw', 2.94, 1.40, .08, .05, .10, .12, 0), ('wt', 2.70, 2.50, .10, .06, .16, .14, .02), ('rf', 2.46, 2.82, .14, .10, .16, .14, 0), ('rm', 2.05, 2.93, .1, .10, .2, .10, 0),
         ('rr', -3.36, 2.94, 0, .10, .10, .10, 0), ('tb', -3.47, 2.84, .05, .05, .06, .08, 0), ('rb', -3.49, .60, .05, 0, .04, .08, 0), ('re', -3.45, .44, .05, 0, 0, .08, 0)]
    S = Shell(k, [(3.5, .925), (3.0, 1.0), (2.5, 1.045), (1.8, 1.055), (-3.5, 1.055)], .44, 1.38, (2.62, -2.12), .385); S.back, S.top = False, 2.62; G, blk = eye(), lin('#131416'); red, rub, dk = lin('#b8432f'), lin('#b9bdbf'), lin('#24272a'); lp = 'lamps'
    # nose: two panes with a post between them, a grille of slats, deep lamps, a bumper
    S.end(1.47, 2.49, -.915, .915, GASKET, .09, lo=True); [S.end(1.52, 2.44, *sorted((s * .018, s * .875)), SMOKED, .06, lo=True, part=G) for s in (1, -1)]
    S.end(.42, .73, -1, 1, TRIM, 0, lo=True, part=mt); S.side(3.6, 3.03, .30, .73, TRIM, 0, lo=True, part=mt); S.end(.82, 1.09, -.42, .42, lin('#0b0c0d'), .04, lo=True, part=mt, depth=.05)
    hi() and [S.end(h, h + .020, -.405, .405, lin('#8b9093'), .006, depth=.02) for h in np.arange(.845, 1.07, .05)]; lamps3(S, .985, .735, .185, .115); S.gap([(3.30, 1.36), (3.36, .98), (3.33, .76)], w=.007); hi() and S.b.Pgap([(S.b.u('hm', .02), -.90), (S.b.u('hm', .02), .90)], .010)
    # cab doors that slide
    S.poly([(2.72, 1.47), (2.56, 2.33), (1.64, 2.33), (1.64, 1.47)], GASKET, .06); S.poly([(2.67, 1.52), (2.525, 2.28), (1.69, 2.28), (1.69, 1.52)], SMOKED, .045, lo=True, part=G); S.gap([(1.54, .52), (1.54, 2.56), (2.42, 2.56), (2.62, 2.42), (2.82, 1.42), (2.86, .98)]); S.side(1.80, 1.62, 1.16, 1.34, blk, .02, depth=.022); S.side(1.735, 1.705, 1.19, 1.31, rub, .008, depth=.004)
    # the body in two colours, rails along it, joints of the sheets
    S.side(1.46, -3.60, 1.98, 2.62, CREAM, 0, lo=True); S.side(1.46, -3.40, 2.63, 2.70, red, 0, lo=True)
    for h in (.66, 1.05, 2.72): S.side(1.44, -3.38, h, h + .040, rub, .015, lo=h == 1.05)
    x = 1.056; f0, f1, h0, h1 = 1.02, -1.62, 1.34, 2.30       # the hatch
    if hi(): [S.gap([(f, .74), (f, 2.88)], w=.006) for f in (1.30, -2.02, -2.86)]; S.gap([(-1.75, .56), (-1.75, .96), (-2.55, .96)], w=.006)
    if Q: S.b.S([(f0, h0), (f0, h1), (f1, h1), (f1, h0)], None, None, 0, lo=True, where=1)
    else: S.side(f0, f1, h0, h1, lin('#3a2c1f'), 0, where=1, lo=True)
    # road side: a sliding window, louvres of the cooler
    S.side(.20, -1.00, 1.48, 2.20, GASKET, .05, where=-1, lo=True); S.side(.15, -.38, 1.53, 2.15, SMOKED, .035, where=-1, lo=True); S.side(-.42, -.95, 1.53, 2.15, SMOKED, .035, where=-1, lo=True); S.side(-1.55, -2.70, 1.40, 2.26, dk, .03, where=-1, lo=True, part=mt, depth=.03)
    if hi(): [S.side(-1.59, -2.66, 1.435 + i * .092, 1.485 + i * .092, lin('#7e8488'), .004, where=-1, depth=.006) for i in range(9)]
    # the back: two doors, a window in one, a board, hinges and a lever
    S.end(1.98, 2.62, -.985, .985, CREAM, 0, rear=True, lo=True); S.end(1.56, 2.24, .10, .68, GASKET, .05, rear=True, lo=True); S.end(1.61, 2.19, .15, .63, SMOKED, .04, rear=True, lo=True); S.end(1.40, 2.24, -.66, -.14, lin('#1b1f1d'), .02, rear=True, lo=True)
    if hi():
        S.end(.72, 2.40, -.008, .008, GASKET, 0, rear=True); [S.end(h, h + .012, -.80, .80, GASKET, 0, rear=True) for h in (.72, 2.40)]; [S.end(.72, 2.40, s * .80 - .006, s * .80 + .006, GASKET, 0, rear=True) for s in (1, -1)]
        [S.end(2.13 - i * .095, 2.148 - i * .095, -.61, -.24 - .09 * ((i * 7) % 3), CREAM if i else YELLOW, 0, rear=True) for i in range(8)]
    S.end(.44, .60, -1, 1, TRIM, 0, rear=True, lo=True, part=mt); m = S.done(.78)
    if hi(): [cb(m, (s * .84, -3.505, h), (.05, .035, .11), lin('#8b9093'), .008, mt) for h in (.95, 1.55, 2.15) for s in (1, -1)]; tb(m, [(.05, -3.53, .98), (.05, -3.545, 1.40)], .013, lin('#8b9093'), 6)
    cab_room(m, S, .96, 2.86, 1.50, .80, 1.44, .50, 2.02, 1.30); hi() and [K.wiper(m, S.b, S.H(1.495), a, S.H(1.60), b_, 1, .018) for a, b_ in ((.70, .12), (-.10, -.68))]; tmirrors(m, 1.03, 2.66, 1.92, .44, .19)
    rm = lin('#c8cbcb'); taxle(m, 2.62, .90, .385, .235, rm); taxle(m, -2.12, .90, .385, .225, rm, True)
    # ---- the kitchen, as far as one sees it through the hatch: steel walls and hood, a shelf, a griddle, a strip of light, somebody at work
    if Q:
        xb = -.30; warm, st, pale = lin('#7b7468'), lin('#8d8f8e'), lin('#c9c5ba'); a, z, lo_, up = f0 + .55, f1 - .55, .98, 2.52; heart = np.array([.4, (f0 + f1) / 2, 1.75]); into = lambda c: heart - c
        for q, c in (([(xb, a, lo_), (xb, z, lo_), (xb, z, up), (xb, a, up)], dim(warm, .85)), ([(xb, a, lo_), (x, a, lo_), (x, a, up), (xb, a, up)], dim(st, .45)), ([(xb, z, lo_), (x, z, lo_), (x, z, up), (xb, z, up)], dim(st, .45)), ([(xb, a, up), (x, a, up), (x, z, up), (xb, z, up)], dim(st, .35)), ([(xb, a, lo_), (x, a, lo_), (x, z, lo_), (xb, z, lo_)], dim(st, .25))): out(m, mt, [q], c, 0, into)
        rim_ = [(f0, h0), (f0, h1), (f1, h1), (f1, h0)]; out(m, mt, [[(x + .004, *p), (x + .004, *q), (x - .07, *q), (x - .07, *p)] for p, q in zip(rim_, rim_[1:] + rim_[:1])], lin('#74797b'), 0, into)      # how thick the wall is
        cb(m, (xb + .22, -.55, 2.22), (.44, 1.5, .34), st, .02 if hi() else 0, mt); cb(m, (xb + .26, -.55, 1.30), (.46, 1.9, .10), dim(st, .8), .01 if hi() else 0, mt); cb(m, (xb + .10, .95, 1.86), (.20, .9, .025), st, 0, mt); cb(m, (x - .30, -.3, 2.47), (.07, 1.7, .03), lin('#e9d9b8'), 0, mt)
        if hi():
            [cb(m, (xb + .10, .62 + i * .13, 1.925 + .02 * (i % 2)), (.10, .09, .10 + .04 * (i % 2)), c, .012, mt) for i, c in enumerate((red, pale, YELLOW, pale, lin('#4d6b45'), STAIN))]; [cb(m, (x - .16, f, 1.40), (.16, .24, .10), c, .01, mt) for f, c in ((.72, st), (.44, pale), (-1.25, st))]
            [tb(m, [(xb + .06, f, 2.02), (xb + .06, f, 1.78)], .008, st, 4, mt, False) for f in (-1.35, -1.22, -1.09)]
        # the cook, an apron over a dark shirt, a cap; looks out at the street
        c = np.array([.56, -.42, 0.]); hair, skin, shirt = lin('#191412'), lin('#9c6b4a'), lin('#2c3036'); bl(m, c + [0, 0, 1.40], (.26, .42, .62), shirt, .8, 10, 7); bl(m, c + [.055, 0, 1.30], (.20, .33, .52), lin('#d8d4c8'), .75, 8, 5); tb(m, [c + [0, 0, 1.68], c + [.005, 0, 1.78]], .052, skin, 7); bl(m, c + [.012, 0, 1.865], (.185, .15, .225), skin, 1, 10, 8); bl(m, c + [-.012, 0, 1.900], (.190, .165, .19), hair, .95, 9, 6); bl(m, c + [-.005, 0, 1.955], (.195, .172, .09), red, .8, 9, 4); hi() and cb(m, c + [.10, 0, 1.925], (.09, .13, .012), red, .004, mt)
        for s in (1, -1): tb(m, [c + [0, s * .20, 1.62], c + [.05, s * .27, 1.42], c + [.24, s * .16, 1.40]], [.055, .045, .034], shirt, 6); bl(m, c + [.27, s * .145, 1.405], (.09, .07, .05), skin, .9, 6, 4)
    # shelf along the foot of the hatch, what stands on it, the awning on its two stays, the board with the menu
    cb(m, (x + .15, (f0 + f1) / 2, h0 - .035), (.32, f0 - f1 + .06, .030), lin('#a9adae'), .008 if hi() else 0, mt); hi() and [tb(m, [(x + .02, f, h0 - .24), (x + .25, f, h0 - .055)], .010, STEEL, 5) for f in (f0 - .2, -.3, f1 + .2)]
    if hi(): [K.lathe(m, mt, [(0, .024), (.11, .024), (.14, .010), (.165, .008), (.165, 0)], 7, c, lambda P, f=f: np.stack([x + .20 + P[:, 1], f + P[:, 2], h0 - .02 + P[:, 0]], 1), 40) for f, c in ((-1.30, red), (-1.37, YELLOW), (-1.45, lin('#3f6b3a')))]; cb(m, (x + .18, -1.12, h0 + .035), (.12, .13, .11), lin('#8d9293'), .01, mt); cb(m, (x + .18, -1.12, h0 + .095), (.09, .10, .02), lin('#e4e2da'), .004, mt)
    L, n = .86, {2: 11, 1: 11, 0: 3}[Q]; A, B = f0 + .10, f1 - .10; sag = lambda t: 2.36 + .255 * t - .050 * math.sin(math.pi * t) * (Q > 0); ts = np.linspace(0, 1, {2: 4, 1: 2, 0: 2}[Q]); e = x + L; d = .15
    for i in range(n):
        a, z = A + (B - A) * i / n, A + (B - A) * (i + 1) / n; col = CREAM if i % 2 else red; q = [[(x + L * t, a, sag(t)), (x + L * t, z, sag(t)), (x + L * u, z, sag(u)), (x + L * u, a, sag(u))] for t, u in zip(ts, ts[1:])]; out(m, mt, q, col, 60, lambda c: np.array([0, 0, 1])); out(m, mt, q, dim(col, .75), 60, lambda c: np.array([0, 0, -1]))
        v = [(e, a, sag(1)), (e, z, sag(1)), (e, z, sag(1) - d * .8), (e, (a + z) / 2, sag(1) - d), (e, a, sag(1) - d * .8)]; T = [[v[0], v[1], v[2], v[2]], [v[0], v[2], v[3], v[4]]]; out(m, mt, T, col, 0, lambda c: np.array([1, 0, 0])); out(m, mt, T, dim(col, .7), 0, lambda c: np.array([-1, 0, 0]))
    if Q:
        for f in (A, B): tb(m, [(x, f, 2.04), (x + L * .92, f, sag(.94) - .012)], .011, STEEL, 5); tb(m, [(x + .01, f, sag(0) - .012), (x + L, f, sag(1) - .012)], .011, STEEL, 5, mt, False)
        tb(m, [(x + L - .012, A, sag(1) - .010), (x + L - .012, B, sag(1) - .010)], .014, STEEL, 6)
    cb(m, (x + .012, 1.24, 1.86), (.022, .34, .74), lin('#2b2119'), .006, mt); Q and cb(m, (x + .025, 1.24, 1.86), (.004, .30, .70), lin('#1b1f1d'), 0, mt); hi() and [cb(m, (x + .029, 1.24 + (.02 if i % 2 else 0), 2.15 - i * .068), (.003, .24 if i % 3 else .15, .016), YELLOW if i == 0 else CREAM, 0, mt) for i in range(9)]
    # gas, bumper with a step, lamps at the back, what sits on the roof
    for v in (-.62, -.28): lt(m, [(0, .02), (.015, .13), (.46, .135), (.55, .07), (.56, .075), (.62, .07), (.62, 0)], 13, lin('#c9cbc6'), lambda P, v=v: np.stack([v + P[:, 1], -3.665 + P[:, 2], P[:, 0] + .56], 1))
    if hi(): cb(m, (-.45, -3.66, .86), (.70, .29, .03), STEEL, .008, mt); [cb(m, (v, -3.665, .55), (.30, .30, .03), STEEL, .008, mt) for v in (-.62, -.28)]
    cb(m, (0, -3.56, .50), (1.96, .18, .09), TRIM, .02, mt)
    for s in (1, -1):
        cb(m, (s * .935, -3.505, 1.10), (.13, .05, .38), lin('#17181a'), .015, mt)
        for c, h, q in ((K.REDHI, 1.215, lp), (AMBER, 1.105, g), (LAMP, 1.000, g)): cb(m, (s * .935, -3.533, h), (.10, .012, .095), c, .006 if hi() else 0, q)
        cb(m, (s * .40, 0, .52), (.09, 5.6, .20), lin('#17181a'), 0, mt); Q and cb(m, (s * .82, .35, .52), (.40, 1.0, .26), lin('#2b2e31'), .03, mt)
    if hi(): [cb(m, (v, 2.42, 2.875), (.10, .05, .04), AMBER, .010) for v in (-.55, 0, .55)]; [cb(m, (v, -3.48, 2.86), (.10, .03, .03), RED, .006) for v in (-.45, 0, .45)]; K.mplate(m, 3.47, .56, 1, 1, None); K.mplate(m, -3.505, .80, -1, 1, None)
    for f, r, h in ((-.35, .20, .34), (-1.55, .15, .26)): lt(m, [(-.05, r * 1.15), (.02, r), (h, r), (h + .02, r * 1.35), (h + .10, r * 1.30), (h + .15, r * .5), (h + .16, 0)], 13, lin('#a7abab'), lambda P, f=f: np.stack([P[:, 1], f + P[:, 2], P[:, 0] + 2.94], 1))
    cb(m, (0, .95, 3.06), (1.0, .82, .24), lin('#d5d6d1'), .05); hi() and [cb(m, (0, .95 + .415, 3.00 + i * .035), (.84, .012, .014), lin('#6b7073'), 0, mt) for i in range(5)]; hi() and [cb(m, (s * .86, -.9, 2.965), (.035, 4.0, .03), rub, .008, mt) for s in (1, -1)]
    return m
def coach():
    """High-floor coach: long dark glass band, luggage doors under the floor, door ahead of the front axle."""
    k = [('fb', 6.14, .36, .30, 0, 0, .34, 0), ('fl', 6.26, .48, .30, 0, .08, .34, 0), ('fn', 6.30, 1.10, .30, 0, .15, .34, .01), ('cw', 6.24, 1.42, .28, 0, .15, .32, .01), ('wt', 5.72, 3.06, .24, .05, .25, .26, .05), ('rf', 5.42, 3.38, .22, .10, .25, .2, 0), ('rm', 4.95, 3.52, .1, .12, .3, .16, 0),
         ('rr', -5.85, 3.52, 0, .12, .2, .16, 0), ('tb', -6.16, 3.30, .10, .06, .16, .14, .01), ('rb', -6.30, .80, .10, 0, .08, .14, 0), ('re', -6.22, .36, .10, 0, 0, .14, 0)]
    S = Shell(k, [(6.3, 1.18), (5.4, 1.265), (0, 1.275), (-6.3, 1.255)], .34, 1.46, (4.05, -2.75), .50, tum=.028, curv=.008, coarse=4); ac = lin('#d9a441')
    S.end(1.36, 3.30, -1, 1, INK, 0, lo=True); S.end(1.46, 3.02, -.93, .93, PANE, .12, lo=True); S.end(3.08, 3.26, -.52, .52, lin('#0b0c0e'), .03); S.end(.36, .58, -1, 1, TRIM, 0, lo=True, part=mt); S.end(.66, .84, -.58, .58, BLACK, .04, part=mt, depth=.02, lo=True); lampset(S, .98, .74, .20, .12)
    S.poly([(6.34, 1.42), (5.80, 3.18), (-5.95, 3.18), (-5.95, 1.62), (4.9, 1.62), (5.3, 1.42)], INK, .06, lo=True); n = 7
    for i in range(n): a = 5.05 - i * 1.55; S.side(a, a - 1.50, 1.70, 3.06, PANE, .05, lo=True, where=-1); S.side(a, a - 1.50, 1.70, 3.06, PANE, .05, lo=i > 0, where=1) if i else None
    S.poly([(6.05, 1.50), (5.62, 3.0), (5.13, 3.0), (5.13, 1.50)], PANE, .06, where=-1, lo=Q > 0); S.side(5.86, 4.86, .44, 2.94, INK, .05, where=1, lo=True); S.poly([(5.78, .62), (5.78, 2.0), (5.52, 2.84), (4.94, 2.84), (4.94, .62)], PANE, .06, where=1, lo=Q > 0)
    S.poly([(-3.6, .36), (-5.4, 1.58), (-5.95, 1.58), (-4.15, .36)], ac, 0, lo=True); S.poly([(-4.4, .36), (-6.2, 1.58), (-6.5, 1.58), (-6.5, .36)], ac, 0, lo=True); S.side(4.8, -5.9, 1.50, 1.56, ac, 0, lo=Q > 0)
    if hi():
        [S.gap([(f, .44), (f, 1.44)]) for f in (3.2, 1.75, .3, -1.15, -2.0, -3.6)]; S.gap([(3.2, 1.44), (-2.0, 1.44)]); [S.side(f + .10, f - .10, .62, .67, BLACK, .01) for f in (2.45, 1.0, -.45)]; [S.side(f + .06, f - .06, .46, .50, AMBER) for f in (5.6, 2.4, -.6, -4.0)]; [S.side(-4.0, -5.6, h, h + .03, TRIM, 0, part=mt) for h in (.72, .82, .92, 1.02)]
    S.end(1.80, 3.10, -.80, .80, INK, .08, rear=True, lo=True); S.end(.62, 1.60, -.62, .62, dim(PAINT, .85), .04, rear=True); hi() and [S.end(h, h + .035, -.55, .55, TRIM, 0, rear=True, part=mt) for h in np.arange(.75, 1.5, .1)]
    S.end(.80, 1.70, .80, .93, RED, .03, rear=True, lo=True, mir=True); S.end(1.02, 1.18, .82, .91, AMBER, 0, rear=True, mir=True); S.end(.36, .56, -1, 1, TRIM, 0, rear=True, lo=True, part=mt); m = S.done(.86)
    axle(m, 4.05, 1.08, .50, .30); axle(m, -2.75, 1.08, .50, .30, True); axle(m, -4.10, 1.08, .50, .30) if 0 else None; wipers(m, S, 1.44, 1.62); cb(m, (0, .4, .46), (1.7, 11, .24), BLACK, 0, mt)
    for s in (1, -1): Q and tb(m, [(s * 1.12, 5.72, 3.12), (s * 1.34, 6.22, 3.10), (s * 1.38, 6.34, 2.86)], .03, BLACK, 6); cb(m, (s * 1.38, 6.34, 2.55), (.20, .12, .60), BLACK, .04, mt)
    cb(m, (0, -.6, 3.58), (1.7, 2.6, .20), WHITE, .07); cb(m, (0, 3.4, 3.55), (.8, .8, .10), WHITE, .03); hi() and [K.plate(m, 6.31, .74, 1), K.plate(m, -6.31, .70, -1)]
    return m
def bus():
    """Low-floor city bus of our own design: one deep windscreen, tall windows to the waist, battery fairing along the roof.
    Colours as every city bus here wears them: silver grey, red along the roof and red at the foot (data/out_real_truth.md). No sign of the operator."""
    k = [('fb', 5.98, .28, .28, 0, 0, .34, 0), ('fl', 6.08, .38, .28, 0, .06, .34, 0), ('fn', 6.10, .98, .28, 0, .12, .34, .01), ('cw', 6.06, 1.10, .28, 0, .10, .34, .01), ('wt', 5.86, 2.62, .24, .04, .16, .30, .03), ('rf', 5.70, 2.92, .22, .10, .16, .22, 0), ('rm', 5.35, 3.02, .1, .13, .2, .16, 0),
         ('rr', -5.80, 3.02, 0, .13, .16, .16, 0), ('tb', -6.04, 2.84, .08, .06, .12, .12, 0), ('rb', -6.10, .60, .08, 0, .06, .12, 0), ('re', -6.04, .30, .08, 0, 0, .12, 0)]
    S = Shell(k, [(6.1, 1.20), (5.3, 1.27), (0, 1.275), (-6.1, 1.265)], .29, 1.10, (3.55, -2.95), .48, tum=.015, curv=.006, coarse=3.6); dk, ac, lt_ = lin('#b8282a'), lin('#f2b632'), lin('#adada8'); amb = lin('#ffb02e')
    S.end(.28, .50, -1, 1, TRIM, 0, lo=True, part=mt); S.end(1.02, 2.94, -1, 1, INK, 0, lo=True); S.end(1.12, 2.50, -.94, .94, PANE, .10, lo=True); lampset(S, .78, .76, .16, .12)
    S.poly([(6.2, 1.06), (6.2, 2.78), (-5.2, 2.78), (-5.2, 1.06)], INK, .08, lo=True)
    S.side(5.74, 4.86, 1.12, 2.50, PANE, .08, where=-1, lo=True); [S.side(a, a - 1.52, 1.14, 2.68, PANE, .05, where=-1, lo=Q > 0) for a in (4.78, 3.20, 1.62, .04, -1.54, -3.12)]; hi() and [S.gap([(a - .04, 2.26), (a - 1.46, 2.26)], -1, .02, GASKET) for a in (4.78, 3.20, 1.62, .04, -1.54)]
    [S.side(a, a - 1.40, 1.14, 2.68, PANE, .05, where=1, lo=Q > 0) for a in (4.28, 2.82)]; [S.side(a, a - 1.40, 1.14, 2.68, PANE, .05, where=1, lo=Q > 0) for a in (-.32, -1.78, -3.24)]
    for a, z in ((5.72, 4.48), (1.28, -.16)):
        S.side(a, z, .34, 2.72, INK, .04, where=1, lo=True); f = (a + z) / 2; [S.side(p, q, .42, 2.64, PANE, .05, where=1, lo=Q > 0) for p, q in ((a - .06, f + .03), (f - .03, z + .06))]; hi() and [S.side(p + .012, p - .012, .9, 2.0, ac, 0, where=1) for p in (f + .10, f - .10)]
    S.poly([(6.2, .28), (6.2, .76), (-6.3, .76), (-6.3, .28)], dk, 0, lo=True); S.poly([(6.2, 2.80), (6.2, 3.06), (-6.3, 3.06), (-6.3, 2.80)], dk, 0, lo=True)
    S.side(4.16, 3.02, 2.80, 2.93, lin('#0b0c0e'), .02, where=1)
    if hi(): [S.gap([(f, .34), (f, 1.02)]) for f in (2.2, .4, -1.7, -4.3)]; [S.side(f + .06, f - .06, .62, .66, AMBER) for f in (5.0, 1.9, -1.5, -5.8)]; [S.side(-4.75, -5.75, h, h + .04, TRIM, 0, part=mt) for h in (.62, .74, .86, .98)]; [S.side(-4.95, -5.75, h, h + .05, TRIM, 0, part=mt, where=-1) for h in np.arange(1.5, 2.3, .13)]
    S.end(2.58, 2.86, -.74, .74, lin('#0b0c0e'), .04); S.end(1.96, 2.66, -.72, .72, INK, .06, rear=True, lo=True); S.end(.58, 1.80, -.62, .62, dim(lt_, .72), .04, rear=True, lo=True); hi() and [S.end(h, h + .035, -.52, .52, TRIM, 0, rear=True, part=mt) for h in np.arange(.75, 1.7, .11)]
    S.end(1.0, 1.95, .76, .90, INK, .04, rear=True, mir=True); [S.dot(h, .83, .062, c, True) for h, c in ((1.80, RED), (1.62, AMBER), (1.44, RED), (1.20, LAMP))]; Q < 2 and S.end(1.2, 1.9, .76, .9, RED, 0, rear=True, lo=True, mir=True); S.end(.50, .60, -1, 1, dk, 0, rear=True, lo=True); S.end(.30, .50, -1, 1, TRIM, 0, rear=True, lo=True, part=mt); S.end(2.70, 2.86, -.34, .34, lin('#0b0c0e'), .02, rear=True)
    m = S.done(.86, lt_); axle(m, 3.55, 1.09, .48, .29); axle(m, -2.95, 1.09, .48, .29, True); wipers(m, S, 1.10, 1.24); cb(m, (0, .2, .40), (1.6, 11, .2), BLACK, 0, mt)
    cb(m, (0, .55, 3.13), (1.86, 7.6, .26), dk, .09); cb(m, (0, -4.55, 3.10), (1.7, 1.7, .22), dk, .07); hi() and [cb(m, (0, f, 3.265), (1.3, .9, .012), GREY, 0, mt) for f in (3.2, 1.4, -.4, -2.2)]
    if hi():
        q = S.b.D(S.H(2.72))[0]; k2 = Mesh(); K.sign(k2, '30', .52, 0, -.085, .17, 1, amb); K.sign(k2, '3rd', .18, 0, -.085, .17, 1, amb); m.merge(k2, lambda P: rot('x', 20)(P) + np.array([0, q + .012, 2.72])); fa, fb = (S.b.D(S.T(h))[0] for h in (2.71, 2.85)); k3 = Mesh(); K.sign(k3, '30', -.052, 0, 2.7155, .09, -1, amb); m.merge(k3, lambda P: np.stack([P[:, 0], fa + (P[:, 2] - 2.71) / .14 * (fb - fa) - .012, P[:, 2]], 1));      # leans with the back, or its lower half would lie inside the panel
        K.plate(m, 6.115, .60, 1); K.plate(m, -6.11, .56, -1)
    for s in (1, -1): Q and tb(m, [(s * 1.15, 5.72, 2.74), (s * 1.31, 6.12, 2.70), (s * 1.34, 6.22, 2.48)], .02, BLACK, 5); cb(m, (s * 1.35, 6.22, 2.18), (.20, .10, .52), BLACK, .04, mt)
    if Q:                                                      # folded bicycle rack on the nose
        c = lin('#3b3f43'); tb(m, [(-.72, 6.06, .58), (-.72, 6.24, .58), (-.70, 6.26, 1.02), (.70, 6.26, 1.02), (.72, 6.24, .58), (.72, 6.06, .58)], .016, c, 6); hi() and [tb(m, [(x, 6.25, .60), (x, 6.26, 1.02)], .011, c, 5) for x in (-.42, -.2, .2, .42)]
    return m
def cart():
    """Three-wheeled patrol car of the kerbs: one wheel under an upright nose, a glassy cab for one, a square boot behind, a flat amber bar on the roof."""
    k = [('fb', 1.36, .33, .14, 0, 0, .34, 0), ('fl', 1.45, .41, .14, 0, .04, .34, 0), ('fn', 1.455, .74, .15, .015, .07, .34, .012), ('cw', 1.26, .935, .12, .03, .08, .26, .008), ('wt', .86, 1.575, .09, .05, .11, .20, .022), ('rf', .68, 1.705, .10, .06, .12, .18, 0), ('rm', .22, 1.765, .04, .07, .16, .16, 0),
         ('rr', -.60, 1.750, .02, .07, .10, .16, 0), ('tb', -.735, 1.62, .05, .04, .08, .16, 0), ('rg', -.80, 1.02, .035, .03, .05, .14, 0), ('dk', -1.42, .985, .035, .03, .05, .12, 0), ('rb', -1.475, .86, .05, .015, .05, .14, 0), ('re', -1.455, .33, .05, 0, 0, .14, 0)]
    S = Shell(k, [(1.46, .485), (1.15, .575), (.70, .628), (0, .645), (-1.5, .645)], .32, .93, (-1.0,), .265, tum=.085, curv=.03, coarse=1.1, arch=.045); S.back, S.top = False, 1.66; G, blk = eye(), lin('#131416'); blue, yel = lin('#24527d'), lin('#d9ac2f'); b = S.b
    # screen, nose with its lamps, a slot for air, a dark foot
    S.end(.985, 1.575, -.90, .90, GASKET, .055, lo=True); S.end(1.015, 1.545, -.85, .85, SMOKED, .045, lo=True, part=G); S.end(.33, .46, -1, 1, TRIM, 0, lo=True, part=mt); S.end(.50, .575, -.30, .30, lin('#0b0c0d'), .02, lo=True, part=mt, depth=.03)
    S.end(.575, .735, .52, .90, dim(BUCKET, .7), .025, mir=True, lo=True, depth=.030)
    if hi(): S.dot(.655, .685, .062, lin('#878d92'), n=14, depth=.022); S.dot(.655, .685, .053, lin('#3d444b'), n=14, depth=.045); S.dot(.655, .685, .022, lin('#c3ccd4'), n=8, depth=.032); S.end(.60, .71, .82, .885, AMBER, .008, mir=True, depth=.012)
    S.end(.706, .722, .55, .87, DRL, 0, mir=True, lo=True, part='lamps', depth=.010); hi() and b.Pgap([(b.u('cw', -.02), -.88), (b.u('fn', .06), -.80), (b.u('fn', .03), 0), (b.u('fn', .06), .80), (b.u('cw', -.02), .88)], .006)
    # one door a side with a window in two halves, a small pane behind it, the band in blue and yellow
    S.poly([(1.075, .975), (.735, 1.560), (-.42, 1.610), (-.42, .975)], GASKET, .05); S.poly([(1.02, 1.005), (.715, 1.530), (.205, 1.555), (.205, 1.005)], SMOKED, .035, lo=True, part=G); S.poly([(.175, 1.005), (.175, 1.557), (-.390, 1.580), (-.390, 1.005)], SMOKED, .035, lo=True, part=G)
    S.poly([(-.475, .985), (-.475, 1.590), (-.655, 1.560), (-.735, .985)], GASKET, .035); S.poly([(-.500, 1.010), (-.500, 1.560), (-.635, 1.535), (-.700, 1.010)], SMOKED, .022, lo=True, part=G)
    S.side(1.6, -1.6, .690, .795, blue, 0, lo=True); S.side(1.6, -1.6, .640, .668, yel, 0, lo=True); S.gap([(1.06, .955), (.99, .70), (.93, .42), (-.445, .42), (-.445, 1.625), (.72, 1.580)], w=.007); S.side(-.24, -.39, .845, .885, blk, .012, depth=.014); S.side(-.265, -.365, .858, .872, GREY, .005, depth=.004); S.side(.80, -.62, .33, .395, TRIM, 0, part=mt)
    if hi():
        for q, wh in K.both_sides('31', -1.12, .845, .085): b.S(q, g, lin('#24282c'), where=wh)
        S.gap([(-.80, .97), (-.80, .36)], w=.006); S.gap([(-.80, .925), (-1.6, .905)], w=.006)
    # the back: a pane, the lid of the boot, lamps, a bar
    u = b.u('tb', .05), b.u('rg', -.05); b.P([(u[0] - .02, -.83), (u[0] - .02, .83), (u[1] + .02, .85), (u[1] + .02, -.85)], g, GASKET, .045, lo=True); b.P([(u[0], -.78), (u[0], .78), (u[1], .80), (u[1], -.80)], G, SMOKED, .035, lo=True)
    S.end(.33, .47, -1, 1, TRIM, 0, rear=True, lo=True, part=mt); hi() and [S.end(.60, .605, -.60, .60, GASKET, 0, rear=True), S.end(.78, .81, -.10, .10, blk, .008, rear=True, depth=.010)]
    m = S.done(.40, WHITE)
    if hi(): # the cab: a seat in the middle, a bar to steer with, dash, floor, door cards
        K.av_liner(m, b, b.u('cw', .03), b.u('rg', -.02), .945, dim(lin('#6d7073'), .75)); gy = lin('#5d6063'); cb(m, (0, .18, .40), (1.10, 1.70, .03), DASHG, 0, mt); [m.quads(mt, [[(s_ * .565, 1.05, .40), (s_ * .59, 1.05, .955), (s_ * .59, -.74, .955), (s_ * .565, -.74, .40)][::-s_]], dim(gy, .75), 0) for s_ in (1, -1)]
        pane(m, mt, [(.57, -.74, .40), (.57, -.74, 1.0), (-.57, -.74, 1.0), (-.57, -.74, .40)], dim(gy, .55)); cb(m, (0, .98, .84), (.98, .30, .20), DASHG, .05, mt); cb(m, (0, .86, .965), (.30, .10, .10), DASHG, .03, mt); cb(m, (0, .812, .97), (.20, .010, .060), lin('#1c2c37'), .004, g)
        back = rot('x', 12, (0, -.28, .62)); cb(m, (0, -.05, .60), (.46, .46, .13), SEATG, .045, mt); K.cbox(m, mt, (0, -.31, .92), (.44, .11, .56), SEATG, .045, back); K.cbox(m, mt, (0, -.31, 1.29), (.25, .08, .16), SEATG, .03, back); cb(m, (0, -.05, .47), (.34, .36, .14), DASHG, .02, mt)
        K.torus(m, mt, (0, 0, 0), .170, .013, lin('#151617'), 16, 5, xf=lambda P: rot('x', -40)(P) + np.array([0, .52, .98])); tb(m, [(0, .52, .98), (0, .80, .74)], .022, DASHG, 6); tb(m, [(-.16, .52, .98), (.16, .52, .98)], .011, lin('#151617'), 4); cb(m, (.40, .25, .56), (.20, .30, .30), lin('#2d3034'), .02, mt)
        K.wiper(m, b, S.H(1.00), .46, S.H(1.08), -.34, 1, .012)
    rm = lin('#c5c8c8'); W = twheel(.265, .155, rm)
    for s_ in (1, -1): m.merge(W, (lambda P, s_=s_: P * np.array([s_, 1, 1.]) + np.array([s_ * .545, -1.0, .265])), s_ < 0)
    m.merge(W, shift((-.01, 1.04, .265))); m.merge(W, lambda P: P * np.array([-1, 1, 1.]) + np.array([.01, 1.04, .265]), True); Q and [cb(m, (s_ * .115, 1.04, .36), (.022, .07, .30), lin('#2a2d30'), .006, mt) for s_ in (1, -1)]
    cb(m, (0, -1.0, .37), (.86, .80, .10), blk, 0, mt); cb(m, (0, .25, .345), (.92, 1.30, .05), blk, 0, mt); cb(m, (0, -1.485, .43), (1.16, .05, .085), TRIM, .015, mt)
    # amber bar on a dark foot, mirrors, tail lamps, a rod for the radio
    cb(m, (0, .02, 1.785), (.62, .17, .035), blk, .012, mt); [cb(m, (s_ * .19, .02, 1.825), (.215, .15, .050), lin('#d77c12'), .018 if hi() else 0) for s_ in (1, -1)]; hi() and cb(m, (0, .02, 1.822), (.13, .14, .042), lin('#8f959a'), .012)
    for s_ in (1, -1):
        Q and tb(m, [(s_ * .575, .90, 1.02), (s_ * .665, .955, 1.055), (s_ * .70, .955, 1.09)], .010, blk, 5); cb(m, (s_ * .70, .955, 1.145), (.115, .055, .150), blk, .022 if hi() else 0, mt); Q and pane(m, g, [(s_ * .70 - .046, .9265, 1.085), (s_ * .70 + .046, .9265, 1.085), (s_ * .70 + .046, .9265, 1.205), (s_ * .70 - .046, .9265, 1.205)], lin('#8093a1'))
        cb(m, (s_ * .535, -1.484, .690), (.115, .035, .225), lin('#17181a'), .012 if hi() else 0, mt)
        for c, h, q in ((K.REDHI, .755, 'lamps'), (AMBER, .690, g), (LAMP, .630, g)): cb(m, (s_ * .535, -1.505, h), (.092, .012, .052), c, .004 if hi() else 0, q)
    if hi(): K.mplate(m, -1.500, .535, -1, 1, None); tb(m, [(-.42, -.66, 1.72), (-.44, -.74, 2.02)], .004, blk, 4)
    return m

# ---------------------------------------------------------------- people on two wheels
def ik(a, b, l1, l2, pole):
    v = b - a; D = np.linalg.norm(v); u = v / D; D = min(D, l1 + l2 - .004); x = (l1 ** 2 - l2 ** 2 + D * D) / (2 * D); y = math.sqrt(max(l1 ** 2 - x * x, 1e-5)); p = np.array(pole, float); p -= u * (p @ u); return a + u * x + p / np.linalg.norm(p) * y
def loft(m, R, cols, part=mt): n = len(R[0]); m.quads(part, [[A[(i + 1) % n], B[(i + 1) % n], B[i], A[i]] for A, B in zip(R, R[1:]) for i in range(n)], np.array([c for c in cols for _ in range(n)]), 75)
def person(m, hip, neck, hands, feet, skin, top, pant, shoe, head='helmet', hair=lin('#2a211c'), helmet=PAINT, knee=(.25, 1, .15), elbow=.75, bag=None, sleeve=True, look=0., bend=.05, gloves=None, hood=None):
    """A seated or standing rider. hands, feet: right then left. head: helmet | full | jet | hair | cap"""
    hip, neck = np.array(hip, float), np.array(neck, float); ax = neck - hip; L = np.linalg.norm(ax); d = ax / L; nr = np.array((0, d[2], -d[1])); n = {2: 11, 1: 7, 0: 5}[Q]; R, C = [], []
    prof = ((-.20, .105, .085), (-.10, .158, .118), (.02, .166, .122), (.05, .176, .128), (.22, .160, .116), (.45, .165, .118), (.68, .188, .122), (.84, .190, .108), (.94, .125, .085), (1.0, .066, .064)) if Q else ((-.18, .12, .09), (.03, .172, .125), (.45, .165, .118), (.82, .19, .11), (1.0, .07, .064)); th = np.linspace(0, 2 * np.pi, n, endpoint=False)
    for t, a, b in prof: c = hip + ax * t + nr * (-bend * 4 * max(t, 0) * (1 - t)); R.append(c + np.sin(th)[:, None] * [a, 0, 0] + np.cos(th)[:, None] * nr * b)
    loft(m, R, [pant if t[0] < (.0 if Q else -.1) else top for t in prof[:-1]]); m.tris(mt, [[R[0][0], R[0][i], R[0][i + 1]] for i in range(1, n - 1)], pant, 0)
    hd = neck + np.array((0, .050 + .06 * d[1], .132 + look)); tb(m, [neck - d * .04, neck + (hd - neck) * .6], [.064, .056], skin, 8, mt, False); hi() and K.torus(m, mt, (0, 0, 0), .060, .017, top, 12, 5, lambda P: rot('x', -math.degrees(math.atan2(d[1], d[2])))(rot('f', 90)(P)) + neck - d * .004)
    egg = lambda X: X * np.stack([1 - .20 * np.clip(-X[:, 2], 0, 1) ** 1.3, 1 - .10 * np.clip(-X[:, 2], 0, 1), np.ones(len(X))], 1)
    if head != 'full':
        bl(m, hd, (.152, .192, .232), skin, 1, 11, 8, warp=egg); bl(m, hd + [0, .097, -.012], (.026, .036, .046), skin, 1, 7, 5) if Q else None
        if hi(): [bl(m, hd + [s * .076, -.012, -.008], (.018, .040, .058), skin, 1, 6, 5) for s in (1, -1)]; [bl(m, hd + [s * .031, .084, .018], (.026, .016, .012), lin('#26211e'), 1, 6, 4) for s in (1, -1)]; bl(m, hd + [0, .088, -.055], (.050, .016, .012), dim(skin, .62), 1, 6, 4)
        if head != 'cap': bl(m, hd + [0, -.028, .022], (.166, .178, .216), hair, .95, 10, 7)
    if head == 'helmet':                                       # open bicycle helmet: shell, dark vents, strap
        w = lambda X: X * np.stack([np.ones(len(X)), np.ones(len(X)), np.where(X[:, 2] < 0, .30, 1.)], 1); bl(m, hd + [0, -.012, .062], (.206, .286, .170), helmet, .88, 14, 8, g, warp=w)
        if hi(): [K.extrude(m, mt, [(hd[1] + .10, hd[2] + .112), (hd[1] + .0, hd[2] + .150), (hd[1] - .10, hd[2] + .116), (hd[1] - .10, hd[2] + .104), (hd[1], hd[2] + .136), (hd[1] + .10, hd[2] + .100)], x - .010, x + .010, INK, 0) for x in (-.045, 0, .045)]; [tb(m, [hd + [s * .088, .01, .05], hd + [s * .070, .035, -.085], hd + [0, .055, -.120]], .005, INK, 4) for s in (1, -1)]
    if head == 'jet':                                          # open-faced helmet with a clear visor pushed up a little
        bl(m, hd + [0, -.018, .024], (.244, .280, .262), helmet, .90, 14, 10, g, warp=lambda X: np.stack([X[:, 0], np.where(X[:, 2] < .32, np.minimum(X[:, 1], .38), X[:, 1]), X[:, 2]], 1)); Q and bl(m, hd + [0, .104, .048], (.200, .060, .070), INK, .7, 10, 5, g); hi() and [tb(m, [hd + [s * .100, .02, -.04], hd + [s * .066, .045, -.105], hd + [0, .058, -.128]], .006, INK, 4) for s in (1, -1)]
    if hood is not None and Q: bl(m, neck - nr * .062 - d * .045, (.215, .120, .165), hood, .8, 11, 6); hi() and [tb(m, [neck + nr * .082 + [s * .035, 0, -.035], neck + nr * .108 + [s * .040, 0, -.16]], .0035, WHITE, 4) for s in (1, -1)]
    if head == 'full':
        bl(m, hd + [0, .0, .012], (.236, .286, .262), helmet, .86, 14, 10, g); bl(m, hd + [0, .024, .020], (.224, .256, .088), INK, .72, 14, 6, g); bl(m, hd + [0, .095, -.062], (.150, .120, .080), INK, .8, 10, 6) if Q else None
    if head == 'cap': bl(m, hd + [0, -.006, .062], (.172, .206, .130), top, .9, 12, 7); cb(m, hd + [0, .125, .058], (.135, .110, .012), top, .005, mt)
    for s, h, f in zip((1, -1), hands, feet):
        h, f = np.array(h, float), np.array(f, float); sh = neck + np.array([s * .168, 0, 0]) - d * .075; e = ik(sh, h, .285, .265, (s * elbow, -.25, -.75)); Q and bl(m, sh + [-s * .006, 0, .002], (.125, .128, .122), top, 1, 9, 6)
        tb(m, [sh, sh + (e - sh) * .5, e], [.058, .051, .044], top, 8, mt, False); c = top if sleeve else skin; Q and bl(m, e, (.090, .090, .090), c, 1, 7, 5) if hi() else None; wr = h - (h - e) / np.linalg.norm(h - e) * .055; tb(m, [e, e + (wr - e) * .45, wr], [.044, .040, .030 if c is skin else .035], c, 8, mt, False); Q and bl(m, h, (.068, .098, .056), gloves if gloves is not None else skin, .85, 7, 5)
        hp = hip + np.array([s * .088, 0, 0]) - d * .02; an = f + np.array([0, -.045, .085]); k = ik(hp, an, .435, .425, (s * knee[0], knee[1], knee[2])); tb(m, [hp + d * .05 - (k - hp) * .04, hp + (k - hp) * .30, hp + (k - hp) * .8, k], [.098, .090, .064, .058], pant, 8, mt, False); hi() and bl(m, k, (.118, .118, .118), pant, 1, 7, 5); tb(m, [k, k + (an - k) * .3, k + (an - k) * .85, an], [.057, .057, .043, .044], pant, 8, mt)
        bl(m, f + [0, .028, .044], (.092, .262, .086), shoe, .68, 9, 5); Q and cb(m, f + [0, .028, .008], (.090, .262, .020), WHITE, .006, mt)
    if bag is not None:                                        # courier's square bag or a rucksack on the back
        c, s, col = bag; c = hip + ax * c - nr * -(-.115 - s[1] / 2) if 0 else hip + ax * c - nr * (.082 + s[1] / 2 + bend); a = math.degrees(math.atan2(d[1], d[2])); k = Mesh(); cb(k, (0, 0, 0), s, col, .035, mt); hi() and [cb(k, (0, -s[1] / 2 - .004, z), (s[0] * .8, .01, .022), lin('#d9dcd8'), 0, mt) for z in (-s[2] * .22, s[2] * .25)]; m.merge(k, lambda P: rot('x', -a)(P) + c); hi() and [tb(m, [neck + [t * .105, -.06, .0], hip + ax * .80 + nr * (.108 - bend * .6) + [t * .125, 0, 0], hip + ax * .42 + nr * (.112 - bend) + [t * .150, 0, 0]], .014, INK, 5) for t in (1, -1)]
SK = [lin(c) for c in ('#b98763', '#8a5a3c', '#d9ab86', '#6b4630')]
def bw(m, f, r, w=.042, sp=12, rim=lin('#9da2a6'), hub=.03, h=None):          # spoked wheel
    mv = shift((0, f, h if h is not None else r)); t = w * .5
    if Q == 0: lt(m, [(-t, r * .86), (-t, r), (t, r), (t, r * .86)], 9, RUB, mv); lt(m, [(t, r * .86), (-t, r * .86)], 9, rim, mv); return
    lt(m, [(-t * .7, r - 1.8 * t), (-t, r - t), (-t * .55, r - .12 * t), (0, r), (t * .55, r - .12 * t), (t, r - t), (t * .7, r - 1.8 * t)] if hi() else [(-t, r - 1.8 * t), (-t * .7, r), (t * .7, r), (t, r - 1.8 * t)], 40, RUB, mv, mt, 60); lt(m, [(t * .7, r - 1.8 * t), (t * .5, r - 2.7 * t), (-t * .5, r - 2.7 * t), (-t * .7, r - 1.8 * t)], 40, rim, mv, mt, 60)
    if hi(): lt(m, [(-.045, 0), (-.045, hub), (.045, hub), (.045, 0)], 10, TRIM, mv)
    for i in range(sp if hi() else 5):
        a = 2 * math.pi * i / (sp if hi() else 5); x = .035 if i % 2 else -.035; q = lambda R, b: np.array([0, f + R * math.sin(b), (h if h is not None else r) + R * math.cos(b)]); p0, p1 = q(hub * .8, a + .8) + [x, 0, 0], q(r - 2.5 * t, a); e = np.cross(p1 - p0, [1, 0, 0]); e *= (.0030 if hi() else .005) / np.linalg.norm(e); z = [p0 - e, p0 + e, p1 + e, p1 - e]; m.quads(mt, [z, z[::-1]], rim, 0)
def bars(m, f, h, w=.30, back=.10, rise=.02, col=RUB):
    out = []
    for s in (1, -1): tb(m, [(0, f, h), (s * w * .5, f + .01, h + rise * .7), (s * w * .8, f - back * .5, h + rise), (s * w, f - back, h + rise)], .0115, STEEL, 7, mt, False); tb(m, [(s * w * .74, f - back * .4, h + rise), (s * w * 1.04, f - back * 1.08, h + rise)], .017, col, 8); Q and tb(m, [(s * w * .62, f + .035, h + rise), (s * w * .95, f - back * .45, h + rise - .012)], .005, STEEL, 4); out.append((s * w * .90, f - back * .78, h + rise + .012))
    return out
def pedals(m, f, h, ph, R=.17, w=.095):
    lt(m, [(.040, .088), (.048, .088), (.048, .045), (.048, 0)], 16, STEEL, shift((0, f, h))); o = []
    for s, t in ((1, ph), (-1, ph + math.pi)): p = np.array((s * .068, f + R * math.sin(t), h + R * math.cos(t))); tb(m, [(s * .055, f, h), p], .010, STEEL, 6); cb(m, p + [s * .055, 0, 0], (.095, .075, .022), RUB, .006, mt); o.append(p + [s * .055, 0, .012])
    return o
def mud(m, f, r, a0, a1, w, col, h=None):
    n = {2: 10, 1: 5, 0: 3}[Q]; h = r - .035 if h is None else h; c = [(f + r * math.sin(t), h + r * math.cos(t)) for t in np.linspace(a0, a1, n)]; Z = [[(-w, *p), (w, *p), (w, *q), (-w, *q)] for p, q in zip(c, c[1:])]; m.quads(g, Z, col, 60); m.quads(g, [z[::-1] for z in Z], dim(col, .45), 60)
def saddle(m, f, h, L=.27, w=.17): bl(m, (0, f, h), (w, L, .070), RUB, .8, 12, 6, warp=lambda X: X * np.stack([.62 - .42 * X[:, 1], np.ones(len(X)), np.ones(len(X))], 1))

def soft(P, times=2):                                            # an outline with its corners cut round, the more often the rounder
    P = np.array(P, float)
    for _ in range(times): N = np.roll(P, -1, 0); P = np.stack([P * .78 + N * .22, P * .22 + N * .78], 1).reshape(-1, 2)
    return [tuple(p) for p in P]
def ebike(rider=False):
    """Share e-bike of our own: one deep swept frame beam with the battery inside, ivory with marigold panels, small front tray."""
    m = Mesh(); F, R, r = .58, -.53, .335; iv, ac, alu = lin('#ece7da'), lin('#e8a21c'), lin('#a7acb0'); near = hi() and not rider; [bw(m, f, r, .052, 24 if near else 14, alu if Q else lin('#33373b')) for f in (F, R)]
    beam = [(.44, .86), (.36, .90), (.10, .555), (-.10, .46), (-.24, .46), (-.27, .36), (-.20, .245), (-.02, .235), (.18, .36), (.36, .60)]; panel = [(.33, .74), (.29, .78), (.08, .50), (-.03, .44), (-.02, .34), (.12, .42)]
    if hi(): ch(m, soft(beam), .043, .016, iv, g, smooth=50); [ch(m, soft(panel, 1), .0035, .002, ac, g, s * .0435, None, 50) for s in (1, -1)]
    elif Q: ex(m, beam, -.040, .040, iv, g, 50); ex(m, panel, -.044, .044, ac, g, 50)
    else: ex(m, [(.44, .86), (.36, .90), (-.24, .46), (-.20, .245), (-.02, .235), (.36, .60)], -.040, .040, iv, g, 50)
    tb(m, [(0, -.215, .42), (0, -.245, .60)], .030, iv, 14, g); tb(m, [(0, -.24, .58), (0, -.285, .85)], .015, CHROME, 12); saddle(m, -.31, .885); tb(m, [(0, .43, .70), (0, .375, .93), (0, .345, 1.05)], [.034, .032, .018], iv, 14, g)
    for s in (1, -1): tb(m, [(s * .035, .44, .72), (s * .050, .50, .52), (s * .050, F, r)], .015, iv, 10, g); tb(m, [(s * .035, -.18, .30), (s * .060, R, r)], .015, iv, 9, g); tb(m, [(s * .020, -.24, .58), (s * .060, R, r)], .010, iv, 8, g) if Q else None
    if Q: [ex(m, [(R + .30 * math.sin(t), r + .30 * math.cos(t)) for t in np.linspace(-1.2, 1.0, 22 if hi() else 9)] + [(R + .10, r + .02), (R - .10, r + .02)], s * .056 - .003, s * .056 + .003, ac, g, 0) for s in (1, -1)]
    [fender(m, f, .366, r, a, b, .034, iv, .024) if Q else mud(m, f, .368, a, b, .034, iv, r) for f, a, b in ((F, -1.15, .65), (R, -1.65, .70))]; hn = bars(m, .345, 1.04, .30, .15, .02); ft = pedals(m, -.10, .30, 1.35 if rider else .9)
    y = .66; cb(m, (0, y, .80), (.30, .26, .018), RUB, .007, mt)
    for s in (1, -1): cb(m, (s * .150, y, .86), (.012, .27, .13), RUB, .005, mt)
    cb(m, (0, y + .13, .86), (.31, .012, .13), RUB, .005, mt); cb(m, (0, y - .13, .92), (.31, .012, .25), RUB, .005, mt); cb(m, (0, y + .145, .80), (.10, .03, .045), DRL, .01); cb(m, (0, -.905, .52), (.07, .02, .04), RED, .006); lt(m, [(-.055, 0), (-.055, .078), (-.048, .085), (.048, .085), (.055, .078), (.055, 0)], 24, TRIM, shift((0, R, r)))
    if hi(): cb(m, (0, .335, 1.085), (.075, .06, .02), INK, .006, mt); tb(m, [(-.03, .42, .95), (-.06, .50, .86), (-.03, .47, .70)], .005, INK, 6); lt(m, [(-.05, .02), (-.04, .035), (.04, .035), (.05, .02)], 16, INK, shift((0, F, r))); cb(m, (.0, -.30, .775), (.05, .03, .06), INK, .008, mt)
    if near:                                                     # what one sees from the kerb: rolled rim of the tray and its straps, screws, code to scan, chain case, nuts, reflectors, cables, the number
        tb(m, [(-.155, y - .13, .932), (-.155, y + .135, .932), (.155, y + .135, .932), (.155, y - .13, .932)], .007, INK, 8); [tb(m, [(x, y - .137, 1.03), (x * .9, y - .03, 1.0), (x, y + .137, .925)], .0035, lin('#3d4145'), 5) for x in (-.09, .09)]; tb(m, [(-.155, y - .137, 1.045), (.155, y - .137, 1.045)], .007, INK, 8)
        code_(m, (0, -.905, .60), (1, 0, 0), (0, 0, 1), .042); m.quads(g, [[(-.034, .385, 1.0962), (.034, .385, 1.0962), (.034, .350, 1.0962), (-.034, .350, 1.0962)][::-1]], lin('#9fd8c4'), 0); lt(m, [(-.004, 0), (-.004, .010), (.004, .010), (.004, 0)], 8, ac, shift((.02, .32, 1.095)))
        ch(m, soft([(-.02, .36), (-.12, .372), (-.50, .392), (-.565, .36), (-.565, .31), (-.50, .285), (-.12, .238), (-.02, .245)], 1), .006, .003, lin('#d5d0c2'), g, .062, None, 50)
        for f in (F, R): [lt(m, [(-.007, 0), (-.007, .012), (.007, .012), (.007, 0)], 6, STEEL, shift((s * .068, f, r))) for s in (1, -1)]; [cb(m, (s * .008, f + .235 * math.sin(a), r + .235 * math.cos(a)), (.004, .03, .05), AMBER, .001, g) for a in (.5, 3.64) for s in (1, -1)]
        for s in (1, -1): tb(m, [(s * .20, .335, 1.055), (s * .10, .44, 1.02), (s * .03, .455, .92), (s * .045, .47, .66), (s * .052, .55, .44)], .003, INK, 5); [lt(m, [(-.0015, 0), (-.0015, .006), (.0015, .006), (.0015, 0)], 8, STEEL, shift((s * .048, f, h))) for f, h in ((.30, .745), (.0, .40), (.11, .45))]
        bl(m, (.10, .352, 1.075), (.034, .034, .024), CHROME, 1, 12, 7, g); tb(m, [(0, -.262, .70), (0, -.266, .712)], .0215, INK, 14, mt)
    if not rider: tb(m, [(-.05, -.28, .30), (-.15, -.31, .010)], .011, TRIM, 8); return m
    person(m, (0, -.27, 1.00), (0, -.03, 1.50), hn, ft, SK[0], lin('#3d5570'), lin('#26282d'), lin('#e2e0da'), 'helmet', helmet=PAINT, bag=(.55, (.29, .15, .40), lin('#2a2d31')), bend=.03); return m
def cyclist():
    """Own bicycle: diamond frame, dropped shoulders, helmet; frame and helmet take the paint colour."""
    m = Mesh(); F, R, r = .56, -.47, .34; bw(m, F, r, .034, 14); bw(m, R, r, .034, 14); H0, H1, S, B = np.array((0, .375, .72)), np.array((0, .335, .885)), np.array((0, -.20, .83)), np.array((0, -.055, .275)); fr = PAINT
    for a, b, q in ((H1 - [0, 0, .03], S - [0, 0, .06], .0165), (H0, B, .021), (S, B, .017), (H0 - [0, 0, .02], H1 + [0, 0, .03], .022)): tb(m, [a, b], q, fr, 10, g)
    for s in (1, -1): tb(m, [(s * .030, .385, .70), (s * .046, .46, .50), (s * .048, F, r)], [.014, .013, .010], fr, 8, g); tb(m, [(s * .030, -.085, .275), (s * .058, R, r)], .010, fr, 6, g); tb(m, [(s * .014, -.195, .80), (s * .058, R, r)], .0085, fr, 6, g)
    tb(m, [S - [0, 0, .03], S + [0, -.035, .13]], .0135, CHROME, 8); saddle(m, -.255, .975, .27, .145); tb(m, [H1, (0, .325, .95), (0, .41, .985)], .015, INK, 8); hn = bars(m, .41, .985, .275, .05, .0); ft = pedals(m, -.055, .275, .75); lt(m, [(.03, 0), (.035, .042), (.045, .042), (.05, 0)], 12, STEEL, shift((0, R, r))); cb(m, (0, -.245, .87), (.032, .022, .045), RED, .006); cb(m, (0, .455, .975), (.04, .035, .035), DRL, .008)
    if hi(): [tb(m, [(.045, -.055, .275 + z), (.045, R, r + z * .5)], .004, STEEL, 4) for z in (.085, -.085)]; tb(m, [(.0, .16, .52), (.0, .235, .60)], .036, lin('#cfd4d6'), 10); [tb(m, [(0, .45, .97), (s * .03, .50, .86), (s * .03, .45, .72)], .004, INK, 4) for s in (1, -1)]
    person(m, (0, -.235, 1.05), (0, .155, 1.475), hn, ft, SK[2], lin('#c8c3b4'), lin('#2b3340'), lin('#3a3d42'), 'helmet', bag=(.60, (.28, .14, .42), lin('#384a3f')), bend=.055, look=-.005); return m
def cargobike():
    """Front-loader cargo bike: long wheelbase, box ahead of the bars, courier in a hi-vis vest."""
    m = Mesh(); F, R, rf, r = 1.17, -.75, .26, .33; fr = PAINT; bw(m, F, rf, .055, 12, h=rf); bw(m, R, r, .055, 14); mud(m, F, rf + .035, -1.1, 1.0, .036, INK, rf); mud(m, R, r + .035, -1.6, .6, .036, INK, r)
    tb(m, [(0, .82, .62), (0, .70, .30), (0, .30, .24), (0, -.28, .28)], .027, fr, 10, g); tb(m, [(0, -.28, .28), (0, -.44, .84)], .020, fr, 10, g); tb(m, [(0, .02, .92), (0, .04, .60), (0, .12, .27)], .022, fr, 10, g); tb(m, [(0, -.39, .66), (0, .03, .74)], .018, fr, 8, g)
    for s in (1, -1): tb(m, [(s * .04, .86, .60), (s * .055, 1.02, .52), (s * .055, F, rf)], .013, fr, 8, g); tb(m, [(s * .03, -.30, .28), (s * .058, R, r)], .011, fr, 6, g); tb(m, [(s * .015, -.42, .78), (s * .058, R, r)], .009, fr, 6, g)
    b0 = lin('#c39a63'); ex(m, [(.86, .98), (.16, .98), (.20, .36), (.76, .36)], -.29, .29, b0, mt, 0); cb(m, (0, .51, 1.0), (.64, .78, .05), INK, .015, mt); hi() and [cb(m, (s * .295, .50, .72), (.008, .52, .10), WHITE, 0, mt) for s in (1, -1)]; cb(m, (0, .872, .80), (.05, .03, .05), DRL, .008)
    tb(m, [(0, -.44, .82), (0, -.475, .93)], .0135, CHROME, 8); saddle(m, -.50, .965); tb(m, [(0, .02, .92), (0, -.02, 1.04)], .016, INK, 8); hn = bars(m, -.02, 1.05, .30, .13, .02); ft = pedals(m, -.28, .28, .95); cb(m, (0, -.20, .30), (.10, .20, .13), INK, .03, mt); cb(m, (0, -1.115, .50), (.06, .02, .04), RED, .006)
    person(m, (0, -.48, 1.045), (0, -.22, 1.535), hn, ft, SK[1], lin('#c9d13a'), lin('#33373d'), lin('#24262a'), 'helmet', helmet=WHITE, bend=.03, gloves=INK); return m
def ch(m, poly, w, b, col, part=g, x=0., side=None, smooth=40):
    """An outline (f,h) of half width w with its edges broken by b; side: another colour for the two flanks."""
    P = np.array(poly, float); a = (P[:, 0] * np.roll(P[:, 1], -1) - P[:, 1] * np.roll(P[:, 0], -1)).sum(); P = P if a > 0 else P[::-1]; n = len(P)
    if Q == 0 or b <= 0: ex(m, P, x - w, x + w, col, part, smooth); return
    d = np.roll(P, -1, 0) - P; d /= np.linalg.norm(d, axis=1)[:, None]; N = np.stack([-d[:, 1], d[:, 0]], 1); M = N + np.roll(N, 1, 0); M /= np.maximum(np.linalg.norm(M, axis=1)[:, None], 1e-6); I = P + M * (b / np.clip((M * N).sum(1), .5, 1))[:, None]
    ring = lambda R, X: np.concatenate([np.full((n, 1), x + X), R], 1); L = [ring(I, -w), ring(P, -w + b), ring(P, w - b), ring(I, w)]; q = []
    for A, B in zip(L, L[1:]): q += [[B[i], B[(i + 1) % n], A[(i + 1) % n], A[i]] for i in range(n)]
    v, _, F, *_ = K.delaunay_2d_cdt([tuple(p) for p in I], [], [tuple(range(n))], 1, 1e-6); v = np.array([tuple(z) for z in v]); T = []
    m.quads(part, np.array(q)[:, ::-1], col, smooth)
    for f in F: z = v[list(f)]; z = z if (z[1][0] - z[0][0]) * (z[2][1] - z[0][1]) > (z[1][1] - z[0][1]) * (z[2][0] - z[0][0]) else z[::-1]; T += [[(x + w, *e) for e in z], [(x - w, *e) for e in z[::-1]]]
    m.tris(part, T, col if side is None else side, 0)
def fleck(m, L, col, seed=1, part=mt):
    """Scuffs: small ragged marks. L: (point, along, across, how many, spread along, spread across), lying just off the surface."""
    if Q < 2: return
    rg = np.random.default_rng(seed); q = []
    for p, u, v, n, su, sv in L:
        p, u, v = (np.array(t, float) for t in (p, u, v))
        for _ in range(n): c = p + u * (rg.random() - .5) * su + v * (rg.random() - .5) * sv; a, b = u * rg.uniform(.004, .022), v * rg.uniform(.0012, .0045); k = u * rg.uniform(-.004, .004); q.append([c - a - b, c + a - b * .4, c + a * .8 + b + k, c - a * .7 + b * .8 + k])
    m.quads(part, q, col, 0)
def flank(m, X, P, col, part=mt):                            # flat patch (f,h) on the side at x = X, facing away from the middle
    a = sum(p[0] * q[1] - p[1] * q[0] for p, q in zip(P, P[1:] + P[:1])); P = P if (a > 0) == (X > 0) else P[::-1]; m.tris(part, [[(X, *P[0]), (X, *P[i]), (X, *P[i + 1])] for i in range(1, len(P) - 1)], col, 0)
def code_(m, c, ux, uz, s, seed=5):                             # the square code one scans, on a white plate
    if Q < 2: return
    ux, uz, c = np.array(ux, float), np.array(uz, float), np.array(c, float); n = np.cross(ux, uz); e = lambda a, b, h, k: [c + ux * a + uz * b + n * k, c + ux * (a + h) + uz * b + n * k, c + ux * (a + h) + uz * (b + h) + n * k, c + ux * a + uz * (b + h) + n * k]; m.quads(mt, [e(-s / 2, -s / 2, s, 0)], WHITE, 0); u = s / 9; rg = np.random.default_rng(seed); q = []
    for i in range(7):
        for j in range(7):
            f = (i < 2 or i > 4) and (j < 2 or j > 4) and not (i > 4 and j < 2)
            if f or rg.random() < .42: q.append(e(-s / 2 + u * (i + 1), -s / 2 + u * (j + 1), u, .0006))
    m.quads(mt, q, INK, 0)
def grime(m, top=.34, k=.62, seed=7):
    """Street dust: everything near the ground is darker and browner, unevenly."""
    rg = np.random.default_rng(seed); w = rg.uniform(-9, 9, (3, 3))
    for part, L in m.p.items():
        if part in ('glass', 'lamps'): continue
        for i, (P, N, C) in enumerate(L):
            h = np.clip(P[..., 2] / top, 0, 1); z = (np.sin(P @ w[0]) + np.sin(P @ w[1] * 1.7)) * .25 + .5; f = 1 - (1 - h) ** 1.4 * (1 - k) * (.7 + .6 * z); C = C.copy(); C[..., 0] *= f; C[..., 1] *= f ** 1.06; C[..., 2] *= f ** 1.18; L[i] = (P, N, C)
    return m
def fender(m, f, r, h, a0, a1, w, col, skirt=.028, part=g):      # mudguard with a turned-down edge and a thickness one can see
    n = {2: 11, 1: 6, 0: 3}[Q]; A = np.linspace(a0, a1, n); prof = [(-w, r - skirt), (-w, r - .006), (-w * .72, r), (w * .72, r), (w, r - .006), (w, r - skirt)] if Q else [(-w, r - skirt), (-w, r), (w, r), (w, r - skirt)]
    X = lambda q, t, d=0.: (q[0] * (1 - d * 3), f + (q[1] - d) * math.sin(t), h + (q[1] - d) * math.cos(t)); Z = [[X(p, a), X(q, a), X(q, b), X(p, b)] for a, b in zip(A, A[1:]) for p, q in zip(prof, prof[1:])]
    m.quads(part, Z, col, 60); m.quads(mt, [[X(p, b, .004), X(q, b, .004), X(q, a, .004), X(p, a, .004)] for a, b in zip(A, A[1:]) for p, q in zip(prof, prof[1:])], dim(col, .30) if col[3] == 0 else lin('#2a2723'), 60)
def hub(m, f, r, w, disc=None, n=24, spokes=0, k=.66):          # small fat wheel: profiled tyre, turned rim, closed hub (motor) or short cast spokes
    mv = shift((0, f, r)); t = w / 2; rim = lin('#a9adb0')
    if Q == 0: lt(m, [(-t, 0), (-t, r), (t, r), (t, 0)], 9, RUB, mv); return
    lt(m, [(-t * .74, r * k), (-t, r * (k + .10)), (-t * .98, r * .88), (-t * .70, r * .965), (-t * .28, r), (t * .28, r), (t * .70, r * .965), (t * .98, r * .88), (t, r * (k + .10)), (t * .74, r * k)] if hi() else [(-t * .74, r * k), (-t, r * .84), (-t * .5, r), (t * .5, r), (t, r * .84), (t * .74, r * k)], n, RUB, mv, mt, 55)
    if hi(): m.quads(mt, [[(s * t * .30 - .002, f + r * 1.0008 * math.sin(a), r + r * 1.0008 * math.cos(a)), (s * t * .30 + .002, f + r * 1.0008 * math.sin(a), r + r * 1.0008 * math.cos(a)), (s * t * .30 + .002, f + r * 1.0008 * math.sin(a + .40), r + r * 1.0008 * math.cos(a + .40)), (s * t * .30 - .002, f + r * 1.0008 * math.sin(a + .40), r + r * 1.0008 * math.cos(a + .40))] for i, a in enumerate(np.arange(0, 6.2, .449)) for s in (-1, 1) if i % 2 == (s > 0)], lin('#0c0c0d'), 0)
    dk = disc if disc is not None else lin('#33373b'); s_ = [(t * .74, r * k), (t * .66, r * (k - .05)), (t * .42, r * (k - .09)), (t * .50, r * .30), (t * .80, r * .26), (t * .80, 0)]; c_ = [rim, dim(rim, .6), dk, dk, dim(dk, 1.5)]
    lt(m, s_, n, c_, mv, mt, 30); lt(m, [(-x, y) for x, y in s_[::-1]], n, c_[::-1], mv, mt, 30)
    if hi():
        for s in (1, -1): [flank(m, s * (t * .53 + .001), [(f + r * .42 * math.sin(a) + .0045 * math.cos(b), r + r * .42 * math.cos(a) + .0045 * math.sin(b)) for b in np.arange(0, 6.2, 1.5708)], CHROME) for a in np.arange(0, 6.2, 1.2566)]; lt(m, [(-.006, 0), (-.006, .010), (.006, .010), (.006, 0)], 6, STEEL, shift((s * t * .92, f, r)))
    if spokes and Q: [tb(m, [(s * t * .56, f + r * .22 * math.sin(a), r + r * .22 * math.cos(a)), (s * t * .60, f + r * k * .96 * math.sin(a + .2), r + r * k * .96 * math.cos(a + .2))], [r * .075, r * .055], rim, 5, mt, False) for a in np.arange(0, 6.2, 2 * math.pi / spokes) for s in (1, -1)]

def scooter(rider=0):
    """Share stand-up scooter of our own: a straight oval stem and tail guard in the fleet's colour, dark deck with an aluminium edge, fat ten-inch tyres, two-bladed fork."""
    m = Mesh(); dk, alu = lin('#2b2e32'), lin('#8f9498'); F, R, rf, rr = .545, -.47, .127, .116; A, B = np.array((0, .500, .300)), np.array((0, .392, 1.085)); ax = lambda t: A + (B - A) * t; n_ = np.array([0, .9907, .1363])
    hub(m, F, rf, .056, None, 18, 5, .60); hub(m, R, rr, .058, lin('#3c4044'), 18, k=.70)
    # deck: dark tray, bright worn edge, ribbed mat, a battery lid with screws, side reflectors
    ch(m, [(.350, .152), (-.300, .152), (-.372, .148), (-.400, .132), (-.392, .112), (-.310, .092), (.250, .092), (.372, .118)], .092, .012, dk, mt); cb(m, (0, -.012, .134), (.192, .620, .016), alu, .004, g); cb(m, (0, -.022, .1545), (.158, .620, .007), RUB, .003, mt)
    if hi(): m.quads(mt, [[(x0, f - .0035, .1585), (x0 + .062, f - .0035, .1585), (x0 + .062, f + .0035, .1585), (x0, f + .0035, .1585)] for f in np.arange(-.31, .275, .036) for x0 in (-.070, .008)], lin('#34373a'), 0); [cb(m, (s * .0965, f, .134), (.003, .060, .010), c, 0) for s in (1, -1) for f, c in ((.22, AMBER), (-.27, RED))]
    fleck(m, [((s * .0966, -.02, .134), (0, 1, 0), (0, 0, 1), 16, .55, .012) for s in (1, -1)] + [((s * .0926, .02, .108), (0, 1, 0), (0, 0, 1), 12, .55, .018) for s in (1, -1)], lin('#c4c7c9'), 2); fleck(m, [((0, -.02, .1588), (0, 1, 0), (1, 0, 0), 14, .5, .13)], lin('#5a5853'), 3)
    # neck and head
    ch(m, [(.285, .104), (.385, .122), (.452, .196), (.512, .292), (.520, .388), (.466, .394), (.442, .300), (.398, .222), (.345, .168), (.285, .156)], .027, .009, PAINT, g); Q and [tb(m, [(s * .030, .335, .128), (s * .030, .430, .215)], .006, dk, 5) for s in (1, -1)]
    tb(m, [ax(.0), ax(.12)], [.041, .040], dk, 10, mt); tb(m, [ax(.12), ax(.985)], [.0335, .0285], PAINT, 12, g, True, .82); tb(m, [ax(.115), ax(.30)], [.0375, .0362], dk, 12, mt, True, .82)
    if hi():
        p = ax(.60) - n_ * .0312; code_(m, p, (1, 0, 0), (B - A) / np.linalg.norm(B - A), .040); p = ax(.70) - n_ * .0304; m.quads(mt, [[p + np.array([a, 0, 0]) + (B - A) * b for a, b in ((-.014, -.006), (.014, -.006), (.014, .006), (-.014, .006))]], INK, 0)
        for t, w in ((.44, .016), (.455, .016), (.47, .009)): q = ax(t) + n_ * .0322; m.quads(mt, [[q + np.array([w, 0, 0]), q + np.array([-w, 0, 0]), q + np.array([-w, 0, 0]) + (B - A) * .006, q + np.array([w, 0, 0]) + (B - A) * .006]], WHITE, 0)
        q = ax(.335) + n_ * .0335; m.quads(g, [[q + np.array([a, 0, 0]) + (B - A) * b for a, b in ((.012, -.012), (-.012, -.012), (-.012, .012), (.012, .012))]], lin('#dfe5e8'), 0)
    fleck(m, [(ax(.50) + n_ * .0322, (B - A) / .79, (1, 0, 0), 4, .5, .010), (ax(.5) + [.0268, 0, 0], (B - A) / .79, (0, 1, 0), 8, .55, .018), (ax(.5) - [.0268, 0, 0], (B - A) / .79, (0, 1, 0), 8, .55, .018)], lin('#57524a'), 4)
    # fork, front guard
    cb(m, ax(-.03) + [0, .006, 0], (.106, .052, .030), dk, .010, mt)
    for s in (1, -1): tb(m, [(s * .044, .508, .282), (s * .046, .532, .190), (s * .044, F + .002, .118)], [.0135, .0125, .015], dk, 9, mt); hi() and tb(m, [(s * .044, .512, .262), (s * .045, .526, .205)], .0165, INK, 9, mt)
    fender(m, F, rf + .020, rf, -1.05, .85, .034, dk, .020, mt)
    # handlebar, display, lamp, bell, levers, cables
    hn = bars(m, .390, 1.098, .262, .045, .004); ch(m, [(.445, 1.082), (.440, 1.112), (.415, 1.128), (.335, 1.118), (.325, 1.100), (.352, 1.080)], .038, .008, dk, mt); cb(m, (0, .372, 1.1235), (.052, .052, .003), INK, 0, g, rot('x', 7, (0, .372, 1.1235)))
    cb(m, (0, .450, 1.066), (.056, .030, .040), INK, .010, mt); lt(m, [(0, .0165), (.0025, .0135), (.0005, .0125), (.0005, 0)], 12, [BUCKET, BUCKET, DRL], lambda P: np.stack([-P[:, 1], P[:, 0] + .4652, P[:, 2] + 1.066], 1), g)
    if hi():
        m.quads(g, [[(-.018, .356, 1.1238), (.018, .356, 1.1238), (.018, .388, 1.1282), (-.018, .388, 1.1282)]], lin('#9fd8c4'), 0); bl(m, (-.095, .397, 1.120), (.036, .036, .026), CHROME, 1, 9, 5, g); cb(m, (.100, .378, 1.104), (.022, .030, .026), INK, .005, mt); tb(m, [(-.17, .418, 1.096), (-.09, .474, 1.03), (-.02, .456, .93), (-.012, .440, .86)], .0032, INK, 5); tb(m, [(.17, .418, 1.096), (.08, .470, 1.04), (.016, .452, .95), (.010, .440, .88)], .0032, INK, 5); [lt(m, [(-.004, 0), (-.004, .0185), (.004, .0185), (.004, 0)], 9, alu, shift((s * .276, .343, 1.103))) for s in (1, -1)]
    # tail guard with stays and lamp, rear arms
    fender(m, R, rr + .022, rr, -1.50, .95, .036, PAINT, .024); [tb(m, [(s * .062, -.330, .120), (s * .048, R, rr)], [.013, .015], dk, 7, mt) for s in (1, -1)]; hi() and [tb(m, [(s * .042, R - .010, rr + .008), (s * .0375, R - .085, rr + .085)], .0042, STEEL, 5) for s in (1, -1)]
    cb(m, (0, R - .134, rr + .066), (.052, .018, .026), RED, .005, g, rot('x', 22, (0, R - .134, rr + .066))); fleck(m, [((0, R - .02, rr + .1385), (0, 1, 0), (1, 0, 0), 9, .07, .05)], lin('#8a8378'), 6); hi() and tb(m, [(.05, -.34, .118), (.066, -.40, .105), (.050, R + .02, rr)], .0035, INK, 5)
    if not rider:                                                # leaning on its side stand; the cable lock hangs in its clip
        tb(m, [(-.070, .115, .100), (-.118, .135, .040), (-.150, .142, .006)], [.0085, .0075, .0075], alu, 7); Q and cb(m, (-.156, .144, .005), (.040, .026, .008), INK, .002, mt); p = ax(.22)
        if Q: tb(m, [p + [.030, -.005, .02], p + [.058, -.030, -.05], p + [.060, -.050, -.17], p + [.040, -.045, -.235], p + [.018, -.030, -.18], p + [.030, -.015, -.05]], .0052, lin('#3a3d40'), 6); cb(m, p + [.036, -.004, .025], (.030, .036, .050), INK, .007, mt)
        return grime(m)
    if rider == 1: person(m, (0, -.13, 1.075), (0, -.055, 1.62), hn, [(.052, .10, .160), (-.050, -.19, .160)], SK[3], lin('#b7ad97'), lin('#2c3340'), lin('#e5e3de'), 'hair', hair=lin('#17120f'), knee=(.22, 1, 0), hood=lin('#a79d87'), bag=(.50, (.27, .13, .38), lin('#30343a')), bend=.015)
    else: person(m, (0, -.13, 1.045), (0, -.050, 1.565), hn, [(.050, -.19, .160), (-.052, .10, .160)], SK[2], lin('#3f4b46'), lin('#8b8f96'), lin('#26282c'), 'helmet', helmet=lin('#e9e9e4'), hair=lin('#4a3324'), knee=(.20, 1, 0), hood=lin('#36413c'), bend=.012)
    return grime(m)
def centre(m, d=.11): o = Mesh(); o.merge(m, shift((0, d, 0))); return o
def moped(rider=False):
    """Share electric moped of our own: flat slab shield with one light bar, straight floor, wedge-shaped battery pod, hub motor, helmet case on the carrier."""
    m = Mesh(); F, R, r = .640, -.590, .222; dk, md, alu = lin('#26292d'), lin('#4a4f54'), lin('#9da2a6'); wl = lin('#f1f0ea')
    hub(m, F, r, .095, lin('#23262a'), 22, 5, .60); hub(m, R, r, .110, lin('#5b6065'), 22, 0, .62)
    if hi(): [lt(m, [(x - .002, r * .47), (x + .002, r * .47), (x + .002, r * .33), (x - .002, r * .33), (x - .002, r * .47)], 22, alu, shift((0, F, r)), mt, 20) for x in (.052,)]; cb(m, (.055, F - .075, r + .055), (.030, .050, .070), INK, .008, mt)
    # front leg, guard
    for s in (1, -1): tb(m, [(s * .070, F - .004, r), (s * .070, .566, .455)], [.0215, .0235], dk, 10, mt); tb(m, [(s * .070, .566, .455), (s * .052, .530, .600)], .0165, alu, 8)
    fender(m, F, r + .030, r, -.95, .75, .062, PAINT, .035); hi() and [tb(m, [(s * .060, F - .10, r + .20), (s * .072, F - .035, r + .10)], .006, dk, 5) for s in (1, -1)]
    # shield: outer slab in the fleet's colour, dark centre panel, light bar, two small square lamps
    fw = [(.520, .330), (.582, .560), (.545, .900), (.505, .955), (.470, .950), (.500, .600), (.448, .330)]; ch(m, fw, .205, .034, PAINT); ch(m, [(.452, .345), (.498, .600), (.468, .940), (.448, .930), (.474, .600), (.420, .345)], .190, .008, dk, mt)
    fr = lambda h: float(np.interp(h, [.33, .56, .90, .955], [.520, .582, .545, .505])) + .0015
    if Q:
        def pn(x0, x1, h0, h1, col, d=0., part=g): hs = [h0, *([.56] if h0 < .55 and h1 > .57 else []), h1]; [m.quads(part, [[(x1, fr(a) + d, a), (x0, fr(a) + d, a), (x0, fr(b) + d, b), (x1, fr(b) + d, b)]], col, 0) for a, b in zip(hs, hs[1:])]
        pn(-.095, .095, .400, .890, INK, .001); pn(-.150, .150, .838, .858, BUCKET, .002); pn(-.144, .144, .842, .854, DRL, .004)
        for s in (1, -1): cb(m, (s * .042, fr(.775) + .004, .775), (.062, .020, .056), BUCKET, .008); pn(s * .042 - .022, s * .042 + .022, .754, .796, LENS, .0145); hi() and pn(s * .042 - .011, s * .042 + .011, .764, .786, LAMP, .0155); cb(m, (s * .188, .556, .800), (.030, .030, .060), AMBER, .008)
        if hi(): pn(-.050, .050, .560, .600, wl, .0025); pn(-.040, -.012, .570, .590, INK, .004); pn(-.004, .040, .583, .590, INK, .004); pn(-.004, .028, .570, .577, INK, .004); [pn(-.060, .060, h, h + .006, md, .0025) for h in (.44, .455, .47)]
    else: cb(m, (0, .570, .80), (.24, .02, .05), DRL, 0)
    # bars with a small screen, phone cradle, mirrors
    ch(m, [(.500, .985), (.480, 1.050), (.420, 1.085), (.330, 1.070), (.320, 1.040), (.400, .975)], .105, .018, dk, mt); tb(m, [(0, .47, .90), (0, .43, 1.0)], .030, INK, 8); hn = bars(m, .385, 1.045, .335, .075, .015); Q and cb(m, (0, .376, 1.083), (.110, .070, .004), INK, 0, g, rot('x', 9, (0, .376, 1.083)))
    if hi(): m.quads(g, [[(-.045, .350, 1.0818), (.045, .350, 1.0818), (.045, .400, 1.0895), (-.045, .400, 1.0895)]], lin('#8fb7c9'), 0); cb(m, (.130, .420, 1.085), (.075, .014, .13), INK, .005, mt, rot('x', 28, (.13, .42, 1.085)))
    for s in (1, -1): tb(m, [(s * .235, .395, 1.055), (s * .270, .420, 1.150), (s * .300, .418, 1.195)], .0065, INK, 6); cb(m, (s * .325, .412, 1.225), (.125, .030, .080), INK, .012, mt); hi() and m.quads(g, [[(s * .325 - .052, .3965, 1.194), (s * .325 + .052, .3965, 1.194), (s * .325 + .052, .3965, 1.256), (s * .325 - .052, .3965, 1.256)]], lin('#8596a3'), 0)
    # floor with a ribbed mat and a sill in the fleet's colour
    ch(m, [(.470, .345), (.440, .262), (.330, .232), (-.300, .232), (-.300, .305), (.360, .305)], .165, .014, dk, mt); Q and ch(m, [(.350, .296), (.350, .262), (-.290, .262), (-.290, .296)], .172, .004, PAINT); cb(m, (0, .100, .3075), (.270, .420, .006), RUB, .002, mt); hi() and [cb(m, (0, f, .3115), (.240, .008, .003), md, 0, mt) for f in np.arange(-.07, .30, .058)]
    # pod: painted wedge over a dark belly, battery door with its handle, seat
    ch(m, [(-.120, .305), (-.085, .640), (-.110, .712), (-.800, .748), (-.868, .690), (-.820, .560), (-.560, .455), (-.330, .400), (-.270, .300)], .150, .038, PAINT); ch(m, [(-.20, .30), (-.24, .46), (-.60, .50), (-.74, .54), (-.70, .46), (-.42, .36), (-.38, .27), (-.22, .24)], .118, .012, dk, mt)
    if hi():
        for s in (1, -1): X = s * .1512; z = lambda P: flank(m, X, P, K.GAP); z([(-.150, .420), (-.155, .420), (-.145, .690), (-.140, .690)]); z([(-.150, .420), (-.150, .425), (-.330, .432), (-.330, .427)]); z([(-.145, .685), (-.145, .690), (-.790, .722), (-.790, .717)]); cb(m, (X, -.255, .640), (.004, .090, .020), INK, .001, mt); cb(m, (X, -.720, .640), (.004, .050, .022), AMBER, .001)
        for s in (1, -1): flank(m, s * .1515, [(-.40, .56), (-.40, .60), (-.56, .608), (-.56, .568)], wl); [flank(m, s * .152, [(a, .568), (a, .596), (a - .022, .597), (a - .022, .569)], INK) for a in (-.415, -.45, -.485, -.52)]
    ch(m, [(-.095, .712), (-.112, .772), (-.200, .790), (-.400, .792), (-.455, .822), (-.790, .836), (-.822, .800), (-.800, .748)], .138, .026, lin('#1c1d1f'), mt); hi() and [cb(m, (0, f, .7965 if f > -.42 else .834), (.225, .004, .003), md, 0, mt) for f in (-.24, -.33, -.55, -.66)]
    # swing arm, damper, tail
    ch(m, [(-.240, .330), (-.560, .262), (-.640, .222), (-.600, .186), (-.300, .250), (-.230, .270)], .016, .005, md, mt, -.078); ch(m, [(-.240, .330), (-.560, .262), (-.640, .222), (-.600, .186), (-.300, .250), (-.230, .270)], .016, .005, md, mt, .078)
    for s in (1, -1): Q and tb(m, [(s * .092, -.600, .270), (s * .092, -.655, .545)], .010, alu, 7); hi() and [K.torus(m, mt, (0, 0, 0), .021, .0052, INK, 7, 3, lambda P, h=h: rot('x', 90)(rot('f', 90)(P)) + np.array([s * .092, -.600 - .20 * (h - .27), h])) for h in np.arange(.31, .50, .036)]
    fender(m, R, r + .034, r, -1.45, -.15, .068, dk, .022, mt); tb(m, [(0, -.800, .600), (0, -.915, .470)], .015, dk, 7); cb(m, (0, -.925, .455), (.175, .006, .115), PLATE, .003, mt); hi() and [cb(m, (x, -.9295, .455), (.016, .002, .05), lin('#22345c'), 0, mt) for x in (-.05, -.022, .006, .034, .06)]
    cb(m, (0, -.862, .672), (.220, .022, .042), K.REDLO, .008); Q and cb(m, (0, -.874, .682), (.200, .004, .010), RED, 0); hi() and [cb(m, (s * .118, -.842, .620), (.030, .045, .026), AMBER, .008) for s in (1, -1)]
    # carrier and helmet case
    Q and [tb(m, [(s * .095, -.790, .660), (s * .095, -1.010, .815)], .0085, dk, 5) for s in (1, -1)]; [tb(m, [(s * .095, -.700, .745), (s * .095, -.800, .800), (s * .095, -1.02, .815)], .0095, dk, 6) for s in (1, -1)]; ch(m, [(-.800, .828), (-.790, 1.020), (-1.080, 1.020), (-1.085, .828)], .165, .022, dk, mt); ch(m, [(-.784, 1.022), (-.800, 1.092), (-.840, 1.112), (-1.050, 1.104), (-1.088, 1.070), (-1.088, 1.022)], .170, .024, PAINT)
    if hi(): cb(m, (0, -.789, 1.010), (.055, .012, .050), INK, .004, mt); code_(m, (.1655, -.94, .92), (0, 1, 0), (0, 0, 1), .070, 11); code_(m, (-.1655, -.94, .92), (0, -1, 0), (0, 0, 1), .070, 11); cb(m, (0, -1.0865, .93), (.120, .004, .030), RED, .001)
    fleck(m, [((s * .1722, .05, .280), (0, 1, 0), (0, 0, 1), 12, .55, .025) for s in (1, -1)] + [((s * .1516, -.45, .62), (0, 1, 0), (0, 0, 1), 7, .6, .10) for s in (1, -1)], lin('#8d877c'), 8); fleck(m, [((0, fr(.60) + .003, .62), (1, 0, 0), (0, 0, 1), 10, .36, .5)], lin('#7d766a'), 9)
    if not rider: [tb(m, [(s * .075, -.215, .245), (s * .105, -.250, .120), (s * .135, -.255, .008)], .011, md, 7) for s in (1, -1)]; Q and cb(m, (0, -.235, .180), (.15, .018, .018), md, .004, mt); return grime(centre(m))
    person(m, (0, -.330, .955), (0, -.225, 1.485), hn, [(s * .10, .15, .315) for s in (1, -1)], SK[1], lin('#5d6a7c'), lin('#33363c'), lin('#d6d2c8'), 'jet', helmet=lin('#e6e5df'), hair=lin('#1a1412'), knee=(.24, 1, .5), hood=lin('#525e6f'), bend=.025); return grime(centre(m))
def dock():
    """Station dock: a low post with a slot on a base plate, seen with or without a bike."""
    m = Mesh(); a, ac = lin('#5d656b'), lin('#e8a21c'); post = [(.16, .03), (.13, .62), (.06, .78), (-.08, .80), (-.14, .72), (-.18, .03)]; cb(m, (0, 0, .015), (.70, .95, .03), dim(a, .7), .008, mt)
    if hi(): ch(m, soft([(.16, .01), *post[1:-1], (-.18, .01)], 2), .088, .014, a, g, smooth=45); ch(m, soft([(.075, .795), (-.095, .815), (-.095, .803), (.075, .783)], 1), .068, .004, ac, g)
    else: ex(m, post, -.085, .085, a, g, 40); cb(m, (0, -.02, .803), (.13, .15, .012), ac, .004)
    if Q: cb(m, (0, -.158, .56), (.030, .03, .26), INK, .004, mt); cb(m, (0, .03, .803 if hi() else .812), (.05, .05, .006), lin('#4fd07a'), .002); cb(m, (0, -.30, .05), (.09, .40, .05), INK, .01, mt)
    if hi():                                                     # wheel guides, bolts in the plate, a service lid with its screws, the number, a scuffed foot
        for s in (1, -1): cb(m, (s * .052, -.34, .085), (.012, .30, .07), lin('#8f9498'), .004, mt); [lt(m, [(0, 0), (0, .016), (.010, .014), (.010, 0)][::-1], 6, STEEL, lambda P, x=s * .29, f=f: np.stack([P[:, 1] + x, P[:, 2] + f, P[:, 0] + .030], 1)) for f in (-.40, .40)]; flank(m, s * .0882, [(.09, .16), (.085, .52), (-.10, .52), (-.12, .16)], dim(a, 1.18)); [flank(m, s * .0888, [(f + .005 * math.cos(b), h + .005 * math.sin(b)) for b in np.arange(0, 6.2, 1.05)], INK) for f, h in ((.075, .18), (.072, .50), (-.088, .50), (-.105, .18))]
        cb(m, (0, -.172, .33), (.07, .004, .05), lin('#e4e6e2'), 0, g); [cb(m, (x, -.1745, .33), (.012, .002, .026), INK, 0, g) for x in (-.018, .0, .018)]; fleck(m, [((s * .089, -.02, .10), (0, 1, 0), (0, 0, 1), 10, .30, .10) for s in (1, -1)], lin('#8d9296'), 9)
    return m
def kiosk():
    m = Mesh(); a, ac = lin('#5d656b'), lin('#e8a21c'); cb(m, (0, 0, .03), (.80, .60, .06), dim(a, .7), .01, mt); cb(m, (0, 0, 1.12), (.56, .15, 2.12), a, .04); cb(m, (0, 0, 2.20), (.56, .16, .08), ac, .02)
    for s in (1, -1): cb(m, (0, s * .078, 1.62), (.46, .008, .78), lin('#e4e6e2'), 0); Q and [cb(m, (x, s * .083, h), (w, .004, .02), c, 0) for x, h, w, c in ((-.02, 1.90, .34, INK), (-.05, 1.72, .28, GREY), (.02, 1.62, .32, GREY), (-.04, 1.52, .26, GREY), (0, 1.38, .30, ac))]
    if Q: cb(m, (0, -.082, .98), (.30, .012, .22), INK, .006); tb(m, [(.18, 0, 2.2), (.18, 0, 2.55)], .02, a, 6); cb(m, (.05, 0, 2.58), (.62, .42, .03), lin('#1e2b3d'), .006, g, rot('x', 14, (0, 0, 2.58)))
    return m
JOBS = dict(boxtruck=boxtruck, stepvan=stepvan, garbage=garbage, coach=coach, bus=bus, foodtruck=foodtruck, cart=cart, moped=moped, moped_r=lambda: moped(True), ebike=ebike, ebike_r=lambda: ebike(True), scooter=scooter, scooter_r=lambda: scooter(1), scooter_h=lambda: scooter(2), cyclist=cyclist, cargobike=cargobike, dock=dock, kiosk=kiosk)
SEEN = ('garbage', 'foodtruck', 'cart', 'stepvan', 'boxtruck')
BIG = ('boxtruck', 'stepvan', 'garbage', 'coach', 'bus', 'foodtruck', 'cart')
def writer(cos, tol):                                          # the kit's writer with looser welding: smaller files, and the far models shade softly
    d = dict(vars(K)); exec(inspect.getsource(K.write).replace('> .982', f'> {cos}').replace('.14 * k0', f'{tol} * k0').replace('float(x) for x in p', 'round(float(x), 4) for x in p').replace(", generator='SoMa Drive cars.py'", ''), d); return d['write']
WRITE = {2: writer(.86, .40), 1: writer(.78, .42), 0: writer(.70, .46)}
def main(sel):
    global Q
    os.makedirs(K.OUT, exist_ok=True)
    for n in sel or JOBS:
        for Q, tail_ in ((2, ''), (1, '_mid'), (0, '_lo')):
            m = JOBS[n]();
            see = n in SEEN
            for p in ('wheels', 'brake') if see else ('wheels', 'glass', 'brake'):
                if p in m.p: m.p.setdefault(mt, []).extend(m.p.pop(p))
            if Q: K.bake(m, .55, rays=(32 if see else 20) if Q == 2 else 12, reach=.55 if n in BIG else .22, even=see)
            if see: m = __import__('oldcars').join(m, Q)            # two draws near by, as the cars: all that is solid, then the glass
            elif not Q: m = K.one_part(m)
            WRITE[Q](m, f'{K.OUT}/{n}{tail_}.glb')
if __name__ == '__main__': main(sys.argv[1:])
