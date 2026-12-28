#!/usr/bin/env python3
"""work.py BUILD[,BUILD...] OUT.json [place:view,...]: what a picture asks of the graphics chip, counted, not timed. Then `work.py --table OUT.json [group|program|pass]`,
or `work.py --sizes OUT.json` for how many triangles lie beside the picture, look away, or are smaller than a point, or `work.py --blocks OUT.json`
for what that costs: blocks of 2 x 2 points, shaded once for each triangle that shows in them.

For every draw: corners worked out x arithmetic a corner, pixels painted x arithmetic and texture reads a pixel. Arithmetic is counted in single numbers from the optimised SPIR-V of the
very texts the game sends. The parts named in MARKS count for the pixels that go through them; of any other branch both sides are counted; the same for corners with CORNERS. Pixels of solid things count once, where they are still in front at the end: a phone's chip skips what is hidden.
What is pierced, covered or see-through counts as often as it is painted. 390 x 844, one sample a pixel."""
import collections
import hashlib
import json
import os
import re
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
STORE = '/tmp/work_shaders'
# Parts that only some of the pixels go through: where each begins, and what stands there when it is left out. `inside`: a part within that part
FUNCTION = r'(?:float|vec[234]|void) %s\([^;{}]*\)\s*\{'
MARKS = [
    dict(name='kept', at=r'(?=evaluateBackend\(\);)', needs=r'\bdiscard\b', cut=(r'evaluateBackend\(\);', '')),
    dict(name='not air', at=r'(?<=if \(dAlpha < 0\.125\) discard;)', body=True, first=True),
    dict(name='not a number', at=r'(?=color = vec3\(0\.30\) / max\(getExposure\(\), 0\.1\);)', wrap=True, cut=(r'color = vec3\(0\.30\) / max\(getExposure\(\), 0\.1\);', ';')),
    dict(name='road dust', at=r'if \(q\.y < 0\.68\) \{', body=True),
    dict(name='own shade', at=r'if \((?:any\(lessThan\(at, os_r|max\(abs\(at\.x)[^;]*;', cut=(r'(if \((?:any\(lessThan\(at, os_r|max\(abs\(at\.x)[^;]*;)[^}]*\}', r'\1 return 0.5; }')),
    dict(name='cracks', at=r'if \(split\.x \+ split\.y > 0\.0\) \{', body=True),
    dict(name='edge of a strip', at=r'if \(beside > 0\.0 && beside < 1\.0\) \{', body=True),
    dict(name='crack here', at=r'if \(split != vec2\(0\.0\)\) \{', body=True, inside='cracks'),
    dict(name='glint', at=r'if \(dAtten <= 0\.0\) return 0\.0;', cut=(r'(if \(dAtten <= 0\.0\) return 0\.0;)[^}]*\}', r'\1 return 0.5; }')),
    dict(name='shade 9', at=r'(?<=else )s = clamp\(\(m \* 49\.0', wrap=True, cut=(r'else s = clamp\(\(m \* 49\.0[^;]*;', 'else s = 0.3 * m;')),
    dict(name='shade 4', at=r'else if \(bare && ltC\.r < vPositionW\.y - 3\.0\) \{', cut=(r'(else if \(bare && ltC\.r < vPositionW\.y - 3\.0\) \{)[^}]*\}', r'\1 s = 0.4 * m; }')),
    dict(name='shade along', at=r'if \(dot\(lay\.xy, lay\.xy\) > 16\.0 \* px \* px\) \{', cut=(r'(if \(dot\(lay\.xy, lay\.xy\) > 16\.0 \* px \* px\) \{)[^}]*\}', r'\1 return 0.3; }')),
    dict(name='trunk light', at=r'(?<=ltBack = vec3\(0\.0\); \} else )a = cityLightAt\(vPositionW, worldNormal\)', wrap=True, cut=(r'(ltBack = vec3\(0\.0\); \} else )a = cityLightAt[^;]*;', r'\1a = vec3(plOpen);')),
    dict(name='bark', at=r'if \(plLeaf < 0\.5\) \{', body=True),
    dict(name='cracked glass', at=r'if \(hu_much > 0\.0 && side < 0\.5\) \{', body=True),
    dict(name='crumbs', at=r'if \(side > 0\.5 && \(vP\.x < 0\.0 \? cb_open\.x : cb_open\.y\) > 0\.5\) \{', body=True),
    dict(name='glare', at=r'if \(glare > 0\.0\) \{', body=True),
    dict(name='pane shows', at=r'if \(solid > 0\.0 \|\| a > 0\.0 \|\| [^{]*\{', body=True),
    dict(name='inner mirror', at=r'if \(sp == 7\) \{', body=True),
    dict(name='outer mirror', at=r'if \(sp == 11\) \{', body=True),
    dict(name='cabin gloss', at=r'if \(k\.x > 0\.35\) \{', body=True),
    dict(name='hair crack', at=r'if \(cid >= 0\.62 && a\.r > 0\.42\) \{', body=True),
    dict(name='wall close by', at=r'if \(px < 0\.06\) \{', body=True),
    dict(name='trowel', at=r'if \(trowel > 0\.0\) \{', body=True, inside='wall close by'),
    dict(name='patch on a wall', at=r'if \(h < 3\.0 && side > 0\.5\) \{', body=True),
    dict(name='curtain', at=r'if \(hang > 0\.5 && hang < 1\.5\) \{', body=True, inside='pane'),
    dict(name='blind', at=r'if \(drop > 0\.0\) \{', body=True, inside='pane'),
    dict(name='sun in the room', at=r'if \(l\.z > 0\.04\) \{', body=True, inside='room'),
    dict(name='lamps of a shop', at=r'if \(shop > 0\.5 && on < 0\.5 && r4 > 0\.16\) \{', body=True, inside='room'),
    dict(name='patch of asphalt', at=r'if \(what < 4\.5\) \{(?=\s*vec2 a = hs)', body=True),
    dict(name='cut', at=r'if \(cut\) \{(?=\s*vec2 qg)', body=True),
    dict(name='broken', at=FUNCTION % 'broken', inside='cut'),
    dict(name='cloud by the sun', at=r'if \(C > 0\.80\) \{', body=True),
    dict(name='sun', at=r'if \(C > 0\.70\) \{', body=True),
    dict(name='horizon', at=r'if \(d\.y < 0\.03\) \{', body=True),
    dict(name='car on the road', at=r'if \(d < 0\.80\) \{', body=True),
    dict(name='its shadow', at=r'if \(lit > 0\.0\) \{', body=True, inside='car on the road'),
    dict(name='pane', at=FUNCTION % 'ltWindow'),
    dict(name='room', at=FUNCTION % 'ltRoom', inside='pane'),
    dict(name='pane at the street', at=r'if \(use > 3\.5\) \{(?= bend = vec2)', body=True, inside='pane'),
    dict(name='on the glass', at=r'if \(use > 3\.5 && hang < 0\.5\) \{', body=True, inside='pane'),
    dict(name='sun over there', at=r'if \(dot\(n, sky_L\) < 0\.0 \|\| y < 0\.12\) \{', body=True, inside='house in the glass'),
    dict(name='shop', at=FUNCTION % 'ltShop', inside='pane'),
    dict(name='shop close by', at=r'(?<=if \(px > 0\.12\) return calm;)', cut=(r'if \(px > 0\.12\) return calm;', 'return calm;'), inside='shop'),
    dict(name='mirror', at=FUNCTION % 'ltMirror', inside='pane'),
    dict(name='house in the glass', at=r'(?<=if \(over > 0\.999\) return sky;)', cut=(r'(if \(over > 0\.999\) return sky;)[\s\S]*?\n {0,4}\}', r'\1 return sky * 0.5;\n    }'), inside='mirror'),
    dict(name='upstairs close by', at=r'(?<=if \(px > 0\.28\) return calm;)', cut=(r'if \(px > 0\.28\) return calm;', 'return calm;'), inside='room'),
    dict(name='houses in the mirror', at=r'if \(fp < 0\.35\) \{', body=True, inside='house in the glass'),
    dict(name='cars in the mirror', at=r'if \(y < 1\.9 && fp < 0\.4\) \{', body=True, inside='house in the glass'),
    dict(name='car paint', at=FUNCTION % 'wrAge'),
    dict(name='car pane', at=r'(?<=belt - 0\.10\) return;)', body=True),
    dict(name='car hurt', at=FUNCTION % 'huPaint'),
    dict(name='tyre', at=FUNCTION % 'wrTyre', inside='car paint'),
    dict(name='plate', at=r'(?<=abs\(q\.y\) > 1\.0\) return;)', body=True),
]
# WORK_MORE=file.json: a finer list, made by `work.py --marks OUT.json more.json [pattern]` out of the texts of an earlier run: every branch of the shaders of the things that fit the pattern
if os.environ.get('WORK_MORE'):
    MARKS = [m for m in MARKS if m['name'] in ('kept', 'not air', 'not a number')] + json.load(open(os.environ['WORK_MORE']))
