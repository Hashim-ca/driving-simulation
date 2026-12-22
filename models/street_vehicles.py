"""Trucks, coach, city bus, two-wheelers and their riders for SoMa Drive. Original generic designs, no maker's face, name or livery.
Usage: python3 street_vehicles.py [name ...]     writes <name>.glb, <name>_mid.glb and <name>_lo.glb into cars/ (CARS_OUT picks another folder)
Same kit, frame and colour rules as cars.py: x right, f forward, h up; wheels on h = 0; vertex alpha 1 = paint the game may tint."""
import sys, os, math, inspect, numpy as np
import cars as K
from cars import Mesh, Body, lin, dim, rot, shift, MIRX, PAINT, GLASS, GASKET, BLACK, TRIM, SILVER, DARKRIM, LAMP, DRL, BUCKET, LENS, RED, AMBER, PLATE, CHROME, rnd, circle
g, mt = 'gloss', 'matte'; Q = 2                                   # Q: 2 near, 1 middle, 0 far
WHITE, GREY, ALU, STEEL = lin('#eef0ef'), lin('#8b9095'), lin('#c3c7ca'), lin('#5b6065'); PANE = lin('#2b3740'); INK, RUB = lin('#1d2023'), lin('#1b1b1c')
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
    def poly(s, P, col, r=0., where=0, lo=False, part=g):
        if Q == 2 or lo: s.b.S(P, part, col, r, lo=True, where=where)
    def gap(s, P, where=0, w=.012, col=K.GAP):
        if Q == 2: s.b.Sgap(P, w, col, mt, where)
    def end(s, h0, h1, v0, v1, col, r=0., rear=False, lo=False, mir=False, part=g, v2=None, v3=None, depth=0.):
        if not (Q == 2 or lo): return
        X = s.T if rear else s.H; a, z = X(h0), X(h1); s.b.P([(a, v0), (a, v1), (z, v3 if v3 is not None else v1), (z, v2 if v2 is not None else v0)], part, col, r, lo=True, mir=mir, **({'depth': depth} if depth and Q == 2 else {}))
    def dot(s, h, v, R, col, rear=False, n=10):
        if Q == 2: s.b.P(circle((0, 0), 1, n) * [R, R / s.W] + [(s.T if rear else s.H)(h), v], g, col, 0, mir=True)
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

def stepvan(food=False):
    """Walk-in parcel van: snub nose, upright screen, straight flat sides, roll-up back."""
    k = [('fb', 3.36, .40, .20, 0, 0, .3, 0), ('fl', 3.46, .50, .20, 0, .05, .3, 0), ('fn', 3.42, 1.16, .20, .03, .10, .3, .01), ('hm', 3.12, 1.34, .10, .05, .14, .2, 0), ('cw', 2.92, 1.42, .08, .05, .10, .12, 0), ('wt', 2.66, 2.56, .10, .06, .16, .14, .015), ('rf', 2.44, 2.86, .12, .10, .16, .14, 0), ('rm', 2.05, 2.95, .1, .10, .2, .10, 0),
         ('rr', -3.36, 2.95, 0, .10, .10, .10, 0), ('tb', -3.48, 2.84, .05, .05, .06, .08, 0), ('rb', -3.50, .60, .05, 0, .04, .08, 0), ('re', -3.46, .44, .05, 0, 0, .08, 0)]
    S = Shell(k, [(3.5, .93), (3.0, 1.0), (2.5, 1.045), (1.8, 1.055), (-3.5, 1.055)], .44, 1.40, (2.62, -2.12), .385); H = S.H; rub = lin('#c9ccce')
    S.end(1.50, 2.52, -.90, .90, GASKET, .08, lo=True); [S.end(1.55, 2.47, s * .02, s * .86, GLASS, .05, lo=True) for s in (1, -1)]
    S.end(.40, .74, -1, 1, TRIM, 0, lo=True, part=mt); S.side(3.6, 3.02, .30, .74, TRIM, 0, lo=True, part=mt); S.end(.84, 1.10, -.44, .44, BLACK, .05, lo=True, part=mt, depth=.03)
    if hi(): [S.end(h, h + .018, -.42, .42, GREY, 0) for h in (.90, .97, 1.04)]
    lampset(S, 1.0, .74, .17, .11)
    S.poly([(2.72, 1.50), (2.56, 2.34), (1.66, 2.34), (1.66, 1.50)], GASKET, .06, lo=False); S.poly([(2.66, 1.55), (2.52, 2.29), (1.71, 2.29), (1.71, 1.55)], GLASS, .05, lo=True)
    S.gap([(2.18, .52), (2.18, 1.48)]); S.gap([(1.55, .50), (1.55, 2.62), (2.45, 2.62)]); S.side(1.78, 1.70, 1.18, 1.36, BLACK, .01)
    for h in (.70, 1.06, 2.70): S.side(1.40, -3.40, h, h + .05, rub, .02, lo=h == 1.06)
    if not food:
        S.poly([(1.40, 1.40), (1.40, 1.62), (-3.7, 2.30), (-3.7, 1.95)], lin('#e3a13a'), 0, lo=True); S.poly([(1.40, 1.68), (1.40, 1.74), (-3.7, 2.48), (-3.7, 2.38)], lin('#f1eee4'), 0, lo=True)
        if hi(): [S.gap([(f, 1.12), (f, 2.68)], w=.011) for f in (.3, -.8, -1.9, -3.0)]
    else: S.side(1.40, -3.40, .75, 1.05, lin('#f1eee4'), 0, lo=True); S.poly([(1.0, 1.12), (1.3, 2.68), (.9, 2.68), (.6, 1.12)], lin('#f1eee4'), 0, lo=True, where=-1)
    S.end(.78, 2.66, -.80, .80, dim(rub, .92), .03, rear=True, lo=True)
    if hi(): [S.end(h, h + .014, -.78, .78, STEEL, 0, rear=True) for h in np.arange(1.0, 2.6, .24)]
    S.end(.44, .60, -1, 1, TRIM, 0, rear=True, lo=True, part=mt); m = S.done(.78)
    axle(m, 2.62, .90, .385, .23); axle(m, -2.12, .90, .385, .23, True); mirrors(m, 1.03, 2.62, 1.90); wipers(m, S, 1.50, 1.62)
    cb(m, (0, -3.56, .50), (1.9, .16, .08), TRIM, .02, mt); tail(m, -3.515, 1.05, .93); cb(m, (0, 0, .50), (1.3, 5.2, .22), BLACK, 0, mt)
    if hi(): [cb(m, (x, 2.40, 2.90), (.10, .04, .04), AMBER, .008) for x in (-.5, 0, .5)]; [cb(m, (x, -3.50, 2.88), (.10, .03, .03), RED, .006) for x in (-.4, 0, .4)]; K.plate(m, 3.48, .56, 1); K.plate(m, -3.52, .70, -1); [cb(m, (s * .55, -3.0 + 0, 2.96), (.5, .5, .04), GREY, .01) for s in (0,)]
    if food:                                                   # serving hatch on the kerb side (right), counter, canopy, menu, vents
        x = 1.056; f0, f1 = 1.05, -1.75; w = lin('#2b2420'); cb(m, (x - .02, (f0 + f1) / 2, 1.80), (.06, f0 - f1, 1.0), w, 0, mt); pane(m, 'lamps' if hi() else g, [(x + .012, f0 - .08, 1.40), (x + .012, f0 - .08, 2.2), (x + .012, f1 + .08, 2.2), (x + .012, f1 + .08, 1.40)], lin('#6b4a2a'))
        if Q: [cb(m, (x + .014, f, 1.62), (.02, .34, .30), c, 0, mt) for f, c in ((.6, STEEL), (.1, GREY), (-.6, STEEL), (-1.2, ALU))]; bl(m, (x + .02, -.28, 1.86), (.10, .19, .24), lin('#9c6b4a'), 1, 8, 6); bl(m, (x + .01, -.28, 1.62), (.10, .42, .40), lin('#2f3338'), .8, 8, 6); bl(m, (x + .02, -.28, 1.97), (.12, .20, .10), WHITE, .7, 8, 5)
        cb(m, (x + .17, (f0 + f1) / 2, 1.29), (.34, f0 - f1, .04), ALU, .01); c = np.array([(x, 2.34), (x + .92, 2.62)]); n = 8 if Q else 2
        for i in range(n):
            a, z = f0 + .08 + (f1 - f0 - .16) * i / n, f0 + .08 + (f1 - f0 - .16) * (i + 1) / n; col = lin('#c8452f') if i % 2 else lin('#f1eee4'); q = [(c[0][0], a, c[0][1]), (c[0][0], z, c[0][1]), (c[1][0], z, c[1][1]), (c[1][0], a, c[1][1])]; pane(m, mt, q, col); pane(m, mt, q[::-1], dim(col, .6)); v = [(c[1][0], a, c[1][1]), (c[1][0], z, c[1][1]), (c[1][0], z, c[1][1] - .16), (c[1][0], a, c[1][1] - .16)]; pane(m, mt, v, col); pane(m, mt, v[::-1], dim(col, .6))
        if Q: [tb(m, [(x, f, 1.95), (x + .86, f, 2.58)], .012, GREY, 5) for f in (f0 - .05, f1 + .05)]
        cb(m, (x + .01, 1.32, 1.92), (.03, .42, .70), INK, .01, mt); hi() and [cb(m, (x + .028, 1.32, 2.12 - i * .09), (.004, .30 if i % 3 else .20, .022), WHITE, 0, mt) for i in range(6)]
        for f, r in ((-.4, .20), (-1.6, .16)): lt(m, [(0, r), (.30, r), (.33, r * 1.3), (.40, r * 1.3), (.46, 0)], 12, ALU, lambda P, f=f: np.stack([P[:, 1], f + P[:, 2], P[:, 0] + 2.93], 1))
        cb(m, (0, .9, 3.05), (1.0, .8, .22), WHITE, .05)
    return m
