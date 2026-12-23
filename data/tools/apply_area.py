"""Applies data/area/<name>.json (changes found by checking the streets) to out_shops.json. Entries that need a new place on a wall are listed, not added.
Usage: python3 data/tools/apply_area.py middle west east; then python3 data/tools/patch_shops.py"""
import json, os, sys
D = os.path.dirname(os.path.abspath(__file__)) + '/..'; F = D + '/out_shops.json'; S = json.load(open(F)); left = []; n = dict(change=0, remove=0)
K = lambda q: (q['street'], str(q['number']), q['name'].lower()); at = {K(q): i for i, q in enumerate(S)}; dead = set()
for a in sys.argv[1:]:
    for q in json.load(open(f'{D}/area/{a}.json')):
        i = at.get(K(q['match']))
        if q['op'] == 'add' and i is None or i is None: left.append((a, q['op'], q['match'])); continue
        if q['op'] == 'remove': dead.add(i); n['remove'] += 1; continue
        new = q['shop']; same = new.get('building', S[i]['building']) == S[i]['building']
        if not same: left.append((a, 'moved', q['match'])); continue
        S[i].update({k: v for k, v in new.items() if k in S[i] and k != 'place'}); n['change'] += 1
json.dump([q for i, q in enumerate(S) if i not in dead], open(F, 'w'), indent=0, ensure_ascii=False); print(n); [print('left:', *q) for q in left]