# The same for the corners: parts that only some go through
CORNERS = [
    dict(name='by a wheel', at=r'if \(\(one \|\| abs\(p\.x\) > fd_wheel\.w\) && !loose\) \{', body=True),
    dict(name='wheel turned', at=r'if \(inWheel && fw\.x \+ fw\.y > 0\.0\) \{', body=True, inside='by a wheel'),
    dict(name='on a jack', at=r'if \(off\) \{(?=\s*float e)', body=True),
    dict(name='smashed', at=r'else if \(flat_ > 6\.5\) \{', body=True),
    dict(name='flat tyre', at=r'else if \(flat_ > 0\.5\) \{', body=True),
    dict(name='optional part', at=r'if \(code > -0\.5 && code < 6\.5 \|\| code > 7\.5\) \{', body=True),
    dict(name='bumper', at=r'if \(panel > 3\.5 && panel < 4\.5\) \{', body=True),
    dict(name='broken car', at=r'if \(own\) \{(?=\s*float along)', body=True),
    dict(name='leaf', at=r'if \(leaf > 0\.5 && cw != 0\.0\) \{', body=True),
    dict(name='held off', at=r'if \(m > 0\.0\) \{(?= float u)', body=True),
    dict(name='in front of the eye', at=r'if \(P\.w > 1\.0\) \{', body=True),
]
EMPTY = {'float': 'return 0.31;', 'vec2': 'return vec2(0.31, 0.2);', 'vec3': 'return vec3(0.31, 0.2, 0.7);', 'vec4': 'return vec4(0.31, 0.2, 0.7, 0.4);', 'void': ''}
HEAVY = {'Sin': 8, 'Cos': 8, 'Tan': 12, 'Asin': 14, 'Acos': 14, 'Atan': 14, 'Atan2': 18, 'Pow': 8, 'Exp': 4, 'Exp2': 4, 'Log': 4, 'Log2': 4, 'Sqrt': 3, 'InverseSqrt': 2}


