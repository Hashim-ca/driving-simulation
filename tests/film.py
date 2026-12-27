#!/usr/bin/env python3
"""film.py BUILD OUT [spots.json] [--only=0,2] [--old=OUT_OF_ANOTHER_BUILD] [--ratio=2] [--fast] [--all] [--traffic] [--keep]: back-to-back pictures of a slow drive, and what is wrong between them.

Without spots.json: four streets, one place each (--all: two), 16 pictures a place, 4 cm and 1/60 s apart, from behind the car and from the seat, upright and across.
With spots.json (the list of spots.py: [name, x, y, z, target x, y, z, field of view]): your own places, the camera creeps forward by 4 cm a picture and the world runs.
An entry of four, [name, x, z, view], drives there like the streets above, along the lane that passes nearest, with the picture across.
Other cars stand still while the pictures are taken; --traffic lets them drive.
--keep: all pictures of the clips are kept beside the sheet.
--fast: 20 cm a picture (27 mph) and twice as many: for things that change over a distance.

Every picture is laid over its neighbours along the way things move (optical flow), so that moving alone does not count. Three faults:
  flash   a spot is brighter or darker than in the picture before AND the one after: flicker, z-fighting, shimmer. In parts per 10,000 of the picture
          sure: only what flashes whichever of two ways of finding the motion one believes. Where things repeat (ribs, bars) one of them is easily wrong. The places listed are of this kind
  pop     a spot of 12 x 12 pixels changes at once and stays so: a level of detail, something that appears
  jerk    a spot moves by leaps: more than 1.5 pixels forth or back against the pictures before and after
OUT/film.jpg shows the worst, each as five pictures in a row and the difference; OUT/film.txt says where, how much and which thing it is."""
import base64
import json
import os
import sys
import time

import cv2
import numpy as np
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE + '/doctor')
import common  # noqa: E402

flags = dict((a[2:].split('=') + [''])[:2] for a in sys.argv[1:] if a.startswith('--'))
paths = [a for a in sys.argv[1:] if not a.startswith('--')]
BUILD, OUT = paths[:2]
SPOTS = json.load(open(paths[2])) if len(paths) > 2 else None
RATIO = float(flags.get('ratio') or 2)
FAST = 'fast' in flags
STEP, PICTURES = (.2, 32) if FAST else (.04, 16)
LIMIT = 500  # seconds, the queue stops a job after 560
BEGAN = time.time()
UPRIGHT, ACROSS = (390, 844), (844, 390)
# name, near which point, view (0 behind the car, 2 seat), size of the page
STREETS = [
    ['Embarcadero', 640, 60, 0, UPRIGHT],
    ['2nd', 276, -90, 2, ACROSS],
    ['3rd', 9, 60, 2, UPRIGHT],
    ['Brannan', 140, -51, 0, ACROSS],
]
os.makedirs(OUT, exist_ok=True)
lines = []


def say(text):
    lines.append(text)
    print(text, flush=True)
    open(OUT + '/film.txt', 'w').write('\n'.join(lines) + '\n')


def picture(text):
    return cv2.imdecode(np.frombuffer(base64.b64decode(text), np.uint8), 1)


finder = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_FAST)


def ways(a, b):
    """Where each spot of b was in a, in pixels. Found at half the size."""
    half = [cv2.resize(q, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA) for q in (b, a)]
    flow = finder.calc(half[0], half[1], None)
    return cv2.resize(flow, (a.shape[1], a.shape[0])) * 2


wide = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
wide.setPatchSize(16)
wide.setPatchStride(5)
wide.setFinestScale(1)


def ways_again(a, b):
    """The same by larger pieces: the ribs of a metal wall look alike, and the first finder took each for its neighbour."""
    return wide.calc(b, a, None)