def boxtruck():
    """Cab-over delivery truck with a square van body and a folded tail lift."""
    k = [('fb', 3.86, .46, .18, 0, 0, .3, 0), ('fl', 3.94, .56, .18, 0, .05, .3, 0), ('fn', 3.93, 1.28, .18, 0, .06, .3, .01), ('cw', 3.86, 1.42, .16, 0, .08, .26, 0), ('wt', 3.56, 2.24, .14, .04, .16, .22, .02), ('rf', 3.34, 2.44, .14, .07, .16, .18, 0), ('rm', 3.05, 2.50, .1, .09, .2, .12, 0),
         ('rr', 2.18, 2.48, 0, .09, .06, .12, 0), ('tb', 2.12, 2.36, .04, .04, .06, .1, 0), ('rb', 2.10, .70, .04, 0, .04, .1, 0), ('re', 2.12, .50, .04, 0, 0, .1, 0)]
    S = Shell(k, [(3.95, .90), (3.5, .985), (2.1, 1.0)], .50, 1.36, (3.02,), .40, tum=.045, curv=.02, coarse=2.0)
    S.end(1.46, 2.24, -.91, .91, GASKET, .08, lo=True); S.end(1.50, 2.19, -.87, .87, GLASS, .07, lo=True); S.end(1.30, 1.42, -1, 1, INK, 0, lo=True); S.end(.46, .82, -1, 1, TRIM, 0, lo=True, part=mt); S.side(4.0, 3.50, .4, .82, TRIM, 0, lo=True, part=mt)
    S.end(.92, 1.20, -.46, .46, BLACK, .04, lo=True, part=mt, depth=.03); hi() and [S.end(h, h + .02, -.44, .44, GREY, 0) for h in (.98, 1.05, 1.12)]; lampset(S, 1.06, .74, .18, .12)
    S.poly([(3.66, 1.44), (3.40, 2.18), (2.52, 2.20), (2.52, 1.44)], GASKET, .05); S.poly([(3.61, 1.48), (3.37, 2.14), (2.56, 2.16), (2.56, 1.48)], GLASS, .04, lo=True); S.gap([(3.70, 1.40), (3.62, 1.1), (3.52, .95)]); S.gap([(2.40, .78), (2.40, 2.30), (3.36, 2.30)]); S.side(2.66, 2.50, 1.16, 1.21, BLACK, .01)
    m = S.done(.74); axle(m, 3.02, .85, .40, .24); axle(m, -2.05, .88, .40, .24, True); mirrors(m, .97, 3.62, 1.78, .44); wipers(m, S, 1.47, 1.58)
    f0, f1, h0, h1, w = 1.92, -3.72, 1.02, 3.36, 1.14; bx = WHITE; cb(m, (0, (f0 + f1) / 2, (h0 + h1) / 2), (w * 2, f0 - f1, h1 - h0), bx, .05)
    for s in (1, -1):
        X = s * (w + .002); qd = lambda P, c: pane(m, g, [(X, *p) for p in (P if s > 0 else P[::-1])], c)
        for h in (h0 + .04, h1 - .05): cb(m, (s * w, (f0 + f1) / 2, h), (.03, f0 - f1 - .02, .09), ALU, .01)
        qd([(1.7, 1.35), (.2, 3.10), (-1.0, 3.10), (.5, 1.35)], PAINT); qd([(.35, 1.35), (-1.15, 3.10), (-1.45, 3.10), (.05, 1.35)], PAINT)
        if Q: [cb(m, (s * w, f, (h0 + h1) / 2), (.012, .03, h1 - h0 - .2), dim(bx, .86), 0) for f in np.linspace(f1 + .5, f0 - .4, 7)]; [cb(m, (s * (w + .004), f, h0 + .04), (.02, .08, .04), AMBER, 0) for f in (f0 - .2, -.9, f1 + .2)]
        tb(m, [(s * (w - .12), 1.2, .68), (s * (w - .12), -1.3, .68)], .025, GREY, 6); cb(m, (s * .82, 1.35, .72), (.42, .72, .40), ALU, .08) if Q else None
    cb(m, (0, -.7, .82), (.86, 5.7, .22), BLACK, 0, mt); cb(m, (0, f0 + .10, 2.75), (1.3, .22, .62), WHITE, .06)
    cb(m, (0, f1 - .02, (h0 + h1) / 2 + .04), (2.02, .03, h1 - h0 - .26), dim(ALU, .92), .01); hi() and [cb(m, (0, f1 - .038, h), (1.98, .012, .012), STEEL, 0) for h in np.arange(1.35, 3.2, .26)]
    cb(m, (0, f1 - .10, .86), (2.1, .10, .34), STEEL, .02, mt); cb(m, (0, f1 - .16, 1.12), (1.9, .05, .55), lin('#6d7277'), .01, mt); tail(m, f1 - .06, .74, .98, (.16, .06, .13)); hi() and [cb(m, (x, f1 - .012, h1 - .06), (.12, .03, .03), RED, 0) for x in (-.95, -.2, 0, .2, .95)]
    if hi(): K.plate(m, 3.965, .64, 1); K.plate(m, f1 - .16, .72, -1)
    return m