def weigh(text, kind):
    """(arithmetic in single numbers, texture reads, loops that stay)"""
    os.makedirs(STORE, exist_ok=True)
    mark = hashlib.sha1(text.encode()).hexdigest()[:16]
    kept = f'{STORE}/{mark}.json'
    if os.path.exists(kept):
        return json.load(open(kept))
    base = f'{STORE}/{mark}.{os.getpid()}'  # two of these may run at once
    open(f'{base}.{kind}', 'w').write(text.replace('#version 300 es', '#version 310 es', 1))
    r = subprocess.run(f'glslangValidator -G --aml --amb -o {base}.a {base}.{kind} && spirv-opt -O --loop-unroll --ccp --cfg-cleanup -O {base}.a -o {base}.b && spirv-dis {base}.b', shell=True, capture_output=True, text=True)
    if r.returncode:
        print('cannot read', base, r.stdout[-400:], r.stderr[-300:])
        return [0, 0, 0]
    wide = {}
    for name, n in re.findall(r'(%\w+) = OpTypeVector %\w+ (\d)', r.stdout):
        wide[name] = int(n)
    for name, col, n in re.findall(r'(%\w+) = OpTypeMatrix (%\w+) (\d)', r.stdout):
        wide[name] = wide.get(col, 4) * int(n)
    kinds = {}
    ops = reads = loops = 0
    for line in r.stdout.splitlines():
        m = re.match(r'\s*(%\w+) = (Op\w+) (%\w+)(.*)', line)
        if 'OpLoopMerge' in line:
            loops += 1
        if not m:
            continue
        name, op, type_, rest = m.groups()
        kinds[name] = wide.get(type_, 1)
        n = wide.get(type_, 1)
        if 'ImageSample' in op or 'ImageFetch' in op:
            reads += 1
        elif op in ('OpDot',):
            ops += kinds.get(rest.split()[0], 3)
        elif op == 'OpMatrixTimesVector':
            ops += n * kinds.get(rest.split()[1], 4)
        elif op == 'OpVectorTimesMatrix':
            ops += n * kinds.get(rest.split()[0], 4)
        elif op == 'OpMatrixTimesMatrix':
            ops += n * 4
        elif op == 'OpExtInst':
            f = rest.split()[1]
            a = kinds.get(rest.split()[2], n)
            ops += {'Length': a + 3, 'Distance': 2 * a + 3, 'Normalize': 2 * a + 2, 'Cross': 6, 'Reflect': 2 * a + 1, 'FMix': 2 * n, 'SmoothStep': 5 * n, 'FClamp': n, 'NClamp': n}.get(f, HEAVY.get(f, 1) * n)
        elif re.match(r'Op(F(Add|Sub|Mul|Div|Mod|Negate|Ord|Unord)|VectorTimes|MatrixTimesS|I(Add|Sub|Mul|Equal|Not)|S(Div|Less|Greater|Rem|Mod|Neg)|U(Div|Mod|Less|Greater)|Bit|Shift|Select|Convert|DPd|Fwidth|Logical)', op):
            ops += n
    out = [ops, reads, loops]
    json.dump(out, open(base, 'w'))
    os.replace(base, kept)
    for x in (kind, 'a', 'b'):
        os.remove(f'{base}.{x}')
    return out


