"""The finished soundtrack of the trailer, from the cut list, in one command:
  python3 scripts/trailer/soundtrack.py [--shots /tmp/tr/shots.json] [--rig /tmp/tr/rig.js] [--dist /tmp/tr/dist] [--out trailer.wav] [--card 3.5] [--check DIR]
1 record.py runs the shots in the game without drawing and records the car and the city (only what changed; kept in --cache)
2 music.py composes and synthesises the music on the cuts    3 here: balance per shot, transitions, master to -14 LUFS, and with --check pictures and numbers"""
import argparse, json, os, re, subprocess, sys, wave
import numpy as np
from scipy.signal import butter, sosfilt, resample_poly, lfilter
from scipy.ndimage import minimum_filter1d, uniform_filter1d
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); import music
from music import SR, C, P, D, I
A = argparse.ArgumentParser(); A.add_argument('--shots', default='/tmp/tr/shots.json'); A.add_argument('--rig', default='/tmp/tr/rig.js'); A.add_argument('--dist', default='/tmp/tr/dist'); A.add_argument('--out', default=os.path.join(HERE, '../../../out/trailer.wav')); A.add_argument('--cache', default='/tmp/sound/stems'); A.add_argument('--card', type=float, default=3.5); A.add_argument('--check'); A.add_argument('--lufs', type=float, default=-14.); A.add_argument('--lock', default='/tmp/cpu.lock'); A.add_argument('--solo'); A.add_argument('--norecord', action='store_true'); a = A.parse_args()
shots = json.load(open(a.shots)); cuts = np.concatenate([[0], np.cumsum([q['dur'] for q in shots])]); end = float(cuts[-1]); total = end + a.card; N = int(round(total * SR)); tt = np.arange(N) / SR
if not a.norecord: subprocess.check_call((['flock', a.lock, 'nice', '-n', '5', 'timeout', '580'] if a.lock else []) + [sys.executable, HERE + '/record.py', a.dist, a.rig, a.shots, a.cache])

# ---------------------------------------------------------------- what each shot is, read from the cut list
half = lambda t: np.ceil(t * 2 - 1e-6) / 2
def kind(q):
    if q.get('mode') == 2: return 'seat'
    if 'I.hand=1' in q.get('dr', ''): return 'drift'
    if q is shots[0]: return 'start'
    return 'still' if not q.get('v') else 'drive'
K = [kind(q) for q in shots]; ids = [q['id'] for q in shots]
def at(f, d): return next((float(cuts[i]) for i in range(len(shots)) if f(i)), d)
m = re.search(r't>([\d.]+)\?1:0', shots[0].get('dr', '')); leave = float(m.group(1)) if m else 1.2; drop = half(leave + .1)
bd = at(lambda i: K[i] == 'seat', half(end * .48)); back = float(cuts[list(cuts).index(bd) + 1]) if bd in cuts else bd + 2.5
lift = at(lambda i: 'ball' in ids[i] and cuts[i] > back, half(end * .67)); df = at(lambda i: K[i] == 'drift' and cuts[i] > lift, end); after = float(cuts[K.index('drift') + 1]) if df < end else end
second = min((float(c) for c in cuts if drop + 4 <= c < bd - 4), key=lambda c: abs(c - drop - 8), default=drop + 8); M = dict(drop=drop, second=second, breakdown=bd, back=back, lift=lift, drift=df, after=after, end=end); print('form', M)

# ---------------------------------------------------------------- loudness (ITU-R BS.1770)
def kweight(x):
    b = [1.53512485958697, -2.69169618940638, 1.19839281085285]; c = [1, -1.69065929318241, .73248077421585]; return lfilter([1, -2, 1], [1, -1.99004745483398, .99007225036621], lfilter(b, c, x, axis=-1), axis=-1)
def loud(x, gate=True):
    y = kweight(x); n = int(.4 * SR); h = int(.1 * SR); p = np.concatenate([[0], np.cumsum((y ** 2).sum(0))]); i = np.arange(0, max(1, y.shape[1] - n + 1), h); e = (p[np.minimum(i + n, y.shape[1])] - p[i]) / n; L = -.691 + 10 * np.log10(e + 1e-12)
    if not gate: return -.691 + 10 * np.log10(e.mean() + 1e-12)
    e = e[L > -70]; return -.691 + 10 * np.log10(e[-.691 + 10 * np.log10(e) > -.691 + 10 * np.log10(e.mean()) - 10].mean()) if len(e) else -99.
db = lambda v: 10 ** (v / 20)
f1 = lambda x, k, f, o=2: sosfilt(butter(o, f, k, fs=SR, output='sos'), x, axis=-1)