def garbage():
    """Low-entry refuse truck: cab, ribbed packer body, curved hopper and lift arms at the back."""
    k = [('fb', 4.62, .42, .18, 0, 0, .3, 0), ('fl', 4.70, .54, .18, 0, .05, .3, 0), ('fn', 4.70, 1.20, .18, 0, .06, .3, .01), ('cw', 4.66, 1.36, .16, 0, .08, .26, 0), ('wt', 4.46, 2.50, .14, .04, .16, .22, .02), ('rf', 4.28, 2.72, .14, .07, .16, .18, 0), ('rm', 4.0, 2.78, .1, .09, .2, .12, 0),
         ('rr', 2.72, 2.76, 0, .09, .06, .12, 0), ('tb', 2.66, 2.62, .04, .04, .06, .1, 0), ('rb', 2.64, .70, .04, 0, .04, .1, 0), ('re', 2.66, .46, .04, 0, 0, .1, 0)]
    S = Shell(k, [(4.7, 1.06), (4.3, 1.14), (2.6, 1.16)], .46, 1.30, (3.42,), .48, tum=.03, curv=.012, coarse=2.2); amb = lin('#e0a02c')
    S.end(1.42, 2.46, -.92, .92, GASKET, .08, lo=True); S.end(1.47, 2.41, -.88, .88, GLASS, .07, lo=True); S.end(.42, .80, -1, 1, TRIM, 0, lo=True, part=mt); S.side(4.8, 4.12, .4, .80, TRIM, 0, lo=True, part=mt); S.end(.90, 1.22, -.5, .5, BLACK, .04, lo=True, part=mt, depth=.03); hi() and [S.end(h, h + .02, -.48, .48, GREY, 0) for h in (.98, 1.06, 1.14)]; lampset(S, 1.06, .76, .16, .12)
    S.poly([(4.52, 1.34), (4.32, 2.44), (2.92, 2.46), (2.92, 1.34)], GASKET, .06); S.poly([(4.46, 1.40), (4.28, 2.39), (2.98, 2.41), (2.98, 1.40)], GLASS, .05, lo=True); S.gap([(2.82, .66), (2.82, 2.56), (4.2, 2.56)]); S.gap([(3.98, 1.30), (3.98, 1.08)]); m = S.done(.86, WHITE)
    axle(m, 3.42, .98, .48, .28); axle(m, -1.55, 1.0, .48, .28, True); axle(m, -2.62, 1.0, .48, .28, True); mirrors(m, 1.13, 4.42, 1.95, .5); wipers(m, S, 1.44, 1.55)
    w = 1.20; pol = [(2.45, 1.05), (2.45, 3.06), (2.25, 3.24), (-2.65, 3.30), (-2.80, 1.05)]; ex(m, pol, -w, w, PAINT); hop = [(-2.80, .98), (-2.70, 3.28), (-3.25, 3.30), (-4.05, 2.75), (-4.55, 1.72), (-4.45, .84), (-3.4, .72)]; ex(m, hop, -w + .02, w - .02, dim(PAINT, .92), g, 45)
    for s in (1, -1):
        if Q: [cb(m, (s * (w + .02), f, 2.12), (.07, .09, 2.02), PAINT, .02) for f in np.linspace(-2.2, 2.1, 6)]
        for h in (1.06, 3.02): cb(m, (s * (w + .015), -.15, h), (.08, 5.1, .10), PAINT, .02)
        pane(m, g, [(s * (w + (.062 if Q else .006)), *p) for p in ([(2.30, 1.30), (2.30, 1.55), (-2.60, 1.55), (-2.60, 1.30)] if s > 0 else [(-2.60, 1.30), (-2.60, 1.55), (2.30, 1.55), (2.30, 1.30)])], amb)
        tb(m, [(s * (w - .02), -2.9, 2.9), (s * (w + .04), -3.7, 1.55)], .05, STEEL, 8); cb(m, (s * .98, -4.62, .98), (.10, .26, .62), STEEL, .02, mt); cb(m, (s * .95, .9, .72), (.40, 1.6, .46), STEEL, .05, mt) if Q else None
        if hi(): [cb(m, (s * (w + .03), f, .92), (.03, .10, .05), AMBER, 0) for f in (2.2, 0, -2.4)]; cb(m, (s * 1.05, -3.9, .50), (.36, .42, .05), TRIM, .01, mt); tb(m, [(s * 1.18, -4.05, 1.3), (s * 1.27, -4.12, 1.4), (s * 1.27, -4.12, 2.0), (s * 1.18, -4.0, 2.1)], .016, amb, 6)
    pane(m, mt, [(-1.02, -4.565, 1.68), (-1.02, -4.475, .95), (1.02, -4.475, .95), (1.02, -4.565, 1.68)], lin('#17191b')); cb(m, (0, -4.60, .80), (2.1, .12, .10), amb, .02); hi() and [cb(m, (x, -4.665, .80), (.18, .008, .10), INK, 0) for x in (-.9, -.45, 0, .45, .9)]
    tail(m, -4.52, 1.82, 1.02, (.18, .12, .16)); cb(m, (0, .2, .80), (.9, 6.6, .30), BLACK, 0, mt); cb(m, (0, -3.1, 3.36), (.5, .16, .10), AMBER, .03); cb(m, (0, 3.6, 2.84), (.9, .16, .11), AMBER, .03)
    if hi(): K.plate(m, 4.725, .62, 1); cb(m, (0, 1.6, 3.26), (1.5, 1.2, .10), dim(PAINT, .8), .03)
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
    """Low-floor city bus of our own design: one deep windscreen, tall windows to the waist, battery fairing along the roof."""
    k = [('fb', 5.98, .28, .28, 0, 0, .34, 0), ('fl', 6.08, .38, .28, 0, .06, .34, 0), ('fn', 6.10, .98, .28, 0, .12, .34, .01), ('cw', 6.06, 1.10, .28, 0, .10, .34, .01), ('wt', 5.86, 2.62, .24, .04, .16, .30, .03), ('rf', 5.70, 2.92, .22, .10, .16, .22, 0), ('rm', 5.35, 3.02, .1, .13, .2, .16, 0),
         ('rr', -5.80, 3.02, 0, .13, .16, .16, 0), ('tb', -6.04, 2.84, .08, .06, .12, .12, 0), ('rb', -6.10, .60, .08, 0, .06, .12, 0), ('re', -6.04, .30, .08, 0, 0, .12, 0)]
    S = Shell(k, [(6.1, 1.20), (5.3, 1.27), (0, 1.275), (-6.1, 1.265)], .29, 1.10, (3.55, -2.95), .48, tum=.015, curv=.006, coarse=3.6); dk, ac, lt_ = lin('#17496b'), lin('#f2b632'), lin('#eef1f0'); amb = lin('#ffb02e')
    S.end(.28, .50, -1, 1, TRIM, 0, lo=True, part=mt); S.end(1.02, 2.94, -1, 1, INK, 0, lo=True); S.end(1.12, 2.50, -.94, .94, PANE, .10, lo=True); lampset(S, .78, .76, .16, .12)
    S.poly([(6.2, 1.06), (6.2, 2.78), (-5.2, 2.78), (-5.2, 1.06)], INK, .08, lo=True)
    S.side(5.74, 4.86, 1.12, 2.50, PANE, .08, where=-1, lo=True); [S.side(a, a - 1.52, 1.14, 2.68, PANE, .05, where=-1, lo=Q > 0) for a in (4.78, 3.20, 1.62, .04, -1.54, -3.12)]; hi() and [S.gap([(a - .04, 2.26), (a - 1.46, 2.26)], -1, .02, GASKET) for a in (4.78, 3.20, 1.62, .04, -1.54)]
    [S.side(a, a - 1.40, 1.14, 2.68, PANE, .05, where=1, lo=Q > 0) for a in (4.28, 2.82)]; [S.side(a, a - 1.40, 1.14, 2.68, PANE, .05, where=1, lo=Q > 0) for a in (-.32, -1.78, -3.24)]
    for a, z in ((5.72, 4.48), (1.28, -.16)):
        S.side(a, z, .34, 2.72, INK, .04, where=1, lo=True); f = (a + z) / 2; [S.side(p, q, .42, 2.64, PANE, .05, where=1, lo=Q > 0) for p, q in ((a - .06, f + .03), (f - .03, z + .06))]; hi() and [S.side(p + .012, p - .012, .9, 2.0, ac, 0, where=1) for p in (f + .10, f - .10)]
    S.poly([(6.2, .56), (6.2, .98), (1.6, .98), (.6, .56)], dk, 0, lo=True); S.poly([(-3.3, .28), (-4.7, 2.95), (-6.3, 2.95), (-6.3, .28)], dk, 0, lo=True); S.poly([(-3.05, .28), (-4.45, 2.95), (-4.62, 2.95), (-3.22, .28)], ac, 0, lo=True)
    S.side(4.16, 3.02, 2.80, 2.93, lin('#0b0c0e'), .02, where=1)
    if hi(): [S.gap([(f, .34), (f, 1.02)]) for f in (2.2, .4, -1.7, -4.3)]; [S.side(f + .06, f - .06, .62, .66, AMBER) for f in (5.0, 1.9, -1.5, -5.8)]; [S.side(-4.75, -5.75, h, h + .04, TRIM, 0, part=mt) for h in (.62, .74, .86, .98)]; [S.side(-4.95, -5.75, h, h + .05, TRIM, 0, part=mt, where=-1) for h in np.arange(1.5, 2.3, .13)]
    S.end(2.58, 2.86, -.74, .74, lin('#0b0c0e'), .04); S.end(1.96, 2.66, -.72, .72, INK, .06, rear=True, lo=True); S.end(.58, 1.80, -.62, .62, dim(dk, .8), .04, rear=True, lo=True); hi() and [S.end(h, h + .035, -.52, .52, TRIM, 0, rear=True, part=mt) for h in np.arange(.75, 1.7, .11)]
    S.end(1.0, 1.95, .76, .90, INK, .04, rear=True, mir=True); [S.dot(h, .83, .062, c, True) for h, c in ((1.80, RED), (1.62, AMBER), (1.44, RED), (1.20, LAMP))]; Q < 2 and S.end(1.2, 1.9, .76, .9, RED, 0, rear=True, lo=True, mir=True); S.end(.30, .50, -1, 1, TRIM, 0, rear=True, lo=True, part=mt); S.end(2.70, 2.86, -.34, .34, lin('#0b0c0e'), .02, rear=True)
    m = S.done(.86, lt_); axle(m, 3.55, 1.09, .48, .29); axle(m, -2.95, 1.09, .48, .29, True); wipers(m, S, 1.10, 1.24); cb(m, (0, .2, .40), (1.6, 11, .2), BLACK, 0, mt)
    cb(m, (0, .55, 3.13), (1.86, 7.6, .26), lt_, .09); cb(m, (0, -4.55, 3.10), (1.7, 1.7, .22), dk, .07); hi() and [cb(m, (0, f, 3.265), (1.3, .9, .012), GREY, 0, mt) for f in (3.2, 1.4, -.4, -2.2)]
    if hi():
        q = S.b.D(S.H(2.72))[0]; k2 = Mesh(); K.sign(k2, '30', .52, 0, -.085, .17, 1, amb); K.sign(k2, '3rd', .18, 0, -.085, .17, 1, amb); m.merge(k2, lambda P: rot('x', 20)(P) + np.array([0, q + .012, 2.72])); K.sign(m, '30', -.12, S.b.D(S.T(2.78))[0] - .008, 2.725, .11, -1, amb); K.plate(m, 6.115, .60, 1); K.plate(m, -6.11, .56, -1)
    for s in (1, -1): Q and tb(m, [(s * 1.15, 5.72, 2.74), (s * 1.31, 6.12, 2.70), (s * 1.34, 6.22, 2.48)], .02, BLACK, 5); cb(m, (s * 1.35, 6.22, 2.18), (.20, .10, .52), BLACK, .04, mt)
    if Q:                                                      # folded bicycle rack on the nose
        c = lin('#3b3f43'); tb(m, [(-.72, 6.06, .58), (-.72, 6.24, .58), (-.70, 6.26, 1.02), (.70, 6.26, 1.02), (.72, 6.24, .58), (.72, 6.06, .58)], .016, c, 6); hi() and [tb(m, [(x, 6.25, .60), (x, 6.26, 1.02)], .011, c, 5) for x in (-.42, -.2, .2, .42)]
    return m