def without(text, mark):
    if 'cut' in mark:
        return re.sub(mark['cut'][0], mark['cut'][1], text, count=1)
    m = re.search(mark['at'], text)
    if not m:  # it lay within one that is out already
        return text
    if 'body' in mark:
        i, depth = m.end(), 1
        while depth:
            depth += (text[i] == '{') - (text[i] == '}')
            i += 1
        return text[:m.end()] + '}' + text[i:]
    i, depth = m.end(), 1
    while depth:
        depth += (text[i] == '{') - (text[i] == '}')
        i += 1
    return text[:m.end()] + EMPTY[m.group(0).split()[0]] + '}' + text[i:]


def has(text, mark):
    return re.search(mark['at'], text) and ('needs' not in mark or re.search(mark['needs'], text))


def branches(text, kind='frag'):
    """What the pixels pay that go through none of the marked parts, and what each part adds: (arithmetic, reads), {name: (arithmetic, reads)}"""
    here = [m for m in (MARKS if kind == 'frag' else CORNERS) if has(text, m)]
    names = {m['name'] for m in here}

    def price(on):
        t = text
        for m in here:
            if m['name'] not in on:
                t = without(t, m)
        return weigh(t, kind)
    base = price(set())
    out = {}
    for m in here:
        up, n = {'kept', 'not air'}, m
        while 'inside' in n:  # and what that lies in
            up.add(n['inside'])
            n = next(q for q in MARKS + CORNERS if q['name'] == n['inside'])
        up = set() if 'first' in m else up & names - {m['name']}
        a, b = price(up | {m['name']}), price(up)
        out[m['name']] = (a[0] - b[0], a[1] - b[1])
    return base[:2], out