# ---------------------------------------------------------------- the car: moved to where the picture shows it, then set against the music shot by shot
def place(z): # the game always hears its own car from behind; here the camera may stand on the kerb: distance, side, and the bend in pitch as it goes by
    L = z['log']; pre = float(z['pre']); t0 = pre - L[0, 0]; car = z['car'].astype(float); n = car.shape[1]; t = np.arange(n) / SR; T = L[:, 0] + t0; dx = L[:, 7] - L[:, 1]; dy = L[:, 8] - L[:, 2]; dz = L[:, 9] - L[:, 3]; d = np.sqrt(dx * dx + dy * dy + dz * dz); seat = d.min() < 1.5
    if seat: return car, d
    f = np.hypot(L[:, 4], L[:, 6]) + 1e-6; pan = (dx * -L[:, 6] + dz * L[:, 4]) / f / np.maximum(d, 1) * .75; g = 5.5 / np.maximum(5.5, d); sm = lambda v: uniform_filter1d(np.interp(t, T, v), int(.12 * SR), mode='nearest'); p = np.clip(sm(pan), -.8, .8); g = sm(g); lag = sm(d) / 343 * SR; pos = np.clip(np.arange(n) - (lag - lag[int(pre * SR)]), 0, n - 1); out = np.zeros((2, n))
    for c in (0, 1): y = np.ascontiguousarray(car[c]); C.readat(P(y), I(n), P(np.ascontiguousarray(pos)), P(out[c]), I(n))
    far = np.clip(1 - g, 0, 1); lp = f1(out, 'lowpass', 1500); out = out * (1 - .6 * far) + lp * .6 * far; q = (p + 1) * np.pi / 4; return np.stack([out[0] * np.cos(q) + out[1] * .25 * np.maximum(0, -p), out[1] * np.sin(q) + out[0] * .25 * np.maximum(0, p)]) * 1.41 * g, d
AHEAD = {'start': 7., 'seat': 1.8, 'drift': .3, 'drive': -8., 'still': -17.} # loudness of the car against the music in the same shot, in LU
stems = music.make(M, total); mus = sum(stems.values()); print('music done', round(loud(mus), 1), 'LUFS')
kk = -17.5 - loud(mus[:, int(drop * SR):int(end * SR)]); mus *= db(kk); stems = {k: v * db(kk) for k, v in stems.items()}
# the engine-led shots push the music down and take some of its middle away
def ramp(pts): return np.exp(np.interp(tt, [p[0] for p in pts], np.log([p[1] for p in pts])))
pts = [(0, 1.)]
for i, k in enumerate(K):
    if k in ('seat', 'drift'): h = .30 if k == 'seat' else 0; pts += [(cuts[i] - .03 + h, 1.), (cuts[i] + .03 + h * 1.8, db(-2.5 if k == 'seat' else -4.)), (cuts[i + 1] - .12, db(-2.5 if k == 'seat' else -4.)), (cuts[i + 1] - .005, 1.)]
pts.append((total, 1.)); mus = mus * ramp(pts)
car = np.zeros((2, N)); city = np.zeros((2, N)); rows = []; XF = .024 # short equal-power joints: the picture cuts hard, the sound almost
def lay(dst, x, i0, t0, t1, fi=XF, fo=XF): # x sample i0 falls on time t0
    s, e = int(round((t0 - fi / 2) * SR)), int(round((t1 + fo / 2) * SR)); s0 = max(0, s); e = min(N, e); j = i0 - int(round(t0 * SR)); n = e - s0; seg = x[:, max(0, s0 + j):e + j]; n = seg.shape[1]; w = np.ones(n); a1, b1 = min(n, int(fi * SR)), min(n, int(fo * SR))
    if a1 and s0 > 0: w[:a1] = np.sin(np.linspace(0, np.pi / 2, a1))
    if b1: w[-b1:] *= np.cos(np.linspace(0, np.pi / 2, b1))
    dst[:, s0:s0 + n] += seg * w
