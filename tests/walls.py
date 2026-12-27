#!/usr/bin/env python3
"""walls.py BUILD OLD OUT [--only=brick]: does a wall still send back as much light as it did? Close by, light.js draws joints, pores and stains that a picture from afar cannot hold. They may change what one sees of a
wall, never how bright it is altogether, or a house grows darker as one drives up to it.

Brick, buff brick, concrete, plaster and boards, in the sun and out of it, from 3, 6, 12 and 25 m, in both builds from the same place. The middle of each picture is cut into fields of 65 pixels. Of those in
which anything has changed (a window hasn't) the middle ratio new / old counts, in linear light, so that a passer-by or a leaf doesn't. LIMIT: how far it may be off. Pictures stay in OUT. Six minutes without a graphics chip; exit code 1 if it fails."""
import json
import math
import os
import subprocess
import sys

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
LIMIT = .03
SIZE = (1170, 780)
# name, a spot of the wall (x, z), the way it faces, which side to look from
WALLS = [
    ['brick 2nd', 289, 64.2, -1, 0, 1], ['brick Townsend', 432, 117.9, 0, 1, 1], ['dark brick Brannan', -57.9, -74.6, 0, 1, 1], ['brick by the lawn', 468.8, 110.5, -1, 0, -1],
    ['buff brick', 214.7, 72.1, -1, 0, 1], ['buff brick in the shade', 187.1, -118.5, -1, 0, 1], ['concrete in the sun', 188.3, -75.2, 0, 1, 1], ['concrete in the shade', 81.1, -49.4, 0, -1, 1],
    ['plaster in the sun', -249.6, -74.7, 0, 1, 1], ['plaster in the shade', -65.2, 145.3, 0, -1, 1], ['boards', 94.4, -201.9, 0, 1, 1],
]
FAR = {'boards': 6}  # farther off something stands before it


def linear(v):
    v = v.astype(np.float32) / 255
    return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4).astype(np.float32)


def main():
    build, old, out = sys.argv[1:4]
    os.makedirs(out, exist_ok=True)
    spots = []
    only = [a[7:] for a in sys.argv if a.startswith('--only=')]
    for name, x, z, nx, nz, side in WALLS:
        if only and only[0] not in name:
            continue
        for d in (3, 6, 12, 25):
            if d > FAR.get(name, 25):
                continue
            c, s = math.cos(.55) * d, math.sin(.55) * d * side
            spots.append([f'{name} {d}'.replace(' ', '_'), round(x + nx * c - nz * s, 2), 1.6 if d < 12 else 2.4, round(z + nz * c + nx * s, 2), x, 1.7 + d * .07, z, 50 if d < 25 else 30])
    places = os.path.join(out, 'places.json')
    json.dump(spots, open(places, 'w'))
    for folder, name in ((old, 'old'), (build, 'new')) if '--again' not in sys.argv else ():  # --again: only counts, with the pictures that are there
        subprocess.run([sys.executable, os.path.join(HERE, 'spots.py'), folder, os.path.join(out, name), places], check=True, stdout=subprocess.DEVNULL, env={**os.environ, 'SIZE': '%dx%d' % SIZE})
    bad = 0
    for name, *_ in spots:
        fine = [cv2.imread(os.path.join(out, f'{k}_{name}.jpg')) for k in ('old', 'new')]
        changed = cv2.resize(cv2.absdiff(*fine).mean(2).astype(np.float32), (18, 12), interpolation=cv2.INTER_AREA)[1:11, 2:16]
        a, b = (cv2.resize(linear(q), (18, 12), interpolation=cv2.INTER_AREA)[1:11, 2:16] for q in fine)
        fields = changed > .6 * np.percentile(changed, 85)
        if not fields.any():
            fields[:] = True
        a, b = a[fields], b[fields]
        weigh = np.array([.0722, .7152, .2126], np.float32)
        ratio = float(np.median((b @ weigh) / np.maximum(a @ weigh, 1e-4)))
        hue = np.median(b / np.maximum(a, 1e-4), 0)[::-1]
        wrong = abs(ratio - 1) > LIMIT
        bad += wrong
        print('FAIL' if wrong else 'ok  ', f'{name:28s} brightness {ratio:.3f} of before   red {hue[0]:.2f} green {hue[1]:.2f} blue {hue[2]:.2f}', flush=True)
    print('FAIL' if bad else 'ok  ', f'{bad} of {len(spots)} places differ by more than {LIMIT:.0%}')
    return 1 if bad else 0


sys.exit(main())