def cart():
    """Three-wheeled parking patrol cart: one wheel in front, narrow cab, amber beacon."""
    k = [('fb', 1.36, .30, .20, 0, 0, .5, 0), ('fl', 1.44, .40, .22, 0, .08, .5, 0), ('fn', 1.40, .74, .22, .02, .14, .5, .02), ('cw', 1.14, .92, .16, .04, .16, .34, .01), ('wt', .62, 1.60, .10, .05, .16, .22, .03), ('rf', .42, 1.72, .08, .07, .16, .2, 0), ('rm', .10, 1.76, .04, .08, .2, .2, 0),
         ('rr', -.72, 1.74, .02, .08, .12, .2, 0), ('tb', -.86, 1.58, .04, .04, .10, .2, 0), ('rg', -.98, 1.00, .05, .03, .06, .2, 0), ('dk', -1.42, .96, .05, .04, .06, .2, 0), ('rb', -1.50, .84, .06, .02, .06, .2, 0), ('re', -1.46, .30, .06, 0, 0, .2, 0)]
    S = Shell(k, [(1.45, .34), (1.1, .50), (.6, .60), (0, .64), (-1.5, .64)], .29, .90, (-1.0,), .25, tum=.10, curv=.03, coarse=1.3, arch=.05); bl_ = lin('#2f5f86')
    S.end(.98, 1.58, -.92, .92, GASKET, .06, lo=True); S.end(1.01, 1.55, -.86, .86, GLASS, .06, lo=True); S.end(.30, .44, -1, 1, TRIM, 0, lo=True, part=mt); S.end(.56, .68, .34, .66, LENS, .03, mir=True, lo=True)
    S.poly([(.98, .96), (.56, 1.54), (-.66, 1.60), (-.74, .96)], GASKET, .06); S.poly([(.93, .99), (.53, 1.50), (-.62, 1.56), (-.70, .99)], GLASS, .05, lo=True); S.gap([(.86, .92), (.78, .42), (-.40, .42), (-.52, .94)]); S.side(1.0, -1.6, .66, .80, bl_, 0, lo=True); S.side(1.0, -1.6, .60, .635, lin('#f2c53a'), 0, lo=True); S.side(-.28, -.42, .83, .87, BLACK, .01)
    S.end(1.08, 1.56, -.80, .80, GLASS, .05, rear=True, lo=True) if 0 else S.b.P([(S.b.u('tb', .04), -.78), (S.b.u('tb', .04), .78), (S.b.u('rg', -.06), .80), (S.b.u('rg', -.06), -.80)], g, GLASS, .05, lo=True); m = S.done(.40, WHITE)
    axle(m, -1.0, .53, .25, .16, style=1); lt(m, [(-.07, .14), (-.075, .23), (-.05, .25), (.05, .25), (.075, .23), (.07, .14), (.03, .12), (.03, 0)], 18, [K.TYRE] * 5 + [SILVER, GREY], shift((0, 1.06, .25))); lt(m, [(-.03, 0), (-.03, .12), (-.07, .14)], 18, [GREY, SILVER], shift((0, 1.06, .25)))
    cb(m, (0, -.10, 1.80), (.46, .14, .08), AMBER, .03); tail(m, -1.515, .60, .50, (.11, .03, .20)); cb(m, (0, -1.0, .36), (.9, .9, .10), BLACK, 0, mt); cb(m, (0, .2, .34), (.9, 1.3, .06), BLACK, 0, mt)
    for s in (1, -1): Q and tb(m, [(s * .53, .72, 1.12), (s * .72, .78, 1.16)], .010, BLACK, 5); cb(m, (s * .74, .78, 1.18), (.13, .06, .13), WHITE, .025)
    hi() and [K.plate(m, -1.505, .50, -1), cb(m, (0, -1.22, 1.02), (.9, .40, .10), lin('#c9ccd0'), .02)]
    return m

