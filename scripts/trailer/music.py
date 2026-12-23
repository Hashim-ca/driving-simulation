"""The music of the trailer: composed and synthesised here from nothing but oscillators and noise. 120 beats a minute, G minor, B flat major in the lift.
make(cuts, marks, total) -> dict of stereo stems. The form follows the cut list: every section starts its bar on its own cut, and the last bar before it is cut short with a fill."""
import numpy as np, ctypes, os, subprocess, tempfile
from scipy.signal import butter, sosfilt, fftconvolve
SR = 48000; BEAT = .5; S16 = .125; HERE = os.path.dirname(os.path.abspath(__file__)); TAU = 2 * np.pi
def _lib():
    so = os.path.join(tempfile.gettempdir(), f'trailer_dsp_{int(os.path.getmtime(HERE + "/dsp.c"))}.so')
    if not os.path.exists(so): subprocess.check_call(['cc', '-O3', '-ffast-math', '-shared', '-fPIC', '-o', so, HERE + '/dsp.c', '-lm'])
    return ctypes.CDLL(so)
C = _lib(); P = lambda a: a.ctypes.data_as(ctypes.c_void_p); D = ctypes.c_double; I = ctypes.c_long
rng = np.random.default_rng(415)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
vec = lambda v, n: np.full(n, float(v)) if np.isscalar(v) else np.ascontiguousarray(v[:n], np.float64)
def osc(n, f, w=-1., g=1., ph=None, o=None): o = np.zeros(n) if o is None else o; C.osc(P(o), P(vec(f, n)), I(n), D(rng.random() if ph is None else ph), D(w), D(g), D(SR)); return o
def ladder(x, fc, k=.8, drive=1.): x = np.array(x, np.float64); C.ladder(P(x), P(vec(fc, len(x))), I(len(x)), D(k), D(drive), D(SR)); return x
def svf(x, fc, q=.707, m='lp'): x = np.array(x, np.float64); C.svf(P(x), P(vec(fc, len(x))), I(len(x)), D(q), ctypes.c_int({'lp': 0, 'bp': 1, 'hp': 2}[m]), D(SR)); return x
def filt(x, kind, f, order=2): return sosfilt(butter(order, f, kind, fs=SR, output='sos'), x, axis=-1)
def noise(n): return rng.standard_normal(n) * .33
def env(n, a, d, s, r, hold): # attack, decay to s, release after hold (all seconds)
    t = np.arange(n) / SR; e = np.minimum(1, t / max(a, 1e-4)) * (s + (1 - s) * np.exp(-np.maximum(0, t - a) / d)); k = np.clip((t - hold) / max(r, 1e-4), 0, 1); return e * (1 - k) ** 2
def st(x, pan=0.): a = (pan + 1) * np.pi / 4; return np.stack([x * np.cos(a), x * np.sin(a)]) * 1.2
def wide(l, r): return np.stack([l, r])
def width(x, k): m = (x[0] + x[1]) / 2; s = (x[0] - x[1]) / 2 * k; return np.stack([m + s, m - s])
def fades(x, a=.002, b=.004): x = x.copy(); n = int(a * SR); m = int(b * SR); x[..., :n] *= np.linspace(0, 1, n); x[..., -m:] *= np.linspace(1, 0, m); return x

class Bus:
    def __init__(s, N): s.x = np.zeros((2, N)); s.N = N
    def add(s, t, y, g=1.):
        y = st(y) if y.ndim == 1 else y; i = int(round(t * SR)); a = max(0, -i); n = min(y.shape[1], s.N - i)
        if n > a: s.x[:, i + a:i + n] += y[:, a:n] * g
def auto(N, pts, log=False): t = np.arange(N) / SR; p = sorted(pts); v = np.array([q[1] for q in p], float); return np.exp(np.interp(t, [q[0] for q in p], np.log(v))) if log else np.interp(t, [q[0] for q in p], v)