for i, q in enumerate(shots):
    z = np.load(f"{a.cache}/{q['id']}.npz"); t0, t1 = cuts[i], cuts[i + 1]; x, d = place(z); w = z['world'].astype(float); c0 = int(round(float(z['pre']) * SR)); n = int(q['dur'] * SR); k = K[i]
    if k == 'seat': x = x - f1(x, 'highpass', 1300, 1) * .35 # less rush of air, more engine
    x = f1(x, 'highpass', 45 if k in ('start', 'seat', 'drift') else 110); lm = loud(mus[:, int(t0 * SR):int(t1 * SR)], False); lx = loud(x[:, c0:c0 + n], False); lw = loud(w[:, c0:c0 + n], False); far = 20 * np.log10(5.5 / max(5.5, float(np.median(d))))
    want = lm + (-5. if i == 1 and k == 'drive' else AHEAD[k]) + (.5 * far if k in ('drive', 'still') else 0); 
    if k == 'start': j = int(drop * SR); lx = loud(x[:, c0 + int(leave * SR):c0 + n], False); want = loud(mus[:, j:int(t1 * SR)], False) + 1.
    g = float(np.clip(want - lx, -30, 24)); gw = float(np.clip(lm - {'seat': 20, 'still': 11}.get(k, 14) - lw, -30, 20))
    lay(car, x * db(g), c0, t0, t1, fo=XF if i < len(shots) - 1 else .5); lay(city, w * db(gw), c0, t0, t1, fo=XF if i < len(shots) - 1 else .5); rows.append([q['id'], k, t0, float(np.median(d)), g, gw])
    if i == 0: # the engine catches just before the car leaves: the first seconds of the recording, laid under the standing car
        zi = np.load(f'{a.cache}/_ignition.npz'); y = f1(zi['car'].astype(float), 'highpass', 45); i0 = int(round(float(zi['pre']) * SR)); u = min(leave + .02, 1.3); s = np.zeros((2, N)); lay(s, y * db(g - .5), i0, 0, u, fi=0, fo=.12); car[:, :int((u + .1) * SR)] *= np.clip((tt[:int((u + .1) * SR)] - u + .10) / .16, .0, 1); n0 = int(.55 * SR); s[:, :n0] *= np.linspace(0, 1, n0) ** 1.6; car += s
# the car is squeezed a little so that it is heard on small speakers, and steps back under every kick except where it leads
key = np.ascontiguousarray(np.abs(car).max(0)); l, r = (np.ascontiguousarray(c) for c in car); C.comp(P(l), P(r), P(key), I(N), D(-20), D(2.5), D(8), D(.012), D(.16), D(SR)); car = np.stack([l, r]) * db(2)
if a.solo == 'music': car *= 0; city *= 0
if a.solo == 'car': mus *= 0
mix = mus + car + city

# ---------------------------------------------------------------- master
def master(x):
    x = f1(x, 'highpass', 27); m, s = (x[0] + x[1]) / 2, (x[0] - x[1]) / 2; s = f1(s, 'highpass', 130); x = np.stack([m + s, m - s]) # the bottom in the middle
    air = f1(x, 'highpass', 7500, 1); mud = f1(x, 'bandpass', [230, 420], 1); near = f1(x, 'bandpass', [1800, 4800], 1); x = x + near * .30 - mud * .12 + air * .0
    k = np.ascontiguousarray(f1(np.abs(x).max(0) * 0 + x[0] + x[1], 'highpass', 110) * .5); l, r = (np.ascontiguousarray(c) for c in x); C.comp(P(l), P(r), P(k), I(N), D(-17), D(2.), D(8), D(.028), D(.17), D(SR)); return np.stack([l, r])
def limit(x, top): # looks 2.5 ms ahead at the true peak, four times oversampled
    pk = np.abs(resample_poly(x, 4, 1, axis=1)).max(0); pk = pk[:x.shape[1] * 4].reshape(-1, 4).max(1); g = np.minimum(1, top / np.maximum(pk, 1e-9)); w = 121; g = minimum_filter1d(g, 2 * w + 1); g = np.ascontiguousarray(g); C.release(P(g), I(len(g)), D(.09), D(SR)); g = uniform_filter1d(g, w); return x * g, g
soft = lambda x, t=.62: np.where(np.abs(x) < t, x, np.sign(x) * (t + (1 - t) * np.tanh((np.abs(x) - t) / (1 - t))))
pre = master(mix); f = np.ones(N); n = int(.35 * SR); f[-n:] = np.cos(np.linspace(0, np.pi / 2, n)) ** 2; f[:2400] = np.linspace(0, 1, 2400); pre *= f; gain = a.lufs - loud(pre)
for _ in range(8): y, red = limit(soft(pre * db(gain)), db(-1.35)); e = a.lufs - loud(y); gain += e; 
y, red = limit(soft(pre * db(gain)), db(-1.35)); tp = 20 * np.log10(np.abs(resample_poly(y, 8, 1, axis=1)).max())
os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True); o = np.clip(np.round((y + (np.random.default_rng(1).random((2, N)) - np.random.default_rng(2).random((2, N))) / 32768 / 256) * 8388607), -8388608, 8388607).astype('<i4').T.reshape(-1)
with wave.open(a.out + '.part', 'wb') as w: w.setnchannels(2); w.setsampwidth(3); w.setframerate(SR); w.writeframes(o.view('u1').reshape(-1, 4)[:, :3].tobytes())
os.replace(a.out + '.part', a.out); print(f'{os.path.abspath(a.out)}  {total:.2f} s  {loud(y):.2f} LUFS  true peak {tp:.2f} dB  limiter at most {20*np.log10(red.min()):.1f} dB, mean {20*np.log10(red.mean()):.2f} dB')
if a.check: import check; check.run(a.check, y, dict(mus=mus, car=car, city=city, stems=stems), cuts, rows, M, loud, db)