# ---------------------------------------------------------------- people on two wheels
def ik(a, b, l1, l2, pole):
    v = b - a; D = np.linalg.norm(v); u = v / D; D = min(D, l1 + l2 - .004); x = (l1 ** 2 - l2 ** 2 + D * D) / (2 * D); y = math.sqrt(max(l1 ** 2 - x * x, 1e-5)); p = np.array(pole, float); p -= u * (p @ u); return a + u * x + p / np.linalg.norm(p) * y
def loft(m, R, cols, part=mt): n = len(R[0]); m.quads(part, [[A[(i + 1) % n], B[(i + 1) % n], B[i], A[i]] for A, B in zip(R, R[1:]) for i in range(n)], np.array([c for c in cols for _ in range(n)]), 75)
def person(m, hip, neck, hands, feet, skin, top, pant, shoe, head='helmet', hair=lin('#2a211c'), helmet=PAINT, knee=(.25, 1, .15), elbow=.75, bag=None, sleeve=True, look=0., bend=.05, gloves=None):
    """A seated or standing rider. hands, feet: right then left. head: helmet | full | hair | cap"""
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
    lt(m, [(-t * .7, r - 1.8 * t), (-t, r - t), (-t * .55, r - .12 * t), (0, r), (t * .55, r - .12 * t), (t, r - t), (t * .7, r - 1.8 * t)] if hi() else [(-t, r - 1.8 * t), (-t * .7, r), (t * .7, r), (t, r - 1.8 * t)], 20, RUB, mv, mt, 60); lt(m, [(t * .7, r - 1.8 * t), (t * .5, r - 2.7 * t), (-t * .5, r - 2.7 * t), (-t * .7, r - 1.8 * t)], 20, rim, mv, mt, 60)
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