def measure(builds, out, places):
    sys.path.insert(0, HERE + '/doctor')
    import common
    from playwright.sync_api import sync_playwright
    result = {}
    for build in builds:
        began = time.time()
        with sync_playwright() as p:
            browser = common.launch(p)
            page = browser.new_context(viewport={'width': 390, 'height': 844}).new_page()
            page.set_default_timeout(400000)
            page.add_init_script(open(HERE + '/doctor/hook.js').read())
            page.add_init_script('window.MARKS = ' + json.dumps([dict(name=m['name'], at=m['at'], needs=m.get('needs'), wrap=m.get('wrap', False)) for m in MARKS]))
            page.add_init_script('window.CORNERS = ' + json.dumps([dict(name=m['name'], at=m['at']) for m in CORNERS]))
            page.add_init_script(open(HERE + '/work.js').read())
            page.on('pageerror', lambda e: print('PAGE', str(e)[:300], flush=True))
            page.on('console', lambda m: print(m.text[:300], flush=True) if 'WORK' in m.text else None)
            if os.environ.get('WORK_SOLID'):  # what if these things had no holes?
                page.add_init_script(f"WORK.solid = new RegExp({json.dumps(os.environ['WORK_SOLID'])})")
            page.goto(common.serve(build) + '/index.html?test&ads=7', wait_until='commit')
            page.wait_for_function('window.READY', polling=200, timeout=200000)
            page.evaluate(open(HERE + '/doctor/page.js').read())
            page.evaluate('() => { const d = SOMA.app.graphicsDevice; d.samples = 1; d._defaultFramebufferChanged = true; }')  # one sample a pixel can be counted
            if os.environ.get('WORK_AT'):  # other places: [[x, z, yaw], ...], numbered from 100
                page.evaluate('L => L.forEach((p, i) => { PLACES[100 + i] = p; })', json.loads(os.environ['WORK_AT']))
            got = {}
            for q in places:
                i, v = map(int, q.split(':'))
                got[q] = page.evaluate('([i, v]) => { AT(i, v); DRAW(); GO(1); return WORK.count(); }', [i, v])
                print(build, q, len(got[q]['rows']), 'draws', 'lost', got[q]['lost'], round(time.time() - began), 's', flush=True)
            result[build] = {'places': got, 'texts': page.evaluate('WORK.texts')}
            browser.close()
        json.dump(result, open(out, 'w'))


def cost(row, texts, cache):
    v, f = (cache.setdefault(row[k], weigh(texts[row[k]], 'vert' if k == 'v' else 'frag')) for k in 'vf')
    holes = re.search(r'\bdiscard\b', texts[row['f']]) or row['cover'] or row['blend']
    px = max(0, row['painted'] if holes or row['front'] < 0 else min(row['painted'], row['front']))
    ways = row.get('ways')
    if ways is None or not px:
        ops, reads = px * f[0], px * f[1]
    else:
        base, more = cache.setdefault(('b', row['f']), branches(texts[row['f']]))
        ops, reads = px * base[0], px * base[1]
        for name, n in ways.items():
            if name in more:
                ops += n * more[name][0]
                reads += n * more[name][1]
    each, form = v[0], row.get('shape')
    if form and form['ways']:
        base, more = cache.setdefault(('c', row['v']), branches(texts[row['v']], 'vert'))
        each = base[0] + sum(share * more[name][0] for name, share in form['ways'].items())
    return dict(corners=row['corners'], triangles=row['triangles'], vwork=row['corners'] * each, px=px, painted=max(0, row['painted']), pwork=ops, reads=reads, most=px * f[0], v=v[0], f=f[0], t=f[1], holes=bool(holes))


