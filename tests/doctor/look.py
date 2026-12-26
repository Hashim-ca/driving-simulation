#!/usr/bin/env python3
"""look.py BUILD OUTDIR [--quick | --cost]: the game with its clock stopped, at fixed places (20, or 8 with --quick), from behind the car and from the seat.
Draws and triangles as WebGL gets them, shadows and mirror included. Pixel cost: processor milliseconds of the software graphics process for one picture at 390x844,
less those for the same picture at a quarter of the width and height; so it is fragment work alone, with every texture read, discard and overlapping leaf in it.
Blinking: the world stands still, the camera creeps forward 3 mm a picture; pixels that change direction three times or more by more than 12 of 255 (z-fighting, shimmer).
Full only: 'rest', a car at a light, 40 pictures; 'drive', streets at 27 mph, and what jumps from one picture to the next, as strips of four pictures to look at."""
import base64
import json
import os
import sys
import time

import cv2
import numpy as np
from playwright.sync_api import sync_playwright

import common

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD, OUT = sys.argv[1:3]
COST = '--cost' in sys.argv  # only what a picture costs: five places, no blinking
QUICK = '--quick' in sys.argv or COST
LIMIT = 500  # seconds; the queue stops a job after 560. What is missing then is done by the next call: see 'missing' in look.json
BEGAN = time.time()
os.makedirs(OUT, exist_ok=True)
result = {'errors': [], 'places': {}, 'creep': {}, 'rest': {}, 'drive': {}, 'late programs': 0}
if os.path.exists(OUT + '/look.json'):
    result.update(json.load(open(OUT + '/look.json')))
result['missing'] = 0
result.pop('seconds', None)  # written at the end: without it the run was cut off
left = lambda: LIMIT - (time.time() - BEGAN)


def time_for(kind, key, need=40):
    """Is this measurement still to be made, and is there time for it?"""
    if key in result[kind]:
        return False
    if left() > need:
        return True
    result['missing'] += 1
    return False


def save():
    json.dump(result, open(OUT + '/look.json', 'w'), indent=1)


def picture(text):
    return cv2.imdecode(np.frombuffer(base64.b64decode(text), np.uint8), 1)


def turns(grey, least):
    """How often each pixel changed from brighter to darker or back, counting only steps larger than `least`."""
    count = np.zeros(grey.shape[1:], np.int16)
    last = np.zeros(grey.shape[1:], np.int8)
    for a, b in zip(grey, grey[1:]):
        step = b.astype(np.int16) - a
        way = np.where(step > least, 1, np.where(step < -least, -1, 0)).astype(np.int8)
        count += (way != 0) & (last != 0) & (way != last)
        last = np.where(way != 0, way, last)
    return count


def mark(path, grey, count, most):
    dark = (grey[-1] * .5).astype(np.uint8)
    cv2.imwrite(path, np.stack([dark, dark, np.minimum(dark + count.astype(np.int32) * most, 255).astype(np.uint8)], -1))