def ebike(rider=False):
    """Share e-bike of our own: one deep swept frame beam with the battery inside, ivory with marigold panels, small front tray."""
    m = Mesh(); F, R, r = .58, -.53, .335; iv, ac = lin('#ece7da'), lin('#e8a21c'); bw(m, F, r, .052, 14, lin('#33373b')); bw(m, R, r, .052, 14, lin('#33373b'))
    ex(m, [(.44, .86), (.36, .90), (.10, .555), (-.10, .46), (-.24, .46), (-.27, .36), (-.20, .245), (-.02, .235), (.18, .36), (.36, .60)] if Q else [(.44, .86), (.36, .90), (-.24, .46), (-.20, .245), (-.02, .235), (.36, .60)], -.040, .040, iv, g, 50); ex(m, [(.33, .74), (.29, .78), (.08, .50), (-.03, .44), (-.02, .34), (.12, .42)], -.044, .044, ac, g, 50) if Q else None
    tb(m, [(0, -.215, .42), (0, -.245, .60)], .030, iv, 10, g); tb(m, [(0, -.24, .58), (0, -.285, .85)], .015, CHROME, 8); saddle(m, -.31, .885); tb(m, [(0, .43, .70), (0, .375, .93), (0, .345, 1.05)], [.034, .032, .018], iv, 10, g)
    for s in (1, -1): tb(m, [(s * .035, .44, .72), (s * .050, .50, .52), (s * .050, F, r)], .015, iv, 8, g); tb(m, [(s * .035, -.18, .30), (s * .060, R, r)], .015, iv, 7, g); tb(m, [(s * .020, -.24, .58), (s * .060, R, r)], .010, iv, 6, g) if Q else None
    if Q: [ex(m, [(R + .30 * math.sin(t), r + .30 * math.cos(t)) for t in np.linspace(-1.2, 1.0, 9)] + [(R + .10, r + .02), (R - .10, r + .02)], s * .056 - .003, s * .056 + .003, ac, g, 0) for s in (1, -1)]
    mud(m, F, .368, -1.15, .65, .034, iv, r); mud(m, R, .368, -1.65, .70, .034, iv, r); hn = bars(m, .345, 1.04, .30, .15, .02); ft = pedals(m, -.10, .30, 1.35 if rider else .9)
    y = .66; cb(m, (0, y, .80), (.30, .26, .018), RUB, 0, mt)
    for s in (1, -1): cb(m, (s * .150, y, .86), (.012, .27, .13), RUB, 0, mt)
    cb(m, (0, y + .13, .86), (.31, .012, .13), RUB, 0, mt); cb(m, (0, y - .13, .92), (.31, .012, .25), RUB, 0, mt); cb(m, (0, y + .145, .80), (.10, .03, .045), DRL, .01); cb(m, (0, -.905, .52), (.07, .02, .04), RED, .006); lt(m, [(-.055, 0), (-.055, .085), (.055, .085), (.055, 0)], 14, TRIM, shift((0, R, r)))
    if hi(): cb(m, (0, .335, 1.085), (.075, .06, .02), INK, .006, mt); tb(m, [(-.03, .42, .95), (-.06, .50, .86), (-.03, .47, .70)], .005, INK, 4); lt(m, [(-.05, .02), (-.04, .035), (.04, .035), (.05, .02)], 10, INK, shift((0, F, r))); cb(m, (.0, -.30, .775), (.05, .03, .06), INK, .008, mt)
    if not rider: tb(m, [(-.05, -.28, .30), (-.15, -.31, .010)], .011, TRIM, 6); return m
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
def scooter(rider=False):
    """Share stand-up scooter of our own: graphite body, teal deck edge, big front wheel, tall flat stem."""
    m = Mesh(); gr, ac = lin('#4a5157'), lin('#25a6a0'); F, R = .50, -.47
    for f, r, w in ((F, .140, .065), (R, .125, .065)): lt(m, [(-w * .30, r * .62), (-w / 2, r * .86), (-w * .28, r), (w * .28, r), (w / 2, r * .86), (w * .30, r * .62), (w * .42, r * .5), (w * .36, 0)], 18, [RUB] * 5 + [ALU, GREY], shift((0, f, r))); lt(m, [(-w * .36, 0), (-w * .42, r * .5), (-w * .30, r * .62)], 18, [GREY, ALU], shift((0, f, r)))
    cb(m, (0, -.02, .165), (.190, .66, .060), gr, .020); cb(m, (0, -.02, .198), (.160, .60, .008), RUB, 0, mt); cb(m, (0, -.02, .140), (.196, .58, .018), ac, .006); hi() and [cb(m, (0, -.26 + i * .08, .2035), (.13, .012, .003), STEEL, 0, mt) for i in range(7)]
    tb(m, [(0, .28, .165), (0, .37, .205), (0, .425, .31)], [.050, .044, .040], gr, 10, g); a, b = np.array((0, .430, .25)), np.array((0, .335, 1.10)); tb(m, [a, b], [.040, .030], gr, 10, g, True, .8); tb(m, [a + (b - a) * .12, a + (b - a) * .34], [.0435, .0415], ac, 10, g, True, .82); cb(m, a + (b - a) * .62 + [0, -.03, 0], (.050, .035, .22), INK, .012, mt, rot('x', 6.4, tuple(a + (b - a) * .62)))
    for s in (1, -1): tb(m, [(s * .048, F, .140), (s * .052, .475, .27), (s * .024, .430, .32)], .013, INK, 7)
    hn = bars(m, .335, 1.115, .265, .06, .005); cb(m, (0, .345, 1.125), (.09, .10, .05), gr, .016); cb(m, (0, .333, 1.152), (.055, .055, .006), INK, 0, mt); cb(m, (0, .405, 1.10), (.05, .025, .035), DRL, .008); mud(m, R, .152, -1.3, 1.0, .038, ac, .125); mud(m, F, .168, -1.1, 1.0, .036, gr, .140); cb(m, (0, -.622, .17), (.06, .018, .032), RED, .005)
    if not rider: [tb(m, [(-.06, f, .135), (-.125, f + .03, .010)], .010, TRIM, 6) for f in (.12, -.04)]; return m
    person(m, (0, -.10, 1.10), (0, -.02, 1.655), hn, [(.062, .06, .205), (-.062, -.23, .205)], SK[3], lin('#7a3338'), lin('#20242b'), lin('#e5e3de'), 'hair', hair=lin('#17120f'), knee=(.2, 1, 0), bag=(.52, (.30, .16, .42), lin('#8a8f94')), bend=.01); return m
