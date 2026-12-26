"""The driver's legs for cabin.py: trousers from the hip down, low trainers of our own design, and the reckoning of how the feet work the pedals. cabin.js has the same reckoning (feet).
Heels stand on the floor and the ball of the foot, 195 mm in front of the heel, meets the pedal: so the angle of the foot follows from where the pedal is."""
import math
import numpy as np
from hand import unit, rot, ss, quat
BALL, ANKLE, THIGH, SHANK = .195, (.058, .092), .44, .425
# pedals: middle of the plate, how far it leans (degrees from upright), its hinge above, how far it goes down (radians); where the heel stands for each
PEDAL = dict(gas=dict(at=[-.318, .300, -.735], tilt=34, size=[.050, .135], pin=[-.318, .520, -.835], go=.14), brake=dict(at=[-.430, .338, -.735], tilt=38, size=[.084, .060], pin=[-.430, .558, -.835], go=.08), rest=dict(at=[-.575, .305, -.780], tilt=42, size=[.075, .190], pin=None, go=0))
HEEL = dict(gas=[-.342, .184, -.600], brake=[-.421, .186, -.592], rest=[-.560, .184, -.640]); YAW = dict(gas=.11, brake=-.04, rest=-.08); HIP = dict(R=[-.300, .488, .235], L=[-.440, .488, .200]); KNEE = dict(R=[.34, 1, 0], L=[-.42, 1, 0])
def pedal(p, a):
    """Middle and normal of a pedal's plate that has gone down by a (0 to 1), as (y, z)"""
    P = PEDAL[p]; t = math.radians(P['tilt']); c, n = np.array(P['at'][1:]), np.array([math.sin(t), math.cos(t)])
    if P['pin']: q = P['go'] * a; pin = np.array(P['pin'][1:]); m = lambda v: np.array([v[0] * math.cos(q) - v[1] * math.sin(q), v[0] * math.sin(q) + v[1] * math.cos(q)]); c, n = pin + m(c - pin), m(n)
    return c, n
def pitch(p, a, h):
    """How steep the foot stands when its ball lies on the pedal (its sole is 4 mm in front of the plate)"""
    c, n = pedal(p, a); k = ((c + n * .004 - np.array(h[1:])) @ n) / BALL; r = math.hypot(*n); return math.asin(max(-1, min(1, k / r))) + math.atan2(n[1], n[0])          # sin(f) ny - cos(f) nz = k
def foot(side, gas=0., brake=0., over=0., lift=0., brace=0.):
    """Heel, turn (matrix), ankle, knee, hip. over: 0 on the gas, 1 on the brake"""
    if side == 'R':
        h = np.array(HEEL['gas']) * (1 - over) + np.array(HEEL['brake']) * over; y = YAW['gas'] * (1 - over) + YAW['brake'] * over; f = pitch('gas', gas, h) * (1 - over) + pitch('brake', brake, h) * over
    else: h = np.array(HEEL['rest']) + [0, 0, .004 * brace]; y = YAW['rest']; f = pitch('rest', 0, h) - .05 * brace
    f += lift * .16; h = h + np.array([0, .014, .016]) * lift; M = rot([0, 1, 0], -y) @ rot([1, 0, 0], f); a = h + M @ np.array([0, ANKLE[1], -ANKLE[0]]); hip = np.array(HIP[side]); v = hip - a; d = min(float(np.linalg.norm(v)), .995 * (THIGH + SHANK)); u = unit(v); t = (d * d + SHANK ** 2 - THIGH ** 2) / (2 * d); w = np.array(KNEE[side], float) + [(.10 if side == 'R' else -.10) * brace, 0, 0]; w = unit(w - u * (w @ u)); return dict(heel=h, M=M, ankle=a, knee=a + u * t + w * math.sqrt(max(SHANK ** 2 - t * t, 0)), hip=hip)