def jumps(frames, grey, path):
    """Blocks of 16 pixels that change at once and stay so, while the pictures around flow on. The worst six, four of them as strips."""
    n, h, w = grey.shape
    blocks = grey[:, :h // 16 * 16, :w // 16 * 16].astype(np.float32).reshape(n, h // 16, 16, w // 16, 16).mean((2, 4))
    step = np.abs(np.diff(blocks, axis=0))
    found = []
    for k in range(2, n - 4):
        around = np.max([step[k - 2], step[k - 1], step[k + 1], step[k + 2]], 0)
        stays = np.abs(blocks[k + 3] - blocks[k - 1]) > 8
        score = np.where(stays, step[k] - around, 0)
        y, x = np.unravel_index(score.argmax(), score.shape)
        found.append([round(float(score[y, x]), 1), k, int(x) * 16, int(y) * 16])
    found.sort(reverse=True)
    rows = []
    for _, k, x, y in found[:4]:
        y, x = max(0, min(h - 160, y - 72)), max(0, min(w - 160, x - 72))
        rows.append(np.hstack([cv2.resize(frames[q][y:y + 160, x:x + 160], (320, 320)) for q in range(k - 1, k + 3)]))
    cv2.imwrite(path, np.vstack(rows))
    return found[:6]


with sync_playwright() as p:
    browser = common.launch(p)
    page = browser.new_context(viewport={'width': 390, 'height': 844}).new_page()
    page.set_default_timeout(400000)
    page.add_init_script(open(HERE + '/hook.js').read())
    noise = ('ERR_', '404', 'GPU stall', 'willReadFrequently')
    page.on('console', lambda m: result['errors'].append(m.type + ' ' + m.text[:300]) if m.type in ('error', 'warning') and not any(q in m.text for q in noise) else None)
    page.on('pageerror', lambda e: result['errors'].append('PAGE ' + str(e)[:300]))
    page.goto(common.serve(BUILD) + '/index.html?test&ads=7', wait_until='commit')
    page.wait_for_function('window.READY', polling=200, timeout=150000)
    page.evaluate(open(HERE + '/page.js').read())
    pids = common.family()
    drawer = common.chip_process(pids)

    def cost_of_picture():
        """Processor milliseconds of the quickest of eight: other work on the machine only ever adds to it."""
        used = []
        for _ in range(8):
            start = common.spent(drawer)
            page.evaluate('DRAW()')
            used.append(common.spent(drawer) - start)
        return min(used) / 1e6

    if 'script' not in result:
        page.evaluate('() => { AT(0, 0); DRAW(); }')
        memory = page.evaluate('() => { gc(); return { ...TALLY.memory(), heap: performance.memory.usedJSHeapSize }; }')
        result['memory'] = memory
        print('MB: ' + ', '.join('%s %.1f' % (k, memory[k] / 1e6) for k in ('textures', 'buffers', 'targets', 'heap')), 'counts', memory['count'], flush=True)

        ms, rubbish = [], []
        for place in (1, 6, 11):
            page.evaluate('i => AT(i, 0)', place)
            got = page.evaluate('() => TIMES(250)')
            ms += got['ms']
            rubbish.append(got['rubbish'])
        result['script'] = dict(zip(('fast', 'middle', 'p95', 'worst'), (round(float(np.percentile(ms, q)), 2) for q in (10, 50, 95, 100))))
        result['script']['rubbish'] = round(sum(rubbish) / len(rubbish))
        print('script ms', result['script'], flush=True)
        save()

    places = [0, 6, 10, 12, 19] if COST else [0, 3, 6, 10, 12, 15, 17, 19] if QUICK else range(page.evaluate('PLACES.length'))
    programs = page.evaluate('TALLY.programs')
    for i in places:
        for view in (0, 2):
            if not time_for('places', f'{i}_{view}'):
                continue
            page.evaluate('([i, view]) => { AT(i, view); DRAW(); }', [i, view])
            draws, triangles = page.evaluate('() => { TALLY.draws = TALLY.triangles = 0; GO(1); DRAW(); return [TALLY.draws, Math.round(TALLY.triangles)]; }')
            with open(f'{OUT}/place{i:02d}_{view}.jpg', 'wb') as f:
                f.write(base64.b64decode(page.evaluate('PICTURE(.93)')))
            cost = []
            for ratio in (1, .25):
                page.evaluate('r => { SHARP(r); DRAW(2); }', ratio)
                cost.append(cost_of_picture())
            page.evaluate('SHARP(1)')
            result['places'][f'{i}_{view}'] = dict(draws=draws, triangles=triangles, pixels=round(cost[0] - cost[1], 1), small=round(cost[1], 1))
            print('place', i, 'seat ' if view else 'chase', result['places'][f'{i}_{view}'], flush=True)
            save()
    result['late programs'] += page.evaluate('TALLY.programs') - programs
    save()

    page.set_viewport_size({'width': 640, 'height': 400})
    time.sleep(.3)
    page.evaluate('SHARP(1)')
    for i in [] if COST else places:
        if not time_for('creep', str(i)):
            continue
        side = .5 if i % 2 else -.5  # half the places look a little to the left, half to the right: walls and pavement, not only road
        page.evaluate('([i, side]) => { AT(i, 0); CREEP(i, side); HAIR(0); }', [i, side])
        frames = [picture(page.evaluate('HAIR(.003)')) for _ in range(10)]
        grey = np.stack([cv2.cvtColor(q, cv2.COLOR_BGR2GRAY) for q in frames])
        count = turns(grey, 12)
        result['creep'][str(i)] = round(float((count >= 3).mean() * 1e4), 2)  # of ten thousand
        mark(f'{OUT}/creep{i:02d}.png', grey, count, 60)
    print('blinking, of 10000 pixels, while creeping', result['creep'], flush=True)
    save()

    page.set_viewport_size({'width': 390, 'height': 600})
    time.sleep(.3)
    page.evaluate('SHARP(1)')
    for i in [] if QUICK else (2, 7, 11, 16):
        if not time_for('rest', str(i), 90):
            continue
        page.evaluate('i => { AT(i, 2, 90); DRAW(); }', i)
        frames = [picture(page.evaluate('() => { GO(2); return PICTURE(); }')) for _ in range(40)]
        grey = np.stack([cv2.cvtColor(q, cv2.COLOR_BGR2GRAY) for q in frames])
        count = turns(grey, 5)
        result['rest'][str(i)] = round(float((count >= 8).mean() * 1e4), 1)
        mark(f'{OUT}/rest{i:02d}.png', grey, count, 18)
    for i in range(0 if QUICK else page.evaluate('STREETS')):
        for view in (0, 2):
            if not time_for('drive', f'{i}_{view}', 90):
                continue
            page.evaluate('([i, view]) => { STREET(i, view); DRAW(); }', [i, view])
            where, frames = [], []
            for _ in range(48):
                where.append(page.evaluate('ALONG(1, 1 / 30)'))
                frames.append(picture(page.evaluate('PICTURE()')))
            page.evaluate('PARK()')
            grey = np.stack([cv2.cvtColor(q, cv2.COLOR_BGR2GRAY) for q in frames])
            found = jumps(frames, grey, f'{OUT}/drive{i}_{view}.jpg')
            result['drive'][f'{i}_{view}'] = [row + [where[row[1]]] for row in found]
            print('street', i, view, found[:3], flush=True)
            save()
    browser.close()

result['errors'] = list(dict.fromkeys(result['errors']))
result['seconds'] = round(time.time() - BEGAN)
save()
print('errors', result['errors'][:5], result['seconds'], 's', 'still missing:', result['missing'])
