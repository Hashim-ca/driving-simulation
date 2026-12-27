#!/usr/bin/env python3
"""walls.py BUILD OLD OUT [--only=brick] [--again]: does a wall still send back as much light as it did? Close by, light.js draws joints, stains and boards that a picture from afar cannot hold.
They may change what one sees of a wall, never how bright it is altogether, or a house grows darker as one drives up to it.

Brick, buff brick, concrete, plaster and boards, in the sun and out of it, from 3, 6, 12 and 25 m, in both builds from the same place. The wall is divided into squares of half a metre, and each is
found again in every picture. What counts is new / old in linear light, the middle one of all squares in which anything has changed, so that a passer-by or a pole doesn't. Two things are asked:
  far    from the farthest place, over all the wall one sees there: within LIMIT of what it was. Single squares may differ: a wall has stains and mended places
  near   the same squares from nearer by: as much changed as from afar, within LIMIT
Pictures stay in OUT; --again only counts them. Ten minutes without a graphics chip; exit code 1 if it fails."""
import json
import math
import os
import subprocess
import sys

import cv2
import numpy as np
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE + '/doctor')
import common  # noqa: E402

LIMIT = .03
WIDTH, HEIGHT = 1170, 780
SQUARE = .5
# name, a spot of the wall (x, z), the way it faces, which side to look from
WALLS = [
    ['brick 2nd', 289, 64.2, -1, 0, 1], ['brick Townsend', 432, 117.9, 0, 1, 1], ['dark brick Brannan', -57.9, -74.6, 0, 1, 1], ['brick by the lawn', 468.8, 110.5, -1, 0, -1],
    ['buff brick', 214.7, 72.1, -1, 0, 1], ['buff brick in the shade', 187.1, -118.5, -1, 0, 1], ['concrete in the sun', 188.3, -75.2, 0, 1, 1], ['concrete in the shade', 81.1, -49.4, 0, -1, 1],
    ['plaster in the sun', -249.6, -74.7, 0, 1, 1], ['plaster in the shade', -65.2, 145.3, 0, -1, 1], ['boards', 94.4, -201.9, 0, 1, 1],
]
FAR = {'boards': 6}  # farther off something stands before it
WEIGH = np.array([.0722, .7152, .2126], np.float32)


def linear(v):
    v = v.astype(np.float32) / 255
    return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4).astype(np.float32)


def heights(build, points):
    """Height of the ground at each [x, z], as the game has it."""
    with sync_playwright() as p:
        page = common.launch(p).new_page(viewport={'width': 300, 'height': 200})
        page.set_default_timeout(300000)
        page.goto(common.serve(build) + '/index.html?test', wait_until='commit')
        page.wait_for_function('window.READY', polling=200)
        return page.evaluate('L => L.map(q => City.ground(q[0], q[1]))', points)


def squares(place, ground, wall):
    """Where the squares of the wall lie in the picture taken at that place: {(along, up): (x0, y0, x1, y1)}."""
    _, x, y, z, a, b, c, fov = place
    _, wx, wz, nx, nz, _ = wall
    eye, to = np.array([x, ground[0] + y, z]), np.array([a, ground[1] + b, c])
    ahead = (to - eye) / np.linalg.norm(to - eye)
    right = np.cross(ahead, [0, 1, 0])
    right /= np.linalg.norm(right)
    up, scale, found = np.cross(right, ahead), HEIGHT / 2 / math.tan(math.radians(fov) / 2), {}
    for i in range(-20, 20):
        for j in range(1, 12):
            corners = []
            for u, h in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                d = np.array([wx - nz * u * SQUARE, ground[1] + h * SQUARE, wz + nx * u * SQUARE]) - eye
                deep = d @ ahead
                corners.append((WIDTH / 2 + d @ right / deep * scale, HEIGHT / 2 - d @ up / deep * scale) if deep > .5 else (-9, -9))
            q = np.array(corners)
            x0, y0, x1, y1 = q[[0, 3], 0].max(), q[2:, 1].max(), q[1:3, 0].min(), q[:2, 1].min()
            if q[1, 0] < q[0, 0]:
                x0, x1 = q[1:3, 0].max(), q[[0, 3], 0].min()
            if x0 >= 0 and y0 >= 0 and x1 < WIDTH and y1 < HEIGHT and x1 - x0 > 3 and y1 - y0 > 3:
                found[i, j] = tuple(int(round(v)) for v in (x0, y0, x1, y1))
    return found


def main():
    build, old, out = sys.argv[1:4]
    os.makedirs(out, exist_ok=True)
    only = [a[7:] for a in sys.argv if a.startswith('--only=')]
    walls = [w for w in WALLS if not only or only[0] in w[0]]
    places = []
    for name, x, z, nx, nz, side in walls:
        for d in (3, 6, 12, 25):
            if d > FAR.get(name, 25):
                continue
            c, s = math.cos(.55) * d, math.sin(.55) * d * side
            places.append([f'{name} {d}'.replace(' ', '_'), round(x + nx * c - nz * s, 2), 1.6 if d < 12 else 2.4, round(z + nz * c + nx * s, 2), x, 1.7 + d * .07, z, 50 if d < 25 else 30])
    listed, kept = os.path.join(out, 'places.json'), os.path.join(out, 'ground.json')
    if '--again' not in sys.argv:
        json.dump(places, open(listed, 'w'))
        json.dump({p[0]: g for p, g in zip(places, np.reshape(heights(build, [q for p in places for q in ([p[1], p[3]], [p[4], p[6]])]), (-1, 2)).tolist())}, open(kept, 'w'))
        for folder, name in ((old, 'old'), (build, 'new')):
            subprocess.run([sys.executable, os.path.join(HERE, 'spots.py'), folder, os.path.join(out, name), listed], check=True, stdout=subprocess.DEVNULL, env={**os.environ, 'SIZE': f'{WIDTH}x{HEIGHT}'})
    ground, bad, asked = json.load(open(kept)), 0, 0
    for wall in walls:
        seen = {}
        for place in places:
            if place[0].rsplit('_', 1)[0] != wall[0].replace(' ', '_'):
                continue
            fine = [cv2.imread(os.path.join(out, f'{k}_{place[0]}.jpg')) for k in ('old', 'new')]
            was, now = (linear(q) @ WEIGH for q in fine)
            change, ratio = cv2.absdiff(*fine).mean(2), {}
            for key, (x0, y0, x1, y1) in squares(place, ground[place[0]], wall).items():
                if change[y0:y1, x0:x1].mean() > 1:
                    ratio[key] = float(now[y0:y1, x0:x1].mean() / max(was[y0:y1, x0:x1].mean(), 1e-4))
            seen[int(place[0].rsplit('_', 1)[1])] = ratio
        most = max(seen)
        for d, ratio in sorted(seen.items(), reverse=True):
            both = [k for k in ratio if k in seen[most]]
            value = float(np.median(list(ratio.values()))) if d == most and ratio else float(np.median([ratio[k] / seen[most][k] for k in both])) if both else 1.
            wrong = abs(value - 1) > LIMIT
            bad, asked = bad + wrong, asked + 1
            print('FAIL' if wrong else 'ok  ', f'{wall[0]:24s} {d:2d} m  ' + (f'far   {value:.3f} of before, {len(ratio)} squares' if d == most else f'near  {value:.3f} of what changed from afar, {len(both)} squares'), flush=True)
    print('FAIL' if bad else 'ok  ', f'{bad} of {asked} places differ by more than {LIMIT:.0%}')
    return 1 if bad else 0


sys.exit(main())