def marks(file, out, pattern='.'):
    data = json.load(open(file))
    texts, seen, found = [], set(), []
    for b in data:
        for got in data[b]['places'].values():
            for row in got['rows']:
                if row['pass'] == 'picture' and re.search(pattern, row['thing']) and row['f'] not in seen:
                    seen.add(row['f'])
                    texts.append(data[b]['texts'][row['f']])
    head = re.compile(r'(?:\bif \((?:[^(){};]|\((?:[^(){};]|\((?:[^(){};]|\([^(){};]*\))*\))*\))*\)|\belse) \{')
    for text in texts:
        blocks = []
        for m in head.finditer(text):
            i, depth = m.end(), 1
            while depth and i < len(text):
                depth += (text[i] == '{') - (text[i] == '}')
                i += 1
            if text[m.end():i].count(';') < 2 or i - m.end() < 60 or re.search(r'\breturn\b|\bdiscard\b', text[m.end():i]):
                continue
            for n in (20, 60, 140):  # as much of what follows as makes it the only one
                at = re.escape(m.group(0)) + '(?=' + re.escape(text[m.end():min(i, m.end() + n)]) + ')'
                if len(re.findall(at, text)) == 1:
                    blocks.append((m.start(), i, at, re.sub(r'\s+', ' ', m.group(0) + text[m.end():m.end() + 34])))
                    break
        for start, end, at, name in blocks:
            if any(re.search(f['at'], text) and f['at'] == at for f in found):
                continue
            up = [b for b in blocks if b[0] < start and b[1] >= end]
            found.append(dict(name=name, at=at, body=True, **({'inside': up[-1][3]} if up else {})))
    names = {}
    for f in found:  # the same words twice
        names[f['name']] = names.get(f['name'], 0) + 1
        if names[f['name']] > 1:
            f['name'] += f" #{names[f['name']]}"
    json.dump(found, open(out, 'w'))
    print(len(texts), 'texts,', len(found), 'branches')


def sizes(file, only=None):
    """How large the triangles are, in points of a picture of 880 x 1680"""
    data = json.load(open(file))
    for b in data:
        sums = {}
        for place, got in data[b]['places'].items():
            for row in got['rows']:
                s = row.get('shape')
                if s and (not only or place in only.split(',')):
                    t = sums.setdefault(f"{row['pass'][:7]} {row['thing']}", [0] * 9)
                    for i, n in enumerate([s['out'], s['back'], s['near'], *s['size']]):
                        t[i] += n / len(data[b]['places'])
        total = [sum(t[i] for t in sums.values() ) for i in range(9)]
        seen = [sum(t[i] for k, t in sums.items() if k.startswith('picture')) for i in range(9)]
        print(os.path.basename(b), 'thousands:  beside  turned away  at the eye | under 1/4   1/4-1     1-2     2-4    4-16  larger')
        for k, t in [('all', total), ('picture', seen), *sorted(sums.items(), key=lambda q: -sum(q[1][3:6]) - .3 * sum(q[1][:2]))[:34]]:
            print(f'{k[:38]:39s}', ' '.join(f'{n / 1e3:8.1f}' for n in t[:3]), '|', ' '.join(f'{n / 1e3:8.1f}' for n in t[3:]))