def tyre(m, f, r, w, rim, k=.62):
    mv = shift((0, f, r)); lt(m, [(-w * .38, r * k), (-w / 2, r * .84), (-w * .36, r * .95), (0, r), (w * .36, r * .95), (w / 2, r * .84), (w * .38, r * k)] if Q else [(-w / 2, r * k), (-w / 2, r), (w / 2, r), (w / 2, r * k)], 20, RUB, mv, mt, 50); lt(m, [(w * .38, r * k), (w * .30, r * (k - .08)), (-w * .30, r * (k - .08)), (-w * .38, r * k)], 20, rim, mv, mt, 50)
    for i in range(5 if Q else 3): a = 2 * math.pi * i / (5 if Q else 3); tb(m, [(0, f + .03 * math.sin(a), r + .03 * math.cos(a)), (0, f + r * (k - .06) * math.sin(a + .25), r + r * (k - .06) * math.cos(a + .25))], [.022, .013], rim, 5, mt, False, 1.6)
    if hi(): [lt(m, [(x - .003, r * .50), (x + .003, r * .50), (x + .003, r * .34), (x - .003, r * .34), (x - .003, r * .50)], 22, lin('#9a9da0'), mv, mt, 20) for x in (w * .5, -w * .5)]; lt(m, [(-w * .55, 0), (-w * .55, .045), (w * .55, .045), (w * .55, 0)], 10, TRIM, mv)
def moto(rider=False):
    """Middleweight roadster: round lamp, long flat tank, bare engine, short tail."""
    m = Mesh(); F, R, r = .72, -.70, .315; dk, en = lin('#2a2d31'), lin('#5d6268'); tyre(m, F, r, .125, dk); tyre(m, R, r, .175, dk)
    for s in (1, -1): tb(m, [(s * .100, F - .02, r), (s * .100, .535, .72)], [.030, .026], en, 9); tb(m, [(s * .100, .535, .72), (s * .100, .455, .94)], .021, lin('#b08a3c'), 9); tb(m, [(s * .100, R, r), (s * .110, -.12, .42)], [.030, .038], dk, 8, mt, True, 1.3); tb(m, [(s * .105, .43, .82), (s * .15, .10, .62), (s * .13, -.14, .44)], .021, dk, 7)
    [tb(m, [(s * .11, -.10, .66), (s * .10, -.52, .80)], .014, dk, 6) for s in (1, -1)]; bl(m, (0, .20, .83), (.30, .56, .235), PAINT, .78, 14, 9, g, warp=lambda X: X * np.stack([.82 + .18 * X[:, 1], np.ones(len(X)), 1 - .25 * np.clip(-X[:, 1], 0, 1)], 1)); bl(m, (0, -.27, .815), (.27, .62, .105), RUB, .7, 14, 7); bl(m, (0, -.60, .835), (.19, .32, .12), PAINT, .7, 12, 7, g); cb(m, (0, -.765, .83), (.13, .03, .04), RED, .01)
    cb(m, (0, .06, .42), (.30, .42, .28), en, .06, mt); bl(m, (0, -.16, .40), (.30, .30, .26), en, .7, 12, 8); [cb(m, (0, .16 + i * .012, .56 + i * .030), (.32, .24, .016), dim(en, .75), 0, mt) for i in range(4 if hi() else 0)] or cb(m, (0, .18, .61), (.31, .24, .14), dim(en, .75), 0, mt); cb(m, (0, .37, .60), (.30, .05, .26), INK, .015, mt)
    tb(m, [(.07, .26, .60), (.09, .38, .42), (.10, .24, .22), (.12, -.10, .20), (.17, -.42, .30), (.18, -.72, .38)], [.022, .022, .024, .028, .046, .046], lin('#8d9196'), 9); bl(m, (0, .575, .885), (.185, .15, .185), dk, 1, 14, 9); lt(m, [(.0, .082), (.012, .074), (.012, 0)], 16, [CHROME, DRL], lambda P: np.stack([-P[:, 1], P[:, 0] + .645, P[:, 2] + .885], 1), g)
    hn = bars(m, .42, 1.00, .36, .13, .035); cb(m, (0, .50, 1.01), (.12, .05, .08), INK, .02, mt); mud(m, F, r + .03, -.9, .7, .068, PAINT, r); mud(m, R, r + .035, -.9, -.2, .08, dk, r); tb(m, [(0, -.70, .77), (0, -.92, .56)], .012, INK, 5); hi() and K.plate(m, -.93, .55, -1) if 0 else cb(m, (0, -.925, .56), (.18, .01, .11), PLATE, 0, mt)
    for s in (1, -1): tb(m, [(s * .29, .36, 1.045), (s * .33, .37, 1.16)], .007, INK, 5); bl(m, (s * .35, .37, 1.18), (.15, .035, .085), INK, .8, 10, 6); hi() and [bl(m, (s * x, f, h), (.045, .07, .045), AMBER, .9, 7, 5, g) for x, f, h in ((.17, .56, .84), (.14, -.74, .77))]
    pg = [(s * .20, -.16, .315) for s in (1, -1)]; [tb(m, [(s * .10, -.16, .315), (s * .23, -.16, .315)], .013, INK, 6) for s in (1, -1)]
    if not rider: tb(m, [(-.12, -.05, .28), (-.24, -.12, .012)], .012, INK, 6); return m
    person(m, (0, -.27, .965), (0, .06, 1.44), hn, pg, SK[0], lin('#2b2d31'), lin('#323a49'), lin('#1f2023'), 'full', knee=(.45, 1, .25), gloves=INK, bend=.05); return m