def laid_over(a, flow):
    h, w = a.shape
    x, y = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    return cv2.remap(a, x + flow[..., 0], y + flow[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def differs(a, b, flow):
    """b against a laid over it. A pixel of play each way: an edge that is a little off is not a fault, only what no neighbour has."""
    over = laid_over(a, flow)
    kernel = np.ones((3, 3), np.uint8)
    high, low = cv2.dilate(over, kernel).astype(np.int16), cv2.erode(over, kernel).astype(np.int16)
    b = b.astype(np.int16)
    return np.where(b > high, b - high, np.where(b < low, b - low, 0))


def worst(field, n, apart):
    """The n highest spots of a field, well apart."""
    field, found = field.copy(), []
    for _ in range(n):
        y, x = np.unravel_index(field.argmax(), field.shape)
        if field[y, x] <= 0:
            break
        found.append((float(field[y, x]), int(x), int(y)))
        field[max(0, y - apart):y + apart, max(0, x - apart):x + apart] = 0
    return found


def study(name, frames):
    """Numbers of a clip, and its faults: (kind, how much, picture, x, y)."""
    grey = [cv2.cvtColor(f, cv2.COLOR_BGR2GRAY) for f in frames]
    n, (h, w) = len(grey), grey[0].shape
    back = [ways(grey[k - 1], grey[k]) for k in range(1, n)]  # back[k]: from picture k + 1 to k
    ahead = [ways(grey[k + 1], grey[k]) for k in range(n - 1)]
    step = [differs(grey[k - 1], grey[k], back[k - 1]) for k in range(1, n)]
    other = [differs(grey[k + 1], grey[k], ahead[k]) for k in range(n - 1)]
    again = [differs(grey[k - 1], grey[k], ways_again(grey[k - 1], grey[k])) for k in range(1, n)]
    again_other = [differs(grey[k + 1], grey[k], ways_again(grey[k + 1], grey[k])) for k in range(n - 1)]
    both = lambda a, b: np.where((a > 0) == (b > 0), np.minimum(np.abs(a), np.abs(b)), 0).astype(np.float32)
    faults, flashing, sure, spread = [], 0, 0, np.zeros((h, w), np.float32)
    for k in range(1, n - 1):
        a, b = step[k - 1], other[k]
        flash = both(a, b)
        flash[:8], flash[-8:], flash[:, :8], flash[:, -8:] = 0, 0, 0, 0
        flashing += float((flash > 14).mean() * 1e4)
        flash = np.minimum(flash, both(again[k - 1], again_other[k]))
        sure += float((flash > 14).mean() * 1e4)
        spread += np.where(flash > 14, flash, 0)
        soft = cv2.blur(flash, (9, 9))
        faults += [('flash', v, k, x, y) for v, x, y in worst(soft, 3, 60)]
        # what stays: the same change against the picture before is still there two pictures later
        if 1 < k < n - 2:
            change = cv2.blur(step[k - 1].astype(np.float32), (13, 13))
            usual = np.maximum(np.abs(cv2.blur(step[k - 2].astype(np.float32), (13, 13))), np.abs(cv2.blur(step[k].astype(np.float32), (13, 13))))
            fields = np.abs(change) - 2 * usual
            faults += [('pop', v, k, x, y) for v, x, y in worst(fields[16:-16, 16:-16], 1, 60)]
            still = cv2.blur(back[k - 1], (15, 15)) - (cv2.blur(back[k - 2], (15, 15)) + cv2.blur(back[k], (15, 15))) / 2
            corners = cv2.dilate(cv2.cornerMinEigenVal(grey[k], 7), np.ones((15, 15), np.uint8)) > .004  # along a plain line or on bare asphalt nobody can tell how far a thing went
            slow = np.hypot(back[k - 1][..., 0], back[k - 1][..., 1]) < 14
            agrees = cv2.blur(np.abs(step[k - 1]).astype(np.float32), (15, 15)) < 6
            leap = np.where(corners & slow & agrees, np.hypot(still[..., 0], still[..., 1]), 0)
            faults += [('jerk', v, k, x, y) for v, x, y in worst(leap[16:-16, 16:-16], 1, 60)]
    faults = [(kind, v, k, x + 16 * (kind != 'flash'), y + 16 * (kind != 'flash')) for kind, v, k, x, y in faults]
    limit = {'flash': 6, 'pop': 7, 'jerk': 1.5}
    faults = sorted((f for f in faults if f[1] > limit[f[0]]), key=lambda f: -f[1] / limit[f[0]])
    kept = []
    for f in faults:  # the same spot once
        if all(f[0] != q[0] or abs(f[3] - q[3]) + abs(f[4] - q[4]) > 90 for q in kept):
            kept.append(f)
    count = {kind: sum(f[0] == kind for f in kept) for kind in limit}
    # to the last picture, so that the page can still be asked what it is
    ends = []
    for _, _, k, x, y in kept[:6]:
        for j in range(k, n - 1):
            flow = ahead[j][min(h - 1, max(0, int(y))), min(w - 1, max(0, int(x)))]
            x, y = x + flow[0], y + flow[1]
        ends.append([float(min(.995, max(.005, x / w))), float(min(.995, max(.005, y / h)))])  # plain numbers: numpy's do not reach the page
    cv2.imwrite(f'{OUT}/heat_{name}.jpg', np.clip(np.stack([grey[-1] * .4, grey[-1] * .4, grey[-1] * .4 + spread * 2], -1), 0, 255).astype(np.uint8))
    return dict(flash=round(flashing / (n - 2), 2), sure=round(sure / (n - 2), 2), pop=count['pop'], jerk=count['jerk']), kept[:6], ends


def strip(frames, fault):
    kind, _, k, x, y = fault
    h, w = frames[0].shape[:2]
    size = 96
    x, y = max(0, min(w - size, x - size // 2)), max(0, min(h - size, y - size // 2))
    cut = [frames[max(0, min(len(frames) - 1, q))][y:y + size, x:x + size] for q in range(k - 2, k + 3)]
    difference = np.clip(cv2.absdiff(cut[1], cut[2]).astype(np.int16) * 3, 0, 255).astype(np.uint8)
    return np.hstack([cv2.copyMakeBorder(cv2.resize(c, (224, 224), interpolation=cv2.INTER_NEAREST), 2, 2, 2, 2, cv2.BORDER_CONSTANT) for c in [*cut, difference]])


clips = []
if SPOTS:
    clips = [(spot[0], ('FILM', [spot[1], spot[2], 0, spot[3]]), ACROSS) if len(spot) == 4 else (spot[0], ('CREEPING', spot[1:8]), (585, 380)) for spot in SPOTS]
else:
    for name, x, z, view, size in STREETS:
        clips += [(f'{name}{i}', ('FILM', [x, z, i * (20 if FAST else 45), view]), size) for i in ((0, 1) if 'all' in flags or flags.get('only') else (1,))]
if flags.get('only'):
    clips = [c for i, c in enumerate(clips) if str(i) in flags['only'].split(',') or c[0] in flags['only'].split(',')]
old = json.load(open(flags['old'] + '/film.json')) if flags.get('old') else {}
numbers, sheet = {}, []

with sync_playwright() as p:
    browser = common.launch(p)
    page = browser.new_context(viewport={'width': clips[0][2][0], 'height': clips[0][2][1]}, device_scale_factor=RATIO).new_page()
    page.set_default_timeout(400000)
    page.add_init_script(open(HERE + '/doctor/hook.js').read())
    page.on('pageerror', lambda e: say('PAGE ' + str(e)[:300]))
    page.goto(common.serve(BUILD) + '/index.html?test&ads=7', wait_until='commit')
    page.wait_for_function('window.READY', polling=200, timeout=150000)
    page.evaluate(open(HERE + '/doctor/page.js').read())
    page.evaluate(open(HERE + '/film.js').read())
    page.evaluate('t => { window.TRAFFIC = t; }', 'traffic' in flags)
    print('stands after', round(time.time() - BEGAN), 's', flush=True)
    now = None
    for name, (what, given), size in clips:
        if time.time() - BEGAN > LIMIT - 30:
            say(f'{name}: no time left')
            continue
        if size != now:
            page.set_viewport_size({'width': size[0], 'height': size[1]})
            page.wait_for_timeout(300)
            now = size
        page.evaluate('r => SHARP(r)', RATIO)
        page.evaluate(f'a => {{ {what}(...a); DRAW(); }}', given)
        got = [page.evaluate('([s, t]) => FILMED(s, t)', [STEP, 1 / 60 if STEP < .1 else STEP / 12]) for _ in range(PICTURES)]
        frames = [picture(g[0]) for g in got]
        number, faults, ends = study(name, frames)
        numbers[name] = number
        before = old.get(name)
        say(f"{name:14s} flash {number['flash']:7.2f}   sure {number['sure']:7.2f}   pop {number['pop']}   jerk {number['jerk']}" + (f"      before: {before['flash']:.2f} {before.get('sure', 0):.2f} {before['pop']} {before['jerk']}" if before else ''))
        if faults:
            page.evaluate('SHARP(1)')
            for fault, thing in zip(faults, page.evaluate('p => WHO(p)', ends)):
                kind, v, k, x, y = fault
                say(f'     {kind:5s} {v:5.1f}  picture {k:2d}, at {x},{y} of {frames[0].shape[1]}x{frames[0].shape[0]}, eye near {got[k][1]:.0f},{got[k][2]:.0f}: {thing[:120]}')
                sheet.append((v / {'flash': 6, 'pop': 7, 'jerk': 1.5}[kind], strip(frames, fault), f'{name}  {kind} {v:.1f}  {thing[:70]}'))
        json.dump(numbers, open(OUT + '/film.json', 'w'), indent=1)
        cv2.imwrite(f'{OUT}/last_{name}.jpg', frames[-1])
        if 'keep' in flags:
            for k, f in enumerate(frames):
                cv2.imwrite(f'{OUT}/{name}_{k:02d}.jpg', f, [cv2.IMWRITE_JPEG_QUALITY, 97])
        page.evaluate('PARKED()')
    browser.close()

sheet.sort(key=lambda s: -s[0])
rows = []
for _, cut, text in sheet[:14]:
    label = np.full((20, cut.shape[1], 3), 30, np.uint8)
    cv2.putText(label, text, (6, 15), cv2.FONT_HERSHEY_SIMPLEX, .45, (240, 240, 240), 1, cv2.LINE_AA)
    rows += [label, cut]
if rows:
    cv2.imwrite(OUT + '/film.jpg', np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 88])
say(f"all: flash {sum(n['flash'] for n in numbers.values()) / max(1, len(numbers)):.2f}, sure {sum(n['sure'] for n in numbers.values()) / max(1, len(numbers)):.2f}, pops {sum(n['pop'] for n in numbers.values())}, jerks {sum(n['jerk'] for n in numbers.values())}; {round(time.time() - BEGAN)} s")