def blocks(file, only=None):
    """What the chip shades on the lead's phone (880 x 1680, four samples): blocks of 2 x 2 points, once for each triangle that shows in one"""
    data = json.load(open(file))
    for b in data:
        sums, cache, texts, n = {}, {}, data[b]['texts'], len(data[b]['places'])
        for place, got in data[b]['places'].items():
            for row in got['rows']:
                if row.get('blocks') and (not only or place in only.split(',')):
                    c = cost(row, texts, cache)
                    each = c['pwork'] / c['px'] if c['px'] else c['f']
                    t = sums.setdefault(row['thing'], [0, 0, 0])
                    for i, v in enumerate([row['blocks'] * 4, c['px'] * 880 * 1680 / 390 / 844, row['blocks'] * 4 * each]):
                        t[i] += v / n
        total = [sum(t[i] for t in sums.values()) for i in range(3)]
        print(os.path.basename(b), f'thousand points shaded {total[0] / 1e3:.0f}, that show {total[1] / 1e3:.0f}, million operations {total[2] / 1e6:.0f}')
        for k, t in sorted(sums.items(), key=lambda q: -q[1][2])[:30]:
            print(f'{k[:38]:39s} {t[0] / 1e3:8.1f} {t[1] / 1e3:8.1f}   x{t[0] / max(1, t[1]):5.1f}   {t[2] / 1e6:8.1f}')


def table(file, by='group', only=None):
    data = json.load(open(file))
    builds = list(data)
    sums = {}
    for b in builds:
        cache = {}
        texts = data[b]['texts']
        for place, got in data[b]['places'].items():
            if only and place not in only.split(','):
                continue
            for row in got['rows']:
                c = cost(row, texts, cache)
                key = {'group': f"{row['pass']} {row['thing']}", 'pass': row['pass'], 'place': place, 'program': f"{row['pass']} v{c['v']} f{c['f']} t{c['t']} {row['thing']}"}[by]
                s = sums.setdefault(key, {}).setdefault(b, collections.Counter())
                for k in ('corners', 'triangles', 'vwork', 'px', 'painted', 'pwork', 'reads'):
                    s[k] += c[k] / (1 if by == 'place' else len(data[b]['places']))
                s['draws'] += 1 / (1 if by == 'place' else len(data[b]['places']))
    total = {b: collections.Counter() for b in builds}
    for s in sums.values():
        for b, c in s.items():
            total[b].update(c)
    line = lambda c: f"{c['draws']:6.1f} {c['triangles'] / 1e3:7.1f} {c['corners'] / 1e3:7.1f} {c['vwork'] / 1e6:7.2f} | {c['px'] / 1e3:7.1f} {c['painted'] / 1e3:7.1f} {c['pwork'] / 1e6:8.2f} {c['reads'] / 1e6:6.3f}"
    print('                    draws  kTri  kCorner  Mvert |  kPixel kPaint     Mpix  Mread')
    for b in builds:
        print(f'{os.path.basename(b)[-16:]:17s}', line(total[b]))
    for part in ('vwork', 'pwork'):
        print(f'--- by {part}')
        whole = max(total[b][part] for b in builds)
        for key in sorted(sums, key=lambda k: -max(sums[k].get(b, {}).get(part, 0) for b in builds))[:45 if by != 'place' else 99]:
            if max(sums[key].get(b, {}).get(part, 0) for b in builds) < whole * .004 and by != 'place':
                break
            print(key[:100])
            for b in builds:
                if b in sums[key]:
                    print(f'  {os.path.basename(b)[-15:]:15s}', line(sums[key][b]))


if __name__ == '__main__':
    if sys.argv[1] == '--marks':
        marks(*sys.argv[2:])
    elif sys.argv[1] == '--blocks':
        blocks(*sys.argv[2:])
    elif sys.argv[1] == '--sizes':
        sizes(*sys.argv[2:])
    elif sys.argv[1] == '--table':
        table(*sys.argv[2:])
    else:
        measure(sys.argv[1].split(','), sys.argv[2], (sys.argv[3] if len(sys.argv) > 3 else '0:0,0:2,6:0,6:2,10:0,10:2,12:0,12:2,19:0,19:2').split(','))