# ---------------------------------------------------------------- drums
def kick(v=1.):
    n = int(.46 * SR); t = np.arange(n) / SR; f = 48.5 + 150 * np.exp(-t / .020) + 420 * np.exp(-t / .0042); ph = TAU * np.cumsum(f) / SR; b = np.sin(ph) * np.exp(-t / .19) * np.clip((.46 - t) / .10, 0, 1)
    k = filt(noise(n), 'highpass', 2200) * np.exp(-t / .0032) * .9 + np.sin(TAU * 1750 * t) * np.exp(-t / .0022) * .25; body = np.sin(TAU * (118 + 60 * np.exp(-t / .03)) * t) * np.exp(-t / .055) * .30
    return fades(np.tanh((b * 1.25 + body + k * v) * 1.5) / 1.35, .0006, .01) * v
def clap(v=1.):
    n = int(.38 * SR); t = np.arange(n) / SR; out = []
    for c in range(2):
        e = sum(np.where(t >= d, np.exp(-(t - d) / .0065), 0) * g for d, g in ((0, .6), (.0095 + c * .0012, .75), (.0205 - c * .0009, .9))) + np.where(t > .029, np.exp(-(t - .029) / .082), 0) * .8
        x = noise(n); y = filt(x, 'bandpass', [950, 2600]) * 1.5 + filt(x, 'highpass', 4200) * .30; out.append(y * e)
    b = np.sin(TAU * (182 + 50 * np.exp(-t / .012)) * t) * np.exp(-t / .055) * .50; return fades(np.tanh(np.stack(out) * 1.4 + b) * v, .0004)
METAL = [2050.3, 3071.9, 3691.2, 5233.7, 5401.3, 8129.1]
def metal(n, k=1.): t = np.arange(n) / SR; return sum(np.sign(np.sin(TAU * f * k * t + i)) for i, f in enumerate(METAL)) / 6
_m = metal(int(4.6 * SR))
def hat(d=.035, v=1., bright=5600): n = int(min(.6, d * 7) * SR); i = rng.integers(0, len(_m) - n); t = np.arange(n) / SR; x = filt(_m[i:i + n] * .55 + noise(n) * 1.1, 'highpass', bright, 2); return fades(x * np.exp(-t / d) * v, .0006, .004)
def shaker(v=1.): n = int(.09 * SR); t = np.arange(n) / SR; return fades(filt(noise(n), 'bandpass', [5200, 11000]) * np.sin(np.pi * np.clip(t / .075, 0, 1)) ** 2 * v)
def rim(f=1650, v=1.): n = int(.09 * SR); t = np.arange(n) / SR; return fades((np.sin(TAU * f * t) * np.exp(-t / .008) + np.sin(TAU * f * .31 * t) * np.exp(-t / .016) * .8 + noise(n) * np.exp(-t / .002)) * v, .0004)
def tom(f, v=1.): n = int(.5 * SR); t = np.arange(n) / SR; return fades(np.tanh((np.sin(TAU * np.cumsum(f * (1 + .7 * np.exp(-t / .03))) / SR) * np.exp(-t / .13) + filt(noise(n), 'lowpass', 1800) * np.exp(-t / .012) * .7) * 1.4) * v, .0008, .02)
def crash(d=1.3, v=1.):
    n = int((1.2 + 1.6 * d) * SR); t = np.arange(n) / SR; return fades(np.stack([filt(np.roll(_m, k * 977)[:n] * .35 + noise(n) * 1.0, 'highpass', 3400 + 300 * k) * (np.exp(-t / d) * .75 + np.exp(-t / .05) * .5) for k in (0, 1)]) * v, .001, .9)

# ---------------------------------------------------------------- tuned sounds
def bass(m, d, v, fc, k=1.5): # middle of the bass: two saws and a pulse, own filter stroke, overdriven so that a phone still plays its overtones
    n = int((d + .06) * SR); t = np.arange(n) / SR; f = hz(m); x = osc(n, f * 1.0025, g=.5, ph=.1) + osc(n, f * .9972, g=.5, ph=.55) + osc(n, f, .5 - .1 * v, .45, ph=0.)
    y = ladder(x, fc * (1 + 3.2 * v * np.exp(-t / .055)) + 60, k, 1.5); return np.tanh(y * 2.4) * env(n, .003, .25, .7, .045, d) * v