# ---------------------------------------------------------------- the trainer: s from heel to toe, t across (right shoe: + is outside), h up from the ground
def cr(s, X, Y): return np.interp(s, X, Y)
def shoe():
    """Sheets of the right shoe, each: points [i, j] as (t, h, -s), material, colour"""
    S = np.array([0, .003, .010, .022, .040, .060, .080, .100, .112, .126, .142, .160, .180, .200, .220, .240, .258, .272, .284, .292, .295]); X = np.linspace(0, .295, 60)
    out = lambda s: np.interp(s, (0, .003, .012, .05, .10, .16, .20, .24, .27, .287, .295), (0, .012, .024, .034, .036, .0455, .049, .0445, .031, .017, 0)); inn = lambda s: -np.interp(s, (0, .003, .012, .05, .10, .15, .20, .24, .27, .287, .295), (0, .012, .024, .032, .029, .036, .0455, .0450, .034, .020, 0)) - .0
    top = lambda s: np.interp(s, (0, .004, .02, .05, .08, .098, .110, .13, .16, .20, .24, .265, .285, .295), (.040, .072, .082, .077, .079, .092, .098, .086, .070, .0565, .050, .044, .035, .026)); B = .024; a = np.linspace(0, math.pi, 19); R, C = [], []
    WHITE, GREY, DARK, TONG = np.array([.205, .200, .190]), np.array([.110, .112, .116]), np.array([.018, .019, .022]), np.array([.150, .148, .142])  # grey suede, worn: white leather burnt out in the sun that falls between the knees
    for s in S:
        o, i, hh = out(s), inn(s), top(s); mid = (o + i) / 2; w = (o - i) / 2; e = np.interp(s, (0, .09, .13, .22, .295), (.40, .45, .70, .80, .9)); ca, sa = np.cos(a), np.sin(a); t = mid + np.sign(ca) * np.abs(ca) ** e * w * np.interp(sa, (0, 1), (1, .96)); h = B + (hh - B) * sa ** .85; R.append(np.stack([t, h, np.full(19, -s)], 1)); u = np.abs(t - mid) / max(w, 1e-4)
        c = np.tile(WHITE, (19, 1)); c[(s < .10) & (u < .70) & (h > hh - .012)] = DARK if .012 < s < .10 else WHITE; tg = (.10 <= s <= .185) & (u < .42); c[tg] = TONG
        if s < .062: c[(h < .070) & (u > .5)] = GREY
        C.append(c)
    L = [(np.stack(R), 'leather', np.stack(C), 1.6)]; th = np.linspace(0, 2 * math.pi, 49); q = []
    P = [(out(s), s) for s in np.concatenate([np.linspace(0, .03, 7)[:-1], np.linspace(.03, .25, 10), np.linspace(.25, .295, 9)[1:]])] + [(inn(s), s) for s in np.concatenate([np.linspace(0, .03, 7), np.linspace(.03, .25, 10)[1:], np.linspace(.25, .295, 9)[1:]])[::-1][1:]]; P = np.array(P); cen = np.array([0, .15]); d = np.roll(P, -1, 0) - np.roll(P, 1, 0); nn = unit(np.stack([d[:, 1], -d[:, 0]], 1)); nn *= np.sign((nn * (P - cen)).sum(1))[:, None]
    for h, o in ((0, -.004), (.002, .0015), (.010, .0030), (.022, .0032), (.0265, .0018), (.0275, -.003)): p = P + nn * o; lift = .010 * ss(.23, .295, P[:, 1]) * (1 if h < .02 else .5) + .004 * ss(.03, 0, P[:, 1]) * (h < .02); q.append(np.stack([p[:, 0], h + lift, -p[:, 1]], 1))
    q = np.stack(q); q = np.concatenate([q, q[:, :1]], 1); L.append((q, 'soft', np.array([.40, .40, .385]), 1.2))
    for k, s in enumerate(np.linspace(.116, .176, 5)):          # laces: flat bands over the tongue
        w = .0195 - .0008 * k; m = (out(s) + inn(s)) / 2; sl = -math.atan2(top(s + .01) - top(s - .01), .02); rows = []
        for z, h in ((-.0034, -.001), (-.0030, .0022), (0, .0031), (.0030, .0022), (.0034, -.001)): x = np.linspace(-1, 1, 7); sk = .004 * x * (1 if k % 2 else -1); hh = top(s + z + sk) - .0105 * np.abs(x) ** 2.2 + h; rows.append(np.stack([m + x * w, hh, -(s + z + sk)], 1))
        L.append((np.stack(rows), 'web', np.array([.36, .355, .34]), .8))
    a = np.linspace(0, 2 * math.pi, 15); L.append((np.stack([np.stack([.0025 + r * np.cos(a) * .82, np.full(15, h), -(.056 + x) + r * np.sin(a)], 1) for h, r, x in ((.066, .033, 0), (.080, .034, .002), (.105, .034, .004), (.135, .036, .006), (.17, .038, .008))]), 'knit', np.array([.028, .030, .034]), .5))          # the sock
    return L
def trousers(side, F):
    """Hip to hem over a bent knee: straight dark cotton with folds behind the knee and where it stands on the shoe. Points, and how much each row goes with thigh and shin"""
    hip, kn, an = F['hip'], F['knee'], F['ankle']; u1, u2 = unit(kn - hip), unit(an - kn); ax = unit(np.cross(u1, u2)); l1, l2 = np.linalg.norm(kn - hip), np.linalg.norm(an - kn) - .012; T = np.concatenate([np.linspace(.02, .72, 6), np.linspace(.80, .97, 4), [1.], 1 + np.linspace(.03, .22, 5), 1 + np.linspace(.32, .74, 6), 1 + np.linspace(.79, 1.0, 9), [1.985]]); n = 23; a = np.linspace(0, 2 * math.pi, n); rows, W = [], []; sg = 1 if side == 'R' else -1
    for k, t in enumerate(T):
        m = ss(.86, 1.14, t); u = unit(u1 * (1 - m) + u2 * m); f = np.cross(ax, u); f = f * np.sign(f @ np.array([0, 1, 0]) + 1e-9); c = hip + u1 * l1 * t if t < 1 else kn + u2 * l2 * (t - 1); c = c - f * .010 * math.exp(-((t - 1) / .10) ** 2); r = np.interp(t, (0, .5, .85, 1, 1.12, 1.4, 1.75, 2), (.088, .078, .068, .064, .063, .061, .055, .056))
        in_ = k == len(T) - 1; fr, bk = np.cos(a), -np.cos(a); fold = .0060 * math.exp(-((t - 1.0) / .13) ** 2) * np.sin(t * 40 + 1.3 * np.sin(a)) * np.clip(bk + .55, 0, 1.5) + .0052 * ss(1.70, 1.84, t) * np.sin(t * 57 + 1.6 * np.sin(a + .7) + sg) * (.62 + .38 * bk) + .0030 * math.exp(-((t - 1.06) / .10) ** 2) * np.sin(t * 36 + a * 2) * np.clip(fr, 0, 1) + .0034 * np.sin(a * 2 + t * 5.5 + sg) + .0022 * np.sin(a * 5 + t * 17); rr = r + fold - (.004 if in_ else 0)
        rows.append(c + f * (rr * np.cos(a) * (1.03 if t < 1.5 else 1.10))[:, None] + ax * (rr * np.sin(a))[:, None]); W.append(ss(.88, 1.12, t))
    q = np.stack(rows); q[:, -1] = q[:, 0]; return q, np.array(W)
