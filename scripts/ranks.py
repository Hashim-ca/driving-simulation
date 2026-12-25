#!/usr/bin/env python3
"""Fits RANK in src/ground.js: by how many millimetres each kind of paving is lifted in depth, so that as little ground as possible lies in doubt between two layers.
  RAW=/tmp/raw.json node tests/layers.js && python3 scripts/ranks.py /tmp/raw.json [highest lift, 7]"""
import collections, json, random, sys
import numpy as np

NEAR = 1.2  # millimetres: closer than this two layers flicker
TOP = float(sys.argv[2]) if len(sys.argv) > 2 else 7
CODES = {'flags': 10, 'dished flags': 11, 'promenade': 12, 'planks': 13, 'rubber': 14, 'pool': 15, 'deck': 16, 'ribbon': 17, 'domes': 18, 'concrete lane': 19, 'cover': 21, 'grate': 22,
         'lid': 23, 'kerb': 24, 'gutter': 25, 'setts': 26, 'brick': 28, 'stone': 29, 'gravel': 30, 'cast': 31, 'track slab': 32, 'driveway': 33, 'pavers': 34, 'steel plate': 36, 'soil': 1}
steps = np.arange(0, TOP + .01, .5)
rows = collections.defaultdict(list)
for a, b, area, lo, hi in json.load(open(sys.argv[1])):
    if a == b or a not in CODES or b not in CODES or min(abs(lo), abs(hi)) > 60:
        continue
    if a > b:
        a, b, lo, hi = b, a, -hi, -lo
    rows[a, b].append((area, lo, hi))
rows = {k: np.array(v) for k, v in rows.items()}


def doubt(pair, lift):
    """Square metres of this pair within NEAR of each other when the first is lifted by `lift` over the second."""
    area, lo, hi = rows[pair][:, 0], rows[pair][:, 1] + lift, rows[pair][:, 2] + lift
    near = (lo < NEAR) & (hi > -NEAR)
    part = np.where((lo < -NEAR) | (hi > NEAR), np.minimum(1, 2 * NEAR / np.maximum(hi - lo, 1e-6) + .1), 1)
    return float((area * part * near).sum())


def total(rank):
    return sum(doubt(p, rank[p[0]] - rank[p[1]]) for p in rows)


best = None
print('as built %.0f m2' % total(dict.fromkeys(CODES, 0)))
for seed in range(12):
    random.seed(seed)
    rank = {k: float(random.choice(steps)) if seed else 0. for k in CODES}
    for _ in range(8):
        before = total(rank)
        for kind in CODES:
            mine = [p for p in rows if kind in p]
            cost = lambda v: sum(doubt(p, (v if p[0] == kind else rank[p[0]]) - (v if p[1] == kind else rank[p[1]])) for p in mine) + v * .6
            rank[kind] = float(min(steps, key=cost))
        if before - total(rank) < .1:
            break
    if not best or total(rank) < best[0]:
        best = total(rank), dict(rank)
print('with ranks %.0f m2' % best[0])
print('const RANK = { ' + ', '.join(f'{CODES[k]}: {v:g}' for k, v in sorted(best[1].items(), key=lambda e: CODES[e[0]]) if v) + ' };')
for pair in sorted(rows, key=lambda p: -doubt(p, best[1][p[0]] - best[1][p[1]]))[:10]:
    print('  %-30s %6.1f m2, as built %.1f' % (' / '.join(pair), doubt(pair, best[1][pair[0]] - best[1][pair[1]]), doubt(pair, 0)))