def sub(m, d, v): n = int((d + .05) * SR); t = np.arange(n) / SR; p = TAU * hz(m) * t; return (np.sin(p) + .16 * np.sin(2 * p) + .07 * np.sin(3 * p)) * env(n, .006, .4, .8, .04, d) * v
def pad(ch, d, a=.12, r=.5): # seven slightly mistuned saws a note, different ones on each side
    n = int((d + r) * SR); out = np.zeros((2, n)); t = np.arange(n) / SR
    for m in ch:
        for c in (0, 1):
            for k in range(4): det = (k - 1.5) * .0042 + (c - .5) * .0017 + rng.normal(0, .0005); drift = 1 + .0011 * np.sin(TAU * (.13 + .07 * k + .05 * c) * t + rng.random() * 6); osc(n, hz(m) * (1 + det) * drift, g=.25 / len(ch) ** .6, o=out[c])
    return out * env(n, a, 5, .9, r, d)
def pluck(m, d, v, fc, k=1.9): n = int((d + .22) * SR); t = np.arange(n) / SR; f = hz(m); x = osc(n, f * 1.003, g=.5) + osc(n, f * .997, .32, .5) + osc(n, f * 2.001, .5, .16); return ladder(x, fc * (.35 + 1.9 * v * np.exp(-t / .07)) + 120, k, 1.1) * env(n, .002, .16, .22, .12, d) * v
def keys(m, d, v): # soft electric piano: two operators and a struck tine
    n = int((d + .9) * SR); t = np.arange(n) / SR; f = hz(m); i = 1.5 * v * np.exp(-t / .35) + .25; x = np.sin(TAU * f * t + i * np.sin(TAU * f * t * 1.0007)) + .22 * v * np.sin(TAU * f * 7.01 * t) * np.exp(-t / .045) + .3 * np.sin(TAU * f * 2.002 * t) * np.exp(-t / .5)
    return x * env(n, .003, .7, .12, .45, d) * v * (min(1, (330 / f) ** .3))
def lead(notes, N): # one line that slides: [(t, midi, length, strength)]
    f = np.zeros(N); a = np.zeros(N); t = np.arange(N) / SR; last = None; e = np.zeros(N)
    for t0, m, d, v in notes:
        i, j = int(t0 * SR), min(N, int((t0 + d) * SR)); n = j - i; tt = np.arange(n) / SR; g = 0 if last is None else (last - m) * np.exp(-tt / .018); vib = .16 * np.clip((tt - .16) / .25, 0, 1) * np.sin(TAU * 5.3 * tt); f[i:j] = hz(m + g + vib); f[j:] = f[j - 1]; last = m; a[i:j] = np.maximum(a[i:j], env(n, .006, .30, .62, .045, d - .05) * v); e[i:j] = np.exp(-tt / .20) * v
    if last is None: return np.zeros((2, N))
    f[f == 0] = 220; out = []
    for c in (0, 1): x = osc(N, f * (1.0022 if c else .9981), g=.42, ph=.2) + osc(N, f * (1.0061 if c else .9946), g=.26, ph=.7) + osc(N, f, .42, .34, ph=.4) + osc(N, f * .5, .5, .20, ph=0.); out.append(ladder(x, 1100 + 3600 * e, 1.0, 1.3) * a)
    return np.stack(out)

# ---------------------------------------------------------------- space and effects
def hall(t60=1.9, pre=.018, dark=5200):
    n = int((t60 * 1.15 + pre) * SR); t = np.arange(n) / SR; o = []
    for c in (0, 1):
        x = noise(n); y = sum(filt(x if b is None else noise(n), 'bandpass', [lo, hi]) * 10 ** (-3 * t / (t60 * k)) for b, lo, hi, k in ((None, 180, 900, 1.05), (1, 900, 2600, .92), (1, 2600, dark, .62), (1, dark, 11000, .34))); y *= np.clip(t / .03, .15, 1); y = np.concatenate([np.zeros(int(pre * SR)), y])[:n]
        for d, g in ((.011, .5), (.019, -.42), (.029, .38), (.041, -.3), (.057, .26)): y[int((d + c * .0037) * SR)] += g * 2.2
        o.append(y / np.sqrt((y ** 2).sum()))
    return np.stack(o)
