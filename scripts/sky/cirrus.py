#!/usr/bin/env python3
"""Makes media/cirrus.jpg: thin high cloud as one tiling sheet, seen from below. Usage: python3 scripts/sky/cirrus.py [preview.png]
How such cloud is made: small heads let ice crystals fall; the crystals sink into slower wind and are drawn out behind into long bent threads, which the air then tears. So here: patches
of heads, each with some dozens of threads that share its bend, thinned and torn by slow noise. Along the wind (across the picture) things change slowly, so that way
half the points do. Own work."""
import os, sys
import numpy as np
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
W, H = 512, 1024
rng = np.random.default_rng(12)

def noise(nx, ny, seed):  # tiling, smooth, 0..1
    g = np.random.default_rng(seed).random((ny, nx))
    x = np.arange(W) / W * nx; y = np.arange(H) / H * ny
    i = x.astype(int); j = y.astype(int); u = x - i; v = y - j
    u = u * u * (3 - 2 * u); v = (v * v * (3 - 2 * v))[:, None]
    a = g[np.ix_(j % ny, i % nx)]; b = g[np.ix_(j % ny, (i + 1) % nx)]; c = g[np.ix_((j + 1) % ny, i % nx)]; d = g[np.ix_((j + 1) % ny, (i + 1) % nx)]
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v

def fbm(nx, ny, seed, octaves=4, gain=.55):
    s = t = 0; a = 1
    for k in range(octaves):
        s = s + a * noise(nx << k, ny << k, seed + k); t += a; a *= gain
    return s / t

def blur(a, sx, sy):  # tiling, in the frequencies
    fx = np.fft.rfftfreq(W); fy = np.fft.fftfreq(H)[:, None]
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * np.pi ** 2 * ((fx * sx) ** 2 + (fy * sy) ** 2)), s=a.shape)

sheet = np.zeros((H, W)); push = (fbm(3, 5, 90, 3) - .5) * .10  # the threads wander together
patches = [(.18, .22, .20, .07), (.60, .16, .16, .05), (.36, .55, .22, .08), (.82, .62, .15, .06), (.10, .84, .18, .06), (.66, .88, .20, .05)]
for cx, cy, sx, sy in patches:
    for _ in range(int(150 * sx / .2)):
        x0, y0 = cx + rng.normal() * sx * .5, cy + rng.normal() * sy
        long, bend = rng.uniform(.10, .34), rng.uniform(.02, .085)
        for _ in range(rng.integers(5, 16)):
            n = 700; t = np.linspace(0, 1, n) * rng.uniform(.5, 1)
            x = x0 + rng.normal() * .012 + t * long; y = y0 + rng.normal() * .008 + bend * t ** 1.8 + .0025 * np.sin(t * rng.uniform(6, 20) + rng.uniform(0, 6))
            i = (x * W).astype(int) % W; j = (y * H).astype(int) % H
            y = y + push[j, i]; j = (y * H).astype(int) % H
            np.add.at(sheet, (j, i), rng.uniform(.3, 1) * np.exp(-t * rng.uniform(1.2, 3)) * np.minimum(1, t * 14) * long)
fine = blur(sheet, .8, .9); soft = blur(sheet, 7, 6); veil = blur(sheet, 26, 30)
v = fine * .65 + soft * .8 + veil * .35
v /= np.percentile(v, 99.3)
v *= .35 + 1.1 * fbm(6, 14, 7, 5, .62)  # torn by the air
v *= np.clip(fbm(3, 5, 33, 3) * 3.2 - .75, 0, 1) * .85 + .15
v = np.clip(1 - np.exp(-1.35 * np.clip(v, 0, None)), 0, 1)
clean = np.percentile(v, 62)  # two thirds of the sky are clean, as in the January photos; no veil over all of it
v = np.clip(v - clean, 0, None); v = v * v / (v + .05); v *= .93 / np.percentile(v, 99.9); v = np.clip(v, 0, 1)
im = Image.fromarray((v * 255).astype('uint8'))
im.save(os.path.join(ROOT, 'media/cirrus.jpg'), quality=80, optimize=True)
print(os.path.getsize(os.path.join(ROOT, 'media/cirrus.jpg')), 'bytes, mean', v.mean())
if len(sys.argv) > 1: # as the eye sees it: looking up at 25 degrees, 70 degrees wide, on a winter sky
    w, h = 1170, 760; X, Y = np.meshgrid((np.arange(w) - w / 2) / (w / 2) * .7, (h / 2 - np.arange(h)) / (w / 2) * .7); out = []
    for az in (0, 1.6, 3.1):
        e = .44; d = np.stack([X, Y * np.cos(e) + np.sin(e), np.cos(e) - Y * np.sin(e)]); d /= np.sqrt((d ** 2).sum(0))
        dx = d[0] * np.cos(az) - d[2] * np.sin(az); dz = d[0] * np.sin(az) + d[2] * np.cos(az)
        k = np.maximum(d[1], .01) + .12; px, pz = dx / k, dz / k; px, pz = px * .83 + pz * .56, pz * .83 - px * .56
        a = np.asarray(im.resize((W * 2, H * 2), 3)).astype(float) / 255
        s = a[((pz / 9 + .3) * H * 2).astype(int) % (H * 2), ((px / 9 + .1) * W * 2).astype(int) % (W * 2)]
        up = np.clip(d[1], 0, 1)[..., None]; sky = np.array([165, 205, 232]) * (1 - np.sqrt(up)) + np.array([72, 128, 205]) * np.sqrt(up)
        al = (s * np.clip((d[1] - .01) / .11, 0, 1) * .62)[..., None]
        out.append(np.where(d[1][..., None] > 0, sky * (1 - al) + np.array([238, 243, 247]) * al, 90))
    Image.fromarray(np.concatenate(out, 1).astype('uint8')).save(sys.argv[1])