def moped(rider=False):
    """Step-through scooter: tall leg shield, flat floor, rounded tail over the motor."""
    m = Mesh(); F, R, r = .64, -.60, .235; dk = lin('#2c2f33'); tyre(m, F, r, .105, ALU, .60); tyre(m, R, r, .115, ALU, .60)
    ex(m, [(.50, .34), (.54, .62), (.46, .96), (.40, 1.0), (.36, .97), (.42, .62), (.36, .34), (.20, .30), (.20, .24), (.42, .24)], -.055, .055, PAINT, g, 50); bl(m, (0, .42, .64), (.44, .12, .62), PAINT, .62, 14, 8, g, warp=lambda X: X + np.stack([np.zeros(len(X)), -.35 * X[:, 0] ** 2 - .25 * X[:, 2], np.zeros(len(X))], 1)); cb(m, (0, .12, .275), (.30, .52, .07), dk, .025, mt); mud(m, F, r + .04, -1.0, .9, .072, PAINT, r)
    bl(m, (0, -.46, .555), (.36, .72, .44), PAINT, .66, 14, 9, g, warp=lambda X: X * np.stack([.80 - .20 * X[:, 1], np.ones(len(X)), 1 + .12 * X[:, 1]], 1)); bl(m, (0, -.40, .795), (.30, .70, .13), lin('#4a3327'), .68, 14, 7); cb(m, (0, -.30, .30), (.24, .40, .16), dk, .04, mt); cb(m, (0, -.835, .60), (.17, .03, .055), RED, .012); tb(m, [(.15, -.25, .24), (.17, -.75, .29)], [.030, .045], lin('#8d9196'), 9); cb(m, (0, -.86, .43), (.18, .01, .11), PLATE, 0, mt)
    [tb(m, [(s * .070, F, r), (s * .060, .52, .42)], .018, dk, 7) for s in (1, -1)]; bl(m, (0, .39, 1.03), (.24, .19, .15), PAINT, .8, 14, 8, g); lt(m, [(.0, .066), (.012, .058), (.012, 0)], 14, [CHROME, DRL], lambda P: np.stack([-P[:, 1], P[:, 0] + .482, P[:, 2] + 1.03], 1), g); hn = bars(m, .37, 1.04, .32, .10, .03)
    for s in (1, -1): tb(m, [(s * .24, .33, 1.06), (s * .29, .35, 1.20)], .006, CHROME, 5); bl(m, (s * .30, .35, 1.23), (.12, .03, .09), INK, 1, 10, 6); hi() and bl(m, (s * .20, .475, .76), (.05, .05, .08), AMBER, .9, 8, 6, g)
    if not rider: tb(m, [(-.10, .02, .25), (-.20, -.03, .012)], .012, INK, 6); return m
    person(m, (0, -.33, .955), (0, -.17, 1.48), hn, [(s * .10, .16, .315) for s in (1, -1)], SK[1], lin('#5c6b50'), lin('#3a4252'), lin('#d6d2c8'), 'full', knee=(.30, 1, .5), bend=.02, bag=(.55, (.40, .36, .42), lin('#b8472f'))); return m
def dock():
    """Station dock: a low post with a slot on a base plate, seen with or without a bike."""
    m = Mesh(); a, ac = lin('#5d656b'), lin('#e8a21c'); cb(m, (0, 0, .015), (.70, .95, .03), dim(a, .7), .008, mt); ex(m, [(.16, .03), (.13, .62), (.06, .78), (-.08, .80), (-.14, .72), (-.18, .03)], -.085, .085, a, g, 40); cb(m, (0, -.02, .803), (.13, .15, .012), ac, .004)
    if Q: cb(m, (0, -.155, .56), (.030, .03, .26), INK, .004, mt); cb(m, (0, .03, .812), (.05, .05, .006), lin('#4fd07a'), 0); cb(m, (0, -.30, .05), (.09, .40, .05), INK, .01, mt)
    return m
def kiosk():
    m = Mesh(); a, ac = lin('#5d656b'), lin('#e8a21c'); cb(m, (0, 0, .03), (.80, .60, .06), dim(a, .7), .01, mt); cb(m, (0, 0, 1.12), (.56, .15, 2.12), a, .04); cb(m, (0, 0, 2.20), (.56, .16, .08), ac, .02)
    for s in (1, -1): cb(m, (0, s * .078, 1.62), (.46, .008, .78), lin('#e4e6e2'), 0); Q and [cb(m, (x, s * .083, h), (w, .004, .02), c, 0) for x, h, w, c in ((-.02, 1.90, .34, INK), (-.05, 1.72, .28, GREY), (.02, 1.62, .32, GREY), (-.04, 1.52, .26, GREY), (0, 1.38, .30, ac))]
    if Q: cb(m, (0, -.082, .98), (.30, .012, .22), INK, .006); tb(m, [(.18, 0, 2.2), (.18, 0, 2.55)], .02, a, 6); cb(m, (.05, 0, 2.58), (.62, .42, .03), lin('#1e2b3d'), .006, g, rot('x', 14, (0, 0, 2.58)))
    return m
JOBS = dict(boxtruck=boxtruck, stepvan=stepvan, garbage=garbage, coach=coach, bus=bus, foodtruck=lambda: stepvan(True), cart=cart, moto=moto, moto_r=lambda: moto(True), moped=moped, moped_r=lambda: moped(True), ebike=ebike, ebike_r=lambda: ebike(True), scooter=scooter, scooter_r=lambda: scooter(True), cyclist=cyclist, cargobike=cargobike, dock=dock, kiosk=kiosk)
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
            for p in ('wheels', 'glass', 'brake'): 
                if p in m.p: m.p.setdefault(mt, []).extend(m.p.pop(p))
            if Q: K.bake(m, .55, rays=20 if Q == 2 else 12, reach=.55 if n in BIG else .22)
            else: m = K.one_part(m)
            WRITE[Q](m, f'{K.OUT}/{n}{tail_}.glb')
if __name__ == '__main__': main(sys.argv[1:])