def verb(x, ir): n = x.shape[1]; return np.stack([fftconvolve(x[c], ir[c])[:n] for c in (0, 1)])
def echo(x, beats=.75, fb=.45, lp=.38, hp=.03): y = np.array(x); d = int(beats * BEAT * SR); b = np.zeros(d + 8); q = np.zeros(d + 8); C.pingpong(P(y[0]), P(y[1]), I(y.shape[1]), I(d), I(d), D(fb), D(lp), D(hp), P(b), P(q), I(d + 8)); return y
def _row(y): return np.ascontiguousarray(y)
def riser(d, v=1., lo=300, hi=9000): # noise that opens and a tone that climbs, stops dead
    n = int(d * SR); t = np.arange(n) / n; o = np.stack([svf(noise(n), lo * (hi / lo) ** (t ** 1.3), 1.6, 'bp') for _ in (0, 1)]); f = 98 * 2 ** (2 * t ** 1.6); s = osc(n, f) + osc(n, f * 1.007) ; s = svf(s, 300 + 2500 * t * t, 1., 'lp') * .16; return fades((o + s) * t ** 2.2 * (1 + .25 * t * np.sin(TAU * np.cumsum(4 + 12 * t) / SR)) * v, .01, .006)
def whoosh(d=.9, peak=.55, v=1., side=1): # air passing from one side to the other, loudest at peak
    n = int(d * SR); t = np.arange(n) / n; e = np.where(t < peak, (t / peak) ** 2.6, ((1 - t) / (1 - peak)) ** 2.2); f = 350 + 3600 * e; p = np.clip((t - peak) * 2.4, -1, 1) * side; a = (p + 1) * np.pi / 4; o = [svf(noise(n), f * k, .9, 'bp') + svf(noise(n), f * .35, .8, 'bp') * .8 for k in (1, 1.06)]; return fades(np.stack([o[0] * np.cos(a), o[1] * np.sin(a)]) * e * v * 1.5, .01, .02)
def reverse(d=1., v=1.): # a struck cymbal and its room, backwards
    x = crash(d * .42, 1.)[:, :int(d * SR)]; n = x.shape[1]; t = np.arange(n) / n; return fades(x[:, ::-1] * (.15 + .85 * t) * v, .02, .003)
def impact(v=1., low=41., d=1.1): # a deep falling hit with a short crack on top
    n = int(d * 2.2 * SR); t = np.arange(n) / SR; f = low + 62 * np.exp(-t / .07); b = np.tanh(np.sin(TAU * np.cumsum(f) / SR) * 1.7) * np.exp(-t / (d * .42)); c = np.stack([filt(noise(n), 'lowpass', 2600) * np.exp(-t / .055) for _ in (0, 1)]) * .8; return fades((b * .8 + c) * v, .001, .1)

# ---------------------------------------------------------------- harmony: (bass note, chord)
Gm, Eb, Cm, Dm = (31, [55, 58, 62, 65, 69]), (27, [55, 58, 62, 65, 67]), (36, [55, 58, 63, 67, 74]), (38, [57, 60, 65, 67, 72])
BB, FA, G2, E2, C2, F2 = (34, [53, 58, 62, 65, 72]), (33, [53, 57, 60, 67, 72]), (31, [53, 58, 62, 69, 74]), (27, [55, 58, 62, 67, 74]), (36, [55, 58, 63, 70, 74]), (29, [53, 57, 60, 67, 72])
MOTIF = {'BB': [(0, 74, 3), (3, 77, 3), (6, 72, 4), (10, 70, 2), (12, 72, 4)], 'FA': [(0, 69, 3), (3, 72, 3), (6, 67, 4), (10, 72, 2), (12, 74, 4)], 'G2': [(0, 74, 3), (3, 77, 3), (6, 81, 4), (10, 79, 2), (12, 77, 4)], 'E2': [(0, 79, 3), (3, 77, 3), (6, 74, 6), (12, 72, 4)], 'C2': [(0, 74, 3), (3, 75, 3), (6, 79, 4), (10, 77, 2), (12, 74, 4)], 'F2': [(0, 77, 3), (3, 79, 3), (6, 81, 2)]}

def make(M, total):
    """M: times in seconds of drop, second (the groove opens up), breakdown, back, lift, drift, after (end of the drift) and end."""
    N = int(total * SR); B = {k: Bus(N) for k in ('kick', 'drums', 'tops', 'bass', 'sub', 'pad', 'arp', 'keys', 'lead', 'fx', 'room', 'boom')}
    dr, op, bd, bk, li, df, da, en = (M[k] for k in ('drop', 'second', 'breakdown', 'back', 'lift', 'drift', 'after', 'end')); eps = 1e-6
    # bars: (start, end, chord, section)
    bars = []
    def lay(a, b, prog, sec):
        t, i = a, 0; k = int(np.ceil((b - a) / 2 - eps))
        while t < b - eps: bars.append((t, min(t + 2, b), prog[i % len(prog)] if not callable(prog) else prog(i, k), sec)); t += 2; i += 1
    lay(dr, bd, [Gm, Eb, Cm, Dm], 'A'); lay(bd, bk, [Eb], 'B'); lay(bk, li, [Cm, Eb, F2], 'C'); up = [BB, FA, G2, E2, C2, E2]; lay(li, en, lambda i, k: F2 if i == k - 1 else up[i % 6], 'D')
    name = {id(v): k for k, v in dict(BB=BB, FA=FA, G2=G2, E2=E2, C2=C2, F2=F2).items()}
    # ---- kick, and the dip it makes in everything else
    kicks = [t for t in np.arange(dr, en, BEAT) if not (bd - BEAT - eps <= t < bk - eps) and not (li - BEAT - eps <= t < li - eps) and not (t >= en - BEAT - eps)]; kk = kick(); 
    for t in kicks: B['kick'].add(t, kk, 1.)
    soft = filt(kk, 'lowpass', 300); beat = [t for t in np.arange(bd, bk - .9, 2 * BEAT)] # a slow heartbeat in the breakdown
    for t in beat: B['kick'].add(t, soft if t > bd else kk, .62 if t > bd else 1.)
    tt = np.arange(N) / SR; duck = np.ones(N)
    for t in kicks + beat + [en]: i = int(t * SR); n = min(N - i, int(.36 * SR)); u = np.arange(n) / SR; s = np.clip((u - .045) / .27, 0, 1); duck[i:i + n] = np.minimum(duck[i:i + n], np.clip(1 - u / .004, 0, 1) + np.clip(u / .004, 0, 1) * (s * s * (3 - 2 * s)))
    dip = lambda depth: 1 - depth * (1 - duck)
    # ---- other drums
    sec = lambda t: next((b for b in bars if b[0] - eps <= t < b[1] - eps), None)
    for t in np.arange(dr, en - eps, BEAT):
        b = sec(t); k = int(round((t - b[0]) / BEAT)); s = b[3]
        if s == 'B' or (s in 'AC' and t >= (bd if s == 'A' else li) - BEAT - eps) or t >= en - BEAT - eps: continue
        if k % 2 and t >= dr + 2 - eps: B['drums'].add(t, clap(.95)); B['room'].add(t, clap(.5))
        busy = t >= op - eps; drift = df - eps <= t < da - eps
        if not (drift and t < df + 1): B['tops'].add(t + .25, st(hat(.085 if busy else .05, .62), .12)) # off-beat
        if busy and not drift:
            for q, v in ((0, .30), (1, .20), (2, .12), (3, .26)): B['tops'].add(t + q * S16 + rng.normal(0, .0012) + (.006 if q % 2 else 0) + .002, st(hat(.022, v * rng.uniform(.85, 1.1), 7000), .3 if q % 2 else -.22))
        if s == 'D' or (s == 'A' and t >= op + 2):
            for q in range(4): B['tops'].add(t + q * S16 + .004 * (q % 2), st(shaker(.30 + .22 * (q % 2)), -.45))
        if k % 4 == 3: B['drums'].add(t + 3 * S16, clap(.22))
        if busy and k % 4 in (1, 2): B['drums'].add(t + (3 if k % 4 == 1 else 1) * S16, st(rim(1650 if k % 4 == 1 else 1390, .30), .5 if k % 4 == 1 else -.5))
    def fill(t1, toms=(150, 118, 92, 74), v=.8): # four sixteenths into a cut
        for q, f in enumerate(toms): B['drums'].add(t1 - BEAT + q * S16, st(tom(f, v * (.7 + .1 * q)), (-.4, -.15, .15, .4)[q])); B['room'].add(t1 - BEAT + q * S16, tom(f, .35))
    fill(li); fill(bd, (118, 92, 118, 74), .6)
    for q in range(int(round((bk - bd) / S16))): # breakdown: a roll that grows from nothing in its second half
        u = q * S16 / (bk - bd)
        if u > .5 and q * S16 < bk - bd - S16 - eps: B['drums'].add(bd + q * S16, clap(.62 * ((u - .5) * 2) ** 1.5) * .8)
    # ---- bass
    PAT = {'A': [(2, 0, .9), (3, 0, .6), (6, 0, .9), (7, 12, .55), (10, 0, .9), (11, 0, .6), (13, 7, .5), (14, 0, .9), (15, 12, .65)], 'D': [(0, 0, .7), (2, 0, .95), (3, 0, .6), (5, 12, .5), (6, 0, .95), (7, 12, .6), (8, 0, .6), (10, 0, .95), (11, 7, .6), (13, 12, .6), (14, 0, .95), (15, 12, .7)]}; PAT['C'] = PAT['A']
    cut = lambda t: float(np.interp(t, [dr, op, op + 3, bd - 1, bd, bk, li - .5, li, li + 4, df, da, en], [420, 520, 680, 420, 300, 420, 1100, 760, 980, 700, 900, 1250])) * (1 + .22 * np.sin(TAU * t / 5.3))
    for a, b, (root, ch), s in bars:
        if s == 'B': B['sub'].add(a, sub(root, b - a - .02, .55)); continue
        stop = {'A': bd - BEAT, 'C': li - BEAT / 2, 'D': en - BEAT}[s] if b in (bd, li, en) else b
        for q, o, v in PAT[s]:
            t = a + q * S16
            if t >= stop - eps or (df - eps <= t < df + BEAT - eps): continue
            nxt = min([a + x[0] * S16 for x in PAT[s] if x[0] > q] + [a + 2]); d = min(nxt - t, .20) * .92; m = root + 12; B['bass'].add(t, bass(m + o, d, v, cut(t)))
        for q in range(0, 16, 4): # the bottom: one note a beat, under the kick's tail
            t = a + q * S16
            if t < stop - eps and not df - eps <= t < df + BEAT - eps: B['sub'].add(t, sub(root if root >= 29 else root + 12 if False else root, .47, .9))
    # ---- chords
    for a, b, (root, ch), s in bars: B['pad'].add(a, pad([m for m in ch] + ([ch[0] - 12] if s in 'BD' else []), b - a, .02 if s != 'B' else .25, .35 if b < en else .05))
    stab = {'A': [(0, .55), (3, .45), (6, .6), (11, .42)], 'C': [(0, .55), (3, .45), (6, .6), (9, .45), (12, .5), (14, .5)], 'D': [(0, .6), (3, .5), (6, .6), (10, .5), (12, .45)], 'B': [(0, .6), (6, .45), (12, .5), (16, .4)]}
    for i, (a, b, (root, ch), s) in enumerate(bars):
        if s == 'A' and a < op - eps: continue
        for q, v in stab[s]:
            if a + q * S16 < b - .3:
                for j, m in enumerate(ch[1:]): y = keys(m + (12 if s == 'B' else 0), .30 if s != 'B' else .7, v * rng.uniform(.9, 1.05)); B['keys'].add(a + q * S16 + j * (.004 if s != 'B' else .045), st(y, (-.35, .3, -.1, .45)[j % 4]))
    call = {31: [(4, 86, .5), (7, 82, .4), (10, 81, .55)], 27: [(4, 79, .5), (7, 82, .4), (14, 81, .5)], 36: [(4, 82, .5), (7, 79, .4), (10, 74, .55)], 38: [(4, 81, .5), (7, 84, .4), (12, 77, .55)]} # a few high notes that answer the chords before the breakdown
    for a, b, (root, ch), s in bars:
        if s == 'A' and a >= op + 2 - eps:
            for q, m, v in call[root]:
                if a + q * S16 < min(b, bd - BEAT) - eps: B['keys'].add(a + q * S16, st(keys(m, .35, v * 1.5), .35 if q % 2 else -.3))
    # ---- arpeggio: groups of three against the beat of four
    for i, (a, b, (root, ch), s) in enumerate(bars):
        c = sorted(ch[:4]); seq = [c[0] + 12, c[2] + 12, c[1] + 24, c[3] + 12, c[2] + 12, c[1] + 12]
        for q in range(16):
            t = a + q * S16
            if t >= b - eps or (s == 'A' and t >= bd - BEAT) or t >= en - BEAT or (df <= t < da and s == 'D' and q % 2): continue
            fc = float(np.interp(t, [0, dr, op, op + 6, bd - .6, bd, bk, li - .1, li, df, da, en], [250, 380, 700, 1700, 900, 350, 1500, 3400, 2300, 900, 2300, 3600])) * (1 + .3 * np.sin(TAU * t / 3.7 + 1)); v = .85 if q % 3 == 0 else .55
            if s == 'A' and t < op and q % 3: v *= .55
            B['arp'].add(t, st(pluck(seq[(q + i * 16) % 6], .10, v * rng.uniform(.92, 1.05), fc), .55 * np.sin(q * 2.4)))
    for q in range(int(round(dr / S16))): # before the drop only its shadow is heard
        B['arp'].add(q * S16, st(pluck([67, 74, 70, 77, 74, 70][q % 6], .08, .16 + .5 * (q * S16 / dr) ** 2, 260 + 500 * (q * S16 / dr) ** 2), .5 * np.sin(q * 2.4)))
    # ---- lead: only in the lift
    L = [(a + q * S16, m, min(d * S16, b - a - q * S16) - .01, .95 if q in (0, 6) else .8) for a, b, c, s in bars if s == 'D' for q, m, d in MOTIF[name[id(c)]] if a + q * S16 < min(b, en - BEAT) - eps]; ld = lead(L, N); B['lead'].x += ld * auto(N, [(li, 1), (df - .02, 1), (df + .05, .30), (da - .1, .30), (da, 1.05), (total, 1.05)])
    # ---- first and last moments
    n = int((dr + .1) * SR); u = np.arange(n) / n; B['pad'].add(0, pad([43, 50, 55, 62], dr - .06, .9, .06) * .9)
    fx = B['fx'].add; big = B['boom'].add
    fx(dr - 1.2, reverse(1.2, .75)); big(dr, impact(.9)); fx(dr, crash(.9, .55))
    if op - dr > 3: fx(op - .8, whoosh(1.25, .64, .40))
    fx(bd - .5, reverse(.5, .45)); big(bd, impact(1.15, 38.9, 1.3)); fx(bk - 1.6, riser(1.6, .50)); fx(bk, crash(.6, .35)); big(bk, impact(.45, 49, .5))
    fx(li - 2., riser(2., .62, 250, 11000)); fx(li - 1., reverse(1., .7)); big(li, impact(.85, 46)); fx(li, crash(1.3, .75))
    if da > df: fx(df - .7, whoosh(1.2, .583, .55, -1)); fx(da - .8, reverse(.8, .5)); fx(da, crash(1., .55)); big(da, impact(.5, 43.6, .6))
    fx(en - 1.0, reverse(1.0, .95)); big(en, impact(1.15, 36.7, 1.9)); fx(en, crash(1.9, .95)); B['kick'].add(en, kk, 1.1)
    if total > en: # the last chord, G minor with the ninth, held while it closes
        d = total - en; y = pad([43, 50, 55, 58, 62, 65, 69, 74], min(1.1, d * .35), .004, max(.3, d * .72)); m = y.shape[1]; e = np.exp(-np.arange(m) / SR / 1.0); B['pad'].add(en, np.stack([svf(c, 350 + 6500 * e, .8) for c in y]) * 1.35); B['sub'].add(en, sub(31, min(1.6, d - .5), 1.) * np.exp(-np.arange(int((min(1.6, d - .5) + .05) * SR)) / SR / .8))
        for j, m in enumerate((55, 62, 69, 74, 79)): B['keys'].add(en + j * .008, st(keys(m, 1.4, .8), (-.4, .4, -.2, .2, 0)[j]))
        for q, m in enumerate((86, 81, 79, 74)): B['arp'].add(en + q * .375, st(pluck(m, .1, .7 - .13 * q, 2200 - 400 * q), (-.6, .6)[q % 2]))
    # ---- mix
    sw = lambda pts: auto(N, pts, True); X = {k: b.x for k, b in B.items()}
    X['pad'] = np.stack([svf(svf(c, sw([(0, 220), (dr - .02, 900), (dr, 2600), (dr + 1.5, 1100), (op, 1700), (bd - .5, 3200), (bd - .02, 500), (bd, 650), (bk - .02, 3800), (bk, 1500), (li - .02, 5200), (li, 4600), (df - .02, 5200), (df, 700), (da - .02, 2600), (da, 5200), (en - .5, 7000), (en - .02, 900), (en, 12000), (total, 12000)]) * (1 + .18 * np.sin(TAU * tt / 4.1 + k)), .9), 170, .7, 'hp') for k, c in enumerate(X['pad'])]) * dip(.88) * auto(N, [(0, .25), (dr - .1, 1.0), (dr, .9), (op, .9), (bd, 1.35), (bk, 1.0), (li, 1.05), (total, 1.05)])
    X['bass'] = np.stack([filt(X['bass'][0], 'highpass', 90)] * 2) * dip(.62); X['sub'] = X['sub'] * dip(.92); b = X['bass']; h = filt(b, 'highpass', 500); X['bass'] = b + np.stack([h[0], np.roll(h[1], int(.011 * SR))]) * np.array([[.22], [.22]]) # only its overtones are wide
    trem = np.sin(TAU * tt * 4 / 1.5); X['keys'] = filt(X['keys'], 'highpass', 190) * np.stack([1 + .22 * trem, 1 - .22 * trem]) * dip(.55); X['arp'] = filt(X['arp'], 'highpass', 240) * dip(.5); X['lead'] = filt(X['lead'], 'highpass', 260) * dip(.35)
    e1 = echo(X['arp'] * .8 + X['lead'] * .36, .75, .48); e2 = echo(X['keys'] * .5, 1.5, .35, .25); ir, room = hall(2.3), hall(.55, .004, 7000)
    send = X['pad'] * .22 + X['arp'] * .20 + X['keys'] * .30 + X['lead'] * .26 + e1 * .35 + X['room'] * .30 + X['fx'] * .22 + X['drums'] * .07; long = filt(verb(send, ir), 'highpass', 220) * dip(.6) * 1.25; short = verb(X['drums'] * .30 + X['tops'] * .12, room)
    tops = X['tops'] * sw([(0, 1), (dr, .8), (op, 1), (df - .01, 1), (df, .7), (da - .01, .7), (da, 1), (total, 1)])
    arc = sw([(0, .8), (dr, .96), (op - .02, .92), (op, .97), (bd, .95), (bk, .95), (li - .3, 1.0), (li, 1.12), (total, 1.12)]) # the whole grows towards the lift
    out = {'kick': X['kick'] * 1.18, 'low': X['sub'] * .36 + X['boom'] * .48, 'bass': X['bass'] * .50, 'drums': X['drums'] * 1.12 + short * .90, 'tops': tops * .92, 'chords': width(X['pad'], 1.2) * .50 + X['keys'] * .13 + e2 * .10, 'arp': X['arp'] * .52 + e1 * .36, 'lead': X['lead'] * .52, 'space': long * .22, 'fx': X['fx'] * .60}
    return {k: v * (arc if k not in ('kick', 'low') else arc ** .5) for k, v in out.items()}
